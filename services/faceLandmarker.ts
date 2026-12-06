import type { CaptureQuality, LandmarkSet, ProfileDirection, QualityCheck, ViewKind } from '../types';
import { createTemplateLandmarkSet, detectProfileDirection, mergeMeshIntoSemantic } from './landmarkSchema';
import { applySideStabilityConfidence, refineSideLandmarksWithImage } from './profileRefinement';

interface WorkerResult {
  mesh: Array<{ x: number; y: number; z?: number }>;
  blendshapes: Record<string, number>;
  matrix: number[];
  topology: Array<[number, number]>;
}

interface ImageStats {
  width: number;
  height: number;
  exposure: number;
  sharpness: number;
}

let worker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, { resolve: (result: WorkerResult) => void; reject: (error: Error) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./faceLandmarker.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ requestId: number; ok: boolean; error?: string } & WorkerResult>) => {
      const request = pending.get(event.data.requestId);
      if (!request) return;
      pending.delete(event.data.requestId);
      if (event.data.ok) request.resolve(event.data);
      else request.reject(new Error(event.data.error || 'Face landmark detection failed'));
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || 'Face landmark worker failed');
      for (const request of pending.values()) request.reject(error);
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

function detect(dataUrl: string): Promise<WorkerResult> {
  return new Promise((resolve, reject) => {
    const requestId = nextRequestId++;
    pending.set(requestId, { resolve, reject });
    getWorker().postMessage({ requestId, dataUrl });
  });
}

function readImageStats(dataUrl: string): Promise<ImageStats> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const sampleSize = 160;
      const scale = Math.min(1, sampleSize / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(2, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return reject(new Error('Canvas is unavailable'));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const gray = new Float32Array(canvas.width * canvas.height);
      let brightness = 0;
      for (let pixel = 0, index = 0; pixel < pixels.length; pixel += 4, index++) {
        const value = .2126 * pixels[pixel] + .7152 * pixels[pixel + 1] + .0722 * pixels[pixel + 2];
        gray[index] = value;
        brightness += value;
      }
      let laplacianEnergy = 0;
      let samples = 0;
      for (let y = 1; y < canvas.height - 1; y++) {
        for (let x = 1; x < canvas.width - 1; x++) {
          const i = y * canvas.width + x;
          const laplacian = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - canvas.width] - gray[i + canvas.width];
          laplacianEnergy += laplacian * laplacian;
          samples++;
        }
      }
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
        exposure: brightness / gray.length / 255,
        sharpness: samples ? Math.sqrt(laplacianEnergy / samples) : 0,
      });
    };
    image.onerror = () => reject(new Error('Image could not be decoded'));
    image.src = dataUrl;
  });
}

function mirrorImageDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('Canvas is unavailable'));
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', .94));
    };
    image.onerror = () => reject(new Error('Side image could not be mirrored'));
    image.src = dataUrl;
  });
}

const oppositeProfileDirection = (direction: ProfileDirection): ProfileDirection => direction === 'left' ? 'right' : 'left';

function unmirrorProfileLandmarks(set: LandmarkSet, direction: ProfileDirection): LandmarkSet {
  return {
    ...set,
    profileDirection: direction,
    rawMesh: set.rawMesh?.map((point) => ({ ...point, x: 1 - point.x })),
    points: set.points.map((point) => ({ ...point, x: 1 - point.x })),
  };
}

function radiansToDegrees(value: number): number {
  return value * 180 / Math.PI;
}

function matrixPose(matrix: number[]): { yaw: number | null; pitch: number | null; roll: number | null } {
  if (matrix.length < 16) return { yaw: null, pitch: null, roll: null };
  const pitch = radiansToDegrees(Math.atan2(matrix[9], matrix[10]));
  const yaw = radiansToDegrees(Math.atan2(-matrix[8], Math.sqrt(matrix[9] ** 2 + matrix[10] ** 2)));
  const roll = radiansToDegrees(Math.atan2(matrix[4], matrix[0]));
  return { yaw, pitch, roll };
}

