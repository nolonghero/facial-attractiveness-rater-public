import React, { useEffect, useRef, useState } from 'react';

export interface ReportNavigationItem {
  id: string;
  label: string;
}

interface ReportNavigationProps {
  items: readonly ReportNavigationItem[];
  label: string;
  onRemap?: () => void;
  remapLabel: string;
}

type ReportScrollRoot = HTMLElement | Window;

interface SectionPosition {
  id: string;
  top: number;
}

/** Selects the section crossed by the reading line, with a reliable last-section state. */
export function activeReportSection(
  sections: readonly SectionPosition[],
  readingLine: number,
  reachedScrollEnd = false,
): string | null {
  if (!sections.length) return null;
  if (reachedScrollEnd) return sections.at(-1)!.id;
  let active = sections[0].id;
  for (const section of sections) {
    if (section.top > readingLine) break;
    active = section.id;
  }
  return active;
}

function isWindowRoot(root: ReportScrollRoot): root is Window {
  return typeof window !== 'undefined' && root === window;
}

/** Finds the modal/document scroller that owns the report, even before it overflows. */
export function findReportScrollRoot(element: HTMLElement): ReportScrollRoot | null {
  if (typeof window === 'undefined') return null;
  const ownerDocument = element.ownerDocument ?? (typeof document === 'undefined' ? null : document);
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    // BODY/HTML commonly compute to auto because the page clips one axis, but
    // their scroll events and coordinates still belong to the viewport.
    if (ownerDocument && (parent === ownerDocument.body || parent === ownerDocument.documentElement)) return window;
    const overflowY = window.getComputedStyle(parent).overflowY;
    if (/(auto|scroll|overlay)/.test(overflowY)) return parent;
  }
  return window;
}

function readingLineFor(root: ReportScrollRoot, nav: HTMLElement): number {
  const viewportTop = isWindowRoot(root) ? 0 : root.getBoundingClientRect().top;
  const navHeight = nav.getBoundingClientRect().height;
  return viewportTop + navHeight + 20;
}

function reachedScrollEnd(root: ReportScrollRoot): boolean {
  if (isWindowRoot(root)) {
    const scrollingElement = document.scrollingElement ?? document.documentElement;
    return scrollingElement.scrollHeight > window.innerHeight + 2
      && window.scrollY + window.innerHeight >= scrollingElement.scrollHeight - 2;
  }
  return root.scrollHeight > root.clientHeight + 2
    && root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
}

function targetOffset(nav: HTMLElement): number {
  const stickyTop = Number.parseFloat(window.getComputedStyle(nav).top) || 0;
  return nav.getBoundingClientRect().height + stickyTop + 12;
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Scrolls only the report's owning scroller, then focuses the destination without a second jump. */
export function scrollToReportSection(
  target: HTMLElement,
  nav: HTMLElement,
  root: ReportScrollRoot,
  behavior: ScrollBehavior = reducedMotion() ? 'auto' : 'smooth',
): void {
  const offset = targetOffset(nav);
  if (isWindowRoot(root)) {
    window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset), behavior });
  } else {
    const rootTop = root.getBoundingClientRect().top;
    root.scrollTo({ top: Math.max(0, root.scrollTop + target.getBoundingClientRect().top - rootTop - offset), behavior });
  }
  try {
    target.focus({ preventScroll: true });
  } catch {
    target.focus();
  }
}

/** Keeps a selected chip visible by changing the nav's horizontal scroll only. */
export function revealActiveReportLink(nav: HTMLElement, sectionId: string): void {
  const link = Array.from(nav.querySelectorAll<HTMLElement>('[data-report-section-link]'))
    .find(candidate => candidate.dataset.reportSectionLink === sectionId);
  if (!link || typeof nav.scrollTo !== 'function') return;
  const navRect = nav.getBoundingClientRect();
  const linkRect = link.getBoundingClientRect();
  const edgePadding = 6;
  if (linkRect.left < navRect.left + edgePadding) {
    nav.scrollTo({ left: Math.max(0, nav.scrollLeft + linkRect.left - navRect.left - edgePadding), behavior: 'auto' });
  } else if (linkRect.right > navRect.right - edgePadding) {
    nav.scrollTo({ left: nav.scrollLeft + linkRect.right - navRect.right + edgePadding, behavior: 'auto' });
  }
}

