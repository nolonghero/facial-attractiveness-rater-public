import React, { useId, useMemo, useState } from 'react';
import type { AnalysisResultV2, Measurement, ScoreBreakdown, ViewKind } from '../types';
import { measurementLabel } from '../services/measurementLabels';
import { captureQualityCheckLabel } from '../services/qualityLabels';
import { COMMUNITY_PSL_LABEL, COMMUNITY_PSL_WEIGHTS, communityPslBreakdown } from '../services/scoringEngine';
import { BellCurve } from './BellCurve';
import { formatMeasurement, formatReferenceRange, measurementStatus } from '../services/measurementDisplay';
import { landmarkLabel } from '../services/landmarkSchema';
import { measurementMatchesSearch } from '../services/measurementSearch';
import { ReportNavigation, type ReportNavigationItem } from './ReportNavigation';
import { FaceMapSignature } from './FaceMapSignature';

interface PrecisionResultProps {
  result: AnalysisResultV2;
  imageUrls: { front: string; side: string };
  language: 'en' | 'vi';
  onRemap?: () => void;
}

const CATEGORY_LABELS: Record<string, { en: string; vi: string }> = {
  front_vertical: { en: 'Front · Vertical proportions', vi: 'Chính diện · Tỷ lệ dọc' },
  front_eyes: { en: 'Front · Eyes & brows', vi: 'Chính diện · Mắt & chân mày' },
  front_nose: { en: 'Front · Nose & alignment', vi: 'Chính diện · Mũi & căn chỉnh' },
  front_mouth: { en: 'Front · Mouth & lips', vi: 'Chính diện · Miệng & môi' },
  front_jaw: { en: 'Front · Face, jaw & neck', vi: 'Chính diện · Mặt, hàm & cổ' },
  front_symmetry: { en: 'Front · Symmetry', vi: 'Chính diện · Đối xứng' },
  side_forehead: { en: 'Side · Forehead & orbit', vi: 'Nghiêng · Trán & ổ mắt' },
  side_profile: { en: 'Side · Profile & projection', vi: 'Nghiêng · Biên dạng & độ nhô' },
  side_nose: { en: 'Side · Nose', vi: 'Nghiêng · Mũi' },
  side_lips: { en: 'Side · Lips & soft tissue', vi: 'Nghiêng · Môi & mô mềm' },
  side_jaw: { en: 'Side · Jaw, chin & neck', vi: 'Nghiêng · Hàm, cằm & cổ' },
};

