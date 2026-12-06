import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Modal } from './Modal';
import { ConsentDialog, ConsentToggle } from './ConsentDialog';

describe('modal semantics', () => {
  it('renders a named native dialog instead of a role-only overlay', () => {
    const html = renderToStaticMarkup(<Modal overlayClassName="test-overlay" labelledBy="test-title" describedBy="test-description" onDismiss={() => undefined}>
      <h2 id="test-title">Review</h2><p id="test-description">Check your selection.</p><button>Close</button>
    </Modal>);
    expect(html).toContain('<dialog');
    expect(html).toContain('aria-labelledby="test-title"');
    expect(html).toContain('aria-describedby="test-description"');
    expect(html).not.toContain(' open=""'); // Opened modally by the browser, not as a non-modal HTML dialog.
  });

  it.each(['en', 'vi'] as const)('labels the consent dialog and its disclosure in %s', (language) => {
    const html = renderToStaticMarkup(<ConsentDialog language={language} onAccept={() => undefined} onDecline={() => undefined} />);
    const labelledBy = html.match(/aria-labelledby="([^"]+)"/)![1];
    const controls = html.match(/aria-controls="([^"]+)"/)![1];
    expect(html).toContain(`id="${labelledBy}"`);
    expect(html).toContain(`id="${controls}"`);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('hidden=""');
    expect(html).toContain(language === 'vi' ? 'Không, Cảm Ơn' : 'No, Thanks');
  });

  it.each(['accepted', 'declined'] as const)('exposes the current photo-sharing choice: %s', (status) => {
    const html = renderToStaticMarkup(<ConsentToggle language="en" status={status} onChange={() => undefined} />);
    expect(html).toContain(`aria-pressed="${status === 'accepted'}"`);
  });
});
