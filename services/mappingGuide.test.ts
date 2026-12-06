import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AnalysisResultV2, LandmarkSet, Measurement } from '../types';
import { createTemplateLandmarkSet, definitionsFor, FRONT_LANDMARKS, LANDMARK_SCHEMA_VERSION, mergeMeshIntoSemantic, migrateLandmarkSetToCurrentSchema } from './landmarkSchema';
import {
  deriveMappingVerification,
  GUIDED_LOUPE_ASPECT_RATIO,
  GUIDED_LOUPE_COMPACT_WIDTH_PX,
  containedImageStageSize,
  guidedPointIds,
  isPointReviewed,
  mappingRegionsFor,
  magnifierBackgroundPosition,
  mappingFocusTarget,
  stabilizeUnreliableSeed,
  nudgeLandmarkBySourcePixels,
  premapGuideRegions,
  prepareLandmarksForReview,
  suggestedRemapPoints,
  updateLandmarkReview,
} from './mappingGuide';
import { measurementDefinitionsFor } from './measurementEngine';
import { guideFor } from './landmarkGuide';

function reliableSet(view: 'front' | 'side'): LandmarkSet {
  const template = createTemplateLandmarkSet(view, 1024, 1536);
  return {
    ...template,
    verified: true,
    points: template.points.map((point) => ({
      ...point,
      source: 'manual',
      confidence: .99,
      visible: true,
      locked: true,
      reviewState: 'confirmed',
    })),
  };
}

describe('guided mapping catalogue', () => {
  it.each(['front', 'side'] as const)('contains every %s semantic anchor exactly once', (view) => {
    const guided = guidedPointIds(view);
    const schema = definitionsFor(view).map((definition) => definition.id);
    expect(guided).toHaveLength(schema.length);
    expect(new Set(guided).size).toBe(guided.length);
    expect(new Set(guided)).toEqual(new Set(schema));
    expect(mappingRegionsFor(view).every((region) => region.pointIds.length > 0)).toBe(true);
  });

  it('keeps the promised 44 front and 20 side point totals', () => {
    expect(guidedPointIds('front')).toHaveLength(44);
    expect(guidedPointIds('side')).toHaveLength(20);
  });

  it.each(['front', 'side'] as const)('gives every %s point a real reference plate and valid crop target', (view) => {
    for (const id of guidedPointIds(view)) {
      const guide = guideFor(view, id);
      expect(guide.referenceAsset).toBe(`/guides/landmark-reference-${view}.png`);
      if (guide.marker) {
        expect(guide.marker.x).toBeGreaterThanOrEqual(0);
        expect(guide.marker.x).toBeLessThanOrEqual(1);
        expect(guide.marker.y).toBeGreaterThanOrEqual(0);
        expect(guide.marker.y).toBeLessThanOrEqual(1);
      } else {
        expect(['crista_philtri_left', 'crista_philtri_right']).toContain(id);
      }
      expect(guide.lookFor.en.length).toBeGreaterThan(15);
      expect(guide.avoid.vi.length).toBeGreaterThan(15);
    }
  });

  it('migrates a legacy mapping without mutating it and queues only new or guidance-changed lip points', () => {
    const legacy = reliableSet('front');
    legacy.schemaVersion = 'semantic-face-v2.1.0';
    legacy.points = legacy.points.filter(point => !point.id.startsWith('crista_philtri_'));
    legacy.points.push({ ...legacy.points.find(point => point.id === 'labiale_superius')!, id: 'cupids_bow' });
    const original = structuredClone(legacy);
    const migrated = migrateLandmarkSetToCurrentSchema(legacy);

    expect(migrated.set.schemaVersion).toBe(LANDMARK_SCHEMA_VERSION);
    expect(migrated.set.points).toHaveLength(44);
    expect(migrated.set.points.some(point => point.id === 'cupids_bow')).toBe(false);
    expect(migrated.pendingIds).toEqual(['crista_philtri_left', 'crista_philtri_right']);
    expect(migrated.set.points.find(point => point.id === 'labiale_superius')).toEqual(
      legacy.points.find(point => point.id === 'labiale_superius'),
    );
    for (const id of migrated.pendingIds) {
      expect(migrated.set.points.find(point => point.id === id)).toMatchObject({
        source: 'template', confidence: .2, reviewState: 'pending', pendingConfirmation: true,
      });
    }
    expect(legacy).toEqual(original);
  });

  it('preserves the reviewed meaning of legacy verified points that predate reviewState', () => {
    const legacy = reliableSet('front');
    legacy.schemaVersion = 'semantic-face-v2.1.0';
    legacy.points = legacy.points
      .filter(point => !point.id.startsWith('crista_philtri_'))
      .map(({ reviewState: _reviewState, ...point }) => point);
    legacy.points.push({ ...legacy.points.find(point => point.id === 'labiale_superius')!, id: 'cupids_bow' });
    const migrated = migrateLandmarkSetToCurrentSchema(legacy);
    expect(migrated.set.points.find(point => point.id === 'trichion')?.reviewState).toBe('confirmed');
    expect(migrated.set.points.find(point => point.id === 'trichion')?.pendingConfirmation).not.toBe(true);
  });

  it('preserves side coordinates but requeues the two lip contours whose guidance changed', () => {
    const legacy = reliableSet('side');
    legacy.schemaVersion = 'semantic-face-v2.1.0';
    const originalUpper = structuredClone(legacy.points.find(point => point.id === 'labiale_superius'));
    const migrated = migrateLandmarkSetToCurrentSchema(legacy);
    expect(migrated.pendingIds).toEqual(['labiale_superius', 'labiale_inferius']);
    expect(migrated.set.points.find(point => point.id === 'labiale_superius')).toMatchObject({
      ...originalUpper, locked: false, reviewState: 'pending', pendingConfirmation: true,
    });
  });

  it('rejects an unknown landmark schema instead of discarding future semantic points', () => {
    const future = reliableSet('front');
    future.schemaVersion = 'semantic-face-v99';
    expect(() => migrateLandmarkSetToCurrentSchema(future)).toThrow(/unsupported landmark schema/i);
  });

  it('anchors the generated reference portraits to their visible anatomy instead of template coordinates', () => {
    expect(guideFor('front', 'trichion').marker.y).toBeGreaterThan(.12);
    expect(guideFor('side', 'pronasale').marker.x).toBeGreaterThan(.85);
  });
});

