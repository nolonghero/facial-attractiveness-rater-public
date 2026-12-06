import { describe, expect, it } from 'vitest';
import { calculateViewMeasurements, measurementDefinitionsFor, calculateMeasurements } from './measurementEngine';
import { createTemplateLandmarkSet } from './landmarkSchema';
import { scoreMeasurements, combineAppearanceScore } from './scoringEngine';
import { formatMeasurement, formatReferenceRange } from './measurementDisplay';
import { deriveMappingVerification, updateLandmarkReview } from './mappingGuide';
import type { CaptureQuality, LandmarkSet } from '../types';

const fixture = (view: 'front' | 'side') => {
  const set = createTemplateLandmarkSet(view, 1000, 1000);
  return { ...set, verified: true, points: set.points.map((point) => ({ ...point, confidence: 1, source: 'manual' as const, reviewState: 'confirmed' as const })) };
};
const metric = (set: LandmarkSet, id: string) => calculateViewMeasurements(id.startsWith('front.') ? 'front' : 'side', set).find((item) => item.id === id)!;
function place(set: LandmarkSet, id: string, x: number, y: number) {
  Object.assign(set.points.find((point) => point.id === id)!, { x, y });
}
const quality = (view: 'front' | 'side'): CaptureQuality => ({ view, confidence: 1, passed: true, checks: [], yaw: null, pitch: null, roll: null, faceHeightPixels: 900 });
const qualities = { front: quality('front'), side: quality('side') };

