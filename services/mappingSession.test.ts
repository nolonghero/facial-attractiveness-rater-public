import { describe, expect, it, vi } from 'vitest';
import type { CaptureQuality, ViewKind } from '../types';
import { createTemplateLandmarkSet } from './landmarkSchema';
import { prepareMappingView } from './mappingSession';

const photo = { dataUrl: 'local-photo', sourceWidth: 1200, sourceHeight: 1600, normalizationTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
const qualityFor = (view: ViewKind): CaptureQuality => ({ view, yaw: 0, pitch: 0, roll: 0, faceHeightPixels: 600, confidence: .9, passed: true, checks: [] });

describe('independent photo mapping sessions', () => {
  it.each(['front', 'side'] as const)('retains corrected %s points and quality without detection', async view => {
    const original = createTemplateLandmarkSet(view, 1200, 1600);
    original.verified = true;
    original.points = original.points.map(point => ({ ...point, x: .413, source: 'manual', reviewState: 'adjusted', pendingConfirmation: false }));
    original.normalizationTransform = [...photo.normalizationTransform];
    const snapshot = structuredClone(original);
    const quality = qualityFor(view);
    const detector = vi.fn();
    const result = await prepareMappingView(view, photo, original, quality, detector);
    expect(detector).not.toHaveBeenCalled();
    expect(result.landmarks).toEqual(snapshot);
    expect(result.quality).toBe(quality);
    expect(original).toEqual(snapshot);
  });

  it.each(['front', 'side'] as const)('detects replaced %s photo and replaces its stale quality', async view => {
    const detected = createTemplateLandmarkSet(view, 400, 600);
    const freshQuality = { ...qualityFor(view), passed: false };
    const detector = vi.fn().mockResolvedValue({ landmarks: detected, quality: freshQuality, warning: 'fresh warning' });
    const result = await prepareMappingView(view, photo, null, qualityFor(view), detector);
    expect(detector).toHaveBeenCalledExactlyOnceWith(view, photo.dataUrl);
    expect(result.landmarks.imageWidth).toBe(1200);
    expect(result.landmarks.imageHeight).toBe(1600);
    expect(result.landmarks.normalizationTransform).toEqual(photo.normalizationTransform);
    expect(result.landmarks.verified).toBe(false);
    expect(result.landmarks.points.every(point => point.reviewState === 'pending')).toBe(true);
    expect(result.quality).toBe(freshQuality);
    expect(result.warning).toBe('fresh warning');
  });

  it('does not reuse anchors without their capture quality', async () => {
    const landmarks = createTemplateLandmarkSet('front', 1200, 1600);
    const detector = vi.fn().mockResolvedValue({ landmarks, quality: qualityFor('front') });
    await prepareMappingView('front', photo, landmarks, undefined, detector);
    expect(detector).toHaveBeenCalledOnce();
  });
});
