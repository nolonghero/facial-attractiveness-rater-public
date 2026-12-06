/// <reference lib="webworker" />

import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

const WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

function getLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    // Module workers cannot execute MediaPipe's classic WASM loader through
    // `importScripts`. Request the ESM loader explicitly; otherwise the runtime
    // fails with the opaque "ModuleFactory not set" initialization error.
    landmarkerPromise = FilesetResolver.forVisionTasks(WASM_ROOT, true).then((vision) =>
      FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        runningMode: 'IMAGE',
        numFaces: 1,
        minFaceDetectionConfidence: .65,
        minFacePresenceConfidence: .65,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      }).catch(async () => FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        runningMode: 'IMAGE',
        numFaces: 1,
        minFaceDetectionConfidence: .65,
        minFacePresenceConfidence: .65,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      })),
    );
  }
  return landmarkerPromise;
}

self.onmessage = async (event: MessageEvent<{ requestId: number; dataUrl: string }>) => {
  const { requestId, dataUrl } = event.data;
  try {
    const response = await fetch(dataUrl);
    const bitmap = await createImageBitmap(await response.blob());
    const landmarker = await getLandmarker();
    const result = landmarker.detect(bitmap);
    bitmap.close();
    const mesh = result.faceLandmarks[0]?.map(({ x, y, z }) => ({ x, y, z })) ?? [];
    const blendshapes = Object.fromEntries(
      (result.faceBlendshapes[0]?.categories ?? []).map((item) => [item.categoryName, item.score]),
    );
    const matrix = result.facialTransformationMatrixes[0]?.data ?? [];
    const topology = FaceLandmarker.FACE_LANDMARKS_TESSELATION.map(({ start, end }) => [start, end]);
    self.postMessage({ requestId, ok: true, mesh, blendshapes, matrix, topology });
  } catch (error) {
    self.postMessage({
      requestId,
      ok: false,
      error: error instanceof Error ? error.message : 'Face landmark detection failed',
    });
  }
};

export {};
