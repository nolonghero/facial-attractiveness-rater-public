import { describe, expect, it } from 'vitest';
import type { CaptureQuality } from '../types';
import { createTemplateLandmarkSet } from './landmarkSchema';
import { deriveMappingVerification, isPointReviewed, updateLandmarkReview } from './mappingGuide';
import { calculateMeasurements } from './measurementEngine';
import { scoreMeasurements } from './scoringEngine';

const quality = (view: 'front' | 'side'): CaptureQuality => ({ view, confidence: 1, passed: true, checks: [], yaw: null, pitch: null, roll: null, faceHeightPixels: 900 });
const capture = { front: quality('front'), side: quality('side') };
const clickThrough = (view: 'front' | 'side') => {
  const set = createTemplateLandmarkSet(view, 1000, 1000);
  return deriveMappingVerification({ ...set, points: set.points.reduce((points, point) => updateLandmarkReview(points, point.id, 'confirmed'), set.points) });
};

describe('click-through mapping regression', () => {
  it('keeps a complete front assessment available when only the side is unmapped', () => {
    const front = createTemplateLandmarkSet('front', 1000, 1000);
    front.points = front.points.map((point) => ({ ...point, source: 'manual', confidence: .99 }));
    const result = scoreMeasurements(calculateMeasurements(front, clickThrough('side')), 'male', capture);
    expect(result.scores.frontScore).not.toBeNull();
    expect(result.scores.sideScore).toBeNull();
    expect(result.scores.geometryScore).toBeNull();
    expect(result.scores.viewScores?.front.coverage).toBe(1);
    expect(result.scores.viewScores?.side.coverage).toBe(0);
  });

  it('weights front and side equally despite their unequal measurement counts', () => {
    const mapped = (view: 'front' | 'side') => {
      const set = createTemplateLandmarkSet(view, 1000, 1000);
      return { ...set, points: set.points.map((point) => ({ ...point, source: 'manual' as const, confidence: 1 })) };
    };
    const measurements = calculateMeasurements(mapped('front'), mapped('side'));
    expect(measurements.filter((item) => item.view === 'front').length).toBeGreaterThan(measurements.filter((item) => item.view === 'side').length);
    const result = scoreMeasurements(measurements, 'male', capture);
    expect(result.scores.geometryScore).toBeCloseTo((result.scores.frontScore! + result.scores.sideScore!) / 2, 2);
    expect(result.scores.viewScores?.front.score).toBe(result.scores.frontScore);
    expect(result.scores.viewScores?.side.score).toBe(result.scores.sideScore);
  });

  it('does not show a side judgment from an incomplete category even when other side categories exist', () => {
    const mapped = (view: 'front' | 'side') => {
      const set = createTemplateLandmarkSet(view, 1000, 1000);
      return { ...set, points: set.points.map((point) => ({ ...point, source: 'manual' as const, confidence: 1 })) };
    };
    const measurements = calculateMeasurements(mapped('front'), mapped('side'))
      .map((item) => item.category === 'side_jaw' ? { ...item, confidence: 0 } : item);
    const result = scoreMeasurements(measurements, 'male', capture);
    expect(result.scores.frontScore).not.toBeNull();
    expect(result.scores.sideScore).toBeNull();
    expect(result.scores.viewScores?.side.unavailableReason).toBe('coverage');
  });
  it('does not verify a generic template by pressing Looks right for every point', () => {
    expect(clickThrough('front').verified).toBe(false);
    expect(clickThrough('side').verified).toBe(false);
  });

  it('cannot score untouched template geometry, even with a capture override', () => {
    const measurements = calculateMeasurements(clickThrough('front'), clickThrough('side'));
    const scored = scoreMeasurements(measurements, 'male', capture, { allowQualityOverride: true });
    expect(scored.scores.geometryScore).toBeNull();
    expect(scored.scores.coverage).toBe(0);
    expect(scored.measurements.every((measurement) => measurement.score === undefined)).toBe(true);
  });

  it('does not trust old confidence-inflated template points when recalculating', () => {
    const inflated = (view: 'front' | 'side') => {
      const set = clickThrough(view);
      return { ...set, verified: true, points: set.points.map((point) => ({ ...point, confidence: .99, reviewState: 'confirmed' as const })) };
    };
    const front = inflated('front');
    expect(isPointReviewed(front.points[0], true)).toBe(false);
    expect(scoreMeasurements(calculateMeasurements(front, inflated('side')), 'male', capture).scores.geometryScore).toBeNull();
  });

  it('lets a user place a point at its suggested coordinate without demanding an arbitrary drag', () => {
    const set = createTemplateLandmarkSet('front', 1000, 1000);
    const point = set.points[0];
    const placed = updateLandmarkReview(set.points, point.id, 'adjusted', { x: point.x, y: point.y });
    expect(isPointReviewed(placed[0])).toBe(true);
    expect(placed[0].source).toBe('manual');
  });

  it('still scores correctly detected points confirmed without any coordinate changes', () => {
    const detected = (view: 'front' | 'side') => {
      const set = createTemplateLandmarkSet(view, 1000, 1000);
      const seeds = set.points.map((point) => ({ ...point, source: 'automatic' as const, confidence: .9 }));
      return deriveMappingVerification({ ...set, points: seeds.reduce((points, point) => updateLandmarkReview(points, point.id, 'confirmed'), seeds) });
    };
    const front = detected('front');
    expect(front.verified).toBe(true);
    expect(scoreMeasurements(calculateMeasurements(front, detected('side')), 'male', capture).scores.geometryScore).not.toBeNull();
  });

  it('preserves the photo-quality override after explicit placement', () => {
    const placed = (view: 'front' | 'side') => {
      const set = createTemplateLandmarkSet(view, 1000, 1000);
      return deriveMappingVerification({ ...set, points: set.points.reduce((points, point) => updateLandmarkReview(points, point.id, 'adjusted'), set.points) });
    };
    const poorCapture = { front: { ...capture.front, passed: false }, side: { ...capture.side, passed: false } };
    const measurements = calculateMeasurements(placed('front'), placed('side'));
    expect(scoreMeasurements(measurements, 'male', poorCapture).scores.geometryScore).toBeNull();
    expect(scoreMeasurements(measurements, 'male', poorCapture, { allowQualityOverride: true }).scores.geometryScore).not.toBeNull();
  });
});
