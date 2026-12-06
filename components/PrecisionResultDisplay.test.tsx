import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AnalysisResultV2, CaptureQuality } from '../types';
import { createTemplateLandmarkSet } from '../services/landmarkSchema';
import { calculateMeasurements } from '../services/measurementEngine';
import { communityPslBreakdown, scoreMeasurements } from '../services/scoringEngine';
import { PrecisionResult } from './PrecisionResult';

function appearanceResult(): AnalysisResultV2 {
  const landmarks = {
    front: createTemplateLandmarkSet('front', 1024, 1024),
    side: createTemplateLandmarkSet('side', 1024, 1024),
  };
  const quality = (view: 'front' | 'side'): CaptureQuality => ({
    view,
    passed: true,
    confidence: .9,
    checks: [],
    faceHeightPixels: 500,
    yaw: null,
    pitch: null,
    roll: null,
  });
  const captureQuality = { front: quality('front'), side: quality('side') };
  const measured = scoreMeasurements(calculateMeasurements(landmarks.front, landmarks.side), 'male', captureQuality);
  return {
    version: 2,
    adultOnlyConfirmed: true,
    presentationFrame: 'male',
    landmarks,
    captureQuality,
    ...measured,
    scores: {
      ...measured.scores,
      geometryScore: 6.1234,
      appearanceScore: 5.67,
      appearanceScoringVersion: 'community-psl-v2',
    },
    appearance: {
      angularity: 7.2468,
      presentationFit: 5.4321,
      skinAndGrooming: 8.1357,
      summary: 'Tóm tắt.',
      evidence: [],
      visibleIndicators: [],
      strengths: [],
      improvements: ['Một ưu tiên.'],
      verdict: '',
      modelVersion: 'test',
      promptVersion: 'test',
    },
    createdAt: 1,
  };
}

describe('precision report display details', () => {
  it('localizes the Vietnamese Angularity source and labels two-decimal breakdown values as rounded', () => {
    const result = appearanceResult();
    const breakdown = communityPslBreakdown(result.scores.geometryScore!, result.appearance!, 'community-psl-v2');
    const html = renderToStaticMarkup(<PrecisionResult
      result={result}
      language="vi"
      imageUrls={{ front: '/front.jpg', side: '/side.jpg' }}
    />);

    expect(html).toContain('AI Độ góc cạnh · 22%');
    expect(html).not.toContain('AI Angularity · 22%');
    expect(html).toContain(`Nền có trọng số: ${breakdown.weightedBase.toFixed(2)}`);
    expect(html).toContain(`Phạt mất cân bằng: −${breakdown.balancePenalty.toFixed(2)}`);
    expect(html).not.toContain(breakdown.weightedBase.toFixed(4));
    expect(html).not.toContain(breakdown.balancePenalty.toFixed(4));
    expect(html).toContain('(đã làm tròn đến 2 chữ số)');
  });

  it('keeps conditional report targets and one initial current-location marker', () => {
    const html = renderToStaticMarkup(<PrecisionResult
      result={appearanceResult()}
      language="en"
      imageUrls={{ front: '/front.jpg', side: '/side.jpg' }}
    />);
    const destinations = [...html.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
    expect(destinations).toHaveLength(5);
    expect(html).toContain('>Overview</a>');
    expect(html).toContain('>Front</a>');
    expect(html).toContain('>Side</a>');
    expect(html).toContain('>Insights</a>');
    expect(html).toContain('>Measurements</a>');
    expect(html.match(/aria-current="location"/g)).toHaveLength(1);
    destinations.forEach(id => expect(html).toContain(`id="${id}"`));
  });
});
