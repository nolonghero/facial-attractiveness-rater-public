import type { LandmarkPoint, LandmarkSet, ProfileDirection } from '../types';

const CONTOUR_IDS = new Set([
  'forehead_upper',
  'glabella',
  'nasion',
  'pronasale',
  'columella',
  'subnasale',
  'labiale_superius',
  'stomion',
  'labiale_inferius',
  'mentolabial',
  'pogonion',
  'menton',
  'submental',
]);

const MANUAL_ONLY_SIDE_IDS = new Set(['trichion', 'orbitale', 'porion', 'tragion', 'gonion', 'cervical']);

export interface GradientField {
  width: number;
  height: number;
  gx: Float32Array;
  gy: Float32Array;
  magnitude: Float32Array;
  referenceMagnitude: number;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export function applySideStabilityConfidence(primary: LandmarkSet, repeated: LandmarkSet | null): LandmarkSet {
  const repeatedPoints = new Map(repeated?.points.map((point) => [point.id, point]) ?? []);
  return {
    ...primary,
    points: primary.points.map((point) => {
      if (point.source === 'manual') return point;
      if (MANUAL_ONLY_SIDE_IDS.has(point.id)) {
        return { ...point, source: 'template' as const, confidence: Math.min(point.confidence, .28) };
      }
      const comparison = repeatedPoints.get(point.id);
      if (!comparison?.visible) return { ...point, confidence: Math.min(point.confidence, .4) };
      const pixelDistance = Math.hypot(
        (point.x - comparison.x) * primary.imageWidth,
        (point.y - comparison.y) * primary.imageHeight,
      );
      const normalizedDistance = pixelDistance / Math.max(1, Math.min(primary.imageWidth, primary.imageHeight));
      const stability = Math.exp(-.5 * (normalizedDistance / .012) ** 2);
      const sourceCap = point.source === 'template' ? .35 : .92;
      return {
        ...point,
        confidence: Number(Math.min(sourceCap, point.confidence * (.35 + .65 * stability)).toFixed(3)),
      };
    }),
  };
}

export function refineSideLandmarksFromGradient(
  set: LandmarkSet,
  field: GradientField,
  direction: ProfileDirection,
): LandmarkSet {
  const { width, height, gx, gy, magnitude } = field;
  const reference = Math.max(1, field.referenceMagnitude);
  const refinedPoints = set.points.map((point): LandmarkPoint => {
    if (!point.visible || !CONTOUR_IDS.has(point.id) || point.source === 'manual' || point.source === 'template') return point;
    const centerX = Math.round(point.x * width);
    const centerY = Math.round(point.y * height);
    const radiusX = Math.max(5, Math.round(width * .026));
    const radiusY = Math.max(4, Math.round(height * .016));
    let best: { x: number; y: number; score: number; edge: number } | null = null;
    for (let y = Math.max(1, centerY - radiusY); y <= Math.min(height - 2, centerY + radiusY); y++) {
      for (let x = Math.max(1, centerX - radiusX); x <= Math.min(width - 2, centerX + radiusX); x++) {
        const index = y * width + x;
        const edge = magnitude[index] / reference;
        if (edge < .08) continue;
        const horizontalNormal = Math.abs(gx[index]) / Math.max(1e-6, Math.hypot(gx[index], gy[index]));
        const dx = (x - centerX) / radiusX;
        const dy = (y - centerY) / radiusY;
        const proximity = Math.exp(-1.5 * (dx * dx + dy * dy));
        const outlinePreference = point.id === 'stomion' ? .9 : .55 + .45 * horizontalNormal;
        const outward = direction === 'right' ? dx : -dx;
        const directionPreference = 1 + .08 * Math.max(-1, Math.min(1, outward));
        const score = Math.min(2, edge) * outlinePreference * proximity * directionPreference;
        if (!best || score > best.score) best = { x, y, score, edge };
      }
    }
    if (!best || best.edge < .12) return { ...point, confidence: Math.min(point.confidence, .5) };
    const edgeConfidence = clamp01((best.edge - .10) / .55);
    const contourConfidence = Math.min(.84, .42 + .42 * edgeConfidence);
    return {
      ...point,
      x: best.x / width,
      y: best.y / height,
      confidence: Number(Math.min(contourConfidence, Math.max(.35, point.confidence * .85 + contourConfidence * .15)).toFixed(3)),
      source: 'contour',
    };
  });
  return { ...set, points: refinedPoints, profileDirection: direction };
}

function percentile(values: number[], fraction: number): number {
  if (!values.length) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * fraction)))] || 1;
}

export function gradientFieldFromImageData(image: ImageData): GradientField {
  const { width, height, data } = image;
  const gray = new Float32Array(width * height);
  for (let pixel = 0, index = 0; pixel < data.length; pixel += 4, index++) {
    gray[index] = .2126 * data[pixel] + .7152 * data[pixel + 1] + .0722 * data[pixel + 2];
  }
  const gx = new Float32Array(width * height);
  const gy = new Float32Array(width * height);
  const magnitude = new Float32Array(width * height);
  const samples: number[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const sx = -gray[i - width - 1] - 2 * gray[i - 1] - gray[i + width - 1]
        + gray[i - width + 1] + 2 * gray[i + 1] + gray[i + width + 1];
      const sy = -gray[i - width - 1] - 2 * gray[i - width] - gray[i - width + 1]
        + gray[i + width - 1] + 2 * gray[i + width] + gray[i + width + 1];
      gx[i] = sx;
      gy[i] = sy;
      magnitude[i] = Math.hypot(sx, sy);
      if ((x + y) % 5 === 0) samples.push(magnitude[i]);
    }
  }
  return { width, height, gx, gy, magnitude, referenceMagnitude: percentile(samples, .95) };
}

export async function refineSideLandmarksWithImage(set: LandmarkSet, dataUrl: string): Promise<LandmarkSet> {
  if (!set.profileDirection) return set;
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Side image could not be decoded for contour refinement'));
    image.src = dataUrl;
  });
  const scale = Math.min(1, 768 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(2, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return set;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const field = gradientFieldFromImageData(context.getImageData(0, 0, canvas.width, canvas.height));
  return refineSideLandmarksFromGradient(set, field, set.profileDirection);
}