describe('landmark review state', () => {
  it('fits portrait zoom stages by viewport height and landscape stages by viewport width', () => {
    const viewport = { width: 640, height: 480 };
    const portrait = containedImageStageSize({ imageWidth: 800, imageHeight: 1200 }, viewport, 1.3);
    expect(portrait).toEqual({ width: 416, height: 624, axis: 'height' });

    const landscape = containedImageStageSize({ imageWidth: 1200, imageHeight: 800 }, viewport, 1.3);
    expect(landscape.axis).toBe('width');
    expect(landscape.width).toBe(832);
    expect(landscape.height).toBeCloseTo(554.6666666666666, 12);
  });

  it('supports pending to confirmed, adjusted, and unavailable transitions', () => {
    const set = prepareLandmarksForReview(reliableSet('front'));
    const id = set.points[0].id;
    expect(set.points[0].reviewState).toBe('pending');

    const confirmed = updateLandmarkReview(set.points, id, 'confirmed');
    expect(confirmed[0].reviewState).toBe('confirmed');
    expect(confirmed[0].source).toBe('manual');

    const adjusted = updateLandmarkReview(set.points, id, 'adjusted', { x: .321, y: .456 });
    expect(adjusted[0]).toMatchObject({ reviewState: 'adjusted', source: 'manual', confidence: .99, visible: true, x: .321, y: .456 });

    const unavailable = updateLandmarkReview(set.points, id, 'unavailable');
    expect(unavailable[0]).toMatchObject({ reviewState: 'unavailable', visible: false, source: 'manual' });
  });

  it('records review without manufacturing higher detector confidence', () => {
    const set = prepareLandmarksForReview(reliableSet('front'));
    const id = set.points[0].id;
    const lowConfidence = set.points.map((point) => point.id === id
      ? { ...point, confidence: .2, source: 'automatic' as const }
      : point);

    const confirmed = updateLandmarkReview(lowConfidence, id, 'confirmed');

    expect(confirmed[0].reviewState).toBe('confirmed');
    expect(confirmed[0].confidence).toBe(.2);
    expect(confirmed[0].source).toBe('automatic');
  });

  it('reads legacy verified landmarks without reviewState and initializes remaps in a session copy', () => {
    const legacy = reliableSet('front');
    legacy.points = legacy.points.map(({ reviewState: _reviewState, ...point }) => point);
    expect(isPointReviewed(legacy.points[0], legacy.verified)).toBe(true);
    const remap = prepareLandmarksForReview(legacy, [legacy.points[0].id]);
    expect(remap.points[0].reviewState).toBe('pending');
    expect(remap.points[1].reviewState).toBe('confirmed');
    expect(remap.verified).toBe(false);
    expect(legacy.points[0].reviewState).toBeUndefined();
  });

  it('requires every point to resolve before marking a view verified', () => {
    const set = prepareLandmarksForReview(reliableSet('side'));
    const allButLast = set.points.slice(0, -1).reduce(
      (points, point) => updateLandmarkReview(points, point.id, 'confirmed'),
      set.points,
    );
    expect(deriveMappingVerification({ ...set, points: allButLast }).verified).toBe(false);
    const complete = updateLandmarkReview(allButLast, set.points.at(-1)!.id, 'unavailable');
    expect(deriveMappingVerification({ ...set, points: complete }).verified).toBe(true);
  });

  it('nudges in original-source pixels for portrait images and supports five-pixel moves', () => {
    const point = reliableSet('front').points[0];
    const one = nudgeLandmarkBySourcePixels(point, { imageWidth: 1024, imageHeight: 2048 }, 1, -1);
    expect(one.x - point.x).toBeCloseTo(1 / 1024, 12);
    expect(one.y - point.y).toBeCloseTo(-1 / 2048, 12);
    const five = nudgeLandmarkBySourcePixels(point, { imageWidth: 1024, imageHeight: 2048 }, -1, 1, 5);
    expect(five.x - point.x).toBeCloseTo(-5 / 1024, 12);
    expect(five.y - point.y).toBeCloseTo(5 / 2048, 12);
  });

  it('centres the same normalized source coordinate in the rendered wide 5x magnifier', () => {
    const point = { x: .18, y: .73 };
    const image = { imageWidth: 1200, imageHeight: 1800 };
    const zoom = 5;
    const position = magnifierBackgroundPosition(point, image, zoom, GUIDED_LOUPE_ASPECT_RATIO);
    const widthScale = zoom;
    const heightScale = zoom * GUIDED_LOUPE_ASPECT_RATIO * image.imageHeight / image.imageWidth;
    // CSS background-position offsets the scaled image by
    // `(container - background) * percentage`. Both axes must therefore put
    // the requested source coordinate at the exact 0.5 container centre.
    expect(point.x * widthScale + (1 - widthScale) * position.xPercent / 100).toBeCloseTo(.5, 12);
    expect(point.y * heightScale + (1 - heightScale) * position.yPercent / 100).toBeCloseTo(.5, 12);
  });

  it('keeps the compact rendered loupe at the shared geometric aspect ratio', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

    expect(css).toContain('width: min(100%, var(--guided-loupe-compact-width));');
    expect(css).toContain('aspect-ratio: var(--guided-loupe-aspect, 1);');
    // The shared aspect ratio describes the border box. Using the default
    // padding-box origin shifts the sampled source point in a bordered loupe.
    expect(css).toContain('background-origin: border-box;');
    expect(css).not.toContain('.guided-loupe { max-height: 128px;');
    expect(GUIDED_LOUPE_COMPACT_WIDTH_PX).toBeCloseTo(172.8, 12);
  });

  it('keeps landmark names, instructions and side hints on separate readable lines', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    expect(css).toContain('.guided-instruction-card h3 { display: block;');
    expect(css).toContain('.guided-instruction-card p { display: block;');
    expect(css).toContain('.guided-mapping-desk .guided-photo-side { display: block;');
  });

  it('keeps the mapping reference rail balanced at tablet widths', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

    expect(css).toContain('.guided-precision-panel .landmark-guide { grid-column: 1 / -1; }');
    expect(css).not.toContain('.landmark-guide { grid-column: 2 / -1; }');
  });

  it('keeps a fragile template seed at its own aligned anatomy rather than a region centroid', () => {
    const reliable = { ...reliableSet('front').points[0], x: .42, y: .31 };
    expect(mappingFocusTarget(reliable, [reliable])).toEqual({ x: .42, y: .31, usedFallback: false });

    // This is the public/user-front-example face frame: the semantic template
    // has been fitted to reliable mesh controls, while trichion stays template
    // sourced because MediaPipe has no reliable hairline point.
    const unreliable = { ...reliable, id: 'trichion', x: .496, y: .124, source: 'template' as const, confidence: .2 };
    const neighbours = [
      { ...reliable, id: 'a', x: .3, y: .28 },
      { ...reliable, id: 'b', x: .7, y: .32 },
    ];
    const fallback = mappingFocusTarget(unreliable, neighbours);
    expect(fallback).toEqual({ x: .496, y: .124, usedFallback: false });
    const stabilized = stabilizeUnreliableSeed(unreliable, neighbours);
    expect(stabilized.x).toBeCloseTo(.496, 12);
    expect(stabilized.y).toBeCloseTo(.124, 12);
    expect(stabilized).toMatchObject({ source: 'template', reviewState: unreliable.reviewState });
  });

  it('fits fragile template anchors into the detected face frame without inventing detector confidence', () => {
    const template = createTemplateLandmarkSet('front', 1200, 1800);
    const mesh = Array.from({ length: 478 }, () => ({ x: Number.NaN, y: Number.NaN, z: 0 }));
    const used = new Set<number>();
    for (const definition of FRONT_LANDMARKS) {
      if (definition.meshIndex === undefined || used.has(definition.meshIndex)) continue;
      used.add(definition.meshIndex);
      mesh[definition.meshIndex] = { x: .18 + .64 * definition.x, y: .08 + .72 * definition.y, z: 0 };
    }

    const fitted = mergeMeshIntoSemantic(template, mesh, .91);
    const trichion = fitted.points.find((point) => point.id === 'trichion')!;
    const neck = fitted.points.find((point) => point.id === 'neck_left')!;

    expect(trichion).toMatchObject({ source: 'template', confidence: .2, reviewState: 'pending' });
    expect(trichion.x).toBeCloseTo(.5, 5);
    expect(trichion.y).toBeCloseTo(.1304, 5);
    expect(neck).toMatchObject({ source: 'template', confidence: .2, reviewState: 'pending' });
    expect(neck.x).toBeCloseTo(.404, 5);
    expect(neck.y).toBeCloseTo(.7784, 5);
  });

  it('keeps the active region and only useful reviewed premap connections visible', () => {
    const set = prepareLandmarksForReview(reliableSet('front'));
    const points = set.points.map((point) => ['glabella', 'nasion'].includes(point.id)
      ? { ...point, reviewState: 'confirmed' as const }
      : point);

    const visible = premapGuideRegions('front', 'trichion', { ...set, points });

    expect(visible.map((region) => region.id)).toEqual(['front-frame', 'front-brows-center']);
  });
});

