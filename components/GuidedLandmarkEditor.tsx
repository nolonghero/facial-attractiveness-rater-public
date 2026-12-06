import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from '@phosphor-icons/react';
import type { LandmarkPoint, LandmarkSet, ViewKind } from '../types';
import { landmarkLabel, landmarkPlacementInstruction } from '../services/landmarkSchema';
import {
  deriveMappingVerification,
  GUIDED_LOUPE_ASPECT_RATIO,
  GUIDED_LOUPE_COMPACT_WIDTH_PX,
  guidedPointIds,
  isPointReviewed,
  containedImageStageSize,
  mappingRegionsFor,
  magnifierBackgroundPosition,
  mappingFocusTarget,
  premapGuideRegions,
  stabilizeUnreliableSeed,
  nudgeLandmarkBySourcePixels,
  regionForPoint,
  reviewedCount,
  updateLandmarkReview,
} from '../services/mappingGuide';
import { LandmarkEditor } from './LandmarkEditor';
import { LandmarkGuide } from './LandmarkGuide';
import { SeedAlignment } from './SeedAlignment';
import { isAlignableSeed } from '../services/seedAlignment';
import { Modal } from './Modal';

interface GuidedLandmarkEditorProps {
  view: ViewKind;
  imageUrl: string;
  initial: LandmarkSet;
  language: 'en' | 'vi';
  onChange: (set: LandmarkSet) => void;
  onComplete: () => void;
  onBack?: () => void;
  onExit?: () => void;
  queuePointIds?: string[];
  overallReviewed: number;
  overallTotal?: number;
  completionLabel?: string;
}

type PointHistory = Array<Pick<LandmarkSet, 'points' | 'profileDirection'>>;

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

function markerScale(set: LandmarkSet): number {
  return set.imageHeight > 0 ? set.imageWidth / set.imageHeight : 1;
}

function frontMidline(points: LandmarkPoint[]): { x: number; top: number; bottom: number } | null {
  const ids = new Set(['glabella', 'nasion', 'pronasale', 'subnasale', 'stomion', 'pogonion', 'menton']);
  const controls = points.filter((point) => ids.has(point.id) && point.visible);
  if (controls.length < 2) return null;
  return {
    x: controls.reduce((sum, point) => sum + point.x, 0) / controls.length,
    top: Math.max(.02, Math.min(...controls.map((point) => point.y)) - .08),
    bottom: Math.min(.98, Math.max(...controls.map((point) => point.y)) + .05),
  };
}