export const ViewAssessments: React.FC<{
  scores: ScoreBreakdown;
  imageUrls: { front: string; side: string };
  language: 'en' | 'vi';
  /** Optional so existing callers remain type-compatible. */
  hasAppearance?: boolean;
  viewOnly?: ViewKind;
}> = ({ scores, imageUrls, language, hasAppearance = true, viewOnly }) => {
  const vi = language === 'vi';
  const views: ViewKind[] = viewOnly ? [viewOnly] : ['front', 'side'];
  const sectionTitle = viewOnly === 'front'
    ? (vi ? 'Chính diện, đánh giá độc lập.' : 'Front, assessed on its own.')
    : viewOnly === 'side'
      ? (vi ? 'Góc nghiêng, đánh giá độc lập.' : 'Side, assessed on its own.')
      : (vi ? 'Chính diện và góc nghiêng, đánh giá riêng.' : 'Front and side, assessed separately.');
  return <section className="view-assessments" aria-label={vi ? 'Đánh giá từng góc mặt' : 'Individual view assessments'}>
    <header><span className="precision-kicker">{vi ? 'Đánh giá từng góc mặt' : 'Individual view assessments'}</span>
      <h2>{sectionTitle}</h2>
      <p>{vi ? 'Hài hòa tổng hợp = 50% chính diện + 50% góc nghiêng. Nhiều phép đo hơn không có nghĩa là trọng số lớn hơn.' : 'Combined harmony = 50% front + 50% side. More measurements do not mean more weight.'}</p>
    </header>
    <div className="view-assessment-grid">
      {views.map((view) => {
        const assessment = scores.viewScores?.[view];
        // Legacy history uses its stored score, never a silent recalculation.
        const viewScore = assessment ? assessment.score : scores.geometryScore === null ? null : view === 'front' ? scores.frontScore : scores.sideScore;
        const label = view === 'front' ? (vi ? 'Chính diện' : 'Front') : (vi ? 'Góc nghiêng' : 'Side');
        const categories = Object.entries(scores.categoryScores)
          .filter((entry): entry is [string, number] => entry[0].startsWith(`${view}_`) && entry[1] !== null)
          .sort((a, b) => b[1] - a[1]);
        const strongest = categories[0];
        const weakest = categories.at(-1);
        const categoryName = (id: string) => (CATEGORY_LABELS[id]?.[language] ?? id).split(' · ').at(-1);
        return <article className="glass-card view-assessment" data-view-assessment={view} key={view}>
          <div className="view-assessment-heading">
            <img src={imageUrls[view]} alt={label} />
            <div><h3>{label}</h3><span>{vi ? 'Hài hòa hình học · 50%' : 'Geometric harmony · 50%'}</span>
              <strong className="view-assessment-score">{viewScore == null ? '—' : viewScore.toFixed(2)}<small>/10</small></strong>
            </div>
          </div>
          {assessment && <dl className="view-assessment-meta">
            <div><dt>{vi ? 'Độ phủ' : 'Coverage'}</dt><dd>{Math.round(assessment.coverage * 100)}%</dd></div>
            <div><dt>{vi ? 'Độ tin cậy' : 'Confidence'}</dt><dd>{Math.round(assessment.confidence * 100)}%</dd></div>
          </dl>}
          {viewScore !== null && viewScore !== undefined && strongest && weakest ? <>
            <p><span>{vi ? 'Gần tham chiếu nhất' : 'Closest to reference'}:</span> <strong>{categoryName(strongest[0])}</strong> · {strongest[1].toFixed(2)}/10</p>
            <p><span>{vi ? 'Xa tham chiếu nhất' : 'Furthest from reference'}:</span> <strong>{categoryName(weakest[0])}</strong> · {weakest[1].toFixed(2)}/10</p>
            <details><summary>{vi ? 'Xem đánh giá theo nhóm' : 'View category assessment'}</summary>
              <dl className="view-category-scores">{categories.map(([id, value]) => <div key={id}><dt>{categoryName(id)}</dt><dd>{value.toFixed(2)}/10</dd></div>)}</dl>
            </details>
          </> : <p className="view-assessment-pending">{assessment?.unavailableReason === 'capture-quality'
            ? (vi ? 'Chưa chấm góc này: cần chụp lại hoặc chọn tiếp tục với ảnh hiện tại.' : 'This view needs a recapture or your explicit photo-quality override.')
            : (vi ? 'Bản đồ chưa đầy đủ. Đặt các mốc còn thiếu hoặc không chắc chắn để đánh giá góc này.' : 'Mapping incomplete. Place missing or uncertain landmarks to assess this view.')}</p>}
          {assessment?.qualityOverride && <p className="view-assessment-caution">{vi ? 'Đã tiếp tục dù ảnh chưa tối ưu; độ tin cậy thấp hơn.' : 'Non-optimal photo accepted; confidence is reduced.'}</p>}
          {!assessment && <small>{vi ? 'Điểm lịch sử đã lưu; không tính lại.' : 'Stored historical score; not recalculated.'}</small>}
        </article>;
      })}
    </div>
    <p className="view-assessment-footnote">{hasAppearance
      ? (vi ? 'Đánh giá dựa trên khoảng tham chiếu hình học thử nghiệm, không phải percentile dân số. Misc, độ góc cạnh và lưỡng hình AI được trình bày riêng trong phần đánh giá AI.' : 'Assessments use provisional geometric references, not population percentiles. AI Misc, Angularity and Dimorphism appear separately in the AI assessment.')
      : (vi ? 'Đánh giá dựa trên khoảng tham chiếu hình học thử nghiệm, không phải percentile dân số. Báo cáo này chỉ có điểm hài hòa hình học.' : 'Assessments use provisional geometric references, not population percentiles. This report contains geometric harmony only.')}</p>
  </section>;
};