interface ObserveReportNavigationOptions {
  nav: HTMLElement;
  sections: readonly HTMLElement[];
  onActiveSectionChange: (id: string) => void;
}

/** Event-based tracking is the fallback as well as the baseline; observers only improve resize timing. */
export function observeReportNavigation({ nav, sections, onActiveSectionChange }: ObserveReportNavigationOptions): () => void {
  if (typeof window === 'undefined' || !sections.length) return () => undefined;
  const root = findReportScrollRoot(nav);
  if (!root) return () => undefined;
  let frame = 0;
  let disposed = false;

  const update = () => {
    frame = 0;
    if (disposed) return;
    const active = activeReportSection(
      sections.map(section => ({ id: section.id, top: section.getBoundingClientRect().top })),
      readingLineFor(root, nav),
      reachedScrollEnd(root),
    );
    if (active) onActiveSectionChange(active);
  };
  const schedule = () => {
    if (!frame) frame = window.requestAnimationFrame(update);
  };
  const scrollTarget: Window | HTMLElement = root;
  scrollTarget.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);

  const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
  resizeObserver?.observe(nav);
  sections.forEach(section => resizeObserver?.observe(section));
  if (!isWindowRoot(root)) resizeObserver?.observe(root);

  const navigateFromHash = () => {
    let hash = window.location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch { /* Leave a malformed hash unmatched. */ }
    const target = sections.find(section => section.id === hash);
    if (!target) return false;
    scrollToReportSection(target, nav, root, 'auto');
    onActiveSectionChange(target.id);
    schedule();
    return true;
  };
  const onHashChange = () => { navigateFromHash(); };
  window.addEventListener('hashchange', onHashChange);
  if (!navigateFromHash()) schedule();

  return () => {
    disposed = true;
    scrollTarget.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('hashchange', onHashChange);
    resizeObserver?.disconnect();
    if (frame) window.cancelAnimationFrame(frame);
  };
}

export function ReportNavigation({ items, label, onRemap, remapLabel }: ReportNavigationProps) {
  const navRef = useRef<HTMLElement>(null);
  const [activeId, setActiveId] = useState(items[0]?.id ?? '');
  const itemKey = items.map(item => item.id).join('|');

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const sections = items.map(item => document.getElementById(item.id)).filter((target): target is HTMLElement => Boolean(target));
    if (!sections.length) return;
    if (!sections.some(section => section.id === activeId)) setActiveId(sections[0].id);
    return observeReportNavigation({ nav, sections, onActiveSectionChange: setActiveId });
    // itemKey represents the target set; labels do not require listener churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey]);

  useEffect(() => {
    if (navRef.current && activeId) revealActiveReportLink(navRef.current, activeId);
  }, [activeId]);

  return <nav ref={navRef} className="report-navigation" aria-label={label}>
    {items.map(item => <a
      key={item.id}
      href={`#${item.id}`}
      data-report-section-link={item.id}
      aria-current={activeId === item.id ? 'location' : undefined}
      aria-controls={item.id}
      onClick={event => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const nav = navRef.current;
        const target = document.getElementById(item.id);
        if (!nav || !target) return;
        event.preventDefault();
        const root = findReportScrollRoot(nav);
        if (!root) return;
        if (window.location.hash !== `#${item.id}`) window.history.pushState(null, '', `#${item.id}`);
        scrollToReportSection(target, nav, root);
        setActiveId(item.id);
      }}
    >{item.label}</a>)}
    {onRemap && <button type="button" className="report-remap" onClick={onRemap}>{remapLabel}</button>}
  </nav>;
}
