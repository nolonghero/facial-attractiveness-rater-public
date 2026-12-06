import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LandmarkPoint, LandmarkSet, ViewKind } from '../types';
import { isPointReviewed, mappingRegionsFor } from '../services/mappingGuide';

export interface FaceMapSignatureProps {
  landmarks: Record<ViewKind, LandmarkSet>;
  language: 'en' | 'vi';
  initialView?: ViewKind;
  compact?: boolean;
  variant?: 'summary' | 'report';
  highlightRegionId?: string;
}

export interface FaceMapSignaturePath {
  view: ViewKind;
  regionId: string;
  points: Array<Pick<LandmarkPoint, 'id' | 'x' | 'y'>>;
}

/**
 * Reduces the approved mapping guide lines to reviewed, visible landmark
 * paths. Keeping this pure makes it straightforward to prove that the branded
 * canvas never invents coordinates or relationships.
 */
export function faceMapSignaturePaths(view: ViewKind, set: LandmarkSet): FaceMapSignaturePath[] {
  const points = new Map(
    set.points
      .filter((point) => point.visible && isPointReviewed(point, set.verified))
      .map((point) => [point.id, point]),
  );

  return mappingRegionsFor(view).flatMap((region) => region.guideLines.flatMap((line) => {
    const paths: FaceMapSignaturePath[] = [];
    let contiguous: Array<Pick<LandmarkPoint, 'id' | 'x' | 'y'>> = [];
    const flush = () => {
      if (contiguous.length > 1) paths.push({ view, regionId: region.id, points: contiguous });
      contiguous = [];
    };

    line.forEach((id) => {
      const point = points.get(id);
      if (!point) {
        flush();
        return;
      }
      contiguous.push({ id: point.id, x: point.x, y: point.y });
    });
    flush();
    return paths;
  }));
}

interface CanvasPanel {
  view: ViewKind;
  set: LandmarkSet;
  x: number;
  y: number;
  width: number;
  height: number;
  active: boolean;
}

function fitLandmarks(panel: CanvasPanel) {
  const padding = Math.max(18, Math.min(panel.width, panel.height) * .09);
  const availableWidth = Math.max(1, panel.width - padding * 2);
  const availableHeight = Math.max(1, panel.height - padding * 2);
  const sourceAspect = panel.set.imageWidth > 0 && panel.set.imageHeight > 0
    ? panel.set.imageWidth / panel.set.imageHeight
    : 1;
  let width = availableWidth;
  let height = width / sourceAspect;
  if (height > availableHeight) {
    height = availableHeight;
    width = height * sourceAspect;
  }
  const left = panel.x + (panel.width - width) / 2;
  const top = panel.y + (panel.height - height) / 2;
  return {
    point: (x: number, y: number) => ({ x: left + x * width, y: top + y * height }),
    left,
    top,
    width,
    height,
  };
}

export function drawFaceMapSignature(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  panels: CanvasPanel[],
  highlightRegionId?: string,
) {
  const colors = {
    background: '#ffffff',
    frame: '#d9dee7',
    line: '#929baa',
    active: '#2455f5',
    point: '#0b0d12',
    muted: '#a7aebb',
  };

  context.clearRect(0, 0, width, height);
  context.fillStyle = colors.background;
  context.fillRect(0, 0, width, height);

  panels.forEach((panel) => {
    const fitted = fitLandmarks(panel);
    const paths = faceMapSignaturePaths(panel.view, panel.set);
    const reviewedPoints = panel.set.points.filter((point) => point.visible && isPointReviewed(point, panel.set.verified));

    context.save();
    context.strokeStyle = panel.active ? colors.active : colors.frame;
    context.lineWidth = panel.active ? 1.5 : 1;
    context.strokeRect(panel.x + .5, panel.y + .5, panel.width - 1, panel.height - 1);

    paths.forEach((path) => {
      context.beginPath();
      path.points.forEach((point, index) => {
        const projected = fitted.point(point.x, point.y);
        if (index === 0) context.moveTo(projected.x, projected.y);
        else context.lineTo(projected.x, projected.y);
      });
      const highlighted = Boolean(highlightRegionId && path.regionId === highlightRegionId);
      context.strokeStyle = highlighted ? colors.active : colors.line;
      context.lineWidth = highlighted ? 2.25 : (panel.active ? 1.45 : 1.15);
      context.lineJoin = 'round';
      context.lineCap = 'round';
      context.stroke();
    });

    const highlightedPointIds = highlightRegionId
      ? new Set(mappingRegionsFor(panel.view).find((region) => region.id === highlightRegionId)?.pointIds ?? [])
      : null;
    reviewedPoints.forEach((point) => {
      const projected = fitted.point(point.x, point.y);
      context.fillStyle = highlightedPointIds?.has(point.id)
        ? colors.active
        : point.reviewState === 'unavailable' ? colors.muted : colors.point;
      context.beginPath();
      context.arc(projected.x, projected.y, highlightedPointIds?.has(point.id) ? 2.4 : (panel.active ? 1.8 : 1.45), 0, Math.PI * 2);
      context.fill();
    });
    context.restore();
  });
}

