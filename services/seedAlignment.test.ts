import { describe, expect, it } from 'vitest';
import type { LandmarkPoint, LandmarkSet, ProfileDirection, ViewKind } from '../types';
import { createTemplateLandmarkSet, definitionsFor } from './landmarkSchema';
import { alignUncertainSeeds, nudgeSeedPin, type SeedPins } from './seedAlignment';

const point = (set: LandmarkSet, id: string) => set.points.find(candidate => candidate.id === id)!;
const replacePoint = (set: LandmarkSet, id: string, changes: Partial<LandmarkPoint>): LandmarkSet => ({
  ...set,
  points: set.points.map(candidate => candidate.id === id ? { ...candidate, ...changes } : candidate),
});

const sourceCoordinate = (view: ViewKind, direction: ProfileDirection | undefined, id: string) => {
  const definition = definitionsFor(view).find(candidate => candidate.id === id)!;
  return { x: direction === 'left' ? 1 - definition.x : definition.x, y: definition.y };
};

const affine = ({ x, y }: { x: number; y: number }) => ({ x: .08 + .72 * x + .04 * y, y: .06 - .03 * x + .79 * y });
const pinsFor = (view: ViewKind, direction?: ProfileDirection): SeedPins => Object.fromEntries(
  (view === 'front' ? ['iris_left', 'iris_right', 'menton'] : ['pronasale', 'menton', 'tragion'])
    .map(id => [id, affine(sourceCoordinate(view, direction, id))]),
);

