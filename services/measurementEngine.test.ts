import { describe, expect, it } from 'vitest';
import type { CaptureQuality, LandmarkSet, QualityCheck } from '../types';
import { createTemplateLandmarkSet, definitionsFor, detectProfileDirection, FRONT_LANDMARKS, landmarkPlacementInstruction, mergeMeshIntoSemantic, SIDE_LANDMARKS } from './landmarkSchema';
import { calculateMeasurements, calculateViewMeasurements, MEASUREMENT_FORMULA_VERSION, measurementCount, measurementDefinitionsFor } from './measurementEngine';
import { applySideStabilityConfidence, refineSideLandmarksFromGradient } from './profileRefinement';
import { combineAppearanceScore, continuousMetricScore, scoreMeasurements } from './scoringEngine';
import { hasVietnameseMeasurementLabel } from './measurementLabels';

function verified(view: 'front' | 'side', width = 800, height = 1000): LandmarkSet {
  const set = createTemplateLandmarkSet(view, width, height);
  return {
    ...set,
    verified: true,
    points: set.points.map((point) => ({ ...point, confidence: 1, source: 'manual', locked: true })),
  };
}

function quality(view: 'front' | 'side'): CaptureQuality {
  const checks: QualityCheck[] = [
    { id: 'face-size', passed: true, message: 'ok' },
    { id: 'pose', passed: true, message: 'ok' },
    { id: 'roll', passed: true, message: 'ok' },
    { id: 'expression', passed: true, message: 'ok' },
    { id: 'exposure', passed: true, message: 'ok' },
    { id: 'sharpness', passed: true, message: 'ok' },
    { id: 'landmarks', passed: true, message: 'ok' },
  ];
  return { view, yaw: view === 'front' ? 0 : 90, pitch: 0, roll: 0, faceHeightPixels: 800, confidence: 1, passed: true, checks };
}