const ReportOverview: React.FC<{
  result: AnalysisResultV2;
  imageUrls: { front: string; side: string };
  language: 'en' | 'vi';
}> = ({ result, imageUrls, language }) => {
  const vi = language === 'vi';
  const geometryScore = result.scores.geometryScore;
  const headlineScore = result.scores.appearanceScore ?? geometryScore;
  const headlineLabel = result.scores.appearanceScore !== undefined
    ? (vi ? 'Ước tính ngoại hình tổng hợp' : 'Combined appearance estimate')
    : (vi ? 'Hài hòa hình học' : 'Geometric harmony');
  const capturePassed = result.captureQuality.front.passed && result.captureQuality.side.passed;
  const summary = result.appearance?.summary || result.narrative || (vi
    ? 'Điểm số bắt đầu từ hai góc ảnh và bản đồ mốc bạn đã xác nhận.'
    : 'The score begins with both photographs and the landmark map you verified.');

  return <section className="report-overview" aria-label={vi ? 'Tổng quan báo cáo' : 'Report overview'}>
    <div className="report-overview-score">
      <span className="precision-kicker">{vi ? 'KẾT QUẢ MOGWATCH' : 'MOGWATCH RESULT'}</span>
      <p className="report-overview-label">{headlineLabel}</p>
      <strong>{headlineScore === null || headlineScore === undefined ? '—' : headlineScore.toFixed(2)}<small>/10</small></strong>
      <p lang={language} translate="no">{summary}</p>
    </div>
    <div className="report-portrait-pair">
      <figure><img src={imageUrls.front} alt={vi ? 'Ảnh chính diện dùng trong báo cáo' : 'Front photograph used in the report'} /><figcaption>{vi ? 'Chính diện' : 'Front'}</figcaption></figure>
      <figure><img src={imageUrls.side} alt={vi ? 'Ảnh góc nghiêng dùng trong báo cáo' : 'Side photograph used in the report'} /><figcaption>{vi ? 'Góc nghiêng' : 'Side'}</figcaption></figure>
    </div>
    <FaceMapSignature landmarks={result.landmarks} language={language} variant="report" />
    <div className="report-overview-facts">
      <dl className="report-overview-meta">
        <div><dt>{vi ? 'Chính diện' : 'Front'}</dt><dd>{result.scores.frontScore?.toFixed(2) ?? '—'}</dd></div>
        <div><dt>{vi ? 'Góc nghiêng' : 'Side'}</dt><dd>{result.scores.sideScore?.toFixed(2) ?? '—'}</dd></div>
        <div><dt>{vi ? 'Độ tin cậy' : 'Confidence'}</dt><dd>{Math.round(result.scores.confidence * 100)}%</dd></div>
        <div><dt>{vi ? 'Thang điểm' : 'Scale'}</dt><dd>{vi ? '0–10 · không percentile' : '0–10 · no percentile'}</dd></div>
      </dl>
      <div className={`report-overview-status ${capturePassed ? 'pass' : 'warn'}`}>
        <i aria-hidden="true" />
        <span>{capturePassed
          ? (vi ? 'Cả hai ảnh đã qua kiểm tra chất lượng.' : 'Both photographs passed capture checks.')
          : (vi ? 'Có cảnh báo chất lượng ảnh. Hãy đọc giới hạn trước khi diễn giải điểm.' : 'A photo-quality warning applies. Review the limits before interpreting the score.')}</span>
      </div>
    </div>
  </section>;
};

