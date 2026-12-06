import { describe, expect, it } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { CaptureQuality, LandmarkSet, QualityCheck } from '../types';
import handler from './rate';
import { createTemplateLandmarkSet } from '../services/landmarkSchema';
import { calculateMeasurements, TARGET_CONFIG_VERSION } from '../services/measurementEngine';
import { SCORING_VERSION } from '../services/scoringEngine';

function verified(view: 'front' | 'side'): LandmarkSet {
  const set = createTemplateLandmarkSet(view, 800, 1000);
  return {
    ...set,
    verified: true,
    points: set.points.map((point) => ({ ...point, confidence: 1, source: 'manual', locked: true })),
  };
}

function quality(view: 'front' | 'side'): CaptureQuality {
  const checks: QualityCheck[] = [
    { id: 'landmarks', passed: true, message: 'ok' },
    { id: 'face-size', passed: true, message: 'ok' },
    { id: 'pose', passed: true, message: 'ok' },
    { id: 'pitch', passed: true, message: 'ok' },
    { id: 'roll', passed: true, message: 'ok' },
    { id: 'expression', passed: true, message: 'ok' },
    { id: 'occlusion', passed: true, message: 'ok' },
    { id: 'exposure', passed: true, message: 'ok' },
    { id: 'sharpness', passed: true, message: 'ok' },
  ];
  return { view, yaw: view === 'front' ? 0 : 90, pitch: 0, roll: 0, faceHeightPixels: 700, confidence: 1, passed: true, checks };
}

async function callGeometry(
  presentationFrame: 'male' | 'female',
  adultOnlyConfirmed: boolean = true,
  options: { failedQuality?: boolean; allowQualityOverride?: boolean; mutate?: (body: Record<string, any>) => void } = {},
) {
  let statusCode = 200;
  let payload: unknown;
  const response = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(value: unknown) {
      payload = value;
      return this;
    },
  } as unknown as VercelResponse;
  const request = {
    method: 'POST',
    body: {
      version: 2,
      adultOnlyConfirmed,
      presentationFrame,
      measurements: calculateMeasurements(verified('front'), verified('side')),
      captureQuality: {
        front: options.failedQuality ? { ...quality('front'), passed: false, confidence: .46 } : quality('front'),
        side: quality('side'),
      },
      allowQualityOverride: options.allowQualityOverride,
      scoringVersion: SCORING_VERSION,
      targetConfigVersion: TARGET_CONFIG_VERSION,
    },
  } as unknown as VercelRequest;
  options.mutate?.(request.body);
  await handler(request, response);
  return { statusCode, payload: payload as { scores: { geometryScore: number | null }; measurements: unknown[] } };
}

describe('v2 rate API boundary', () => {
  it.each([
    ['duplicate measurement', (body: any) => { body.measurements[1] = body.measurements[0]; }],
    ['truncated catalogue', (body: any) => { body.measurements.pop(); }],
    ['spoofed category', (body: any) => { body.measurements[0].category = 'side_lips'; }],
    ['invalid confidence', (body: any) => { body.measurements[0].confidence = 2; }],
    ['stale formula version', (body: any) => { body.measurements[0].formulaVersion = 'photo-geometry-v2.2.1'; }],
    ['invalid capture confidence', (body: any) => { body.captureQuality.front.confidence = -1; }],
    ['nonboolean override', (body: any) => { body.allowQualityOverride = 'true'; }],
  ])('rejects %s instead of producing a misleading score', async (_name, mutate) => {
    const response = await callGeometry('male', true, { mutate });
    expect(response.statusCode).toBe(400);
  });
  it('returns adult deterministic geometry without images or a Gemini key', async () => {
    const response = await callGeometry('male');
    expect(response.statusCode).toBe(200);
    expect(response.payload.measurements).toHaveLength(80);
    expect(response.payload.scores.geometryScore).not.toBeNull();
  });

  it('requires the explicit adult-only contract without exposing age brackets', async () => {
    const response = await callGeometry('female', false);
    expect(response.statusCode).toBe(400);
  });

  it('preserves an explicit quality advisory override when the server recomputes geometry', async () => {
    const withheld = await callGeometry('male', true, { failedQuality: true });
    const advisory = await callGeometry('male', true, { failedQuality: true, allowQualityOverride: true });

    expect(withheld.payload.scores.geometryScore).toBeNull();
    expect(advisory.statusCode).toBe(200);
    expect(advisory.payload.scores.geometryScore).not.toBeNull();
    expect(advisory.payload.scores).toMatchObject({ qualityOverride: true });
  });
});
