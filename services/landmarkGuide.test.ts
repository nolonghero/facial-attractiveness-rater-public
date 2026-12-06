import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { guideTextFor } from '../components/LandmarkGuide';
import { LandmarkGuide } from '../components/LandmarkGuide';
import { guidedPointIds } from './mappingGuide';
import { GUIDE_CATALOGUE, guideFor, guideIdsFor, referenceCropFor, referenceOverviewFor } from './landmarkGuide';
import { landmarkLabel } from './landmarkSchema';
import referenceAnchors from './referenceAnchors.json';
import { readFileSync } from 'node:fs';

describe('landmark visual guide catalogue', () => {
  it.each([true, false])('does not leave a dangling reference-control target when collapsed=%s', collapsed => {
    const html = renderToStaticMarkup(React.createElement(LandmarkGuide, {
      view: 'side', landmarkId: 'gonion', language: 'en', collapsed, onToggle: () => undefined,
    }));
    const controlled = [...html.matchAll(/aria-controls="([^"]+)"/g)].map(match => match[1]);
    const expectedId = 'landmark-guide-side-gonion';
    expect(controlled).toEqual(collapsed ? [] : [expectedId, `${expectedId}-reference`]);
    if (collapsed) expect(html).not.toContain(`id="${expectedId}"`);
    else expect(html).toContain(`id="${expectedId}"`);
    expect(html).toContain(`aria-expanded="${!collapsed}"`);
  });
  it.each(['front', 'side'] as const)('fits the whole %s reference and retains each exact anatomical marker', view => {
    for (const id of guidedPointIds(view)) {
      const definition = guideFor(view, id);
      if (!definition.marker) continue;
      const fit = referenceOverviewFor(definition);
      expect(fit.imageWidthPercent).toBeLessThanOrEqual(100);
      expect(fit.imageHeightPercent).toBeLessThanOrEqual(100);
      expect(fit.imageLeftPercent).toBeGreaterThanOrEqual(0);
      expect(fit.imageTopPercent).toBeGreaterThanOrEqual(0);
      expect((fit.markerXPercent - fit.imageLeftPercent) / fit.imageWidthPercent).toBeCloseTo(definition.marker.x, 12);
      expect((fit.markerYPercent - fit.imageTopPercent) / fit.imageHeightPercent).toBeCloseTo(definition.marker.y, 12);
      expect(fit.imageWidthPercent / (fit.imageHeightPercent / 1.55)).toBeCloseTo(referenceAnchors.width / referenceAnchors.height, 12);
      expect(1 - fit.markerXPercent / 100).toBeGreaterThanOrEqual(0);
    }
  });
  it.each(['en', 'vi'] as const)('keeps reference context in place and visibly names walkthrough points in %s', language => {
    const html = renderToStaticMarkup(React.createElement(LandmarkGuide, {
      view: 'front', landmarkId: 'exocanthion_left', language, collapsed: false,
      compact: true, showPointName: true, onToggle: () => undefined,
    }));
    expect(html).toContain(`<strong>${landmarkLabel('front', 'exocanthion_left', language)}</strong>`);
    expect(html).toContain('aria-controls="landmark-guide-front-exocanthion_left-reference"');
    expect(html).toContain('id="landmark-guide-front-exocanthion_left-reference"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain(language === 'vi' ? 'Xem vị trí trên toàn mặt' : 'Locate on full face');
    expect(html).not.toContain('target="_blank"');
  });
  it.each(['front', 'side'] as const)('uses reviewed source pixels and matching portrait dimensions for %s', (view) => {
    const png = readFileSync(new URL(`../public/guides/landmark-reference-${view}.png`, import.meta.url));
    expect(png.readUInt32BE(16)).toBe(referenceAnchors.width);
    expect(png.readUInt32BE(20)).toBe(referenceAnchors.height);
    expect(Object.keys(referenceAnchors[view]).sort()).toEqual([...guidedPointIds(view)].sort());
    for (const [id, pixels] of Object.entries(referenceAnchors[view])) {
      const guide = guideFor(view, id);
      if (pixels === null) {
        expect(guide.marker).toBeNull();
        continue;
      }
      expect(guide.marker.x).toBe(pixels[0] / referenceAnchors.width);
      expect(guide.marker.y).toBe(pixels[1] / referenceAnchors.height);
      const crop = referenceCropFor(guide);
      // The same reviewed source point lands on the reticle at any CSS size.
      for (const width of [150, 240, 280, 360]) {
        const height = width / 1.55;
        const x = width * (crop.imageLeftPercent + guide.marker.x * crop.imageWidthPercent) / 100;
        const y = height * (crop.imageTopPercent + guide.marker.y * crop.imageHeightPercent) / 100;
        expect(x).toBeCloseTo(width / 2, 8);
        expect(y).toBeCloseTo(height / 2, 8);
        expect(width * crop.imageWidthPercent / (height * crop.imageHeightPercent)).toBeCloseTo(referenceAnchors.width / referenceAnchors.height, 8);
      }
    }
  });

  it.each(['en', 'vi'] as const)('hides uncalibrated peak reticles and explains admin calibration in %s', language => {
    const html = renderToStaticMarkup(React.createElement(LandmarkGuide, {
      view: 'front', landmarkId: 'crista_philtri_left', language, collapsed: false,
      compact: true, showPointName: true, onToggle: () => undefined,
    }));
    expect(guideFor('front', 'crista_philtri_left').marker).toBeNull();
    expect(html).not.toContain('class="landmark-guide-reticle"');
    expect(html).toContain('data-reference-calibrated="false"');
    expect(html).toContain(language === 'vi'
      ? 'Điểm tham chiếu chưa được hiệu chỉnh'
      : 'Reference point not calibrated');
    expect(html).not.toContain(language === 'vi'
      ? 'Căn giao điểm chữ thập trên ảnh của bạn'
      : 'Match the crosshair intersection on your photo');
  });

  it('keeps inspected pupil and mouth positions separate from generic face templates', () => {
    expect(referenceAnchors.front.iris_left).toEqual([428, 579]);
    expect(referenceAnchors.front.iris_right).toEqual([695, 578]);
    expect(referenceAnchors.front.stomion).toEqual([559, 910]);
    expect(referenceAnchors.side.pronasale).toEqual([1016, 716]);
  });

  it.each(['en', 'vi'] as const)('labels ambiguous surface landmarks honestly in %s', (language) => {
    const html = renderToStaticMarkup(React.createElement(LandmarkGuide, {
      view: 'side', landmarkId: 'gonion', language, collapsed: false,
      compact: true, facingLeft: true, onToggle: () => undefined,
    }));
    expect(html).toContain('data-approximate="true"');
    expect(html).toContain('scaleX(-1)');
    expect(html).toContain(language === 'vi' ? 'Mốc bề mặt ước lượng' : 'Approximate surface landmark');
    expect(html).not.toContain('landmark-guide-toggle');
    expect(html).toContain('landmark-guide-extra');
  });
  it.each(['front', 'side'] as const)('covers every %s guided point exactly once', (view) => {
    const guided = guidedPointIds(view);
    const ids = guideIdsFor(view);

    expect(ids).toHaveLength(guided.length);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(guided));
    expect(guided).toEqual(expect.arrayContaining(ids));
  });

  it('does not contain context IDs outside the semantic schema for that view', () => {
    for (const definition of Object.values(GUIDE_CATALOGUE)) {
      expect(definition.contextIds).not.toContain(definition.id);
      expect(definition.contextIds.every((id) => guidedPointIds(definition.view).includes(id))).toBe(true);
    }
  });

  it.each([
    ['front', 'endocanthion_left'],
    ['front', 'pronasale'],
    ['side', 'gonion'],
    ['side', 'trichion'],
  ] as const)('provides complete copy and marker metadata for %s.%s', (view, id) => {
    const definition = guideFor(view, id);

    expect(definition.diagram).toBeTruthy();
    expect(definition.region).toBeTruthy();
    expect(definition.lookFor.en).toBeTruthy();
    expect(definition.lookFor.vi).toBeTruthy();
    expect(definition.avoid.en).toBeTruthy();
    expect(definition.avoid.vi).toBeTruthy();
      expect(definition.marker).not.toBeNull();
      expect(Number.isFinite(definition.marker!.x)).toBe(true);
    expect(Number.isFinite(definition.marker.y)).toBe(true);
    expect(definition.marker.x).toBeGreaterThanOrEqual(0);
    expect(definition.marker.x).toBeLessThanOrEqual(1);
    expect(definition.marker.y).toBeGreaterThanOrEqual(0);
    expect(definition.marker.y).toBeLessThanOrEqual(1);
  });

  it('returns a safe generic guide for an unknown future semantic ID', () => {
    const fallback = guideFor('front', 'future_landmark');

    expect(fallback.id).toBe('future_landmark');
    expect(fallback.diagram).toBe('front-face');
    expect(fallback.contextIds).toEqual([]);
    expect(fallback.lookFor.en).toContain('visible feature');
    expect(fallback.lookFor.vi).toContain('điểm');
  });

  it('selects localized guide copy without touching the landmark definition', () => {
    const definition = guideFor('front', 'pronasale');
    const english = guideTextFor(definition, 'en');
    const vietnamese = guideTextFor(definition, 'vi');

    expect(english.lookFor).toBe(definition.lookFor.en);
    expect(english.avoid).toBe(definition.avoid.en);
    expect(vietnamese.lookFor).toBe(definition.lookFor.vi);
    expect(vietnamese.avoid).toBe(definition.avoid.vi);
    expect(english.lookFor).not.toBe('');
    expect(vietnamese.lookFor).not.toBe('');
  });

  it('keeps schematic markers independent from source landmark coordinates', () => {
    const definition = guideFor('front', 'pronasale');
    const sourceLikePoint = { id: definition.id, x: .12, y: .88 };
    const before = { ...definition.marker! };

    sourceLikePoint.x = .9;

    expect(definition.marker).toEqual(before);
    expect(definition.marker).not.toEqual({ x: sourceLikePoint.x, y: sourceLikePoint.y });
  });

  it.each([
    ['front', 'endocanthion_left'],
    ['front', 'labiale_superius'],
    ['side', 'pronasale'],
    ['side', 'gonion'],
  ] as const)('creates a zoomed, point-centred real reference crop for %s.%s', (view, id) => {
    const crop = referenceCropFor(guideFor(view, id));

    expect(crop.zoom).toBeGreaterThan(1);
    expect(crop.imageWidthPercent).toBeGreaterThan(100);
    expect(crop.imageHeightPercent).toBeGreaterThan(100);
    expect(crop.markerXPercent).toBeGreaterThanOrEqual(0);
    expect(crop.markerXPercent).toBeLessThanOrEqual(100);
    expect(crop.markerYPercent).toBeGreaterThanOrEqual(0);
    expect(crop.markerYPercent).toBeLessThanOrEqual(100);
    expect(crop.markerXPercent).toBeCloseTo(50, 6);
    expect(crop.markerYPercent).toBeCloseTo(50, 6);
  });

  it('renders a real reference image with an accessible loading contract', () => {
    const html = renderToStaticMarkup(React.createElement(LandmarkGuide, {
      view: 'front',
      landmarkId: 'trichion',
      language: 'en',
      collapsed: false,
      onToggle: () => undefined,
    }));

    expect(html).toContain('data-reference-status="loading"');
    expect(html).toContain('data-reference-image="true"');
    expect(html).toContain('src="/guides/landmark-reference-front.png"');
    expect(html).toContain('alt="Hairline center on the reference portrait"');
    expect(html).toContain('class="landmark-guide-reference-plate"');
    expect(html).toContain('data-reference-zoom="');
    expect(html).toMatch(/data-reference-image="true"[^>]+style="[^"]*width:[^;]+%;height:[^;]+%;left:[^;]+%;top:[^;]+%/);
    expect(html).toContain('class="landmark-guide-reticle"');
    expect(html).not.toContain('object-position');
  });
});
