import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ReportNavigation,
  activeReportSection,
  findReportScrollRoot,
  observeReportNavigation,
  revealActiveReportLink,
} from './ReportNavigation';

type Rect = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right' | 'height' | 'width'>;

class FakeElement extends EventTarget {
  id = '';
  parentElement: FakeElement | null = null;
  ownerDocument: Document | null = null;
  dataset: Record<string, string> = {};
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 1000;
  clientHeight = 300;
  childrenForQuery: FakeElement[] = [];
  rect: Rect = { top: 0, bottom: 0, left: 0, right: 0, height: 0, width: 0 };
  scrollTo = vi.fn();
  focus = vi.fn();

  getBoundingClientRect() { return this.rect as DOMRect; }
  querySelectorAll() { return this.childrenForQuery as unknown as NodeListOf<HTMLElement>; }
}

class FakeWindow extends EventTarget {
  location = { hash: '' };
  history = { pushState: vi.fn() };
  innerHeight = 800;
  scrollY = 0;
  scrollTo = vi.fn();
  private nextFrame = 1;
  private frames = new Map<number, FrameRequestCallback>();

  getComputedStyle = (element: HTMLElement) => ({
    overflowY: (element as unknown as FakeElement).dataset.overflowY ?? 'visible',
    top: (element as unknown as FakeElement).dataset.stickyTop ?? 'auto',
  } as CSSStyleDeclaration);
  requestAnimationFrame = (callback: FrameRequestCallback) => {
    const id = this.nextFrame++;
    this.frames.set(id, callback);
    return id;
  };
  cancelAnimationFrame = (id: number) => { this.frames.delete(id); };
  flushFrames() {
    const frames = [...this.frames.entries()];
    this.frames.clear();
    frames.forEach(([, callback]) => callback(0));
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('report navigation state', () => {
  it('renders a real location marker during SSR and keeps every destination link', () => {
    const html = renderToStaticMarkup(<ReportNavigation
      label="Report sections"
      remapLabel="Review mapping"
      items={[{ id: 'report-views', label: 'Front & side' }, { id: 'report-quality', label: 'Photo quality' }]}
    />);
    expect(html).toContain('href="#report-views"');
    expect(html).toContain('href="#report-quality"');
    expect(html.match(/aria-current="location"/g)).toHaveLength(1);
    expect(html).toMatch(/href="#report-views"[^>]*aria-current="location"/);
  });

  it('uses the last section that crossed the reading line and selects the last target at scroll end', () => {
    const sections = [{ id: 'views', top: -200 }, { id: 'geometry', top: 130 }, { id: 'quality', top: 700 }];
    expect(activeReportSection(sections, 160)).toBe('geometry');
    expect(activeReportSection(sections, 160, true)).toBe('quality');
    expect(activeReportSection([], 160)).toBeNull();
  });

  it('tracks the actual nested report scroller, responds to resize, and removes listeners on cleanup', () => {
    const browser = new FakeWindow();
    vi.stubGlobal('window', browser);
    vi.stubGlobal('ResizeObserver', undefined);
    const root = new FakeElement();
    root.dataset.overflowY = 'auto';
    root.rect = { top: 100, bottom: 400, left: 0, right: 700, height: 300, width: 700 };
    const nav = new FakeElement();
    nav.parentElement = root;
    nav.dataset.stickyTop = '8px';
    nav.rect = { top: 108, bottom: 148, left: 0, right: 700, height: 40, width: 700 };
    const views = new FakeElement();
    views.id = 'report-views';
    views.rect = { top: 160, bottom: 460, left: 0, right: 700, height: 300, width: 700 };
    const geometry = new FakeElement();
    geometry.id = 'report-geometry';
    geometry.rect = { top: 500, bottom: 800, left: 0, right: 700, height: 300, width: 700 };
    const changes: string[] = [];

    const cleanup = observeReportNavigation({
      nav: nav as unknown as HTMLElement,
      sections: [views, geometry] as unknown as HTMLElement[],
      onActiveSectionChange: id => changes.push(id),
    });
    browser.flushFrames();
    expect(changes.at(-1)).toBe('report-views');

    root.scrollTop = 360;
    views.rect = { ...views.rect, top: -200 };
    geometry.rect = { ...geometry.rect, top: 130 };
    root.dispatchEvent(new Event('scroll'));
    browser.flushFrames();
    expect(changes.at(-1)).toBe('report-geometry');

    geometry.rect = { ...geometry.rect, top: 300 };
    browser.dispatchEvent(new Event('resize'));
    browser.flushFrames();
    expect(changes.at(-1)).toBe('report-views');

    cleanup();
    const countAfterCleanup = changes.length;
    root.dispatchEvent(new Event('scroll'));
    browser.dispatchEvent(new Event('resize'));
    browser.flushFrames();
    expect(changes).toHaveLength(countAfterCleanup);
  });

  it('treats an overflow-auto body as viewport scrolling while preserving explicit nested roots', () => {
    const browser = new FakeWindow();
    vi.stubGlobal('window', browser);
    const html = new FakeElement();
    const body = new FakeElement();
    body.dataset.overflowY = 'auto';
    body.parentElement = html;
    const pageNav = new FakeElement();
    pageNav.parentElement = body;
    const ownerDocument = { body, documentElement: html, scrollingElement: html } as unknown as Document;
    html.ownerDocument = ownerDocument;
    body.ownerDocument = ownerDocument;
    pageNav.ownerDocument = ownerDocument;

    expect(findReportScrollRoot(pageNav as unknown as HTMLElement)).toBe(browser);

    const modalScroller = new FakeElement();
    modalScroller.dataset.overflowY = 'auto';
    modalScroller.parentElement = body;
    modalScroller.ownerDocument = ownerDocument;
    const modalNav = new FakeElement();
    modalNav.parentElement = modalScroller;
    modalNav.ownerDocument = ownerDocument;
    expect(findReportScrollRoot(modalNav as unknown as HTMLElement)).toBe(modalScroller);
  });

  it('restores a matching initial hash inside the nested scroller', () => {
    const browser = new FakeWindow();
    browser.location.hash = '#report-quality';
    vi.stubGlobal('window', browser);
    vi.stubGlobal('ResizeObserver', undefined);
    const root = new FakeElement();
    root.dataset.overflowY = 'auto';
    root.rect = { top: 50, bottom: 350, left: 0, right: 600, height: 300, width: 600 };
    const nav = new FakeElement();
    nav.parentElement = root;
    nav.rect = { top: 50, bottom: 90, left: 0, right: 600, height: 40, width: 600 };
    const views = new FakeElement();
    views.id = 'report-views';
    views.rect = { top: 100, bottom: 400, left: 0, right: 600, height: 300, width: 600 };
    const quality = new FakeElement();
    quality.id = 'report-quality';
    quality.rect = { top: 700, bottom: 900, left: 0, right: 600, height: 200, width: 600 };
    const onActive = vi.fn();

    const cleanup = observeReportNavigation({
      nav: nav as unknown as HTMLElement,
      sections: [views, quality] as unknown as HTMLElement[],
      onActiveSectionChange: onActive,
    });
    expect(root.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 598, behavior: 'auto' }));
    expect(quality.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(onActive).toHaveBeenCalledWith('report-quality');
    cleanup();
  });

  it('reveals the active chip with horizontal nav scrolling and never scrolls the page', () => {
    const browser = new FakeWindow();
    vi.stubGlobal('window', browser);
    const nav = new FakeElement();
    nav.scrollLeft = 20;
    nav.rect = { top: 0, bottom: 40, left: 10, right: 310, height: 40, width: 300 };
    const link = new FakeElement();
    link.dataset.reportSectionLink = 'report-measurements';
    link.rect = { top: 0, bottom: 36, left: 320, right: 440, height: 36, width: 120 };
    nav.childrenForQuery = [link];

    revealActiveReportLink(nav as unknown as HTMLElement, 'report-measurements');
    expect(nav.scrollTo).toHaveBeenCalledWith({ left: 156, behavior: 'auto' });
    expect(browser.scrollTo).not.toHaveBeenCalled();
  });
});
