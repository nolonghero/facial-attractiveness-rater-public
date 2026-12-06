import React, { useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { LandmarkGuide } from './LandmarkGuide';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const DEMO_POINTS = [
  { view: 'front', id: 'exocanthion_left', en: 'Start with a visible edge', vi: 'Bắt đầu từ đường nét rõ ràng' },
  { view: 'front', id: 'alare_left', en: 'Match the location, not the shape', vi: 'Đối chiếu vị trí, không sao chép hình dáng' },
  { view: 'side', id: 'pogonion', en: 'Check the profile independently', vi: 'Kiểm tra góc nghiêng riêng' },
] as const;

/** Loaded only when the optional landmark examples are opened. */
export function MappingWalkthrough({ language }: { language: 'en' | 'vi' }) {
  const [index, setIndex] = useState(0);
  const scope = useRef<HTMLDivElement>(null);
  const vi = language === 'vi';
  const point = DEMO_POINTS[index];
  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo('.workflow-demo-explanation', { opacity: .7, y: 8 }, {
        opacity: 1, y: 0, ease: 'none',
        scrollTrigger: { trigger: scope.current, start: 'top 95%', end: 'top 65%', scrub: .25 },
      });
    });
    return () => media.revert();
  }, { scope, dependencies: [index], revertOnUpdate: true });

  return <div ref={scope} className="workflow-demo" role="region" aria-label={vi ? 'Ví dụ đặt mốc' : 'Landmark placement examples'} aria-roledescription={vi ? 'Bộ ảnh ví dụ' : 'carousel'}>
    <div className="workflow-demo-explanation">
      <h3 aria-live="polite">{point[language]}</h3>
      <p>{vi
        ? 'Ảnh mẫu chỉ vị trí cần tìm. Trên ảnh của bạn, đặt giao điểm chữ thập tại cùng vị trí giải phẫu — không kéo điểm để giống tỷ lệ của người mẫu.'
        : 'The example shows what to look for. On your photo, place the crosshair at the same anatomical location — don’t move points to copy the model’s proportions.'}</p>
      <p>{vi ? 'Trong lúc hiệu chỉnh, ảnh mẫu và kính phóng đại luôn nằm cạnh ảnh của bạn. Không thấy rõ một mốc? Chọn “Không nhìn thấy”.' : 'During mapping, the reference and magnifier stay beside your photo. Can’t see a point clearly? Choose “Not visible”.'}</p>
      <div className="workflow-demo-controls">
        <button type="button" className="btn-action" aria-label={vi ? 'Ví dụ trước' : 'Previous example'} onClick={() => setIndex((index + DEMO_POINTS.length - 1) % DEMO_POINTS.length)}>←</button>
        <span aria-live="polite">{index + 1} / {DEMO_POINTS.length}</span>
        <button type="button" className="btn-action" aria-label={vi ? 'Ví dụ tiếp' : 'Next example'} onClick={() => setIndex((index + 1) % DEMO_POINTS.length)}>→</button>
      </div>
    </div>
    <LandmarkGuide view={point.view} landmarkId={point.id} language={language} collapsed={false} onToggle={() => undefined} compact showPointName />
  </div>;
}
