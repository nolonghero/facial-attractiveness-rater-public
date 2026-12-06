import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ViewAssessments } from './PrecisionResult';
import { createTemplateLandmarkSet } from '../services/landmarkSchema';
import { calculateMeasurements } from '../services/measurementEngine';
import { scoreMeasurements } from '../services/scoringEngine';
import type { CaptureQuality } from '../types';

function scores() {
  const mapped = (view: 'front' | 'side') => {
    const set = createTemplateLandmarkSet(view, 1000, 1000);
    return { ...set, points: set.points.map((point) => ({ ...point, source: 'manual' as const, confidence: 1 })) };
  };
  const quality = (view: 'front' | 'side'): CaptureQuality => ({ view, confidence: 1, passed: true, checks: [], yaw: null, pitch: null, roll: null, faceHeightPixels: 900 });
  return scoreMeasurements(calculateMeasurements(mapped('front'), mapped('side')), 'male', { front: quality('front'), side: quality('side') }).scores;
}

describe('separate view assessments', () => {
  it.each(['en', 'vi'] as const)('shows two distinct judgments and equal weighting in %s', (language) => {
    const html = renderToStaticMarkup(<ViewAssessments scores={scores()} language={language} imageUrls={{ front: '/front.jpg', side: '/side.jpg' }} />);
    expect(html).toContain('data-view-assessment="front"');
    expect(html).toContain('data-view-assessment="side"');
    expect(html).toContain(language === 'vi' ? '50% chính diện + 50% góc nghiêng' : '50% front + 50% side');
    expect(html).toContain(language === 'vi' ? 'Gần tham chiếu nhất' : 'Closest to reference');
    expect(html).toContain(language === 'vi' ? 'Xa tham chiếu nhất' : 'Furthest from reference');
    expect(html).toContain('src="/front.jpg"');
    expect(html).toContain('src="/side.jpg"');
  });

  it('does not present an incomplete side assessment as a numeric judgment', () => {
    const result = scores();
    result.geometryScore = null;
    result.sideScore = null;
    result.viewScores!.side = { score: null, confidence: .2, coverage: .5, qualityOverride: false, unavailableReason: 'coverage' };
    const html = renderToStaticMarkup(<ViewAssessments scores={result} language="en" imageUrls={{ front: '/front.jpg', side: '/side.jpg' }} />);
    const side = html.slice(html.indexOf('data-view-assessment="side"'));
    expect(side).toContain('Mapping incomplete');
    expect(side).not.toContain('Closest to reference');
    expect(html).toContain(result.frontScore!.toFixed(2));
  });
});