export const FaceMapSignature: React.FC<FaceMapSignatureProps> = ({
  landmarks,
  language,
  initialView = 'front',
  compact = false,
  variant = 'summary',
  highlightRegionId,
}) => {
  const [activeView, setActiveView] = useState<ViewKind>(initialView);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const vi = language === 'vi';
  const visibleCounts = useMemo(() => ({
    front: landmarks.front.points.filter((point) => point.visible && isPointReviewed(point, landmarks.front.verified)).length,
    side: landmarks.side.points.filter((point) => point.visible && isPointReviewed(point, landmarks.side.verified)).length,
  }), [landmarks]);

  useEffect(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    if (!frame || !canvas || typeof ResizeObserver === 'undefined') return;
    let animationFrame = 0;

    const render = () => {
      animationFrame = 0;
      const rect = frame.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const ratio = Math.max(1, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const singleView = compact || width < 460;
      const gap = singleView ? 0 : 10;
      const views: ViewKind[] = singleView ? [activeView] : ['front', 'side'];
      const panelWidth = (width - gap * (views.length - 1)) / views.length;
      drawFaceMapSignature(context, width, height, views.map((view, index) => ({
        view,
        set: landmarks[view],
        x: index * (panelWidth + gap),
        y: 0,
        width: panelWidth,
        height,
        active: compact || view === activeView,
      })), highlightRegionId);
    };
    const schedule = () => {
      if (!animationFrame) animationFrame = window.requestAnimationFrame(render);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(frame);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', schedule);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, [activeView, compact, highlightRegionId, landmarks]);

  const title = vi ? 'Chữ ký bản đồ khuôn mặt' : 'Face map signature';
  const description = vi
    ? `Góc đang chọn: ${activeView === 'front' ? 'chính diện' : 'góc nghiêng'}. Bản vẽ chỉ dùng các mốc đã xác nhận: ${visibleCounts.front} chính diện và ${visibleCounts.side} góc nghiêng.`
    : `Selected view: ${activeView}. Drawing from verified landmarks only: ${visibleCounts.front} front and ${visibleCounts.side} side.`;

  return <section className={`face-map-signature${compact ? ' is-compact' : ''} face-map-signature--${variant}`} aria-label={title}>
    <header className="face-map-signature-head">
      <div><span>{vi ? 'Bản đồ đã xác nhận' : 'Verified map'}</span><strong>{title}</strong></div>
      <i className="face-map-mark" aria-hidden="true" />
    </header>
    <div className="face-map-switch" role="group" aria-label={vi ? 'Chọn góc bản đồ' : 'Choose map view'}>
      {(['front', 'side'] as const).map((view) => <button
        type="button"
        key={view}
        className={activeView === view ? 'active' : ''}
        aria-pressed={activeView === view}
        onClick={() => setActiveView(view)}
      >{view === 'front' ? (vi ? 'Chính diện' : 'Front') : (vi ? 'Góc nghiêng' : 'Side')}</button>)}
    </div>
    <div className="face-map-canvas-frame" ref={frameRef}>
      <canvas ref={canvasRef} role="img" aria-label={`${title}. ${description}`}>{description}</canvas>
      {!compact && <div className="face-map-view-labels" aria-hidden="true"><span>{vi ? 'Chính diện' : 'Front'}</span><span>{vi ? 'Góc nghiêng' : 'Side'}</span></div>}
    </div>
    <p className="face-map-description" aria-live="polite">{description}</p>
  </section>;
};