describe('measurement integrity', () => {
  it('never decreases the new composite when any single pillar improves', () => {
    const assessment = { angularity: 4, skinAndGrooming: 5, presentationFit: 6, summary: '', evidence: [], visibleIndicators: [], strengths: [], improvements: [], verdict: '', modelVersion: 'test', promptVersion: 'test' };
    for (let value = 0; value < 10; value += .25) {
      expect(combineAppearanceScore(value + .25, assessment)).toBeGreaterThanOrEqual(combineAppearanceScore(value, assessment));
      for (const key of ['angularity', 'skinAndGrooming', 'presentationFit'] as const) {
        expect(combineAppearanceScore(7, { ...assessment, [key]: value + .25 }))
          .toBeGreaterThanOrEqual(combineAppearanceScore(7, { ...assessment, [key]: value }));
      }
    }
  });
  it('reports upward outer corners as positive 45 degree tilts on both eyes', () => {
    const set = fixture('front');
    place(set, 'endocanthion_left', .4, .4); place(set, 'exocanthion_left', .3, .3);
    place(set, 'endocanthion_right', .6, .4); place(set, 'exocanthion_right', .7, .3);
    expect(metric(set, 'front.canthal_tilt_left').value).toBe(45);
    expect(metric(set, 'front.canthal_tilt_right').value).toBe(45);
    expect(metric(set, 'front.canthal_asymmetry').value).toBe(0);
  });

  it('uses subnasale as the convexity vertex, with a hand-calculated 90 degree fixture', () => {
    const set = fixture('side');
    place(set, 'nasion', .5, .3); place(set, 'subnasale', .5, .5); place(set, 'pogonion', .7, .5);
    expect(metric(set, 'side.convexity_nasion').value).toBe(90);
  });

  it('distinguishes lips 10% of face height anterior and posterior to E-line', () => {
    const set = fixture('side');
    place(set, 'trichion', .5, .1); place(set, 'menton', .5, .9);
    place(set, 'pronasale', .7, .3); place(set, 'pogonion', .7, .8);
    place(set, 'labiale_superius', .78, .5);
    expect(metric(set, 'side.upper_lip_e_line').value).toBe(.1);
    place(set, 'labiale_superius', .62, .5);
    expect(metric(set, 'side.upper_lip_e_line').value).toBe(-.1);
  });

  it.each(['front', 'side'] as const)('keeps every %s value invariant when the photo is mirrored', (view) => {
    const set = fixture(view);
    const mirrored = { ...set, points: set.points.map((point) => ({ ...point, x: 1 - point.x })) };
    const expected = calculateViewMeasurements(view, set);
    const actual = calculateViewMeasurements(view, mirrored);
    expected.forEach((item, index) => expect(actual[index].value, item.id).toBeCloseTo(item.value!, 3));
  });

  it.each(['front', 'side'] as const)('fails safely for every missing %s landmark and honours all declared dependencies', (view) => {
    const set = fixture(view);
    for (const anchor of set.points) {
      const partial = { ...set, points: set.points.filter((point) => point.id !== anchor.id) };
      const results = calculateViewMeasurements(view, partial);
      for (const definition of measurementDefinitionsFor(view)) {
        const result = results.find((item) => item.id === definition.id)!;
        if (definition.pointIds.includes(anchor.id)) expect(result.value, `${definition.id}: ${anchor.id}`).toBeNull();
        expect(result.unavailableReason).not.toBe('Incomplete formula dependencies');
      }
    }
  });

  it('includes both alar sides in the jaw/alar angle dependency list and confidence', () => {
    const set = fixture('front');
    set.points.find((point) => point.id === 'alare_right')!.confidence = .2;
    expect(metric(set, 'front.jfa_iaa_deviation').confidence).toBe(.2);
    expect(metric(set, 'front.jfa_iaa_deviation').landmarkIds).toContain('alare_right');
  });

  it('rejects duplicate points, nonfinite coordinates and singular projective coordinates', () => {
    const set = fixture('front');
    const duplicate = { ...set, points: [...set.points, { ...set.points[0] }] };
    expect(metric(duplicate, 'front.upper_third_percent').value).toBeNull();
    place(set, 'trichion', NaN, .1);
    expect(metric(set, 'front.upper_third_percent').value).toBeNull();
    const singular = { ...fixture('front'), normalizationTransform: [1, 0, 0, 0, 1, 0, 0, 0, 0] };
    expect(calculateViewMeasurements('front', singular).every((item) => item.value === null)).toBe(true);
  });

  it('does not turn a zero-length eye axis into a zero-degree ideal value', () => {
    const set = fixture('front');
    place(set, 'exocanthion_left', .4, .4); place(set, 'endocanthion_left', .4, .4);
    expect(metric(set, 'front.canthal_tilt_left').value).toBeNull();
  });

  it.each(['crista_philtri_left', 'crista_philtri_right', 'labiale_superius'])(
    'makes Cupid peak depth unavailable when %s is hidden',
    id => {
      const set = fixture('front');
      set.points = set.points.map(point => point.id === id ? { ...point, visible: false } : point);
      expect(metric(set, 'front.cupids_bow_peak_chord_depth').value).toBeNull();
    },
  );

  it('uses the actual denominator and matching units for values and reference intervals', () => {
    const item = { ...metric(fixture('front'), 'front.nose_tip_midline'), value: .01, preferredRange: [0, .015] as [number, number] };
    expect(formatMeasurement(item, 'en')).toBe('1.00% pupil distance');
    expect(formatReferenceRange(item, 'en')).toBe('0.00% pupil distance – 1.50% pupil distance');
    expect(formatMeasurement(item, 'vi')).toContain('1,00% khoảng đồng tử');
  });

  it('cannot inflate coverage by removing unavailable measurements', () => {
    const items = calculateMeasurements(fixture('front'), fixture('side'));
    const scored = scoreMeasurements(items.slice(0, 5), 'male', qualities);
    expect(scored.measurements).toHaveLength(80);
    expect(scored.scores.coverage).toBeLessThan(.1);
    expect(scored.scores.geometryScore).toBeNull();
  });

  it('drops stale scores on unavailable values and rejects duplicate IDs from coverage', () => {
    const items = scoreMeasurements(calculateMeasurements(fixture('front'), fixture('side')), 'male', qualities).measurements;
    items[0] = { ...items[0], value: null, score: 10 };
    items.push({ ...items[1] });
    const rescored = scoreMeasurements(items, 'male', qualities);
    expect(rescored.measurements[0].score).toBeUndefined();
    expect(rescored.measurements[1].value).toBeNull();
    expect(rescored.scores.coverage).toBeLessThan(1);
  });

  it('keeps photo proxies and duplicate angles readable but outside the score', () => {
    const scored = scoreMeasurements(calculateMeasurements(fixture('front'), fixture('side')), 'male', qualities);
    const proxy = scored.measurements.find((item) => item.id === 'side.goode_projection')!;
    expect(proxy.value).not.toBeNull(); expect(proxy.score).toBeUndefined(); expect(proxy.scoringExcludedReason).toBeTruthy();
  });

  it('requires Save & next after moving a previously confirmed anchor', () => {
    const set = fixture('front');
    set.points[0] = { ...set.points[0], pendingConfirmation: true };
    expect(deriveMappingVerification(set).verified).toBe(false);
    const saved = updateLandmarkReview(set.points, set.points[0].id, 'adjusted');
    expect(deriveMappingVerification({ ...set, points: saved }).verified).toBe(true);
  });
});
