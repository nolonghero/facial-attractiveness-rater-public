import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ImageUpload,
  MappingThumbnail,
  OVERALL_LANDMARK_TOTAL,
  RemapRegionToggle,
  ResultPersistenceStatus,
  createCameraSessionGate,
  shouldShowAnalysisSpinner,
} from '../App';
import { createTemplateLandmarkSet } from '../services/landmarkSchema';
import { GuidedLandmarkEditor } from './GuidedLandmarkEditor';

describe('mapping workflow continuity', () => {
  it('derives the current 64-point total from the semantic mapping catalogue', () => {
    expect(OVERALL_LANDMARK_TOTAL).toBe(64);
  });
  it.each([
    ['front', 'en'], ['front', 'vi'], ['side', 'en'], ['side', 'vi'],
  ] as const)('renders one viewport desk with visible reference and persistent actions for %s in %s', (view, language) => {
    const template = createTemplateLandmarkSet(view, 1024, 1536);
    const initial = view === 'side' ? { ...template, profileDirection: 'right' as const } : template;
    const html = renderToStaticMarkup(<GuidedLandmarkEditor
      view={view} language={language} imageUrl="/user-photo.jpg"
      initial={initial} overallReviewed={0}
      onChange={() => undefined} onComplete={() => undefined} onExit={() => undefined}
    />);
    expect(html).toContain('guided-mapping-desk');
    expect(html).toContain(`src="/guides/landmark-reference-${view}.png"`);
    expect(html).toContain('guided-exit');
    expect(html).not.toContain('guided-side-actions');
    const panel = html.indexOf('<aside class="guided-precision-panel">');
    const instruction = html.indexOf('class="guided-instruction-card"');
    const reference = html.indexOf('data-reference-image="true"');
    const footer = html.indexOf('<footer class="guided-desk-footer">');
    expect(instruction).toBeGreaterThan(panel);
    expect(reference).toBeGreaterThan(instruction);
    expect(footer).toBeGreaterThan(html.indexOf('</aside>'));
    expect(html.slice(footer)).toContain(language === 'vi' ? 'Đặt mốc trên ảnh' : 'Place point on photo');
    expect(html.slice(footer)).toMatch(/class="btn btn-primary" disabled=""/);
    expect(html).not.toContain('guided-advanced-overlay');
  });

  it('automatically offers three-pin alignment for a new side template with unresolved direction', () => {
    const html = renderToStaticMarkup(<GuidedLandmarkEditor
      view="side" language="en" imageUrl="/user-photo.jpg"
      initial={createTemplateLandmarkSet('side', 1024, 1536)} overallReviewed={0}
      onChange={() => undefined} onComplete={() => undefined}
    />);

    expect(html).toContain('class="native-modal"');
    expect(html).toContain('Align the starting map with 3 points');
    expect(html).toContain('Set profile orientation');
  });

  it.each(['left', 'right'] as const)('does not offer alignment automatically when %s profile direction was detected', (profileDirection) => {
    const html = renderToStaticMarkup(<GuidedLandmarkEditor
      view="side" language="en" imageUrl="/user-photo.jpg"
      initial={{ ...createTemplateLandmarkSet('side', 1024, 1536), profileDirection }} overallReviewed={0}
      onChange={() => undefined} onComplete={() => undefined}
    />);

    expect(html).not.toContain('class="native-modal"');
  });

  it('does not reopen the direction offer for an explicit manual remap queue', () => {
    const html = renderToStaticMarkup(<GuidedLandmarkEditor
      view="side" language="en" imageUrl="/user-photo.jpg"
      initial={createTemplateLandmarkSet('side', 1024, 1536)} queuePointIds={['columella']} overallReviewed={0}
      onChange={() => undefined} onComplete={() => undefined}
    />);

    expect(html).not.toContain('class="native-modal"');
  });
  it('restores the selected photo preview when returning from mapping to uploads', () => {
    const html = renderToStaticMarkup(<ImageUpload
      type="front"
      title="Front photo"
      description="Test upload"
      exampleImg="/front-example.jpg"
      initialImageSrc="/user-front-example.jpg"
      onImageReady={() => undefined}
      disabled={false}
      language="en"
    />);

    expect(html).toContain('upload-box has-image');
    expect(html).toContain('class="upload-preview"');
    expect(html).toContain('src="/user-front-example.jpg"');
    expect(html).not.toContain('src="/front-example.jpg"');
  });

  it('keeps the photo picker as one standalone control with sibling upload actions and a ready status', () => {
    const html = renderToStaticMarkup(<ImageUpload
      type="front"
      title="Front photo"
      initialImageSrc="/user-front-example.jpg"
      onImageReady={() => undefined}
      disabled={false}
      language="en"
    />);

    const photoTargetStart = html.indexOf('<button type="button" class="upload-box has-image"');
    const photoTargetEnd = html.indexOf('</button>', photoTargetStart);
    const actionsStart = html.indexOf('<div class="upload-actions">');

    expect(photoTargetStart).toBeGreaterThan(-1);
    expect(photoTargetEnd).toBeGreaterThan(photoTargetStart);
    expect(actionsStart).toBeGreaterThan(photoTargetEnd);
    expect(html.slice(photoTargetStart, photoTargetEnd)).not.toContain('btn-action');
    expect(html.slice(photoTargetStart, photoTargetEnd)).toContain('aria-label="Front photo — Photo ready. Change photo"');
    expect(html).toContain('class="upload-check" title="Photo ready" role="status" aria-live="polite"');
  });

  it('shows completed reports during local persistence without retaining the analysis spinner', () => {
    expect(shouldShowAnalysisSpinner(true, false)).toBe(true);
    expect(shouldShowAnalysisSpinner(true, true)).toBe(false);
    expect(shouldShowAnalysisSpinner(false, true)).toBe(false);

    const english = renderToStaticMarkup(<ResultPersistenceStatus saving language="en" />);
    const vietnamese = renderToStaticMarkup(<ResultPersistenceStatus saving language="vi" />);
    expect(english).toContain('role="status"');
    expect(english).toContain('Analysis complete. Saving the report on this device…');
    expect(vietnamese).toContain('Đã tính xong. Đang lưu báo cáo trên thiết bị…');
    expect(renderToStaticMarkup(<ResultPersistenceStatus saving={false} language="en" />)).toBe('');
  });

  it('allows only one in-flight capture and rejects a late ready-photo replacement callback', () => {
    const gate = createCameraSessionGate();
    const replacementSession = gate.open();
    const captureSession = gate.beginCapture();

    expect(captureSession).toBe(replacementSession);
    expect(gate.beginCapture()).toBeNull();

    gate.close();
    expect(gate.isCurrent(captureSession!)).toBe(false);

    const nextSession = gate.open();
    expect(nextSession).not.toBe(replacementSession);
    expect(gate.isCurrent(replacementSession)).toBe(false);
    expect(gate.isCurrent(nextSession)).toBe(true);
  });

  it('only references the remap region chooser while that controlled target is mounted', () => {
    const closed = renderToStaticMarkup(<RemapRegionToggle expanded={false} language="en" onToggle={() => undefined} />);
    const open = renderToStaticMarkup(<RemapRegionToggle expanded language="en" onToggle={() => undefined} />);

    expect(closed).toContain('aria-expanded="false"');
    expect(closed).not.toContain('aria-controls');
    expect(open).toContain('aria-expanded="true"');
    expect(open).toContain('aria-controls="remap-regions"');
  });

  it('renders landmarks and interconnected region lines on the final visual review', () => {
    const set = createTemplateLandmarkSet('front', 1024, 1536);
    const html = renderToStaticMarkup(<MappingThumbnail
      view="front"
      imageUrl="/user-front-example.jpg"
      landmarkSet={set}
      label="Front mapped preview"
    />);

    expect(html).toContain('class="overall-map-thumbnail"');
    expect(html).toContain('class="overall-map-lines"');
    expect(html).toContain('<polyline');
    expect(html).toContain('class="overall-map-anchor"');
    expect(html).toContain('class="overall-map-crosshair"');
  });
});
