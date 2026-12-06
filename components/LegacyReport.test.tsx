import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RatingResult } from './RatingResult';
import type { RatingResult as LegacyResult } from '../types';

const saved: LegacyResult = {
  genderDetected: 'Male', totalScore: 6.2, frontScore: 0, sideScore: 0, percentile: 85,
  summary: 'Stored AI estimate.', finalVerdict: '', relevantAdvice: [],
  pslCriteria: { misc: 0, dimorphism: 0, angularity: 0, harmony: 0 },
  detailedAnalysis: [{ sectionName: 'Eyes', features: [] }],
};
const render = (result = saved, language: 'en' | 'vi' = 'en') => renderToStaticMarkup(
  <RatingResult result={result} language={language} imageUrls={{ front: '/front.jpg', side: '/side.jpg' }} />,
);

describe('readable and faithful legacy reports', () => {
  it('preserves stored zero view scores rather than copying the composite', () => {
    const html = render();
    const badges = html.match(/class="score-badge">[\s\S]*?<\/div>/g) ?? [];
    expect(badges[0]).toContain('0.0 / 10');
    expect(badges[1]).toContain('0.0 / 10');
  });
  it.each(['en', 'vi'] as const)('labels legacy estimates honestly and omits fake donation destinations in %s', language => {
    const html = render(saved, language);
    expect(html).toContain(language === 'vi' ? 'Điểm AI đã lưu' : 'Saved AI appearance estimate');
    expect(html).toContain(language === 'vi' ? 'Thang điểm Ước tính ngoại hình / PSL' : 'Appearance / PSL Estimate score spectrum');
    expect(html).not.toContain('Placeholder');
    expect(html).not.toContain('Detected Percentile');
    expect(html).not.toContain('Golden Ratio');
  });
  it('gives every accordion a stable expanded state and existing controlled panel', () => {
    const html = render();
    expect(html).toContain('aria-expanded="false"');
    const target = html.match(/aria-controls="([^"]+)"/);
    expect(target).not.toBeNull();
    expect(html).toContain(`id="${target![1]}"`);
  });
  it('distinguishes unavailable old fields from actual zeros', () => {
    const html = render({ ...saved, sideScore: NaN, pslCriteria: undefined, detailedAnalysis: [] } as unknown as LegacyResult);
    expect(html).not.toContain('NaN');
    expect(html).toContain('No detailed measurements were saved with this report.');
    const badges = html.match(/class="score-badge">[\s\S]*?<\/div>/g) ?? [];
    expect(badges[1]).toContain('— / 10');
  });
});