describe('suggested remapping', () => {
  const base = () => ({ landmarks: { front: reliableSet('front'), side: reliableSet('side') }, measurements: [] });

  it('ranks unavailable, template, and low-confidence points using reliability only', () => {
    const data = base();
    data.landmarks.front.points[0] = { ...data.landmarks.front.points[0], visible: false, reviewState: 'unavailable' };
    data.landmarks.front.points[1] = { ...data.landmarks.front.points[1], source: 'template' };
    data.landmarks.front.points[2] = { ...data.landmarks.front.points[2], confidence: .2 };
    const suggestions = suggestedRemapPoints(data);
    expect(suggestions.slice(0, 3).map((item) => item.priority)).toEqual([1, 2, 3]);
  });

  it('adds dependencies of unavailable measurements but ignores poor beauty scores', () => {
    const data = base();
    const definition = measurementDefinitionsFor('front')[0];
    const unavailable: Measurement = {
      id: definition.id, label: definition.label, category: definition.category, view: 'front',
      value: null, unit: definition.unit, confidence: .9, targetConfigVersion: 'test', unavailableReason: 'missing', score: 10,
    };
    data.measurements = [unavailable];
    const suggestions = suggestedRemapPoints(data);
    expect(new Set(suggestions.map((item) => item.pointId))).toEqual(new Set(definition.pointIds));

    const cosmeticallyPoorButReliable = { ...unavailable, value: 999, unavailableReason: undefined, score: 0, confidence: .99 };
    data.measurements = [cosmeticallyPoorButReliable];
    expect(suggestedRemapPoints(data)).toEqual([]);
  });

  it('never suggests retired IDs from a legacy result', () => {
    const data = base();
    data.landmarks.front.points.push({
      ...data.landmarks.front.points.find(point => point.id === 'labiale_superius')!,
      id: 'cupids_bow', source: 'template', confidence: .1,
    });
    expect(suggestedRemapPoints(data).some(item => item.pointId === 'cupids_bow')).toBe(false);
  });
});
