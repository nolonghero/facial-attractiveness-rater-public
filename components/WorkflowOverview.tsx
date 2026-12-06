import React, { useEffect, useId, useState } from 'react';
import type { ComponentType } from 'react';

export function WorkflowOverview({ language, photoCount }: { language: 'en' | 'vi'; photoCount: number }) {
    const vi = language === 'vi';
  const titleId = useId();
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [Walkthrough, setWalkthrough] = useState<ComponentType<{ language: 'en' | 'vi' }> | null>(null);
  const [walkthroughError, setWalkthroughError] = useState(false);
  const [walkthroughLoadAttempt, setWalkthroughLoadAttempt] = useState(0);
  useEffect(() => {
    if (!showWalkthrough || Walkthrough) return;
    let cancelled = false;
    setWalkthroughError(false);
    import('./MappingWalkthrough').then((module) => {
      if (!cancelled) setWalkthrough(() => module.MappingWalkthrough);
    }).catch(() => {
      if (!cancelled) setWalkthroughError(true);
    });
    return () => { cancelled = true; };
  }, [showWalkthrough, Walkthrough, walkthroughLoadAttempt]);
  return <section className="workflow-overview" aria-labelledby={titleId}>
    <div className="workflow-copy">
      <h2 id={titleId}>{vi ? 'Thấy điều tạo nên điểm số.' : 'See what shapes the score.'}</h2>
      <p>{vi ? 'Hai bức ảnh. Mỗi điểm đều hiển thị. Kiểm tra bản đồ trước khi đọc kết quả.' : 'Two photos. Every point visible. Verify the map, then read the evidence.'}</p>
      <p className="workflow-trust">{vi ? 'Hình học chạy trên thiết bị. Đánh giá ngoại hình AI là tùy chọn.' : 'Geometry stays on this device. AI appearance analysis is optional.'}</p>
    </div>
    <ol className="workflow-stages" aria-label={vi ? 'Các bước phân tích' : 'Analysis steps'}>
      <li aria-current="step"><strong>{vi ? 'Ảnh' : 'Photos'}</strong> <small>{photoCount}/2</small><span className="sr-only">{vi ? 'Thêm ảnh' : 'Add photos'}</span></li>
      <li><strong>{vi ? 'Bản đồ' : 'Map'}</strong><span className="sr-only">{vi ? 'Kiểm tra mốc' : 'Check landmarks'}</span></li>
      <li><strong>{vi ? 'Kết quả' : 'Result'}</strong><span className="sr-only">{vi ? 'Xem kết quả' : 'Read your report'}</span></li>
    </ol>
    <details className="workflow-walkthrough" onToggle={(event) => setShowWalkthrough(event.currentTarget.open)}>
      <summary>{vi ? 'Xem ảnh mẫu đặt mốc' : 'See real landmark examples'}</summary>
      {showWalkthrough && !Walkthrough && !walkthroughError && <p role="status" aria-live="polite">{vi ? 'Đang tải ảnh mẫu đặt mốc…' : 'Loading landmark examples…'}</p>}
      {showWalkthrough && walkthroughError && <div role="alert">
        <p>{vi ? 'Không thể tải ảnh mẫu đặt mốc.' : 'Could not load landmark examples.'}</p>
        <button type="button" className="btn-action" onClick={() => setWalkthroughLoadAttempt((attempt) => attempt + 1)}>{vi ? 'Thử lại' : 'Try again'}</button>
      </div>}
      {showWalkthrough && Walkthrough && <Walkthrough language={language} />}
    </details>
  </section>;
}