export const GuidedLandmarkEditor: React.FC<GuidedLandmarkEditorProps> = ({
  view,
  imageUrl,
  initial,
  language,
  onChange,
  onComplete,
  onBack,
  onExit,
  queuePointIds,
  overallReviewed,
  overallTotal = guidedPointIds('front').length + guidedPointIds('side').length,
  completionLabel,
}) => {
  const allIds = useMemo(() => guidedPointIds(view), [view]);
  const validIds = useMemo(() => new Set(initial.points.map((point) => point.id)), [initial.points]);
  const initialQueue = useMemo(
    () => (queuePointIds?.length ? queuePointIds : allIds).filter((id, index, items) => validIds.has(id) && items.indexOf(id) === index),
    [allIds, queuePointIds, validIds],
  );
  const [set, setSet] = useState(initial);
  const [queue, setQueue] = useState(initialQueue);
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, initialQueue.findIndex((id) => {
    const point = initial.points.find((item) => item.id === id);
    return point ? !isPointReviewed(point, initial.verified) : false;
  })));
  const [summary, setSummary] = useState(false);
  const [history, setHistory] = useState<PointHistory>([]);
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState(1.25);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [alignmentOpen, setAlignmentOpen] = useState(() => view === 'side'
    && initial.profileDirection === undefined
    && queuePointIds === undefined
    && initial.points.every((point) => !isPointReviewed(point, initial.verified))
    && initial.points.some((point) => isAlignableSeed(point, initial)));
  const [focusRevision, setFocusRevision] = useState(0);
  const [guideCollapsed, setGuideCollapsed] = useState(false);
  const [referenceStageOpen, setReferenceStageOpen] = useState(false);
  const [unavailableNotice, setUnavailableNotice] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);
  const zoomLayerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const shellRef = useRef<HTMLElement>(null);
  const stabilizedSeedsRef = useRef(new Set<string>());

  useEffect(() => {
    if (summary) return;
    const previousOverflow = document.body.style.overflow;
    const appRoot = document.getElementById('root');
    const wasInert = appRoot?.inert ?? false;
    document.body.style.overflow = 'hidden';
    if (appRoot) appRoot.inert = true;
    shellRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      if (appRoot) appRoot.inert = wasInert;
    };
  }, [summary]);

  const points = useMemo(() => new Map(set.points.map((point) => [point.id, point])), [set.points]);
  const activeId = queue[activeIndex] ?? null;
  const activePoint = activeId ? points.get(activeId) : undefined;
  const activeRegion = activeId ? regionForPoint(view, activeId) : undefined;
  const regionPoints = activeRegion?.pointIds.map((id) => points.get(id)).filter((point): point is LandmarkPoint => Boolean(point)) ?? [];
  const premapRegions = activeId ? premapGuideRegions(view, activeId, set) : [];
  const midline = view === 'front' ? frontMidline(set.points) : null;
  const stageSize = containedImageStageSize(set, viewportSize, zoom);
  const needsProfileDirection = view === 'side' && set.profileDirection === undefined;

  useEffect(() => {
    setGuideCollapsed(false);
    setReferenceStageOpen(false);
  }, [activeId]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const updateSize = () => setViewportSize({ width: viewport.clientWidth, height: viewport.clientHeight });
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [summary, referenceStageOpen]);
  const reviewed = reviewedCount(set);
  const adjusted = set.points.filter((point) => point.reviewState === 'adjusted' && !point.pendingConfirmation).length;
  const unavailable = set.points.filter((point) => point.reviewState === 'unavailable').length;
  const confirmed = set.points.filter((point) => point.reviewState === 'confirmed').length;
  const queueResolved = queue.filter((id) => {
    const point = points.get(id);
    return Boolean(point && isPointReviewed(point, set.verified));
  }).length;
  const currentNumber = Math.min(queue.length, activeIndex + 1);
  const yScale = markerScale(set);
  const loupePosition = activePoint ? magnifierBackgroundPosition(activePoint, set, 5, GUIDED_LOUPE_ASPECT_RATIO) : { xPercent: 50, yPercent: 50 };
  const focusNeighbours = activePoint ? regionPoints.filter((point) => point.id !== activePoint.id) : regionPoints;
  const focusTarget = activePoint ? mappingFocusTarget(activePoint, focusNeighbours) : null;

  const copy = language === 'vi' ? {
    front: 'Chính diện', side: 'Góc nghiêng', mapping: 'Hiệu chỉnh mốc',
    instruction: 'Đặt giao điểm chữ thập', helper: 'Chạm vào ảnh, kéo chữ thập hoặc dùng nút dịch từng pixel. Giao điểm của hai đường là tọa độ đo chính xác.',
    back: 'Quay lại', undo: 'Hoàn tác', unavailable: 'Không nhìn thấy', right: 'Đúng vị trí', save: 'Lưu & tiếp',
    unavailableHelp: 'Các phép đo cần mốc này sẽ được ghi là không khả dụng; điểm số không bị trừ vì ảnh che khuất.',
    currentView: view === 'front' ? 'Chính diện' : 'Góc nghiêng', overall: 'Tổng',
    loupe: 'Kính phóng đại 5×', nudge: 'Dịch chính xác', pixel: '1 pixel ảnh gốc', shift: 'Giữ Shift + phím mũi tên để dịch 5 pixel.', coordinateTruth: 'Tọa độ nguồn dùng để tính kết quả',
    summary: 'Tóm tắt bản đồ', summaryHelp: 'Mở lại bất kỳ vùng nào để kiểm tra. Tất cả mốc phải được xác nhận, điều chỉnh hoặc đánh dấu không khả dụng.',
    confirmed: 'Đã xác nhận', adjusted: 'Đã chỉnh', unavailableCount: 'Không khả dụng', reopen: 'Kiểm tra vùng',
    continue: completionLabel ?? (view === 'front' ? 'Tiếp tục ảnh nghiêng' : 'Đến tóm tắt cuối'), unresolved: 'Vẫn còn mốc chưa kiểm tra',
    advanced: 'Phép đo nâng cao', advancedHelp: 'Tùy chọn: xem tỷ lệ, giá trị trực tiếp, tất cả điểm và các đường đo. Không cần phần này để hoàn tất bản đồ.',
    nextRegion: 'Vùng hiện tại', pointsWord: 'mốc',
  } : {
    front: 'Front', side: 'Side', mapping: 'Guided landmark check',
    instruction: 'Place the crosshair intersection', helper: 'Tap the image, drag the crosshair, or use source-pixel nudges. The intersection of the two lines is the exact measurement coordinate.',
    back: 'Back', undo: 'Undo', unavailable: 'Not visible', right: 'Looks right', save: 'Save & next',
    unavailableHelp: 'Measurements requiring this point will be unavailable; an obscured point does not lower the score.',
    currentView: view === 'front' ? 'Front' : 'Side', overall: 'Overall',
    loupe: '5× magnifier', nudge: 'Precision nudge', pixel: '1 source pixel', shift: 'Hold Shift + an arrow key to move 5 source pixels.', coordinateTruth: 'Source coordinate used for results',
    summary: 'Mapping summary', summaryHelp: 'Reopen any region to inspect it. Every point must be confirmed, adjusted, or explicitly unavailable.',
    confirmed: 'Confirmed', adjusted: 'Adjusted', unavailableCount: 'Unavailable', reopen: 'Review region',
    continue: completionLabel ?? (view === 'front' ? 'Continue to side photo' : 'Continue to final summary'), unresolved: 'Some points still need review',
    advanced: 'Advanced measurements', advancedHelp: 'Optional: inspect ratios, live values, all points, and measurement lines. This is not required to finish mapping.',
    nextRegion: 'Current region', pointsWord: 'points',
  };

  const publish = (nextPoints: LandmarkPoint[], remember = true) => {
    if (remember) setHistory((items) => [...items.slice(-39), { points: set.points, profileDirection: set.profileDirection }]);
    const next = deriveMappingVerification({ ...set, points: nextPoints, verified: false });
    setSet(next);
    onChange(next);
  };

  const updateActive = (changes: Partial<LandmarkPoint>, remember = true) => {
    if (!activeId) return;
    publish(set.points.map((point) => point.id === activeId ? { ...point, ...changes } : point), remember);
  };

  const moveActiveToClient = (clientX: number, clientY: number, remember = true) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || !activeId) return;
    updateActive({
      x: clamp((clientX - rect.left) / rect.width, 0, 1),
      y: clamp((clientY - rect.top) / rect.height, 0, 1),
      source: 'manual', confidence: .99, visible: true, locked: false, reviewState: 'adjusted', pendingConfirmation: true,
    }, remember);
  };

  const advance = () => {
    if (!activePoint) return;
    if (activePoint.source === 'template') return;
    if (!isPointReviewed(activePoint, set.verified)) {
      publish(updateLandmarkReview(set.points, activeId, activePoint.pendingConfirmation ? 'adjusted' : 'confirmed', { visible: true }));
    }
    if (activeIndex >= queue.length - 1) setSummary(true);
    else setActiveIndex((index) => index + 1);
  };

  const markUnavailable = () => {
    if (!activeId) return;
    const nextPoints = updateLandmarkReview(set.points, activeId, 'unavailable');
    publish(nextPoints);
    setUnavailableNotice(landmarkLabel(view, activeId, language));
    if (activeIndex >= queue.length - 1) setSummary(true);
    else setActiveIndex((index) => index + 1);
  };

  const goBack = () => {
    if (summary) { setSummary(false); return; }
    if (activeIndex > 0) setActiveIndex((index) => index - 1);
    else onBack?.();
  };

  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((items) => items.slice(0, -1));
    const next = deriveMappingVerification({ ...set, ...previous, verified: false });
    setSet(next);
    onChange(next);
    setFocusRevision(value => value + 1);
  };

  const nudge = (dx: number, dy: number, pixels = 1) => {
    if (!activePoint) return;
    const coordinates = nudgeLandmarkBySourcePixels(activePoint, set, dx, dy, pixels);
    updateActive({
      ...coordinates,
      source: 'manual', confidence: .99, visible: true, locked: false, reviewState: 'adjusted', pendingConfirmation: true,
    });
  };

  useEffect(() => {
    if (!activePoint || !activeId || stabilizedSeedsRef.current.has(activeId)) return;
    const stabilized = stabilizeUnreliableSeed(activePoint, focusNeighbours);
    stabilizedSeedsRef.current.add(activeId);
    if (stabilized.x === activePoint.x && stabilized.y === activePoint.y) return;
    publish(set.points.map((point) => point.id === activeId ? stabilized : point), false);
  }, [activeId]);

  useEffect(() => {
    if (!activeRegion || !activePoint) return;
    const closeFeature = /eyes|nose|mouth|lips|ear/.test(activeRegion.id);
    const faceFrame = /frame|forehead/.test(activeRegion.id);
    setZoom(faceFrame ? 1.3 : closeFeature ? 2.35 : 1.75);
  }, [activeRegion?.id]);

  useLayoutEffect(() => {
    if (!focusTarget || summary) return;
    const frame = window.requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      const layer = zoomLayerRef.current;
      if (!viewport || !layer) return;
      const maxLeft = Math.max(0, layer.scrollWidth - viewport.clientWidth);
      const maxTop = Math.max(0, layer.scrollHeight - viewport.clientHeight);
      viewport.scrollTo({
        left: clamp(focusTarget.x * layer.scrollWidth - viewport.clientWidth / 2, 0, maxLeft),
        top: clamp(focusTarget.y * layer.scrollHeight - viewport.clientHeight / 2, 0, maxTop),
        behavior: 'auto',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeId, zoom, summary, viewportSize.width, viewportSize.height, focusRevision]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (alignmentOpen) return;
    if (advancedOpen && event.key === 'Escape') {
      event.preventDefault();
      setAdvancedOpen(false);
      shellRef.current?.focus({ preventScroll: true });
      return;
    }
    if (summary || advancedOpen) return;
    // Native buttons, sliders and selects own their keyboard events. Without
    // this guard, Enter on Undo/Back silently confirmed the current point.
    if ((event.target as HTMLElement).closest('button, input, select, textarea, summary, a, [contenteditable="true"]')) return;
    if (event.key === 'Enter') { event.preventDefault(); advance(); return; }
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = arrows[event.key];
    if (!direction) return;
    event.preventDefault();
    nudge(direction[0], direction[1], event.shiftKey ? 5 : 1);
  };

  const reopenRegion = (pointIds: string[]) => {
    setQueue(pointIds);
    setActiveIndex(0);
    setSummary(false);
    setAdvancedOpen(false);
    window.requestAnimationFrame(() => shellRef.current?.focus());
  };

  const finishView = () => {
    const verified = deriveMappingVerification(set);
    if (!verified.verified) return;
    setSet(verified);
    onChange(verified);
    onComplete();
  };

  const applyAdvancedChange = (next: LandmarkSet) => {
    const normalized = deriveMappingVerification({ ...next, points: next.points.map((point) => {
      const previous = set.points.find((item) => item.id === point.id);
      return previous && (previous.x !== point.x || previous.y !== point.y)
        ? { ...point, pendingConfirmation: true } : point;
    }) });
    setSet(normalized);
    onChange(normalized);
  };

  const renderMarker = (point: LandmarkPoint, active = false, preview = false) => {
    const state = active ? 'active' : isPointReviewed(point, set.verified) ? 'reviewed' : 'upcoming';
    if (!point.visible && !active) return null;
    return (
      <g
        key={point.id}
        transform={`translate(${point.x} ${point.y}) scale(1 ${yScale})`}
        className={`guided-crosshair ${state} ${preview ? 'preview' : ''}`}
        onPointerDown={active && !preview ? (event) => {
          event.preventDefault(); event.stopPropagation();
          setHistory((items) => [...items.slice(-39), { points: set.points, profileDirection: set.profileDirection }]);
          // A tap directly on the marker is an explicit placement too. Users
          // need not move a correctly positioned suggestion just to unlock it.
          moveActiveToClient(event.clientX, event.clientY, false);
          setDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        } : undefined}
      >
        <circle className="guided-crosshair-hit" r={active ? .027 : .018} />
        <circle className="guided-crosshair-ring" r={active ? .017 : .011} />
        <line className="guided-crosshair-line" x1={active ? -.023 : -.015} y1="0" x2={active ? .023 : .015} y2="0" />
        <line className="guided-crosshair-line" x1="0" y1={active ? -.023 : -.015} x2="0" y2={active ? .023 : .015} />
        <title>{landmarkLabel(view, point.id, language)}</title>
      </g>
    );
  };

  if (summary) {
    const resolved = set.points.every((point) => isPointReviewed(point, set.verified));
    return (
      <section ref={shellRef} className="guided-editor glass-card mapping-summary-card" tabIndex={-1}>
        <header className="guided-editor-header">
          <div><span className="guided-kicker">{copy.currentView}</span><h2>{copy.summary}</h2><p>{copy.summaryHelp}</p></div>
          <div className="guided-summary-count"><strong>{reviewed}/{set.points.length}</strong><span>{copy.pointsWord}</span></div>
        </header>
        <div className="mapping-summary-stats">
          <div><strong>{confirmed}</strong><span>{copy.confirmed}</span></div>
          <div><strong>{adjusted}</strong><span>{copy.adjusted}</span></div>
          <div><strong>{unavailable}</strong><span>{copy.unavailableCount}</span></div>
        </div>
        <div className="mapping-summary-layout">
          <div className="mapping-preview">
            <div className="mapping-preview-layer">
              <img src={imageUrl} alt={copy.currentView} draggable={false} />
              <svg viewBox="0 0 1 1" preserveAspectRatio="none">
                {mappingRegionsFor(view).flatMap((region) => region.guideLines.map((line, index) => {
                  const linePoints = line.map((id) => points.get(id)).filter((point): point is LandmarkPoint => Boolean(point?.visible));
                  return linePoints.length > 1 ? <polyline key={`${region.id}-${index}`} points={linePoints.map((point) => `${point.x},${point.y}`).join(' ')} /> : null;
                }))}
                {set.points.map((point) => renderMarker(point, false, true))}
              </svg>
            </div>
          </div>
          <div className="mapping-region-tiles">
            {mappingRegionsFor(view).map((region) => {
              const done = region.pointIds.filter((id) => {
                const point = points.get(id); return Boolean(point && isPointReviewed(point, set.verified));
              }).length;
              return <button type="button" key={region.id} onClick={() => reopenRegion(region.pointIds)}><span>{region.label[language]}</span><small>{done}/{region.pointIds.length} · {copy.reopen}</small></button>;
            })}
          </div>
        </div>
        {!resolved && <p className="mapping-unresolved">{copy.unresolved}</p>}
        <div className="guided-footer-actions">
          <button type="button" className="btn-action" onClick={goBack}>{copy.back}</button>
          <button type="button" className="btn btn-primary" disabled={!resolved} onClick={finishView}>{copy.continue}</button>
        </div>
      </section>
    );
  }

  if (!activePoint || !activeRegion) return null;
  const moved = activePoint.reviewState === 'adjusted';

  const desk = (
    <section ref={shellRef} className="guided-editor glass-card guided-mapping-desk" tabIndex={0} onKeyDown={handleKeyDown} aria-label={copy.mapping}>
      <header className="guided-editor-header">
        {onExit && <button type="button" className="btn-action guided-exit" onClick={onExit}><ArrowLeft size={16} weight="bold" aria-hidden="true" /> {language === 'vi' ? 'Ảnh tải lên' : 'Photos'}</button>}
        <div>
          <span className="guided-kicker">{copy.currentView} · {copy.mapping}</span>
          <h2>{activeRegion.label[language]}</h2>
        </div>
        {set.points.some(point => isAlignableSeed(point, set)) && <button type="button" className="btn-action guided-align-trigger" onClick={() => setAlignmentOpen(true)} title={needsProfileDirection
          ? (language === 'vi' ? 'Đặt hướng ảnh nghiêng bằng 3 mốc dễ tìm' : 'Set profile orientation using 3 easy-to-find points')
          : (language === 'vi' ? 'Căn cả cụm gợi ý bằng 3 mốc dễ tìm' : 'Align distant suggestions using 3 easy-to-find points')}>{needsProfileDirection
            ? (language === 'vi' ? 'Đặt hướng ảnh nghiêng' : 'Set profile orientation')
            : (language === 'vi' ? 'Căn gợi ý' : 'Align suggestions')}</button>}
        <div className="guided-progress-copy">
          <strong>{copy.currentView} {currentNumber} / {queue.length}</strong>
          <span>{copy.overall} {overallReviewed} / {overallTotal}</span>
        </div>
      </header>
      <div className="guided-progress-track"><i style={{ width: `${queue.length ? queueResolved / queue.length * 100 : 100}%` }} /></div>

      <nav className="guided-region-navigation" aria-label={language === 'vi' ? 'Chọn vùng khuôn mặt' : 'Choose facial region'}>
        {mappingRegionsFor(view).map((region) => <button type="button" key={region.id}
          className={region.id === activeRegion.id ? 'active' : ''}
          aria-current={region.id === activeRegion.id ? 'step' : undefined}
          onClick={() => reopenRegion(region.pointIds)}>
          {region.label[language]} <small>{region.pointIds.filter((id) => { const point = points.get(id); return point && isPointReviewed(point, set.verified); }).length}/{region.pointIds.length}</small>
        </button>)}
        <button type="button" onClick={() => setSummary(true)}>{copy.summary}</button>
      </nav>

      <div className="guided-workspace">
        <div className="guided-canvas-column">
          {referenceStageOpen ? <div className="guided-reference-stage">
            <header>
              <div><span className="guided-panel-label">{language === 'vi' ? 'Ảnh mẫu đang mở' : 'Reference in focus'}</span><strong>{landmarkLabel(view, activePoint.id, language)}</strong></div>
              <button type="button" className="btn-action" onClick={() => setReferenceStageOpen(false)}>{language === 'vi' ? 'Quay lại ảnh của tôi' : 'Back to my photo'}</button>
            </header>
            <LandmarkGuide
              view={view}
              landmarkId={activePoint.id}
              language={language}
              facingLeft={view === 'side' && ((points.get('pronasale')?.x ?? 1) < (points.get('tragion')?.x ?? 0))}
              collapsed={false}
              onToggle={() => undefined}
              dualReference
              showPointName
              idSuffix="stage"
            />
          </div> : <div className="guided-viewport" ref={viewportRef}>
            <div
              className="guided-zoom-layer"
              ref={zoomLayerRef}
              style={viewportSize.width && viewportSize.height
                ? { width: `${stageSize.width}px`, height: `${stageSize.height}px` }
                : { width: `${zoom * 100}%` }}
            >
              <img src={imageUrl} alt={copy.currentView} draggable={false} />
              <svg
                ref={svgRef}
                viewBox="0 0 1 1"
                preserveAspectRatio="none"
                onPointerDown={(event) => { if (event.target === event.currentTarget) moveActiveToClient(event.clientX, event.clientY); }}
                onPointerMove={(event) => { if (dragging) moveActiveToClient(event.clientX, event.clientY, false); }}
                onPointerUp={() => setDragging(false)}
                onPointerCancel={() => setDragging(false)}
              >
                {midline && <line className="guided-facial-midline" x1={midline.x} x2={midline.x} y1={midline.top} y2={midline.bottom} />}
                {premapRegions.flatMap((region) => region.guideLines.map((line, index) => {
                  const isCurrentRegion = region.id === activeRegion.id;
                  const linePoints = line
                    .map((id) => points.get(id))
                    .filter((point): point is LandmarkPoint => Boolean(point?.visible && (isCurrentRegion || isPointReviewed(point, set.verified))));
                  return linePoints.length > 1 ? <polyline key={`${region.id}-${index}`} points={linePoints.map((point) => `${point.x},${point.y}`).join(' ')} className={isCurrentRegion ? 'guided-region-line' : 'guided-context-line'} /> : null;
                }))}
                {premapRegions.filter((region) => region.id !== activeRegion.id).flatMap((region) => region.pointIds)
                  .map((id) => points.get(id))
                  .filter((point): point is LandmarkPoint => Boolean(point?.visible && isPointReviewed(point, set.verified)))
                  .map((point) => <circle key={`context-${point.id}`} className="guided-context-node" cx={point.x} cy={point.y} r=".006" />)}
                {regionPoints.filter((point) => point.id !== activeId).map((point) => renderMarker(point))}
                {renderMarker(activePoint, true)}
              </svg>
            </div>
          </div>}
          {!referenceStageOpen && <label className="guided-zoom-control"><span>Zoom {zoom.toFixed(2)}×</span><input type="range" min="1.25" max="2.75" step=".05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>}
        </div>

        <aside className="guided-precision-panel">
          <div className="guided-instruction-card">
            <div className="guided-instruction-copy">
              <h3>{landmarkLabel(view, activePoint.id, language)}</h3>
              {view === 'front' && /_(left|right)$/.test(activePoint.id) && <span className="guided-photo-side">{language === 'vi'
                ? (activePoint.id.endsWith('_left') ? 'Bên trái của ảnh' : 'Bên phải của ảnh')
                : (activePoint.id.endsWith('_left') ? 'Left side of your photo' : 'Right side of your photo')}</span>}
              <p>{landmarkPlacementInstruction(view, activePoint.id, language)}</p>
              {activePoint.source === 'template' && <p className="guided-placement-required" role="status">{language === 'vi'
                ? 'Hãy tự đặt mốc này, hoặc chọn “Không nhìn thấy”.'
                : 'Place this point manually, or choose “Not visible”.'}</p>}
            </div>
          </div>
          <LandmarkGuide
            view={view}
            landmarkId={activePoint.id}
            language={language}
            facingLeft={view === 'side' && ((points.get('pronasale')?.x ?? 1) < (points.get('tragion')?.x ?? 0))}
            collapsed={guideCollapsed}
            onToggle={() => setGuideCollapsed((value) => !value)}
            compact
            dualReference
            stageOpen={referenceStageOpen}
            onStageToggle={() => setReferenceStageOpen((value) => !value)}
            idSuffix="dock"
          />
          <div className="guided-fine-adjustment"><div><span className="guided-panel-label">{language === 'vi' ? 'Ảnh của bạn · 5×' : 'Your photo · 5×'}</span>
            <div
              className="guided-loupe"
              style={{
                '--guided-loupe-aspect': GUIDED_LOUPE_ASPECT_RATIO,
                '--guided-loupe-compact-width': `${GUIDED_LOUPE_COMPACT_WIDTH_PX}px`,
                backgroundImage: `url(${imageUrl})`,
                backgroundPosition: `${loupePosition.xPercent}% ${loupePosition.yPercent}%`,
              } as React.CSSProperties}
            ><i /><b /></div>
          </div>
          <div className="guided-nudge-panel">
            <span className="guided-panel-label">{copy.nudge}</span>
            <div className="nudge-grid">
              <button type="button" aria-label={language === 'vi' ? 'Dịch lên' : 'Nudge up'} onClick={() => nudge(0, -1)}><ArrowUp size={18} weight="bold" aria-hidden="true" /></button>
              <button type="button" aria-label={language === 'vi' ? 'Dịch trái' : 'Nudge left'} onClick={() => nudge(-1, 0)}><ArrowLeft size={18} weight="bold" aria-hidden="true" /></button>
              <button type="button" aria-label={language === 'vi' ? 'Dịch phải' : 'Nudge right'} onClick={() => nudge(1, 0)}><ArrowRight size={18} weight="bold" aria-hidden="true" /></button>
              <button type="button" aria-label={language === 'vi' ? 'Dịch xuống' : 'Nudge down'} onClick={() => nudge(0, 1)}><ArrowDown size={18} weight="bold" aria-hidden="true" /></button>
            </div>
            <strong>{copy.pixel}</strong>
          </div>
          </div>
        </aside>
      </div>
      <footer className="guided-desk-footer">
        {unavailableNotice && <p className="guided-unavailable-note" role="status"><strong>{unavailableNotice}:</strong> {copy.unavailableHelp}</p>}
        <div className="guided-desk-actions">
          <button type="button" className="btn-action guided-back-action" onClick={goBack}><ArrowLeft size={16} weight="bold" aria-hidden="true" /> {copy.back}</button>
          <button type="button" className="btn-action guided-undo-action" onClick={undo} disabled={!history.length}>{copy.undo}</button>
          <button type="button" className="btn-action unavailable-action" onClick={markUnavailable}>{copy.unavailable}</button>
          <button type="button" className="btn-action guided-advanced-toggle" onClick={() => setAdvancedOpen(true)}>{copy.advanced}</button>
          <button type="button" className="btn btn-primary" disabled={activePoint.source === 'template'} onClick={advance}>{activePoint.source === 'template'
            ? (language === 'vi' ? 'Đặt mốc trên ảnh' : 'Place point on photo')
            : <>{moved ? copy.save : copy.right} <ArrowRight size={16} weight="bold" aria-hidden="true" /></>}</button>
        </div>
      </footer>
      {advancedOpen && <div className="guided-advanced-overlay">
        <header><h2>{copy.advanced}</h2><button type="button" className="btn-action" onClick={() => setAdvancedOpen(false)}>← {copy.mapping}</button></header>
        <p>{copy.advancedHelp}</p>
        <LandmarkEditor view={view} imageUrl={imageUrl} initial={set} language={language} onChange={applyAdvancedChange} advancedOnly />
      </div>}
      {alignmentOpen && <Modal overlayClassName="seed-alignment-overlay" labelledBy="seed-alignment-title" dismissOnBackdrop={false} onDismiss={() => setAlignmentOpen(false)}>
        <SeedAlignment view={view} initial={set} imageUrl={imageUrl} language={language}
          onCancel={() => { setAlignmentOpen(false); window.requestAnimationFrame(() => shellRef.current?.querySelector<HTMLButtonElement>('.guided-align-trigger')?.focus()); }}
          onApply={next => {
            setHistory(items => [...items.slice(-39), { points: set.points, profileDirection: set.profileDirection }]);
            setSet(next); onChange(next); setAlignmentOpen(false); setFocusRevision(value => value + 1);
            window.requestAnimationFrame(() => shellRef.current?.focus({ preventScroll: true }));
          }} />
      </Modal>}
    </section>
  );
  // Escape animated application ancestors so the desk is sized to the actual
  // viewport, not a transformed parent. Summary remains in the normal page.
  return typeof document === 'undefined' ? desk : createPortal(desk, document.body);
};
