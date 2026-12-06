import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GalleryCard, HistoryActionNotice, type HistoryActionIssue } from './RatingHistoryGallery';
import type { RatingSummary } from '../services/historyDB';

describe('history recovery feedback', () => {
  it.each(['en', 'vi'] as const)('clearly labels missing scores without a red low-score badge in %s', language => {
    const record: RatingSummary = { id: 1, timestamp: 1, version: 2, totalScore: 0, scoreAvailable: false, summary: '', thumbDataUrl: '/test.jpg' };
    const html = renderToStaticMarkup(<GalleryCard record={record} language={language} onClick={() => undefined} animationDelay={0} />);
    expect(html).toContain(language === 'vi' ? 'Chưa có điểm' : 'Not scored');
    expect(html).toContain(language === 'vi' ? 'Không chỉ định' : 'Unspecified');
    expect(html).not.toContain('#f87171');
    expect(html).not.toContain('0.00');
  });
  it('renders a genuine zero as a score rather than an unavailable dash', () => {
    const record: RatingSummary = { id: 1, timestamp: 1, version: 2, totalScore: 0, scoreAvailable: true, summary: '', thumbDataUrl: '/test.jpg' };
    expect(renderToStaticMarkup(<GalleryCard record={record} language="en" onClick={() => undefined} animationDelay={0} />)).toContain('0.00');
  });
  it.each([
    ['en', { version: 2 as const, scoreKind: 'appearance' as const }, 'Appearance estimate from your saved report.'],
    ['vi', { version: 2 as const, scoreKind: 'appearance' as const }, 'Ước tính ngoại hình từ báo cáo đã lưu.'],
    ['en', { version: 1 as const, scoreKind: 'legacy' as const }, 'Saved estimated analysis (legacy report).'],
    ['vi', { version: 1 as const, scoreKind: 'legacy' as const }, 'Phân tích ước tính đã lưu (bản cũ).'],
    ['en', { version: 2 as const, scoreKind: 'geometry' as const }, 'Geometric measurements from your saved landmark map.'],
    ['vi', { version: 2 as const, scoreKind: 'geometry' as const }, 'Số đo hình học từ bản đồ mốc đã lưu.'],
  ] as const)('uses a provenance-accurate empty-summary fallback in %s for %o', (language, provenance, expected) => {
    const record: RatingSummary = { id: 1, timestamp: 1, totalScore: 6, scoreAvailable: true, summary: '   ', thumbDataUrl: '/test.jpg', ...provenance };
    const html = renderToStaticMarkup(<GalleryCard record={record} language={language} onClick={() => undefined} animationDelay={0} />);
    expect(html).toContain(expected);
  });
  const issues: HistoryActionIssue[] = ['open', 'missing', 'delete', 'clear'];
  it.each(issues)('renders an actionable English alert for %s', (issue) => {
    const html = renderToStaticMarkup(<HistoryActionNotice issue={issue} language="en" />);
    expect(html).toContain('role="alert"');
    expect(html).toMatch(/try again|trying again|Refresh/);
    if (issue === 'delete' || issue === 'clear') expect(html).toContain('Could not confirm');
  });
  it.each(issues)('renders the Vietnamese recovery alert for %s', (issue) => {
    const html = renderToStaticMarkup(<HistoryActionNotice issue={issue} language="vi" />);
    expect(html).toContain('role="alert"');
    expect(html).toMatch(/thử lại|Tải lại/);
    expect(html).not.toContain('Could not');
  });
});
