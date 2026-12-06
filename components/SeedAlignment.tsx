import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LandmarkSet, ViewKind } from '../types';
import { landmarkLabel, landmarkPlacementInstruction } from '../services/landmarkSchema';
import { alignUncertainSeeds, alignmentPinsFor, isProtectedSeed, nudgeSeedPin, type SeedPins } from '../services/seedAlignment';
import { LandmarkGuide } from './LandmarkGuide';

export function SeedAlignment({ view, initial, imageUrl, language, onApply, onCancel }: {
  view: ViewKind; initial: LandmarkSet; imageUrl: string; language: 'en' | 'vi';
  onApply: (set: LandmarkSet) => void; onCancel: () => void;
}) {
  const vi = language === 'vi';
  const ids = useMemo(() => alignmentPinsFor(view), [view]);
  const fixedPins = useMemo(() => Object.fromEntries(ids.map(id => {
    const p = initial.points.find(point => point.id === id);
    return [id, p?.visible && p.reviewState !== 'unavailable' && isProtectedSeed(p, initial) ? { x: p.x, y: p.y } : undefined];
  })), [ids, initial]);
  const [pins, setPins] = useState<SeedPins>(fixedPins);
  const [step, setStep] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const canvas = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLElement>(null);
  const dragging = useRef(false);
  const activeId = ids[step];
  const active = pins[activeId];
  const fixed = Boolean(fixedPins[activeId]);
  const seed = initial.points.find(point => point.id === activeId);
  const unavailable = !seed?.visible || seed.reviewState === 'unavailable';
  const preview = useMemo(() => alignUncertainSeeds(initial, view, pins), [initial, view, pins]);
  const facingLeft = view === 'side' && (pins.pronasale && pins.tragion
    ? pins.pronasale.x < pins.tragion.x : initial.profileDirection === 'left');
  useEffect(() => {
    const frame = requestAnimationFrame(() => shell.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  useLayoutEffect(() => {
    if (!canvas.current) return;
    const element = canvas.current;
    const resize = () => {
      const scale = Math.min(element.clientWidth / initial.imageWidth, element.clientHeight / initial.imageHeight);
      setSize({ width: initial.imageWidth * scale, height: initial.imageHeight * scale });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [initial.imageWidth, initial.imageHeight]);
  const move = (x: number, y: number) => {
    if (fixed || unavailable) return;
    setPins(current => ({ ...current, [activeId]: { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) } }));
  };
  const nudge = (x: number, y: number, pixels = 1) => {
    const start = active ?? seed;
    if (start) {
      const nextPin = nudgeSeedPin(start, x, y, initial.imageWidth, initial.imageHeight, pixels);
      move(nextPin.x, nextPin.y);
    }
  };
  const next = () => {
    if (!active) return;
    if (step < ids.length - 1) setStep(step + 1);
    else if (preview.ok) onApply(preview.set);
  };
  const reason = preview.ok || preview.reason === 'missing' ? null : {
    'invalid-schema': vi ? 'Bản đồ này thiếu mốc hoặc dùng cấu trúc cũ không tương thích. Hủy và quay lại bước thêm ảnh để tạo bản đồ mới; bản đã lưu không bị thay đổi.' : 'This map has missing or incompatible landmark definitions. Cancel and return to the photo step to create a new map; saved analyses stay unchanged.',
    unavailable: vi ? 'Một trong ba mốc đang bị ẩn hoặc không nhìn thấy. Quay lại hiệu chỉnh mốc đó nếu nhìn rõ; nếu không, hãy đặt từng điểm thay vì căn cả cụm.' : 'An alignment point is hidden or unavailable. Return to its editor if it is visible; otherwise place points individually instead of aligning the group.',
    inverted: vi ? 'Vị trí các mốc đang bị đảo. Điểm thấp nhất cằm phải nằm dưới mắt hoặc dưới mũi và tai. Kiểm tra lại ba mốc.' : 'The points form an inverted map. The chin bottom must be below the eyes, or below the nose and ear. Check all three locations.',
    degenerate: vi ? 'Ba mốc đang quá gần nhau hoặc gần thẳng hàng. Kiểm tra lại vị trí.' : 'The three points are too close together or nearly in a line. Check their positions.',
    swapped: vi ? 'Hai mắt đang bị đảo bên. Mốc trái/phải chỉ bên trái/phải của ảnh.' : 'The eye points are reversed. Left/right means the left/right of your photo.',
    'no-candidates': vi ? 'Không còn điểm gợi ý phù hợp để căn. Quay lại hiệu chỉnh từng điểm.' : 'No eligible suggestions remain to align. Return to the individual point editor.',
  }[preview.reason];
  return <section className="seed-alignment" ref={shell} tabIndex={0} aria-label={vi ? 'Căn nhanh bản đồ mốc' : 'Align starting map'} onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); return; }
    if ((event.target as HTMLElement).closest('button, a, summary, input')) return;
    if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); next(); return; }
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const arrow = arrows[event.key];
    if (arrow) { event.preventDefault(); event.stopPropagation(); nudge(...arrow, event.shiftKey ? 5 : 1); }
  }}>
    <header className="seed-alignment-heading"><div>
      <h2 id="seed-alignment-title">{vi ? 'Căn cả cụm điểm bằng 3 mốc' : 'Align the starting map with 3 points'}</h2>
      <p>{vi ? 'Chỉ di chuyển gợi ý chưa chắc chắn. Mọi điểm đã chỉnh tay hoặc xác nhận đều được giữ nguyên.' : 'Move uncertain suggestions only. All manually placed or reviewed points stay exactly where they are.'}</p>
    </div><button type="button" className="btn-action" onClick={onCancel}>{vi ? 'Hủy' : 'Cancel'}</button></header>
    <nav className="seed-pin-tabs" aria-label={vi ? 'Ba mốc căn bản đồ' : 'Three alignment points'}>
      {ids.map((id, index) => <button type="button" key={id} className={index === step ? 'active' : ''} aria-current={index === step ? 'step' : undefined} onClick={() => setStep(index)}>
        <b>{index + 1}</b>{landmarkLabel(view, id, language)}<small>{pins[id] ? (vi ? 'Đã đặt' : 'Placed') : (vi ? 'Chưa đặt' : 'Not placed')}</small>
      </button>)}
    </nav>
    <div className="seed-alignment-workspace">
      <div className="seed-alignment-canvas" ref={canvas}>
        <div className="seed-alignment-image" style={{ width: size.width || '100%', height: size.height || '100%' }}>
          <img src={imageUrl} alt={vi ? 'Ảnh đang căn bản đồ mốc' : 'Photo for aligning starting landmarks'} draggable={false} />
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-label={vi ? 'Chạm ảnh để đặt mốc đang chọn' : 'Tap photo to place the selected point'}
            onPointerDown={event => {
              if (fixed || unavailable) return;
              const rect = event.currentTarget.getBoundingClientRect();
              event.preventDefault();
              move((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
              dragging.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              shell.current?.focus({ preventScroll: true });
            }}
            onPointerMove={event => {
              if (!dragging.current) return;
              const rect = event.currentTarget.getBoundingClientRect();
              move((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
            }} onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}>
            {preview.ok && preview.set.points.filter(p => p.visible && !ids.includes(p.id)).map(p => <g key={p.id} transform={`translate(${p.x} ${p.y}) scale(1 ${initial.imageWidth / initial.imageHeight})`} className={isProtectedSeed(p, initial) ? 'seed-fixed-point' : 'seed-preview-point'}>
              <circle r=".006" /><title>{landmarkLabel(view, p.id, language)}</title>
            </g>)}
            {ids.map((id, index) => pins[id] && <g key={id} transform={`translate(${pins[id]!.x} ${pins[id]!.y}) scale(1 ${initial.imageWidth / initial.imageHeight})`} className={`seed-pin ${index === step ? 'active' : ''}`}>
              <circle r=".015" /><path d="M-.025 0H.025M0-.025V.025" /><text x=".025" y="-.02" fontSize=".035">{index + 1}</text><title>{landmarkLabel(view, id, language)}</title>
            </g>)}
          </svg>
        </div>
      </div>
      <aside className="seed-alignment-guide">
        <div className="seed-alignment-instruction" aria-live="polite"><h3>{landmarkLabel(view, activeId, language)}</h3>
          <p>{landmarkPlacementInstruction(view, activeId, language)}</p>
          <p>{fixed ? (vi ? 'Mốc này đã được bạn đặt trước đó và đang được giữ nguyên.' : 'You already placed this point; its position is protected.') : (vi ? 'Chạm đúng vị trí trên ảnh của bạn. Phím mũi tên bắt đầu từ điểm gợi ý và dịch 1 pixel; Shift dịch 5 pixel.' : 'Tap the location on your photo. Arrow keys start at the suggested point and move 1 pixel; Shift moves 5 pixels.')}</p>
        </div>
        <LandmarkGuide view={view} landmarkId={activeId} language={language} facingLeft={facingLeft} collapsed={false} onToggle={() => undefined} compact />
        <div className="seed-alignment-nudges" aria-label={vi ? 'Dịch 1 pixel ảnh gốc' : 'Move one source pixel'}>
          {([[0, -1, '↑', 'Up', 'Lên'], [-1, 0, '←', 'Left', 'Trái'], [1, 0, '→', 'Right', 'Phải'], [0, 1, '↓', 'Down', 'Xuống']] as const).map(([x, y, symbol, en, vn]) => <button type="button" className="btn-action" key={en} disabled={unavailable || fixed} onClick={() => nudge(x, y)} aria-label={vi ? `Dịch ${vn.toLowerCase()}` : `Nudge ${en.toLowerCase()}`}>{symbol}</button>)}
        </div>
      </aside>
    </div>
    <footer className="seed-alignment-footer">
      <div role={reason ? 'alert' : 'status'}>{reason ?? (preview.ok
        ? (vi ? `Xem trước: căn ${preview.moved} gợi ý. Các gợi ý vẫn cần kiểm tra từng điểm.` : `Preview: align ${preview.moved} suggestions. They still need individual review.`)
        : (vi ? 'Đặt đủ 3 mốc để xem trước. Chưa có thay đổi nào được áp dụng.' : 'Place all 3 points to preview. No changes have been applied.'))}
        {preview.ok && preview.skipped > 0 && <small>{vi ? `${preview.skipped} gợi ý vượt khung ảnh được giữ nguyên.` : `${preview.skipped} off-image suggestions are left unchanged.`}</small>}
      </div>
      <button type="button" className="btn-action" onClick={() => { setPins(fixedPins); setStep(0); }}>{vi ? 'Đặt lại 3 mốc' : 'Reset 3 points'}</button>
      <button type="button" className="btn btn-primary" disabled={!active || (step === 2 && !preview.ok)} onClick={next}>{step < 2 ? (vi ? 'Mốc tiếp theo →' : 'Next point →') : (vi ? 'Áp dụng & kiểm tra' : 'Apply & review')}</button>
    </footer>
  </section>;
}