function qualityFrom(
  view: ViewKind,
  stats: ImageStats,
  result?: WorkerResult,
): CaptureQuality {
  const mesh = result?.mesh ?? [];
  const ys = mesh.map((point) => point.y).filter(Number.isFinite);
  const faceHeightNormalized = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
  const faceHeightPixels = faceHeightNormalized ? faceHeightNormalized * stats.height : null;
  const pose = matrixPose(result?.matrix ?? []);
  const mouthActivity = Math.max(
    result?.blendshapes.jawOpen ?? 0,
    result?.blendshapes.mouthSmileLeft ?? 0,
    result?.blendshapes.mouthSmileRight ?? 0,
    result?.blendshapes.browInnerUp ?? 0,
  );
  const frontYawPass = pose.yaw !== null && Math.abs(pose.yaw) <= 3;
  const sideYawPass = pose.yaw !== null && Math.abs(pose.yaw) >= 87 && Math.abs(pose.yaw) <= 93;
  const requiredIndices = view === 'front' ? [1, 13, 14, 33, 61, 152, 263, 291] : [1, 2, 13, 14, 152, 199];
  const requiredContourVisible = mesh.length >= 468 && requiredIndices.every((index) => {
    const point = mesh[index];
    return point && Number.isFinite(point.x) && Number.isFinite(point.y) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
  });
  const checks: QualityCheck[] = [
    { id: 'landmarks', passed: mesh.length >= 468, value: mesh.length, severity: 'caution', message: mesh.length >= 468 ? 'Face mesh detected' : 'Automatic mesh unavailable; verify every anchor manually' },
    { id: 'face-size', passed: (faceHeightPixels ?? 0) >= 512, value: faceHeightPixels ?? undefined, severity: 'caution', message: 'Usable face crop must be at least 512 pixels high' },
    { id: 'pose', passed: view === 'front' ? frontYawPass : sideYawPass, value: pose.yaw ?? undefined, severity: 'caution', message: view === 'front' ? 'Front yaw should be within ±3°' : 'Side rotation should be 87–93°' },
    { id: 'pitch', passed: pose.pitch === null ? false : Math.abs(pose.pitch) <= 3, value: pose.pitch ?? undefined, severity: 'caution', message: 'Head pitch should be within ±3°' },
    { id: 'roll', passed: pose.roll === null ? false : Math.abs(pose.roll) <= 3, value: pose.roll ?? undefined, severity: 'caution', message: 'Head roll should be within ±3°' },
    { id: 'expression', passed: mesh.length >= 468 && mouthActivity <= .35, value: mouthActivity, severity: 'caution', message: 'Keep the mouth and brows relaxed' },
    { id: 'occlusion', passed: requiredContourVisible, severity: 'caution', message: 'Required eyes, nose, mouth, jaw and profile anchors must be visible' },
    { id: 'exposure', passed: stats.exposure >= .18 && stats.exposure <= .86, value: stats.exposure, severity: 'caution', message: 'Use even lighting without crushed shadows or clipping' },
    { id: 'sharpness', passed: stats.sharpness >= 7, value: stats.sharpness, severity: 'caution', message: 'Image should be in focus' },
  ];
  const confidence = checks.filter((check) => check.passed).length / checks.length;
  return {
    view,
    ...pose,
    faceHeightPixels,
    confidence,
    passed: checks.every((check) => check.passed),
    checks,
  };
}

export async function mapFaceLocally(view: ViewKind, dataUrl: string): Promise<{ landmarks: LandmarkSet; quality: CaptureQuality; warning?: string }> {
  const stats = await readImageStats(dataUrl);
  const template = createTemplateLandmarkSet(view, stats.width, stats.height);
  try {
    const result = await detect(dataUrl);
    const confidence = result.mesh.length >= 478 ? .95 : result.mesh.length >= 468 ? .82 : .4;
    if (view === 'side') {
      let direction = detectProfileDirection(result.mesh);
      let landmarks = mergeMeshIntoSemantic(template, result.mesh, confidence, result.topology, direction);
      let qualityResult = result;
      let stabilityWarning: string | undefined;
      try {
        const mirroredDataUrl = await mirrorImageDataUrl(dataUrl);
        const repeatedResult = await detect(mirroredDataUrl);
        const repeatedDirection = detectProfileDirection(repeatedResult.mesh);
        const repeatedTemplate = createTemplateLandmarkSet('side', stats.width, stats.height);
        const repeatedConfidence = repeatedResult.mesh.length >= 478 ? .95 : repeatedResult.mesh.length >= 468 ? .82 : .4;
        const repeatedMapped = mergeMeshIntoSemantic(repeatedTemplate, repeatedResult.mesh, repeatedConfidence, repeatedResult.topology, repeatedDirection);
        const originalMeshAvailable = result.mesh.length >= 468 && direction !== undefined;
        const repeatedMeshAvailable = repeatedResult.mesh.length >= 468 && repeatedDirection !== undefined;
        if (!originalMeshAvailable && repeatedMeshAvailable) {
          // A strict profile can be detected more reliably after mirroring in
          // some browser/model combinations. Use that successful pass as the
          // seed, transformed back into the user's original coordinates.
          direction = oppositeProfileDirection(repeatedDirection);
          landmarks = unmirrorProfileLandmarks(repeatedMapped, direction);
          qualityResult = repeatedResult;
          // There is no independent original pass to compare against here;
          // keep the successful mirrored seed conservative instead of
          // comparing it with an all-template empty mesh.
          landmarks = applySideStabilityConfidence(landmarks, null);
        } else if (direction && repeatedDirection) {
          const repeatedInOriginalCoordinates = unmirrorProfileLandmarks(repeatedMapped, direction);
          landmarks = applySideStabilityConfidence(landmarks, repeatedInOriginalCoordinates);
        } else {
          // A mirrored image is not evidence of orientation unless the model
          // located the nose and stable profile references in that pass.
          landmarks = applySideStabilityConfidence(landmarks, null);
        }
      } catch (error) {
        landmarks = applySideStabilityConfidence(landmarks, null);
        stabilityWarning = error instanceof Error ? `Side stability pass unavailable: ${error.message}` : 'Side stability pass unavailable';
      }
      try {
        landmarks = await refineSideLandmarksWithImage(landmarks, dataUrl);
      } catch (error) {
        stabilityWarning = [stabilityWarning, error instanceof Error ? `Contour refinement unavailable: ${error.message}` : 'Contour refinement unavailable']
          .filter(Boolean)
          .join(' · ');
      }
      return {
        landmarks,
        quality: qualityFrom(view, stats, qualityResult),
        warning: stabilityWarning,
      };
    }
    return {
      landmarks: mergeMeshIntoSemantic(template, result.mesh, confidence, result.topology),
      quality: qualityFrom(view, stats, result),
    };
  } catch (error) {
    return {
      landmarks: template,
      quality: qualityFrom(view, stats),
      warning: error instanceof Error ? error.message : 'Automatic mapping was unavailable',
    };
  }
}
