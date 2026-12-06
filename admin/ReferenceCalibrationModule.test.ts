import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

describe('reference calibration module boundary', () => {
  it('can be imported without bootstrapping a browser root', async () => {
    const outcome = await import('./ReferenceCalibration')
      .then((module) => ({ module }))
      .catch((error: unknown) => ({ error }));

    expect(outcome).toHaveProperty('module');
    if (!('module' in outcome)) return;
    expect(typeof outcome.module.ReferenceCalibration).toBe('function');
  });

  it('does not render repository markers before saved coordinates hydrate', async () => {
    const { ReferenceCalibration } = await import('./ReferenceCalibration');
    const html = renderToStaticMarkup(React.createElement(ReferenceCalibration));

    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain('rc-marker');
  });
});