describe('deterministic measurement engine', () => {
  it('calculates the complete 47-front / 33-side catalogue', () => {
    expect(measurementCount).toEqual({ front: 47, side: 33 });
    const measurements = calculateMeasurements(verified('front'), verified('side'));
    expect(measurements).toHaveLength(80);
    expect(measurements.every((measurement) => measurement.value !== null)).toBe(true);
    expect(measurements.every((measurement) => hasVietnameseMeasurementLabel(measurement.id))).toBe(true);
    expect(measurements.every((measurement) => measurement.formulaVersion === MEASUREMENT_FORMULA_VERSION)).toBe(true);
    expect(() => structuredClone(measurements)).not.toThrow();
  });

  it('exposes a ratio-first calibration definition for every measurement', () => {
    const front = verified('front');
    const side = verified('side');
    const frontDefinitions = measurementDefinitionsFor('front');
    const sideDefinitions = measurementDefinitionsFor('side');
    expect(frontDefinitions).toHaveLength(47);
    expect(sideDefinitions).toHaveLength(33);
    expect(calculateViewMeasurements('front', front)).toHaveLength(47);
    expect(calculateViewMeasurements('side', side)).toHaveLength(33);
    const frontIds = new Set(front.points.map((point) => point.id));
    const sideIds = new Set(side.points.map((point) => point.id));
    expect(frontDefinitions.every((definition) => definition.pointIds.length >= 2 && definition.pointIds.every((id) => frontIds.has(id)))).toBe(true);
    expect(sideDefinitions.every((definition) => definition.pointIds.length >= 2 && definition.pointIds.every((id) => sideIds.has(id)))).toBe(true);
  });

  it('provides placement guidance for every front and side calibration anchor', () => {
    for (const view of ['front', 'side'] as const) {
      for (const definition of definitionsFor(view)) {
        expect(landmarkPlacementInstruction(view, definition.id, 'en').length).toBeGreaterThan(30);
        expect(landmarkPlacementInstruction(view, definition.id, 'vi').length).toBeGreaterThan(30);
      }
    }
  });

  it('refuses to recalculate a legacy landmark schema under current formulas', () => {
    const front = verified('front');
    front.schemaVersion = 'semantic-face-v2.1.0';
    expect(() => calculateMeasurements(front, verified('side'))).toThrow(/older landmark schema|schema mismatch/i);
  });

  it('keeps fragile template-only anchors explicit and aligned to the detected face frame', () => {
    const template = createTemplateLandmarkSet('front', 1000, 1000);
    const mesh = Array.from({ length: 478 }, () => ({ x: Number.NaN, y: Number.NaN, z: 0 }));
    const used = new Set<number>();
    for (const definition of FRONT_LANDMARKS) {
      if (definition.meshIndex === undefined || used.has(definition.meshIndex)) continue;
      used.add(definition.meshIndex);
      mesh[definition.meshIndex] = { x: .2 + .5 * definition.x, y: .1 + .6 * definition.y, z: 0 };
    }
    const fitted = mergeMeshIntoSemantic(template, mesh, .95);
    const hairline = fitted.points.find((point) => point.id === 'trichion')!;
    const neck = fitted.points.find((point) => point.id === 'neck_left')!;
    expect(hairline).toMatchObject({ source: 'template', confidence: .2, reviewState: 'pending' });
    expect(hairline.x).toBeCloseTo(.45, 5);
    expect(hairline.y).toBeCloseTo(.142, 5);
    expect(neck).toMatchObject({ source: 'template', confidence: .2, reviewState: 'pending' });
    expect(neck.x).toBeCloseTo(.375, 5);
    expect(neck.y).toBeCloseTo(.682, 5);
  });

  it('detects left- and right-facing profiles from the nose position', () => {
    const mesh = Array.from({ length: 478 }, () => ({ x: .5, y: .5, z: 0 }));
    mesh[1] = { x: .8, y: .48, z: 0 };
    expect(detectProfileDirection(mesh)).toBe('right');
    mesh[1] = { x: .2, y: .48, z: 0 };
    expect(detectProfileDirection(mesh)).toBe('left');
  });

  it('does not reuse the subnasale mesh point as the columella', () => {
    expect(SIDE_LANDMARKS.find((point) => point.id === 'subnasale')?.meshIndex).toBe(2);
    expect(SIDE_LANDMARKS.find((point) => point.id === 'columella')?.meshIndex).toBeUndefined();
  });

  it('keeps unsupported cephalometric anchors low-confidence until manual correction', () => {
    const primary = createTemplateLandmarkSet('side', 1000, 1000);
    const repeated = structuredClone(primary);
    const stable = applySideStabilityConfidence(primary, repeated);
    for (const id of ['trichion', 'orbitale', 'porion', 'tragion', 'gonion', 'cervical']) {
      const point = stable.points.find((item) => item.id === id)!;
      expect(point.source).toBe('template');
      expect(point.confidence).toBeLessThanOrEqual(.28);
    }
  });

  it('reduces per-anchor confidence when the mirrored repeat disagrees', () => {
    const primary = createTemplateLandmarkSet('side', 1000, 1000);
    primary.points = primary.points.map((point) => ({ ...point, source: 'automatic', confidence: .9 }));
    const repeated = structuredClone(primary);
    repeated.points = repeated.points.map((point) => point.id === 'pronasale' ? { ...point, x: point.x - .06 } : point);
    const stable = applySideStabilityConfidence(primary, repeated);
    const nose = stable.points.find((point) => point.id === 'pronasale')!;
    const upperLip = stable.points.find((point) => point.id === 'labiale_superius')!;
    expect(nose.confidence).toBeLessThan(upperLip.confidence);
  });

  it('refines supported profile anchors to a nearby image contour', () => {
    const side = createTemplateLandmarkSet('side', 100, 100);
    side.points = side.points.map((point) => ({ ...point, source: 'automatic', confidence: .8 }));
    const gx = new Float32Array(100 * 100);
    const gy = new Float32Array(100 * 100);
    const magnitude = new Float32Array(100 * 100);
    for (let y = 47; y <= 51; y++) {
      gx[y * 100 + 75] = 100;
      magnitude[y * 100 + 75] = 100;
    }
    const refined = refineSideLandmarksFromGradient(side, {
      width: 100,
      height: 100,
      gx,
      gy,
      magnitude,
      referenceMagnitude: 100,
    }, 'right');
    const nose = refined.points.find((point) => point.id === 'pronasale')!;
    expect(nose.source).toBe('contour');
    expect(nose.x).toBeCloseTo(.75, 2);
  });

  it('is invariant under image scaling and landmark translation', () => {
    const front = verified('front');
    front.points = front.points.map(point => point.id === 'crista_philtri_left'
      ? { ...point, x: .43, y: .64 }
      : point.id === 'crista_philtri_right'
        ? { ...point, x: .58, y: .645 }
        : point.id === 'labiale_superius' ? { ...point, x: .5, y: .68 } : point);
    const side = verified('side');
    const baseline = calculateMeasurements(front, side).map((measurement) => measurement.value);
    const translated = (set: LandmarkSet): LandmarkSet => ({
      ...set,
      imageWidth: set.imageWidth * 2,
      imageHeight: set.imageHeight * 2,
      points: set.points.map((point) => ({ ...point, x: point.x + .03, y: point.y + .02 })),
    });
    const moved = calculateMeasurements(translated(front), translated(side)).map((measurement) => measurement.value);
    baseline.forEach((value, index) => expect(moved[index]).toBeCloseTo(value!, 3));
  });

  it('is invariant when source pixels are rotated and the inverse normalization transform is retained', () => {
    const rotateSource = (set: LandmarkSet, degrees: number): LandmarkSet => {
      const radians = degrees * Math.PI / 180;
      const cosine = Math.cos(radians);
      const sine = Math.sin(radians);
      const centerX = set.imageWidth / 2;
      const centerY = set.imageHeight / 2;
      return {
        ...set,
        points: set.points.map((point) => {
          const x = point.x * set.imageWidth - centerX;
          const y = point.y * set.imageHeight - centerY;
          return {
            ...point,
            x: (cosine * x - sine * y + centerX) / set.imageWidth,
            y: (sine * x + cosine * y + centerY) / set.imageHeight,
          };
        }),
        normalizationTransform: [
          cosine,
          sine,
          centerX - cosine * centerX - sine * centerY,
          -sine,
          cosine,
          centerY + sine * centerX - cosine * centerY,
          0,
          0,
          1,
        ],
      };
    };
    const front = verified('front');
    front.points = front.points.map(point => point.id === 'crista_philtri_left'
      ? { ...point, x: .43, y: .64 }
      : point.id === 'crista_philtri_right'
        ? { ...point, x: .58, y: .645 }
        : point.id === 'labiale_superius' ? { ...point, x: .5, y: .68 } : point);
    const side = verified('side');
    const baseline = calculateMeasurements(front, side);
    const rotated = calculateMeasurements(rotateSource(front, 17), rotateSource(side, -11));
    expect(rotated).toHaveLength(baseline.length);
    baseline.forEach((measurement, index) => expect(rotated[index].value).toBeCloseTo(measurement.value!, 3));
  });

  it('returns an unavailable measurement for zero-length reference geometry', () => {
    const front = verified('front');
    const trichion = front.points.find((point) => point.id === 'trichion')!;
    front.points = front.points.map((point) => point.id === 'menton'
      ? { ...point, x: trichion.x, y: trichion.y }
      : point);
    const measurements = calculateMeasurements(front, verified('side'));
    const upperThird = measurements.find((measurement) => measurement.id === 'front.upper_third_percent');
    expect(upperThird?.value).toBeNull();
    expect(upperThird?.unavailableReason).toBe('Degenerate landmark geometry');
  });

  it('measures perpendicular trough-to-peak-chord depth normalized by mouth width', () => {
    const front = verified('front', 1000, 1000);
    const place = (id: string, x: number, y: number) => Object.assign(front.points.find(point => point.id === id)!, { x, y });
    place('crista_philtri_left', .4, .4);
    place('crista_philtri_right', .6, .4);
    place('labiale_superius', .5, .45);
    place('cheilion_left', .25, .45);
    place('cheilion_right', .75, .45);
    const metric = calculateViewMeasurements('front', front).find(item => item.id === 'front.cupids_bow_peak_chord_depth');
    expect(metric?.value).toBe(.1);
    expect(metric?.landmarkIds).toEqual([
      'crista_philtri_left', 'crista_philtri_right', 'labiale_superius', 'cheilion_left', 'cheilion_right',
    ]);
  });

  it('makes Cupid peak depth unavailable for a zero peak chord or mouth width', () => {
    for (const ids of [
      ['crista_philtri_left', 'crista_philtri_right'],
      ['cheilion_left', 'cheilion_right'],
    ]) {
      const front = verified('front', 1000, 1000);
      const first = front.points.find(point => point.id === ids[0])!;
      front.points = front.points.map(point => point.id === ids[1] ? { ...point, x: first.x, y: first.y } : point);
      const metric = calculateViewMeasurements('front', front).find(item => item.id === 'front.cupids_bow_peak_chord_depth');
      expect(metric?.value).toBeNull();
      expect(metric?.unavailableReason).toBe('Degenerate landmark geometry');
    }
  });

  it('marks conditional ear measurements unavailable without penalizing other metrics', () => {
    const front = verified('front');
    front.points = front.points.map((point) => point.id.startsWith('ear_') ? { ...point, visible: false } : point);
    const measurements = calculateMeasurements(front, verified('side'));
    const earMetrics = measurements.filter((measurement) => measurement.id.startsWith('front.ear_'));
    expect(earMetrics.every((measurement) => measurement.value === null && measurement.confidence === 0)).toBe(true);
    expect(measurements.find((measurement) => measurement.id === 'front.total_fwh')?.value).not.toBeNull();
  });
});

