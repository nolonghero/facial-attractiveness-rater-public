import { describe, expect, it } from 'vitest';
import type { DeidentifiedBenchmarkRecord } from './benchmark';
import { intraclassCorrelation, stratifyBenchmark, summarizeBenchmark } from './benchmark';
import { createTemplateLandmarkSet } from './landmarkSchema';

function record(sampleId: string, offset = 0): DeidentifiedBenchmarkRecord {
  const front = createTemplateLandmarkSet('front', 1024, 1024);
  const side = createTemplateLandmarkSet('side', 1024, 1024);
  const shifted = (set: typeof front) => ({
    ...set,
    points: set.points.map((point) => ({ ...point, x: point.x + offset, confidence: 1 })),
  });
  return {
    sampleId,
    metadata: {
      ageBand: '18-39',
      presentationFrame: 'male',
      skinToneBand: 'study-band-a',
      deviceClass: 'phone',
      lightingBand: 'even',
      orientationBand: 'controlled',
    },
    reference: { front, side },
    automatic: { front: shifted(front), side: shifted(side) },
    repeatedManual: [{ front: shifted(front), side: shifted(side) }],
    correctionTimeMs: 1200,
    adultAppearanceRatings: [5, 5.1, 4.9],
  };
}

describe('de-identified benchmark helpers', () => {
  it('reports zero error for identical anchors and creates demographic slices', () => {
    const records = [record('opaque-1'), record('opaque-2')];
    const summary = summarizeBenchmark(records);
    expect(summary.samples).toBe(2);
    expect(summary.medianLandmarkErrorPx).toBe(0);
    expect(summary.medianRepeatPlacementPx).toBe(0);
    expect(summary.medianCoverage).toBe(1);
    expect(stratifyBenchmark(records, 'deviceClass').phone.samples).toBe(2);
  });

  it('computes a high agreement coefficient for consistent raters', () => {
    const icc = intraclassCorrelation([[2, 2.1, 1.9], [5, 5.1, 4.9], [8, 8.1, 7.9]]);
    expect(icc).not.toBeNull();
    expect(icc!).toBeGreaterThan(.95);
  });
});
