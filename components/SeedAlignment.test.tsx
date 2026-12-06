import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createTemplateLandmarkSet } from '../services/landmarkSchema';
import { SeedAlignment } from './SeedAlignment';
import { readFileSync } from 'node:fs';

const renderAlignment = (language: 'en' | 'vi') => {
  const onApply = vi.fn();
  const onCancel = vi.fn();
  const html = renderToStaticMarkup(<SeedAlignment
    view="front"
    initial={createTemplateLandmarkSet('front', 1000, 1200)}
    imageUrl="/photo.jpg"
    language={language}
    onApply={onApply}
    onCancel={onCancel}
  />);
  return { html, onApply, onCancel };
};

describe('SeedAlignment SSR', () => {
  it('keeps a visible inset focus ring on the keyboard-operated alignment workspace', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.seed-alignment:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent-primary\)/);
    expect(css).toMatch(/\.seed-alignment:focus-visible\s*\{[^}]*outline-offset:\s*-3px/);
  });
  it.each([
    ['en', {
      section: 'Align starting map', image: 'Photo for aligning starting landmarks', reference: 'Photo-left pupil center',
      noChange: 'Place all 3 points to preview. No changes have been applied.', cancel: 'Cancel', reset: 'Reset 3 points', next: 'Next point →', nudge: 'Nudge up', tabs: 'Three alignment points',
    }],
    ['vi', {
      section: 'Căn nhanh bản đồ mốc', image: 'Ảnh đang căn bản đồ mốc', reference: 'Tâm đồng tử trái',
      noChange: 'Đặt đủ 3 mốc để xem trước. Chưa có thay đổi nào được áp dụng.', cancel: 'Hủy', reset: 'Đặt lại 3 mốc', next: 'Mốc tiếp theo →', nudge: 'Dịch lên', tabs: 'Ba mốc căn bản đồ',
    }],
  ] as const)('renders the visible reference, no-change state, and named controls in %s', (language, copy) => {
    const { html, onApply, onCancel } = renderAlignment(language);

    expect(html).toContain(`aria-label="${copy.section}"`);
    expect(html).toContain(`alt="${copy.image}"`);
    expect(html).toContain(copy.reference);
    expect(html).toContain(copy.noChange);
    expect(html).toContain(`>${copy.cancel}</button>`);
    expect(html).toContain(`>${copy.reset}</button>`);
    expect(html).toContain(`>${copy.next}</button>`);
    expect(html).toContain(`<button type="button" class="btn-action" aria-label="${copy.nudge}">`);
    expect(html).toContain(`aria-label="${copy.tabs}"`);
    expect(onApply).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
