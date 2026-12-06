import React, { useEffect, useRef, useState } from 'react';
import type { ViewKind } from '../types';
import { landmarkLabel } from '../services/landmarkSchema';
import {
  type GuideDiagramKind,
  type LandmarkGuideDefinition,
  guideFor,
  referenceCropFor,
  referenceOverviewFor,
} from '../services/landmarkGuide';

export interface LandmarkGuideProps {
  showPointName?: boolean;
  view: ViewKind;
  landmarkId: string;
  language: 'en' | 'vi';
  collapsed: boolean;
  onToggle: () => void;
  facingLeft?: boolean;
  compact?: boolean;
  dualReference?: boolean;
  onStageToggle?: () => void;
  stageOpen?: boolean;
  idSuffix?: string;
}

export function guideTextFor(
  definition: LandmarkGuideDefinition,
  language: 'en' | 'vi',
): { lookFor: string; avoid: string } {
  return language === 'vi'
    ? { lookFor: definition.lookFor.vi, avoid: definition.avoid.vi }
    : { lookFor: definition.lookFor.en, avoid: definition.avoid.en };
}

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

const VI_REGION_LABELS: Record<string, string> = {
  Face: 'Khuôn mặt',
  Profile: 'Góc nghiêng',
  'Face frame': 'Khung khuôn mặt',
  'Brows & facial center': 'Chân mày & tâm mặt',
  Eyes: 'Mắt',
  Nose: 'Mũi',
  Mouth: 'Miệng',
  'Jaw & neck': 'Hàm & cổ',
  Ears: 'Tai',
  'Forehead & eye': 'Trán & mắt',
  'Ear references': 'Mốc tham chiếu tai',
  'Lips & chin': 'Môi & cằm',
};

function svgPoint(definition: LandmarkGuideDefinition): { x: number; y: number } {
  if (!definition.marker) return { x: 50, y: 37 };
  return {
    x: clamp(definition.marker.x, 0, 1) * 100,
    y: clamp(definition.marker.y, 0, 1) * 74,
  };
}

function contextDots(context: LandmarkGuideDefinition[]): React.ReactNode {
  return context.filter(definition => definition.marker !== null).map((definition) => {
    const point = svgPoint(definition);
    return <circle key={definition.id} className="guide-context-point" cx={point.x} cy={point.y} r="1.45" />;
  });
}

function activeMarker(definition: LandmarkGuideDefinition): React.ReactNode {
  if (!definition.marker) return null;
  const point = svgPoint(definition);
  return (
    <g className="guide-active-point" transform={`translate(${point.x} ${point.y})`}>
      <circle r="4.2" />
      <circle className="guide-active-ring" r="2.8" />
      <line x1="-7" y1="0" x2="7" y2="0" />
      <line x1="0" y1="-7" x2="0" y2="7" />
    </g>
  );
}

