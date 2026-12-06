import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LandmarkPoint, LandmarkSet, Measurement, ViewKind } from '../types';
import { landmarkLabel, landmarkPlacementInstruction } from '../services/landmarkSchema';
import { calculateViewMeasurements, measurementDefinitionsFor } from '../services/measurementEngine';
import { measurementLabel } from '../services/measurementLabels';
import { deriveMappingVerification } from '../services/mappingGuide';
import { formatMeasurement } from '../services/measurementDisplay';

interface LandmarkEditorProps {
  view: ViewKind;
  imageUrl: string;
  initial: LandmarkSet;
  language: 'en' | 'vi';
  onChange: (set: LandmarkSet) => void;
  advancedOnly?: boolean;
}

const GUIDE_LINES: Record<ViewKind, string[][]> = {
  front: [
    ['trichion', 'glabella', 'subnasale', 'menton'],
    ['exocanthion_left', 'endocanthion_left', 'endocanthion_right', 'exocanthion_right'],
    ['zygion_left', 'zygion_right'],
    ['alare_left', 'alare_right'],
    ['cheilion_left', 'cheilion_right'],
    ['gonion_left', 'menton', 'gonion_right'],
  ],
  side: [
    ['trichion', 'forehead_upper', 'glabella', 'nasion', 'pronasale', 'subnasale', 'labiale_superius', 'labiale_inferius', 'pogonion', 'menton'],
    ['porion', 'orbitale'],
    ['tragion', 'gonion', 'menton'],
    ['pronasale', 'pogonion'],
    ['submental', 'cervical'],
  ],
};

const AUTO_FOCUS_ZOOM = 1.5;


function measurementPlacementSummary(measurement: ReturnType<typeof measurementDefinitionsFor>[number] | undefined, language: 'en' | 'vi'): string {
  if (!measurement) return '';
  if (language === 'vi') {
    if (measurement.unit === 'degree') return 'Đây là phép đo góc. Đặt chính xác các điểm cuối và điểm tạo góc trước khi đọc giá trị.';
    if (measurement.unit === 'percent') return 'Đây là tỷ lệ phần trăm. Đặt các mốc trên đúng ranh giới giải phẫu để giữ tử số và chiều cao tham chiếu chính xác.';
    return 'Đây là phép đo tỷ lệ. Đặt tất cả mốc trước, sau đó kiểm tra lại hai đoạn tham chiếu khi đường màu hồng di chuyển.';
  }
  if (measurement.unit === 'degree') return 'This is an angle measurement. Place the endpoints and the angle-defining point precisely before reading the value.';
  if (measurement.unit === 'percent') return 'This is a percentage measurement. Put every anchor on its anatomical boundary so the measured segment and reference height are accurate.';
  if (measurement.unit === 'normalized_distance') return measurement.view === 'front'
    ? 'This distance is divided by pupil distance. Check the pupils and the midline anchors.'
    : 'This distance is divided by facial height. Positive profile-line positions are in front of the line; negative positions are behind it.';
  return 'This is a proportional measurement. Place every required anchor, then recheck the compared segments while the magenta line updates.';
}