describe('continuous scoring', () => {
  it('keeps the product-defined Cupid peak descriptor unscored without reusing the legacy target', () => {
    const scored = scoreMeasurements(calculateMeasurements(verified('front'), verified('side')), 'male', {
      front: quality('front'), side: quality('side'),
    });
    const replacement = scored.measurements.find(item => item.id === 'front.cupids_bow_peak_chord_depth');
    expect(replacement?.value).not.toBeNull();
    expect(replacement?.score).toBeUndefined();
    expect(replacement?.preferredRange).toBeUndefined();
    expect(replacement?.scoringExcludedReason).toMatch(/descriptive|validation/i);
    expect(scored.measurements.some(item => item.id === 'front.cupids_bow_depth')).toBe(false);
    expect(hasVietnameseMeasurementLabel('front.cupids_bow_depth')).toBe(true);
  });
  it('reserves ten for the target center, scores preferred edges at eight, and decays outside', () => {
    expect(continuousMetricScore(5, [4, 6], 1)).toBe(10);
    expect(continuousMetricScore(4, [4, 6], 1)).toBe(8);
    expect(continuousMetricScore(6, [4, 6], 1)).toBe(8);
    expect(continuousMetricScore(7, [4, 6], 1)).toBeCloseTo(4.8522, 3);
    expect(continuousMetricScore(8, [4, 6], 1)).toBeLessThan(continuousMetricScore(7, [4, 6], 1));
  });

  const appearanceAssessment = (overrides: Partial<{
    angularity: number;
    presentationFit: number;
    skinAndGrooming: number;
  }> = {}) => ({
    angularity: 7,
    presentationFit: 6,
    skinAndGrooming: 9,
    ...overrides,
    summary: 'summary',
    evidence: [],
    visibleIndicators: [],
    strengths: [],
    improvements: [],
    verdict: 'verdict',
    modelVersion: 'test-model',
    promptVersion: 'test-prompt',
  });

  it('uses the Community PSL v1 weights and balance penalty for the structured-guide example', () => {
    const score = combineAppearanceScore(6.499, appearanceAssessment({
      skinAndGrooming: 6.916,
      angularity: 3.973,
      presentationFit: 7.92,
    }), 'community-psl-v1');

    expect(score).toBeCloseTo(4.36, 2);
  });

  it('does not apply a balance penalty when all Community PSL pillars are equal', () => {
    expect(combineAppearanceScore(7, appearanceAssessment({
      skinAndGrooming: 7,
      angularity: 7,
      presentationFit: 7,
    }))).toBe(7);
  });

  it('materially reduces an imbalanced high-harmony composite', () => {
    const score = combineAppearanceScore(10, appearanceAssessment({
      skinAndGrooming: 4,
      angularity: 4,
      presentationFit: 4,
    }));

    expect(score).toBe(4.96);
    expect(score).toBeLessThan(5.92);
  });

  it('clamps Community PSL composites to the 0–10 scale', () => {
    expect(combineAppearanceScore(20, appearanceAssessment({
      skinAndGrooming: 20,
      angularity: 20,
      presentationFit: 20,
    }))).toBe(10);
    expect(combineAppearanceScore(-20, appearanceAssessment({
      skinAndGrooming: -20,
      angularity: -20,
      presentationFit: -20,
    }))).toBe(0);
  });

  it('keeps Harmony deterministic while the other Community PSL pillars remain AI assessed', () => {
    const score = combineAppearanceScore(8, appearanceAssessment({
      angularity: 7,
      presentationFit: 6,
      skinAndGrooming: 9,
    }));
    expect(score).toBe(6.82);
  });

  it('uses the selected male or female adult reference without an age bracket', () => {
    const measurements = calculateMeasurements(verified('front'), verified('side'));
    const male = scoreMeasurements(measurements, 'male', { front: quality('front'), side: quality('side') });
    const female = scoreMeasurements(measurements, 'female', { front: quality('front'), side: quality('side') });
    expect(male.scores.geometryScore).not.toBeNull();
    expect(female.scores.geometryScore).not.toBeNull();
    expect(male.measurements.every((measurement) => measurement.value === null || measurement.score !== undefined || measurement.scoringExcludedReason)).toBe(true);
    expect(male.measurements.find((measurement) => measurement.id === 'side.gonial_angle')?.preferredRange)
      .not.toEqual(female.measurements.find((measurement) => measurement.id === 'side.gonial_angle')?.preferredRange);
  });

  it('produces a reproducible adult score and confidence band from verified anchors', () => {
    const measurements = calculateMeasurements(verified('front'), verified('side'));
    const first = scoreMeasurements(measurements, 'male', { front: quality('front'), side: quality('side') });
    const second = scoreMeasurements(measurements, 'male', { front: quality('front'), side: quality('side') });
    expect(first).toEqual(second);
    expect(first.scores.geometryScore).not.toBeNull();
    expect(first.scores.coverage).toBe(1);
    expect(first.scores.confidenceBand).not.toBeNull();
  });

  it('withholds geometry when landmark confidence falls below the coverage threshold', () => {
    const front = verified('front');
    const side = verified('side');
    front.points = front.points.map((point) => ({ ...point, confidence: .2 }));
    const scored = scoreMeasurements(calculateMeasurements(front, side), 'male', {
      front: quality('front'),
      side: quality('side'),
    });
    expect(scored.scores.geometryScore).toBeNull();
    expect(scored.scores.coverage).toBeLessThan(.85);
  });

  it('can calculate a clearly marked low-quality score only after explicit override', () => {
    const measurements = calculateMeasurements(verified('front'), verified('side'));
    const failedQuality = {
      front: { ...quality('front'), passed: false, confidence: .42 },
      side: quality('side'),
    };
    const withheld = scoreMeasurements(measurements, 'male', failedQuality);
    const overridden = scoreMeasurements(measurements, 'male', failedQuality, { allowQualityOverride: true });

    expect(withheld.scores.geometryScore).toBeNull();
    expect(overridden.scores.geometryScore).not.toBeNull();
    expect(overridden.scores.qualityOverride).toBe(true);
    expect(overridden.scores.confidence).toBeLessThan(withheld.scores.confidence + .01);
  });

  it('rejects confidence-inflated template confirmations even with poor-photo override', () => {
    const confirmAll = (view: 'front' | 'side'): LandmarkSet => {
      const template = createTemplateLandmarkSet(view, 800, 1000);
      return {
        ...template,
        verified: true,
        points: template.points.map((point) => ({
          ...point,
          reviewState: 'confirmed' as const,
          confidence: Math.max(point.confidence, .85),
        })),
      };
    };
    const failedQuality = {
      front: { ...quality('front'), passed: false, confidence: .42 },
      side: { ...quality('side'), passed: false, confidence: .22 },
    };

    const scored = scoreMeasurements(
      calculateMeasurements(confirmAll('front'), confirmAll('side')),
      'male',
      failedQuality,
      { allowQualityOverride: true },
    );

    expect(scored.scores.coverage).toBe(0);
    expect(scored.scores.geometryScore).toBeNull();
    expect(scored.scores.qualityOverride).toBe(true);
  });
});