function renderFrontFace(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M50 4 C26 4 13 21 16 44 C18 62 31 70 50 72 C69 70 82 62 84 44 C87 21 74 4 50 4Z" />
      <path className="guide-region" d="M22 25 Q35 18 47 25 L50 28 L53 25 Q65 18 78 25 L76 34 Q65 39 53 34 L50 31 L47 34 Q35 39 24 34Z" />
      <path className="guide-region" d="M40 39 Q50 34 60 39 L57 54 Q50 59 43 54Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderSideProfile(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M31 5 Q55 1 65 10 Q69 17 67 23 Q74 27 78 34 L91 39 L80 44 Q78 50 73 54 Q70 63 57 68 Q42 72 25 67 Q17 62 20 52 Q23 44 28 37 Q30 26 27 18Z" />
      <path className="guide-region" d="M63 22 Q70 25 78 34 L91 39 L80 44 L68 42Z" />
      <path className="guide-region" d="M52 53 Q64 57 73 54 Q70 63 57 68 L45 65Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderEyePair(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M8 37 Q25 16 42 37 Q25 54 8 37Z M58 37 Q75 16 92 37 Q75 54 58 37Z" />
      <circle className="guide-region" cx="25" cy="37" r="7" />
      <circle className="guide-region" cx="75" cy="37" r="7" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderNoseFront(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M43 8 Q50 4 57 8 L59 46 Q65 51 68 56 Q60 63 50 64 Q40 63 32 56 Q35 51 41 46Z" />
      <path className="guide-region" d="M42 45 Q50 49 58 45 L66 56 Q58 62 50 62 Q42 62 34 56Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderNoseSide(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M34 10 Q53 7 62 17 L64 29 L78 39 L64 44 Q60 51 52 56 L42 54 L36 42Z" />
      <path className="guide-region" d="M62 19 L64 29 L78 39 L64 44 L58 34Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderMouthFront(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M10 37 Q30 15 50 20 Q70 15 90 37 Q70 59 50 54 Q30 59 10 37Z" />
      <path className="guide-region" d="M23 37 Q37 27 50 34 Q63 27 77 37 Q63 47 50 41 Q37 47 23 37Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderMouthSide(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M25 9 Q52 4 63 20 L65 30 L83 38 L66 43 Q66 55 55 63 Q42 69 27 62 L22 45Z" />
      <path className="guide-region" d="M62 31 L83 38 L66 43 L53 39Z" />
      <path className="guide-region" d="M54 43 Q64 50 66 55 Q58 61 49 61Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderJawFront(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M14 13 Q50 1 86 13 L82 52 Q69 68 50 72 Q31 68 18 52Z" />
      <path className="guide-region" d="M18 50 Q30 59 50 63 Q70 59 82 50 L78 61 Q65 72 50 73 Q35 72 22 61Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderJawSide(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M26 10 Q55 5 65 22 L83 37 Q75 43 67 45 Q66 57 55 64 Q39 72 24 63 L20 45Z" />
      <path className="guide-region" d="M20 45 Q45 49 67 45 Q66 57 55 64 Q39 72 24 63Z" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderEar(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  return (
    <g>
      <path className="guide-face-outline" d="M24 9 Q8 10 11 38 Q12 61 28 62 Q38 60 34 45 Q29 34 24 28 Q20 22 25 18 Q31 16 31 25" />
      <path className="guide-region" d="M22 20 Q15 20 17 36 Q18 51 25 52 Q29 50 26 41 L21 32 Q19 27 23 25 L28 30" />
      {contextDots(context)}
      {activeMarker(definition)}
    </g>
  );
}

function renderDiagram(definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]): React.ReactNode {
  const renderers: Record<GuideDiagramKind, (definition: LandmarkGuideDefinition, context: LandmarkGuideDefinition[]) => React.ReactNode> = {
    'front-face': renderFrontFace,
    'side-profile': renderSideProfile,
    'eye-pair': renderEyePair,
    'nose-front': renderNoseFront,
    'nose-side': renderNoseSide,
    'mouth-front': renderMouthFront,
    'mouth-side': renderMouthSide,
    'jaw-front': renderJawFront,
    'jaw-side': renderJawSide,
    ear: renderEar,
  };
  return renderers[definition.diagram](definition, context);
}

export const LandmarkGuide: React.FC<LandmarkGuideProps> = ({
  view,
  landmarkId,
  language,
  collapsed,
  onToggle,
  facingLeft = false,
  compact = false,
  showPointName = false,
  dualReference = false,
  onStageToggle,
  stageOpen = false,
  idSuffix,
}) => {
  const definition = guideFor(view, landmarkId);
  const referenceImageRef = useRef<HTMLImageElement>(null);
  const [referenceStatus, setReferenceStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [overview, setOverview] = useState(false);
  const { lookFor, avoid } = guideTextFor(definition, language);
  const context = definition.contextIds.map((id) => guideFor(view, id));
  const contextLabels = context.slice(0, 2);
  const guideId = `landmark-guide-${view}-${landmarkId.replace(/[^a-z0-9_-]/gi, '-')}${idSuffix ? `-${idSuffix.replace(/[^a-z0-9_-]/gi, '-')}` : ''}`;
  const isVietnamese = language === 'vi';
  const regionLabel = isVietnamese ? (VI_REGION_LABELS[definition.region] ?? definition.region) : definition.region;
  const calibrated = definition.marker !== null;
  const referenceCrop = calibrated
    ? (overview ? referenceOverviewFor(definition) : referenceCropFor(definition))
    : referenceOverviewFor({ ...definition, marker: { x: .5, y: .5 } });
  const closeupCrop = calibrated ? referenceCropFor(definition) : referenceCrop;
  const overviewCrop = calibrated
    ? referenceOverviewFor(definition)
    : referenceOverviewFor({ ...definition, marker: { x: .5, y: .5 } });

  const renderReferencePlate = (
    crop: typeof referenceCrop,
    mode: 'overview' | 'closeup',
    attachRef = false,
  ) => <div
    className={`landmark-guide-reference reference-${mode}`}
    id={attachRef ? `${guideId}-reference` : undefined}
    key={mode}
    data-reference-mode={mode}
    data-reference-status={referenceStatus}
    data-reference-zoom={crop.zoom.toFixed(2)}
    data-reference-calibrated={calibrated}
    data-approximate={definition.approximate || undefined}
  >
    <span className="landmark-guide-reference-label" aria-hidden="true">{mode === 'overview'
      ? (isVietnamese ? 'Toàn mặt' : 'Full face')
      : (isVietnamese ? 'Cận cảnh' : 'Close-up')}</span>
    <div className="landmark-guide-reference-plate" style={view === 'side' && facingLeft ? { transform: 'scaleX(-1)' } : undefined}>
      <img
        ref={attachRef ? referenceImageRef : undefined}
        data-reference-image="true"
        src={definition.referenceAsset}
        alt={`${landmarkLabel(view, landmarkId, language)} ${isVietnamese ? 'trên ảnh tham chiếu' : 'on the reference portrait'}${dualReference ? (mode === 'overview' ? `, ${isVietnamese ? 'toàn mặt' : 'full face'}` : `, ${isVietnamese ? 'cận cảnh' : 'close-up'}`) : ''}`}
        draggable={false}
        style={{
          width: `${crop.imageWidthPercent}%`,
          height: `${crop.imageHeightPercent}%`,
          left: `${crop.imageLeftPercent}%`,
          top: `${crop.imageTopPercent}%`,
        }}
        onLoad={() => setReferenceStatus('loaded')}
        onError={() => setReferenceStatus('error')}
      />
      {calibrated && <span
        className="landmark-guide-reticle"
        style={{ left: `${crop.markerXPercent}%`, top: `${crop.markerYPercent}%` }}
      ><i /><b /></span>}
    </div>
    {attachRef && referenceStatus === 'loading' && <span className="landmark-guide-reference-status" role="status">{isVietnamese ? 'Đang tải ảnh tham chiếu…' : 'Loading reference image…'}</span>}
    {attachRef && referenceStatus === 'error' && <span className="landmark-guide-reference-status is-error" role="alert">{isVietnamese ? 'Không tải được ảnh mẫu. Xem mẹo đặt mốc; nếu không rõ vị trí, chọn “Không nhìn thấy”.' : 'Reference image unavailable. Check placement tips; if the location is unclear, choose “Not visible”.'}</span>}
  </div>;

  useEffect(() => {
    const image = referenceImageRef.current;
    setReferenceStatus(image?.complete ? (image.naturalWidth > 0 ? 'loaded' : 'error') : 'loading');
  }, [definition.referenceAsset, collapsed]);

  return (
    <section className={`landmark-guide${collapsed ? ' is-collapsed' : ''}`} aria-label={isVietnamese ? 'Ảnh tham chiếu vị trí mốc' : 'Landmark placement reference'}>
      <div className="landmark-guide-header">
        <div>
          <span className="landmark-guide-eyebrow">{overview
            ? (isVietnamese ? 'Ảnh mẫu toàn mặt' : 'Full-face reference')
            : (isVietnamese ? 'Ảnh mẫu vị trí mốc' : 'Placement close-up')}</span>
          <strong>{showPointName ? landmarkLabel(view, landmarkId, language) : regionLabel}</strong>
        </div>
        {!compact && <button
          type="button"
          className="landmark-guide-toggle"
          aria-expanded={!collapsed}
          aria-controls={collapsed ? undefined : guideId}
          onClick={onToggle}
        >
          {collapsed
            ? (isVietnamese ? 'Hiện ảnh mẫu' : 'Show reference')
            : (isVietnamese ? 'Ẩn ảnh mẫu' : 'Hide reference')}
        </button>}
      </div>
      {!collapsed && (
        <div id={guideId} className="landmark-guide-body">
          <div className="landmark-guide-diagram-wrap">
            {dualReference
              ? <div className="landmark-guide-reference-pair">
                {renderReferencePlate(closeupCrop, 'closeup', true)}
                {renderReferencePlate(overviewCrop, 'overview')}
              </div>
              : renderReferencePlate(referenceCrop, overview ? 'overview' : 'closeup', true)}
            {calibrated && !dualReference && <button type="button" className="landmark-guide-full-reference" aria-pressed={overview}
              aria-controls={`${guideId}-reference`} onClick={() => setOverview(value => !value)}>
              {overview
                ? (isVietnamese ? 'Xem cận cảnh mốc' : 'Show point close-up')
                : (isVietnamese ? 'Xem vị trí trên toàn mặt' : 'Locate on full face')}
            </button>}
            {onStageToggle && <button type="button" className="landmark-guide-stage-toggle" aria-pressed={stageOpen} onClick={onStageToggle}>
              {stageOpen
                ? (isVietnamese ? 'Quay lại ảnh của tôi' : 'Back to my photo')
                : (isVietnamese ? 'Mở ảnh mẫu lớn' : 'Open large reference')}
            </button>}
            {!compact && <div className="landmark-guide-context-labels" aria-hidden="true">
              {contextLabels.map((item) => <span key={item.id}>{landmarkLabel(view, item.id, language)}</span>)}
            </div>}
          </div>
          {definition.approximate && <p className="landmark-guide-approximate">{isVietnamese ? 'Mốc bề mặt ước lượng. Nếu không thấy rõ, chọn “Không nhìn thấy”.' : 'Approximate surface landmark. If unclear, choose “Not visible”.'}</p>}
          {!calibrated && <p className="landmark-guide-approximate">{isVietnamese
            ? 'Điểm tham chiếu chưa được hiệu chỉnh. Hãy dùng hướng dẫn giải phẫu và tự đặt mốc trên ảnh của bạn.'
            : 'Reference point not calibrated. Use the anatomical instructions and place it directly on your photo.'}</p>}
          {compact ? <details className="landmark-guide-extra"><summary>{isVietnamese ? 'Mẹo đặt mốc' : 'Placement tips'}</summary><p>{lookFor}</p><p><strong>{isVietnamese ? 'Tránh:' : 'Avoid:'}</strong> {avoid}</p></details> : <div className="landmark-guide-copy" aria-live="polite">
            <p className="landmark-guide-cue"><strong>{isVietnamese ? 'Tìm:' : 'Look for:'}</strong> {lookFor}</p>
            <p className="landmark-guide-cue"><strong>{isVietnamese ? 'Tránh:' : 'Avoid:'}</strong> {avoid}</p>
            {calibrated && <small className="landmark-guide-disclaimer">{isVietnamese ? 'Căn giao điểm chữ thập trên ảnh của bạn giống đúng vị trí trắng ở ảnh mẫu.' : 'Match the crosshair intersection on your photo to the white center shown here.'}</small>}
          </div>}
        </div>
      )}
    </section>
  );
};