export const LandmarkEditor: React.FC<LandmarkEditorProps> = ({ view, imageUrl, initial, language, onChange, advancedOnly = false }) => {
  const measurementDefinitions = useMemo(() => measurementDefinitionsFor(view), [view]);
  const [set, setSet] = useState(initial);
  const [history, setHistory] = useState<LandmarkPoint[][]>([]);
  const [measurementId, setMeasurementId] = useState(measurementDefinitions[0]?.id ?? '');
  const [showAllAnchors, setShowAllAnchors] = useState(false);
  const [showConnectedMap, setShowConnectedMap] = useState(false);
  const firstMeasurementPoint = measurementDefinitions[0]?.pointIds[0];
  const [selectedId, setSelectedId] = useState(firstMeasurementPoint ?? initial.points[0]?.id ?? null);
  const [focusTargetId, setFocusTargetId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const zoomLayerRef = useRef<HTMLDivElement>(null);
  const automaticInitialRef = useRef(initial);
  useEffect(() => { setSet(initial); }, [initial]);

  // The parent receives every drag as a new `initial` object.  That object is
  // the editor's persisted value, not a request to reset the editor UI; if it
  // were in this dependency list, dragging one anchor would jump back to the
  // first ratio and clear the connected-map/zoom controls.  A fresh editor is
  // mounted whenever a new mapping begins, so initialize once per view.
  useEffect(() => {
    setSet(initial);
    setHistory([]);
    const firstMeasurement = measurementDefinitions[0];
    setMeasurementId(firstMeasurement?.id ?? '');
    setSelectedId(firstMeasurement?.pointIds[0] ?? initial.points[0]?.id ?? null);
    setFocusTargetId(null);
    setShowAllAnchors(false);
    setShowConnectedMap(false);
    setZoom(1);
  }, [measurementDefinitions]);

  const points = useMemo(() => new Map(set.points.map((point) => [point.id, point])), [set.points]);
  const selectedMeasurement = measurementDefinitions.find((measurement) => measurement.id === measurementId) ?? measurementDefinitions[0];
  const focusedPointIds = useMemo(() => new Set(selectedMeasurement?.pointIds ?? []), [selectedMeasurement]);
  const displayedPoints = showAllAnchors ? set.points : set.points.filter((point) => focusedPointIds.has(point.id));
  const liveMeasurement = useMemo(
    () => calculateViewMeasurements(view, set).find((measurement) => measurement.id === selectedMeasurement?.id),
    [view, set, selectedMeasurement],
  );
  const selected = selectedId ? points.get(selectedId) : undefined;
  const focusPoint = useMemo(() => {
    const selectedFocus = focusTargetId && focusedPointIds.has(focusTargetId) ? points.get(focusTargetId) : undefined;
    if (selectedFocus?.visible) return selectedFocus;
    const visibleMeasurementPoints = (selectedMeasurement?.pointIds ?? [])
      .map((id) => points.get(id))
      .filter((point): point is LandmarkPoint => Boolean(point?.visible));
    if (!visibleMeasurementPoints.length) return selected;
    return visibleMeasurementPoints.reduce((center, point) => ({
      x: center.x + point.x / visibleMeasurementPoints.length,
      y: center.y + point.y / visibleMeasurementPoints.length,
    }), { x: 0, y: 0 });
  }, [focusTargetId, focusedPointIds, points, selected, selectedMeasurement]);
  const uncertainCount = set.points.filter((point) => point.confidence < .7 || point.source === 'template').length;
  const focusedUncertainCount = displayedPoints.filter((point) => point.confidence < .7 || point.source === 'template').length;
  const measurementIndex = Math.max(0, measurementDefinitions.findIndex((measurement) => measurement.id === selectedMeasurement?.id));
  const markerYScale = set.imageHeight > 0 ? set.imageWidth / set.imageHeight : 1;
  const meshPath = useMemo(() => {
    if (!set.rawMesh?.length || !set.topology?.length) return '';
    return set.topology.flatMap(([start, end]) => {
      const a = set.rawMesh?.[start];
      const b = set.rawMesh?.[end];
      if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return [];
      return [`M ${a.x} ${a.y} L ${b.x} ${b.y}`];
    }).join(' ');
  }, [set.rawMesh, set.topology]);

  useEffect(() => {
    if (!showAllAnchors && selectedMeasurement && (!selectedId || !focusedPointIds.has(selectedId))) {
      setSelectedId(selectedMeasurement.pointIds[0] ?? null);
    }
  }, [focusedPointIds, selectedId, selectedMeasurement, showAllAnchors]);

  // Selecting a ratio should take the user to its feature instead of leaving
  // them to hunt for it in a full-face canvas. The zoom remains adjustable.
  useEffect(() => {
    if (!selectedMeasurement) return;
    setZoom((current) => Math.max(current, AUTO_FOCUS_ZOOM));
  }, [selectedMeasurement?.id]);

  useEffect(() => {
    if (!focusPoint) return;
    const frame = window.requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      const layer = zoomLayerRef.current;
      if (!viewport || !layer) return;
      const maxLeft = Math.max(0, layer.scrollWidth - viewport.clientWidth);
      const maxTop = Math.max(0, layer.scrollHeight - viewport.clientHeight);
      viewport.scrollTo({
        left: Math.max(0, Math.min(maxLeft, focusPoint.x * layer.scrollWidth - viewport.clientWidth / 2)),
        top: Math.max(0, Math.min(maxTop, focusPoint.y * layer.scrollHeight - viewport.clientHeight / 2)),
        behavior: 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusTargetId, selectedMeasurement?.id, zoom]);

  const focusFeature = () => {
    setZoom((current) => Math.max(current, AUTO_FOCUS_ZOOM));
    window.requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      const layer = zoomLayerRef.current;
      if (!viewport || !layer || !focusPoint) return;
      const maxLeft = Math.max(0, layer.scrollWidth - viewport.clientWidth);
      const maxTop = Math.max(0, layer.scrollHeight - viewport.clientHeight);
      viewport.scrollTo({
        left: Math.max(0, Math.min(maxLeft, focusPoint.x * layer.scrollWidth - viewport.clientWidth / 2)),
        top: Math.max(0, Math.min(maxTop, focusPoint.y * layer.scrollHeight - viewport.clientHeight / 2)),
        behavior: 'smooth',
      });
    });
  };

  const moveMeasurement = (direction: -1 | 1) => {
    if (!measurementDefinitions.length) return;
    const nextIndex = (measurementIndex + direction + measurementDefinitions.length) % measurementDefinitions.length;
    const next = measurementDefinitions[nextIndex];
    setMeasurementId(next.id);
    setSelectedId(next.pointIds[0] ?? null);
    setFocusTargetId(null);
  };

  const commit = (nextPoints: LandmarkPoint[], remember = true) => {
    if (remember) setHistory((items) => [...items.slice(-24), set.points]);
    const next = deriveMappingVerification({ ...set, points: nextPoints, verified: false });
    setSet(next);
    onChange(next);
  };

  const updateDraggedPoint = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const nextPoints = set.points.map((point) => point.id === draggingId
      ? { ...point, x, y, source: 'manual' as const, confidence: .99, visible: true, reviewState: 'adjusted' as const }
      : point);
    const next = deriveMappingVerification({ ...set, points: nextPoints, verified: false });
    setSet(next);
    onChange(next);
  };

  const beginDrag = (event: React.PointerEvent<SVGGElement>, id: string) => {
    event.preventDefault();
    event.stopPropagation();
    setHistory((items) => [...items.slice(-24), set.points]);
    setSelectedId(id);
    setFocusTargetId(id);
    setDraggingId(id);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((items) => items.slice(0, -1));
    const next = deriveMappingVerification({ ...set, points: previous, verified: false });
    setSet(next);
    onChange(next);
  };

  const reset = () => {
    setHistory((items) => [...items.slice(-24), set.points]);
    setSet(automaticInitialRef.current);
    setFocusTargetId(null);
    onChange(automaticInitialRef.current);
  };

  const toggleSelectedVisibility = () => {
    if (!selected) return;
    commit(set.points.map((point) => point.id === selected.id ? {
      ...point,
      visible: !point.visible,
      source: 'manual',
      confidence: .99,
      reviewState: point.visible ? 'unavailable' : 'adjusted',
    } : point));
  };

  const verify = () => {
    const verified = deriveMappingVerification(set);
    setSet(verified);
    onChange(verified);
  };

  const t = {
    front: language === 'vi' ? 'Mốc chính diện' : 'Front landmarks',
    side: language === 'vi' ? 'Mốc góc nghiêng' : 'Side landmarks',
    uncertain: language === 'vi' ? 'mốc cần kiểm tra' : 'anchors need review',
    zoom: language === 'vi' ? 'Phóng to' : 'Zoom',
    undo: language === 'vi' ? 'Hoàn tác' : 'Undo',
    reset: language === 'vi' ? 'Đặt lại tự động' : 'Reset auto',
    hidden: language === 'vi' ? 'Ẩn mốc' : 'Hide anchor',
    show: language === 'vi' ? 'Hiện mốc' : 'Show anchor',
    verify: language === 'vi' ? 'Xác nhận bản đồ' : 'Verify mapping',
    verified: language === 'vi' ? 'Đã xác nhận' : 'Verified',
    help: language === 'vi'
      ? 'Chọn một tỷ lệ, sau đó hiệu chỉnh chỉ các mốc cần cho phép đo đó. Mốc màu cam cần kiểm tra kỹ.'
      : 'Choose one ratio, then calibrate only the anchors used by that measurement. Orange anchors need careful review.',
    measurement: language === 'vi' ? 'Tỷ lệ cần hiệu chỉnh' : 'Measurement to calibrate',
    previous: language === 'vi' ? 'Tỷ lệ trước' : 'Previous ratio',
    next: language === 'vi' ? 'Tỷ lệ tiếp' : 'Next ratio',
    focus: language === 'vi' ? 'Tập trung vào vùng' : 'Focus feature',
    showAll: language === 'vi' ? 'Hiện tất cả mốc' : 'Show all anchors',
    connectedMap: language === 'vi' ? 'Hiện các đường liên kết' : 'Show interconnected lines',
    placementTitle: language === 'vi' ? 'Cách đặt mốc cho tỷ lệ này' : 'How to place this measurement',
    exactCenter: language === 'vi'
      ? 'Kéo vòng tròn và đặt giao điểm của hai đường chữ thập đúng vào mốc giải phẫu. Nhấp từng hướng dẫn bên dưới để chọn mốc đó.'
      : 'Drag the ring and place the intersection of the two crosshair lines exactly on the anatomical point. Select an instruction below to activate that anchor.',
    liveValue: language === 'vi' ? 'Giá trị trực tiếp' : 'Live value',
    anchors: language === 'vi' ? 'mốc' : 'anchors',
  };

  return (
    <section className={`landmark-editor ${advancedOnly ? 'advanced-only' : 'glass-card'} ${set.verified ? 'verified' : ''}`}>
      <div className="landmark-editor-head">
        <div>
          <h3>{view === 'front' ? t.front : t.side}</h3>
          <p>{t.help}</p>
        </div>
        <span className={`mapping-status ${set.verified && uncertainCount === 0 ? 'ok' : ''}`}>
          {set.verified
            ? uncertainCount > 0 ? `✓ ${t.verified} · ${uncertainCount} ${t.uncertain}` : `✓ ${t.verified}`
            : showAllAnchors ? `${uncertainCount} ${t.uncertain}` : `${focusedUncertainCount}/${displayedPoints.length} ${t.uncertain}`}
        </span>
      </div>

      <div className="measurement-focus-toolbar">
        <label className="measurement-focus-select">
          <span>{t.measurement}</span>
          <select value={selectedMeasurement?.id ?? ''} onChange={(event) => {
            const next = measurementDefinitions.find((measurement) => measurement.id === event.target.value);
            setMeasurementId(event.target.value);
            setSelectedId(next?.pointIds[0] ?? null);
            setFocusTargetId(null);
          }}>
            {measurementDefinitions.map((measurement, index) => (
              <option key={measurement.id} value={measurement.id}>
                {index + 1}. {measurementLabel(measurement.id, measurement.label, language)}
              </option>
            ))}
          </select>
        </label>
        <div className="measurement-focus-nav">
          <button type="button" className="btn-action" onClick={() => moveMeasurement(-1)} aria-label={t.previous}>←</button>
          <span>{measurementIndex + 1} / {measurementDefinitions.length}</span>
          <button type="button" className="btn-action" onClick={() => moveMeasurement(1)} aria-label={t.next}>→</button>
        </div>
        <div className="map-display-toggles">
          <label className="show-all-anchors-toggle">
            <input type="checkbox" checked={showAllAnchors} onChange={(event) => setShowAllAnchors(event.target.checked)} />
            <span>{t.showAll}</span>
          </label>
          <label className="show-all-anchors-toggle">
            <input type="checkbox" checked={showConnectedMap} onChange={(event) => setShowConnectedMap(event.target.checked)} />
            <span>{t.connectedMap}</span>
          </label>
        </div>
        <div className="live-measurement-value">
          <span>{t.liveValue}</span>
          <strong>{formatMeasurement(liveMeasurement, language)}</strong>
          <small>{selectedMeasurement?.pointIds.length ?? 0} {t.anchors}</small>
        </div>
      </div>

      <aside className="measurement-placement-guide" aria-live="polite">
        <strong>{t.placementTitle}</strong>
        <p>{t.exactCenter} {measurementPlacementSummary(selectedMeasurement, language)}</p>
        <ol>
          {selectedMeasurement?.pointIds.map((id) => {
            const point = points.get(id);
            return (
              <li key={id} className={selectedId === id ? 'active' : ''}>
                <button type="button" onClick={() => { setSelectedId(id); setFocusTargetId(id); }}>
                  <span>{landmarkLabel(view, id, language)}</span>
                  <small>{landmarkPlacementInstruction(view, id, language)}</small>
                  <em>{point?.visible ? `${Math.round(point.confidence * 100)}%` : (language === 'vi' ? 'đã ẩn' : 'hidden')}</em>
                </button>
              </li>
            );
          })}
        </ol>
      </aside>

      <div className="landmark-viewport" ref={viewportRef}>
        <div className="landmark-zoom-layer" ref={zoomLayerRef} style={{ width: `${zoom * 100}%` }}>
          <img src={imageUrl} alt={view === 'front' ? t.front : t.side} draggable={false} />
          <svg
            ref={svgRef}
            className="landmark-overlay"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
            onPointerMove={updateDraggedPoint}
            onPointerUp={() => setDraggingId(null)}
            onPointerCancel={() => setDraggingId(null)}
          >
            {showConnectedMap && meshPath && <path d={meshPath} className="landmark-mesh" />}
            {showConnectedMap && GUIDE_LINES[view].map((ids) => {
              const visible = ids.map((id) => points.get(id)).filter((point): point is LandmarkPoint => Boolean(point?.visible));
              if (visible.length < 2) return null;
              return <polyline key={ids.join('-')} points={visible.map((point) => `${point.x},${point.y}`).join(' ')} className="landmark-editor-guide-line" />;
            })}
            {selectedMeasurement && (() => {
              const visible = selectedMeasurement.pointIds.map((id) => points.get(id)).filter((point): point is LandmarkPoint => Boolean(point?.visible));
              if (visible.length < 2) return null;
              return <polyline points={visible.map((point) => `${point.x},${point.y}`).join(' ')} className="landmark-measurement-line" />;
            })()}
            {displayedPoints.map((point) => point.visible && (
              <g
                key={point.id}
                transform={`translate(${point.x} ${point.y}) scale(1 ${markerYScale})`}
                className={`landmark-handle ${selectedId === point.id ? 'selected' : ''} ${point.confidence < .7 ? 'uncertain' : ''} ${point.source === 'contour' ? 'contour' : ''} ${point.source === 'manual' ? 'manual' : ''}`}
                onPointerDown={(event) => beginDrag(event, point.id)}
              >
                <circle className="landmark-handle-hit" r={selectedId === point.id ? .024 : .020} />
                <circle className="landmark-handle-ring" r={selectedId === point.id ? .016 : .013} />
                <line className="landmark-handle-cross" x1={selectedId === point.id ? -.021 : -.017} y1="0" x2={selectedId === point.id ? .021 : .017} y2="0" />
                <line className="landmark-handle-cross" x1="0" y1={selectedId === point.id ? -.021 : -.017} x2="0" y2={selectedId === point.id ? .021 : .017} />
                <title>{landmarkLabel(view, point.id, language)}</title>
              </g>
            ))}
          </svg>
        </div>
      </div>

      <div className="landmark-selected-row">
        <label>
          <span>{selected ? landmarkLabel(view, selected.id, language) : '—'}</span>
          <select value={selectedId ?? ''} onChange={(event) => {
            setSelectedId(event.target.value);
            setFocusTargetId(event.target.value);
          }}>
            {displayedPoints.map((point) => <option key={point.id} value={point.id}>{landmarkLabel(view, point.id, language)}</option>)}
          </select>
        </label>
        {selected && <span className="landmark-coordinate">x {selected.x.toFixed(3)} · y {selected.y.toFixed(3)} · {Math.round(selected.confidence * 100)}%</span>}
      </div>

      <div className="landmark-controls">
        <label className="zoom-control">{t.zoom}<input type="range" min="1" max="3" step=".25" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
        <button type="button" className="btn-action focus-feature-button" onClick={focusFeature}>{t.focus}</button>
        <button type="button" className="btn-action" onClick={undo} disabled={!history.length}>{t.undo}</button>
        <button type="button" className="btn-action" onClick={reset}>{t.reset}</button>
        <button type="button" className="btn-action" onClick={toggleSelectedVisibility} disabled={!selected}>{selected?.visible ? t.hidden : t.show}</button>
        {!advancedOnly && <button type="button" className="btn btn-primary" onClick={verify}>{t.verify}</button>}
      </div>
    </section>
  );
};
