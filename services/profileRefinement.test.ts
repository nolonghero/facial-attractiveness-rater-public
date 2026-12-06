import { describe, expect, it } from 'vitest';
import { createTemplateLandmarkSet } from './landmarkSchema';
import { refineSideLandmarksFromGradient, type GradientField } from './profileRefinement';

function verticalEdgeField(width: number, height: number, x: number, y: number): GradientField {
  const gx = new Float32Array(width * height);
  const gy = new Float32Array(width * height);
  const magnitude = new Float32Array(width * height);
  const index = y * width + x;
  gx[index] = 100;
  magnitude[index] = 100;
  return { width, height, gx, gy, magnitude, referenceMagnitude: 100 };
}

describe('profile contour refinement provenance', () => {
  it('does not promote a generic template seed because a nearby image edge is strong', () => {
    const set = createTemplateLandmarkSet('side', 100, 100);
    const columella = set.points.find((point) => point.id === 'columella')!;
    const field = verticalEdgeField(100, 100, Math.round(columella.x * 100) + 1, Math.round(columella.y * 100));

    const refined = refineSideLandmarksFromGradient(set, field, 'right');

    expect(refined.points.find((point) => point.id === 'columella')).toEqual(columella);
  });

  it('still refines a semantic detector seed against a nearby contour', () => {
    const set = createTemplateLandmarkSet('side', 100, 100);
    const detected = set.points.find((point) => point.id === 'pronasale')!;
    set.points = set.points.map((point) => point.id === detected.id
      ? { ...point, source: 'automatic' as const, confidence: .8 }
      : point);
    const field = verticalEdgeField(100, 100, Math.round(detected.x * 100) + 1, Math.round(detected.y * 100));

    const refined = refineSideLandmarksFromGradient(set, field, 'right');

    expect(refined.points.find((point) => point.id === detected.id)).toMatchObject({
      source: 'contour',
      x: .78,
      y: .49,
    });
  });
});