export const PrecisionResult: React.FC<PrecisionResultProps> = ({ result, imageUrls, language, onRemap }) => {
  const reportId = useId();
  const [openCategory, setOpenCategory] = useState<string>('front_vertical');
  const [search, setSearch] = useState('');
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const searchQuery = search.trim();
  const displayedMeasurements = result.measurements.filter((measurement) =>
    (searchQuery ? measurementMatchesSearch(measurement, searchQuery) : measurement.category === openCategory)
    && (!needsReviewOnly || measurement.value === null || measurement.confidence < .35));
  const grouped = useMemo(() => result.measurements.reduce((groups: Record<string, Measurement[]>, measurement: Measurement) => {
    (groups[measurement.category] ||= []).push(measurement);
    return groups;
  }, {}), [result.measurements]);
  const score = result.scores.geometryScore;
  const appearanceVersion = result.scores.appearanceScoringVersion ?? 'community-psl-v1';
  const legacyAppearance = appearanceVersion === 'community-psl-v1';
  const pslBreakdown = result.appearance && score !== null
    ? communityPslBreakdown(score, result.appearance, appearanceVersion)
    : null;
  // Keep the graph useful when capture quality withholds the geometric
  // composite: the AI pillars may still be available, but this fallback is
  // explicitly a visual-pillar average and never masquerades as geometry.
  const aiVisualScore = result.appearance
    ? (result.appearance.angularity + result.appearance.presentationFit + result.appearance.skinAndGrooming) / 3
    : null;
  const displayedScore = result.scores.appearanceScore ?? score ?? aiVisualScore;
  const graphUsesVisualFallback = result.scores.appearanceScore === undefined && score === null && aiVisualScore !== null;
  const capturePassed = result.captureQuality.front.passed && result.captureQuality.side.passed;
  const mappingIncomplete = (['front', 'side'] as const).some((view) => result.scores.viewScores?.[view].unavailableReason === 'coverage')
    || result.scores.coverage < .85
    || Object.keys(result.scores.categoryCoverage ?? {}).some((category) => (result.scores.categoryCoverage?.[category] ?? 1) < .70);
  const t = {
    geometry: language === 'vi' ? 'Hài hòa hình học' : 'Geometric Harmony',
    appearance: language === 'vi' ? 'Ước tính ngoại hình / PSL' : 'Appearance / PSL Estimate',
    hybrid: legacyAppearance ? (language === 'vi' ? 'Công thức PSL cộng đồng v1' : 'Community PSL v1') : (language === 'vi' ? 'PSL cân bằng v2' : COMMUNITY_PSL_LABEL),
    harmony: language === 'vi' ? 'Hài hòa' : 'Harmony',
    misc: language === 'vi' ? 'Misc' : 'Misc',
    dimorphism: language === 'vi' ? 'Lưỡng hình giới tính' : 'Dimorphism',
    angularity: language === 'vi' ? 'Độ góc cạnh' : 'Angularity',
    weightedBase: language === 'vi' ? 'Nền có trọng số' : 'Weighted base',
    balancePenalty: language === 'vi' ? 'Phạt mất cân bằng' : 'Balance penalty',
    rounded: language === 'vi' ? 'đã làm tròn đến 2 chữ số' : 'rounded to 2 decimals',
    formula: !legacyAppearance
      ? (language === 'vi'
        ? 'Nền = 32% Hài hòa + 26% Misc + 22% Độ góc cạnh + 20% Lưỡng hình. Tổng = 50% nền + 50% trụ cột thấp nhất.'
        : 'Base = 32% Harmony + 26% Misc + 22% Angularity + 20% Dimorphism. Total = 50% base + 50% lowest pillar.')
      : language === 'vi'
      ? '0,32 × Hài hòa + 0,26 × Misc + 0,22 × Độ góc cạnh + 0,20 × Lưỡng hình − 0,5 × độ chênh trụ cột'
      : '0.32 × Harmony + 0.26 × Misc + 0.22 × Angularity + 0.20 × Dimorphism − 0.5 × pillar spread',
    communityDisclaimer: language === 'vi'
      ? 'Đây là công thức cộng đồng mang tính chủ quan, không phải công thức của FaceIQ hay một thước đo được xác thực khoa học.'
      : 'This is a subjective community formula, not FaceIQ’s formula or a scientifically validated measure.',
    indicators: language === 'vi' ? 'Dấu hiệu ngoại hình nhìn thấy' : 'Visible Wellness & Presentation Indicators',
    indicatorDisclaimer: language === 'vi'
      ? 'Chỉ là quan sát từ ảnh, không phải chẩn đoán sức khỏe hoặc y khoa.'
      : 'Photo-visible observations only—not a health or medical diagnosis.',
    strengths: language === 'vi' ? 'Điểm mạnh' : 'Strengths',
    improvements: language === 'vi' ? 'Ưu tiên cải thiện' : 'Improvement Priorities',
    adviceTitle: language === 'vi' ? 'Lộ Trình Looksmaxxing' : 'Your Looksmax Routine',
    adviceSub: language === 'vi'
      ? 'Lời khuyên AI thực tế dựa trên ảnh, phần Misc và các số đo đã hiệu chỉnh:'
      : 'Practical AI advice based on the photos, Misc assessment, and your calibrated measurements:',
    adviceUnavailable: language === 'vi'
      ? 'Bật báo cáo AI ngoại hình trước khi tính để nhận lời khuyên, điểm Misc và các dấu hiệu nhìn thấy.'
      : 'Enable the optional AI appearance report before calculating to receive advice, the Misc score, and visible indicators.',
    verdict: language === 'vi' ? 'Kết luận AI' : 'AI Verdict',
    compositePending: language === 'vi'
      ? 'Các trụ cột AI đã được chấm. Điểm kết hợp cần điểm hình học; xem các bước cần hoàn tất trong phần Hài hòa bên dưới.'
      : 'The AI pillars were assessed. The composite also needs a geometry score; see the remaining steps under Harmony below.',
    aiUnavailable: language === 'vi' ? 'Phân tích AI không khả dụng' : 'AI analysis unavailable',
    confidence: language === 'vi' ? 'Độ tin cậy' : 'Confidence',
    coverage: language === 'vi' ? 'Độ phủ phép đo' : 'Measurement coverage',
    front: language === 'vi' ? 'Chính diện' : 'Front',
    side: language === 'vi' ? 'Nghiêng' : 'Side',
    noScore: language === 'vi' ? 'Chỉ hiển thị số đo' : 'Measurements only',
    qualityFailed: language === 'vi'
      ? 'Chất lượng ảnh: ít nhất một ảnh chưa đạt kiểm tra. Bạn có thể chụp lại hoặc mở hiệu chỉnh, đến phần tổng kết và chọn tiếp tục với ảnh hiện tại. Cảnh báo ảnh không có nghĩa là bạn đặt sai mốc.'
      : 'Photo quality: at least one photo failed a capture check. Retake it, or reopen mapping and choose to continue with the current photos at the summary. A photo warning does not mean your landmarks are wrong.',
    qualityOverride: language === 'vi'
      ? 'Điểm được tính theo yêu cầu dù ảnh chưa đạt một số kiểm tra chất lượng. Hãy xem đây là kết quả có độ tin cậy thấp hơn và không coi cảnh báo ảnh là lỗi landmark.'
      : 'This score was calculated at your request despite failed capture checks. Treat it as lower-confidence geometry; the capture warning does not mean your landmarks were misplaced.',
    incomplete: language === 'vi'
      ? 'Bản đồ chưa đủ: cần ít nhất 85% phép đo hợp lệ ở mỗi góc mặt và 70% ở từng nhóm quan trọng. Mở hiệu chỉnh để đặt các mốc còn thiếu hoặc chưa chắc chắn. Tiếp tục với ảnh chưa tối ưu không bỏ qua bước đặt mốc.'
      : 'Mapping incomplete: each view needs at least 85% usable measurements and every critical category needs 70%. Reopen mapping to place missing or uncertain points. Accepting a non-optimal photo does not skip landmark placement.',
    metric: language === 'vi' ? 'Phép đo' : 'Measurement',
    value: language === 'vi' ? 'Giá trị' : 'Value',
    target: language === 'vi' ? 'Khoảng tham chiếu' : 'Reference interval',
    quality: language === 'vi' ? 'Chất lượng ảnh' : 'Capture quality',
    confidenceBand: language === 'vi' ? 'dải ước tính độ tin cậy' : 'estimated reliability band',
    aiAdvice: language === 'vi' ? 'LỜI KHUYÊN AI' : 'AI ADVICE',
    provisional: language === 'vi'
      ? 'Khoảng tham chiếu người lớn v2 đang ở trạng thái thử nghiệm; không phải chẩn đoán y khoa hay percentile dân số.'
      : 'Adult v2 reference intervals are provisional; this is not a medical diagnosis or a population percentile.',
  };
  const reportNavigationItems = useMemo<ReportNavigationItem[]>(() => [
    { id: `${reportId}-overview`, label: language === 'vi' ? 'Tổng quan' : 'Overview' },
    { id: `${reportId}-front`, label: language === 'vi' ? 'Chính diện' : 'Front' },
    { id: `${reportId}-side`, label: language === 'vi' ? 'Góc nghiêng' : 'Side' },
    { id: `${reportId}-insights`, label: language === 'vi' ? 'Nhận định' : 'Insights' },
    { id: `${reportId}-measurements`, label: language === 'vi' ? 'Số đo' : 'Measurements' },
  ], [language, reportId]);

  return (
    <div className="precision-result">
      <ReportNavigation
        items={reportNavigationItems}
        label={language === 'vi' ? 'Mục trong báo cáo' : 'Report sections'}
        onRemap={onRemap}
        remapLabel={language === 'vi' ? 'Hiệu chỉnh mốc' : 'Review mapping'}
      />
      <div id={`${reportId}-overview`} className="report-section-anchor" tabIndex={-1}>
        <ReportOverview result={result} imageUrls={imageUrls} language={language} />
      </div>
      <div id={`${reportId}-front`} className="report-section-anchor report-view-section" tabIndex={-1}>
        <ViewAssessments scores={result.scores} imageUrls={imageUrls} language={language} hasAppearance={Boolean(result.appearance)} viewOnly="front" />
      </div>
      <div id={`${reportId}-side`} className="report-section-anchor report-view-section" tabIndex={-1}>
        <ViewAssessments scores={result.scores} imageUrls={imageUrls} language={language} hasAppearance={Boolean(result.appearance)} viewOnly="side" />
      </div>
      <div id={`${reportId}-insights`} className="report-section-anchor report-insights" tabIndex={-1}>
      {result.appearance && (
        <section className="glass-card hybrid-analysis-card">
          <div className="hybrid-analysis-head">
            <div>
              <span className="precision-kicker">{result.scores.appearanceScore === undefined ? t.appearance : t.hybrid}</span>
              <strong className="hybrid-score">{result.scores.appearanceScore === undefined ? '—' : result.scores.appearanceScore.toFixed(2)}<small>/10</small></strong>
            </div>
            <p>{result.appearance.summary}</p>
          </div>
          {result.scores.appearanceScore === undefined && <p className="hybrid-pending-note">{t.compositePending}</p>}

          <div className="psl-pillar-grid">
            {[
              { label: t.harmony, value: result.scores.geometryScore, source: language === 'vi' ? `Hài hòa được ánh xạ · ${COMMUNITY_PSL_WEIGHTS.harmony * 100}%` : `Mapped Harmony · ${COMMUNITY_PSL_WEIGHTS.harmony * 100}%` },
              { label: t.misc, value: result.appearance.skinAndGrooming, source: language === 'vi' ? `AI Misc · ${COMMUNITY_PSL_WEIGHTS.misc * 100}%` : `AI Misc · ${COMMUNITY_PSL_WEIGHTS.misc * 100}%` },
              { label: t.angularity, value: result.appearance.angularity, source: language === 'vi' ? `AI Độ góc cạnh · ${COMMUNITY_PSL_WEIGHTS.angularity * 100}%` : `AI Angularity · ${COMMUNITY_PSL_WEIGHTS.angularity * 100}%` },
              { label: t.dimorphism, value: result.appearance.presentationFit, source: language === 'vi' ? `AI Lưỡng hình · khung Nam/Nữ đã chọn · ${COMMUNITY_PSL_WEIGHTS.dimorphism * 100}%` : `AI Dimorphism · selected male/female frame · ${COMMUNITY_PSL_WEIGHTS.dimorphism * 100}%` },
            ].map((pillar) => (
              <div className="psl-pillar" key={pillar.label}>
                <div><span>{pillar.label}</span><strong>{pillar.value === null ? '—' : pillar.value.toFixed(1)}</strong></div>
                <div className="psl-pillar-track"><i style={{ width: `${pillar.value === null ? 0 : Math.max(0, Math.min(100, pillar.value * 10))}%` }} /></div>
                <small>{pillar.source}</small>
              </div>
            ))}
          </div>

          <p className="precision-notice">{t.formula}</p>
          <p className="precision-notice">{t.communityDisclaimer}</p>
          {pslBreakdown && (
            <p className="precision-notice">{t.weightedBase}: {pslBreakdown.weightedBase.toFixed(2)} · {t.balancePenalty}: −{pslBreakdown.balancePenalty.toFixed(2)} · {t.hybrid}: {pslBreakdown.finalScore.toFixed(2)}/10 <small>({t.rounded})</small></p>
          )}

          {(result.appearance.visibleIndicators?.length ?? 0) > 0 && (
            <div className="visible-indicators">
              <div className="analysis-section-heading"><h3>{t.indicators}</h3><small>{t.indicatorDisclaimer}</small></div>
              <div className="visible-indicator-grid">
                {result.appearance.visibleIndicators.map((indicator, index) => (
                  <article className={`visible-indicator ${indicator.status}`} key={`${indicator.label}-${index}`}>
                    <span>{indicator.status === 'positive' ? '✓' : indicator.status === 'attention' ? '!' : '•'}</span>
                    <div><strong>{indicator.label}</strong><p>{indicator.observation}</p></div>
                  </article>
                ))}
              </div>
            </div>
          )}

          <div className="ai-evidence-grid">
            <div><h3>{t.strengths}</h3><ul>{(result.appearance.strengths ?? []).map((item, index) => <li key={index}>{item}</li>)}</ul></div>
            <div><h3>{t.improvements}</h3><ul>{(result.appearance.improvements ?? []).map((item, index) => <li key={index}>{item}</li>)}</ul></div>
          </div>

          {(result.appearance.evidence?.length ?? 0) > 0 && (
            <details className="ai-evidence-details"><summary>{language === 'vi' ? 'Bằng chứng AI sử dụng' : 'Evidence used by AI'}</summary><ul>{result.appearance.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul></details>
          )}

          {result.appearance.verdict && <blockquote className="ai-verdict"><strong>{t.verdict}</strong><p>{result.appearance.verdict}</p></blockquote>}
        </section>
      )}

      {result.appearanceUnavailableReason && (
        <section className="glass-card ai-unavailable-card"><strong>{t.aiUnavailable}</strong><p>{result.appearanceUnavailableReason}</p></section>
      )}

      <section id={`${reportId}-geometry`} tabIndex={-1} className="glass-card precision-score-card geometry-support-card report-section-anchor">
        <div>
          <span className="precision-kicker">{t.geometry}</span>
          <div className="precision-score">{score === null ? '—' : score.toFixed(2)}<small>/10</small></div>
          {result.scores.confidenceBand && <p>{result.scores.confidenceBand[0].toFixed(2)}–{result.scores.confidenceBand[1].toFixed(2)} {t.confidenceBand}</p>}
        </div>
        <div className="precision-score-meta">
          <div><span>{t.front} · 50%</span><strong>{(result.scores.viewScores ? result.scores.frontScore : score === null ? null : result.scores.frontScore)?.toFixed(2) ?? '—'}</strong></div>
          <div><span>{t.side} · 50%</span><strong>{(result.scores.viewScores ? result.scores.sideScore : score === null ? null : result.scores.sideScore)?.toFixed(2) ?? '—'}</strong></div>
          <div><span>{t.confidence}</span><strong>{Math.round(result.scores.confidence * 100)}%</strong></div>
          <div><span>{t.coverage}</span><strong>{Math.round(result.scores.coverage * 100)}%</strong></div>
        </div>
        <div className="precision-notice">
          {score === null ? <>
            {mappingIncomplete && <p>{t.incomplete}</p>}
            {!capturePassed && !result.scores.qualityOverride && <p>{t.qualityFailed}</p>}
            {!mappingIncomplete && (capturePassed || result.scores.qualityOverride) && <p>{t.noScore}</p>}
          </> : <p>{result.scores.qualityOverride ? t.qualityOverride : t.provisional}</p>}
        </div>
      </section>

      <div id={`${reportId}-spectrum`} tabIndex={-1} className="report-section-anchor">
        <BellCurve
          score={displayedScore ?? undefined}
          language={language}
          mode="score-spectrum"
          source={result.scores.appearanceScore !== undefined || graphUsesVisualFallback ? 'appearance-psl' : 'geometric-harmony'}
        />
        {(graphUsesVisualFallback || displayedScore === null || displayedScore === undefined) && (
          <p className="spectrum-fallback-note">
            {graphUsesVisualFallback
              ? language === 'vi'
                ? 'Điểm hình học đang bị giữ lại vì chất lượng ảnh/độ phủ. Biểu đồ này chỉ là trung bình ba trụ cột AI nhìn thấy, không phải điểm hài hòa hình học.'
                : 'The geometric composite is withheld because capture quality or coverage failed. This graph shows only the average of the three AI visual pillars; it is not geometric harmony.'
              : language === 'vi'
                ? 'Chưa có điểm để đặt marker. Hoàn tất hiệu chỉnh và đạt kiểm tra chất lượng ảnh để hiển thị điểm.'
                : 'No score is available to place a marker yet. Complete calibration and pass capture-quality checks to display one.'}
          </p>
        )}
      </div>

      {(result.appearance?.improvements?.length ?? 0) > 0 && (
        <section id={`${reportId}-advice`} tabIndex={-1} className="glass-card looksmax-routine-card report-section-anchor">
          <div className="looksmax-routine-head">
            <div>
              <span className="precision-kicker">{t.aiAdvice}</span>
              <h3>{t.adviceTitle}</h3>
              <p>{t.adviceSub}</p>
            </div>
          </div>
          <ol className="looksmax-routine-list">
            {result.appearance!.improvements.map((advice, index) => (
              <li key={`${index}-${advice}`}>
                <span>{index + 1}</span>
                <p lang={language} translate="no">{advice}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {!result.appearance && !result.appearanceUnavailableReason && (
        <section className="glass-card ai-unavailable-card">
          <strong>{t.adviceTitle}</strong>
          <p>{t.adviceUnavailable}</p>
        </section>
      )}
      </div>

      <div id={`${reportId}-measurements`} className="report-section-anchor report-measurement-dossier" tabIndex={-1}>
      <section id={`${reportId}-quality`} tabIndex={-1} className="glass-card capture-quality-card">
        <h3>{t.quality}</h3>
        <div className="capture-quality-grid">
          {(['front', 'side'] as const).map((view) => (
            <div key={view}>
              <strong>{view === 'front' ? t.front : t.side}</strong>
              {result.captureQuality[view].checks.map((check) => (
                <span key={check.id} className={check.passed ? 'pass' : 'warn'}>{check.passed ? '✓' : '!'} {captureQualityCheckLabel(check, language, view)}</span>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="glass-card precision-measurements">
        <div className="measurement-toolbar">
          <label><span>{language === 'vi' ? 'Tìm phép đo' : 'Find a measurement'}</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={language === 'vi' ? 'Mắt, mũi, môi, hàm…' : 'Eyes, nose, lips, jaw…'} />
          </label>
          <label className="measurement-review-filter"><input type="checkbox" checked={needsReviewOnly} onChange={(event) => setNeedsReviewOnly(event.target.checked)} />{language === 'vi' ? 'Chỉ hiện mốc cần xem lại' : 'Needs review only'}</label>
          <button type="button" className="btn-action" onClick={() => {
            const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a'); link.href = url; link.download = `face-measurements-${result.createdAt}.json`; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>{language === 'vi' ? 'Tải số đo và mốc (JSON)' : 'Export measurements & anchors (JSON)'}</button>
        </div>
        {searchQuery && <p className="measurement-search-status" role="status">
          {language === 'vi'
            ? `${displayedMeasurements.length} phép đo trên tất cả nhóm`
            : `${displayedMeasurements.length} measurements across all categories`}
        </p>}
        <div className="precision-category-tabs">
          {Object.keys(CATEGORY_LABELS).map((category) => (
            <button key={category} aria-pressed={openCategory === category && !searchQuery} className={openCategory === category && !searchQuery ? 'active' : ''} onClick={() => { setOpenCategory(category); setSearch(''); }}>
              {CATEGORY_LABELS[category][language]}
              <small>{(grouped[category] ?? []).filter((metric) => metric.value !== null && metric.confidence >= .35).length}/{grouped[category]?.length ?? 0}</small>
            </button>
          ))}
        </div>
        <div className="precision-table-wrap">
          <table className="data-table">
            <thead><tr><th>{t.metric}</th><th>{t.value}</th><th>{t.target}</th><th>{t.confidence}</th></tr></thead>
            <tbody>
              {displayedMeasurements.map((measurement) => (
                <tr key={measurement.id}>
                  <td><details className="measurement-detail"><summary>{measurementLabel(measurement.id, measurement.label, language)}</summary>
                    <p>{measurementStatus(measurement, language)}</p>
                    {measurement.landmarkIds && <p>{language === 'vi' ? 'Mốc sử dụng: ' : 'Measured from: '}{measurement.landmarkIds.map((id) => landmarkLabel(measurement.view, id, language)).join(' · ')}</p>}
                    {measurement.unit === 'normalized_distance' && measurement.view === 'side' && <p>{language === 'vi' ? 'Dấu +: phía trước đường; dấu −: phía sau. Khoảng tham chiếu áp dụng cho độ lớn khoảng cách.' : 'Signed line positions: + in front, − behind. The provisional reference interval applies to distance magnitude.'}</p>}
                    <small>{measurement.formulaVersion ?? measurement.targetConfigVersion}</small>
                  </details></td>
                  <td>{formatMeasurement(measurement, language)}</td>
                  <td>{formatReferenceRange(measurement, language)}</td>
                  <td>{Math.round(measurement.confidence * 100)}%</td>
                </tr>
              ))}
              {!displayedMeasurements.length && <tr><td colSpan={4}>
                <p>{language === 'vi' ? 'Không có phép đo phù hợp với các bộ lọc hiện tại.' : 'No measurements match the current filters.'}</p>
                <button type="button" className="btn-action" onClick={() => { setSearch(''); setNeedsReviewOnly(false); setOpenCategory('front_vertical'); }}>{language === 'vi' ? 'Đặt lại bộ lọc phép đo' : 'Reset measurement filters'}</button>
              </td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      </div>
    </div>
  );
};