describe('uncertain seed alignment', () => {
  it('rejects incomplete, duplicate, unknown, or wrong-view schemas without mutation', () => {
    const original = createTemplateLandmarkSet('front', 1000, 1200);
    const malformed = [
      { ...original, points: original.points.filter(p => p.id !== 'iris_left') },
      { ...original, points: [...original.points, { ...original.points[0], id: 'unknown_seed' }] },
      { ...original, points: original.points.map((p, i) => i === 0 ? { ...p, id: 'iris_left' } : p) },
      { ...original, points: original.points.map((p, i) => i === 0 ? { ...p, view: 'side' as const } : p) },
    ];
    for (const initial of malformed) {
      const snapshot = structuredClone(initial);
      expect(alignUncertainSeeds(initial, 'front', pinsFor('front'))).toEqual({ ok: false, reason: 'invalid-schema' });
      expect(initial).toEqual(snapshot);
    }
  });
  it.each([
    ['front', undefined, 'glabella'],
    ['side', 'right', 'nasion'],
    ['side', 'left', 'nasion'],
  ] as const)('applies the exact three-pin affine transform for %s %s profiles', (view, direction, probeId) => {
    const initial = createTemplateLandmarkSet(view, 1000, 1200);
    const result = alignUncertainSeeds(initial, view, pinsFor(view, direction));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const expected = affine(sourceCoordinate(view, direction, probeId));
    expect(point(result.set, probeId)).toMatchObject({ source: 'template', reviewState: 'pending', pendingConfirmation: false });
    expect(point(result.set, probeId).x).toBeCloseTo(expected.x, 12);
    expect(point(result.set, probeId).y).toBeCloseTo(expected.y, 12);
    expect(result.set.profileDirection).toBe(direction);
    for (const id of view === 'front' ? ['iris_left', 'iris_right', 'menton'] : ['pronasale', 'menton', 'tragion']) {
      expect(point(result.set, id)).toMatchObject({ ...pinsFor(view, direction)[id], source: 'manual', confidence: .99, reviewState: 'adjusted', pendingConfirmation: false });
    }
  });

  it('rejects missing, degenerate, and swapped front reference pins', () => {
    const set = createTemplateLandmarkSet('front', 1000, 1000);
    expect(alignUncertainSeeds(set, 'front', { iris_left: { x: .3, y: .4 }, iris_right: { x: .7, y: .4 } })).toMatchObject({ ok: false, reason: 'missing' });
    expect(alignUncertainSeeds(set, 'front', { iris_left: { x: .3, y: .4 }, iris_right: { x: .7, y: .4 }, menton: { x: .5, y: .4 } })).toMatchObject({ ok: false, reason: 'degenerate' });
    expect(alignUncertainSeeds(set, 'front', { iris_left: { x: .7, y: .4 }, iris_right: { x: .3, y: .4 }, menton: { x: .5, y: .9 } })).toMatchObject({ ok: false, reason: 'swapped' });
  });

  it('rejects an inverted front triangle and inverted left/right profile triangles', () => {
    const front = alignUncertainSeeds(createTemplateLandmarkSet('front', 1000, 1000), 'front', {
      iris_left: { x: .3, y: .7 }, iris_right: { x: .7, y: .7 }, menton: { x: .5, y: .2 },
    });
    const right = alignUncertainSeeds(createTemplateLandmarkSet('side', 1000, 1000), 'side', {
      pronasale: { x: .8, y: .8 }, menton: { x: .6, y: .2 }, tragion: { x: .3, y: .7 },
    });
    const left = alignUncertainSeeds(createTemplateLandmarkSet('side', 1000, 1000), 'side', {
      pronasale: { x: .2, y: .8 }, menton: { x: .4, y: .2 }, tragion: { x: .7, y: .7 },
    });

    expect(front).toMatchObject({ ok: false, reason: 'inverted' });
    expect(right).toMatchObject({ ok: false, reason: 'inverted' });
    expect(left).toMatchObject({ ok: false, reason: 'inverted' });
  });

  it.each([
    ['a hidden automatic, pending control pin', { visible: false, source: 'automatic' as const, confidence: .2, reviewState: 'pending' as const }],
    ['a control pin explicitly marked unavailable', { visible: true, source: 'automatic' as const, confidence: .2, reviewState: 'unavailable' as const }],
  ])('blocks without mutation for %s', (_description, changes) => {
    const initial = replacePoint(createTemplateLandmarkSet('front', 1000, 1000), 'iris_left', changes);
    const original = structuredClone(initial);

    expect(alignUncertainSeeds(initial, 'front', pinsFor('front'))).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(initial).toEqual(original);
  });

  it('does not mutate the original set, and retains protected or confident automatic points', () => {
    let initial = createTemplateLandmarkSet('front', 1000, 1000);
    initial = replacePoint(initial, 'trichion', { x: .11, y: .12, source: 'manual', confidence: .99, reviewState: 'adjusted' });
    initial = replacePoint(initial, 'temple_left', { x: .13, y: .14, source: 'automatic', confidence: .92, reviewState: 'confirmed' });
    initial = replacePoint(initial, 'temple_right', { x: .15, y: .16, source: 'automatic', confidence: .92, locked: true });
    initial = replacePoint(initial, 'ear_outer_left', { x: .17, y: .18, source: 'manual', visible: false, reviewState: 'unavailable' });
    initial = replacePoint(initial, 'glabella', { x: .19, y: .20, source: 'automatic', confidence: .95, reviewState: 'pending' });
    const original = structuredClone(initial);

    const result = alignUncertainSeeds(initial, 'front', pinsFor('front'));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(initial).toEqual(original);
    for (const id of ['trichion', 'temple_left', 'temple_right', 'ear_outer_left', 'glabella']) expect(point(result.set, id)).toEqual(point(original, id));
  });

  it('keeps transformed suggestions pending templates without inventing confidence', () => {
    let initial = createTemplateLandmarkSet('front', 1000, 1000);
    initial = replacePoint(initial, 'nasion', { source: 'automatic', confidence: .42, reviewState: 'pending', pendingConfirmation: true });
    const result = alignUncertainSeeds(initial, 'front', pinsFor('front'));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(point(result.set, 'nasion')).toMatchObject({ source: 'template', confidence: .35, reviewState: 'pending', pendingConfirmation: false, locked: false });
  });

  it('materializes legacy reviewed non-template anchors while other templates remain pending after alignment', () => {
    let initial = createTemplateLandmarkSet('front', 1000, 1000);
    initial = replacePoint(initial, 'glabella', { source: 'automatic', confidence: .42, reviewState: undefined });
    initial = { ...initial, verified: true };
    const originalGlabella = structuredClone(point(initial, 'glabella'));
    const originalNasion = structuredClone(point(initial, 'nasion'));

    const result = alignUncertainSeeds(initial, 'front', pinsFor('front'));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(point(result.set, 'glabella')).toMatchObject({ ...originalGlabella, reviewState: 'confirmed' });
    expect(point(result.set, 'nasion')).toMatchObject({ source: 'template', reviewState: 'pending', pendingConfirmation: false });
    expect(point(result.set, 'nasion')).not.toMatchObject({ x: originalNasion.x, y: originalNasion.y });
  });

  it('nudges by exact source pixels and clamps only explicit pin movement', () => {
    expect(nudgeSeedPin({ x: .5, y: .5 }, 1, -1, 1000, 2000)).toEqual({ x: .501, y: .4995 });
    expect(nudgeSeedPin({ x: .5, y: .5 }, 1, -1, 1000, 2000, 5)).toEqual({ x: .505, y: .4975 });
    expect(nudgeSeedPin({ x: .999, y: .001 }, 1, -1, 1000, 1000, 5)).toEqual({ x: 1, y: 0 });
  });

  it('leaves off-image extrapolations unchanged instead of clamping them to the border', () => {
    const initial = createTemplateLandmarkSet('front', 1000, 1000);
    const originalEar = structuredClone(point(initial, 'ear_outer_left'));
    const result = alignUncertainSeeds(initial, 'front', {
      iris_left: { x: .01, y: .2 }, iris_right: { x: .11, y: .2 }, menton: { x: .01, y: .9 },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBeGreaterThan(0);
    expect(point(result.set, 'ear_outer_left')).toEqual(originalEar);
    expect(point(result.set, 'ear_outer_left').x).not.toBe(0);
  });

  it('marks only accepted reference pins as explicit manual edits', () => {
    const initial = createTemplateLandmarkSet('front', 1000, 1000);
    const result = alignUncertainSeeds(initial, 'front', pinsFor('front'));

    expect(point(initial, 'iris_left').source).toBe('template');
    expect(point(initial, 'iris_right').source).toBe('template');
    expect(point(initial, 'menton').source).toBe('template');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.set.points.filter(candidate => candidate.source === 'manual').map(candidate => candidate.id)).toEqual(['iris_left', 'iris_right', 'menton']);
  });
});
