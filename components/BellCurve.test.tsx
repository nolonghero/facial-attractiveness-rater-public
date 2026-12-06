import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BellCurve } from './BellCurve';

describe('BellCurve score levels', () => {
  it('keeps the complete score-level legend visible on the score spectrum', () => {
    const markup = renderToStaticMarkup(
      <BellCurve score={6.8} language="en" mode="score-spectrum" />,
    );

    expect(markup).toContain('Score levels');
    expect(markup).toContain('0.0 – &lt;4.0 / 10');
    expect(markup).toContain('4.0 – &lt;5.0 / 10');
    expect(markup).toContain('5.0 – &lt;6.3 / 10');
    expect(markup).toContain('6.3 – &lt;7.0 / 10');
    expect(markup).toContain('7.0 – &lt;7.5 / 10');
    expect(markup).toContain('7.5 – 10.0 / 10');
    expect(markup).toContain('MTN / MTB');
    expect(markup).toContain('HTN / HTB');
    expect(markup).toContain('Chadlite / Stacylite');
    expect(markup).toContain('Chad / Stacy');
    expect(markup).not.toContain('Gigachad');
    expect(markup).not.toContain('Chad / Stacylite');
    expect(markup).not.toContain('Top 0.1%');
    expect(markup).not.toContain('Severe Recession');

    const vietnameseMarkup = renderToStaticMarkup(
      <BellCurve score={6.8} language="vi" mode="score-spectrum" />,
    );
    expect(vietnameseMarkup).toContain('Các mức điểm');
    expect(vietnameseMarkup).toContain('MTN / MTB');
    expect(vietnameseMarkup).toContain('HTN / HTB');
    expect(vietnameseMarkup).toContain('Chadlite / Stacylite');
    expect(vietnameseMarkup).toContain('Chad / Stacy');
    expect(vietnameseMarkup).not.toContain('Chadlite / High-Tier Normie');
    expect(vietnameseMarkup).not.toContain('Top 0.1%');
    expect(vietnameseMarkup).not.toContain('Khuyết Điểm Cấu Trúc Lớn');
  });

  it.each([
    [3.99, 'severe'], [4, 'below-baseline'], [4.99, 'below-baseline'],
    [5, 'baseline'], [6.29, 'baseline'], [6.3, 'above-baseline'], [6.99, 'above-baseline'],
    [7, 'chadlite'], [7.49, 'chadlite'], [7.5, 'very-strong'], [8.5, 'very-strong'], [10, 'very-strong'],
  ])('keeps score %s in distinct tier %s without changing its numeric value', (score, id) => {
    const value = Number(score);
    for (const mode of ['score-spectrum', 'legacy-percentile'] as const) {
      const html = renderToStaticMarkup(<BellCurve score={value} language="en" mode={mode} />);
      expect(html).toContain(`data-score-tier="${id}"`);
      expect(html).not.toContain('Chadlite / High-Tier Normie');
      expect(html).not.toContain('Gigachad');
      expect(html).toContain(`${value.toFixed(2)} / 10`);
    }
  });

  it('labels the unchanged spectrum by supplied provenance while legacy callers keep the original heading', () => {
    const geometric = renderToStaticMarkup(<BellCurve score={6.8} language="en" mode="score-spectrum" source="geometric-harmony" />);
    const appearance = renderToStaticMarkup(<BellCurve score={6.8} language="en" mode="score-spectrum" source="appearance-psl" />);
    const vietnamese = renderToStaticMarkup(<BellCurve score={6.8} language="vi" mode="score-spectrum" source="geometric-harmony" />);
    const legacy = renderToStaticMarkup(<BellCurve score={6.8} language="en" mode="score-spectrum" />);

    expect(geometric).toContain('Geometric Harmony score spectrum');
    expect(appearance).toContain('Appearance / PSL Estimate score spectrum');
    expect(vietnamese).toContain('Thang điểm Hài hòa hình học');
    expect(legacy).toContain('Interactive PSL Score Spectrum');
    for (const markup of [geometric, appearance, legacy]) expect(markup).toContain('Score levels');
    expect(vietnamese).toContain('Các mức điểm');
  });
});
