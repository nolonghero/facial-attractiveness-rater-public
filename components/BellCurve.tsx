import React, { useId, useState } from 'react';

export type BellCurveScoreSource = 'geometric-harmony' | 'appearance-psl';

interface BellCurveProps {
  score?: number;
  percentile?: number;
  language?: 'en' | 'vi';
  mode?: 'legacy-percentile' | 'score-spectrum';
  /** Optional report provenance; legacy callers retain the original PSL heading. */
  source?: BellCurveScoreSource;
}

interface TierInfo {
  name: string;
  scoreRange: string;
  description: string;
  color: string;
}

interface ScoreLevel {
  id: string;
  min: number;
  range: string;
  name: { en: string; vi: string };
  color: string;
}

/**
 * The score bands are part of the user-facing scale. Keep them explicit so
 * the curve can show every level instead of only the currently selected tier.
 */
const SCORE_LEVELS: ScoreLevel[] = [
  {
    id: 'severe',
    min: 0,
    range: '0.0 – <4.0 / 10',
    name: { en: 'Sub-5 / Lower reference band', vi: 'Sub-5 / Dải tham chiếu thấp' },
    color: '#f43f5e',
  },
  {
    id: 'below-baseline',
    min: 4,
    range: '4.0 – <5.0 / 10',
    name: { en: 'LTN / LTB · Low-tier normie / Becky', vi: 'LTN / LTB · Normie / Becky bậc thấp' },
    color: '#fbbf24',
  },
  {
    id: 'baseline',
    min: 5,
    range: '5.0 – <6.3 / 10',
    name: { en: 'MTN / MTB · Mid-tier normie / Becky', vi: 'MTN / MTB · Normie / Becky bậc trung' },
    color: '#a3e635',
  },
  {
    id: 'above-baseline',
    min: 6.3,
    range: '6.3 – <7.0 / 10',
    name: { en: 'HTN / HTB · High-tier normie / Becky', vi: 'HTN / HTB · Normie / Becky bậc cao' },
    color: '#38bdf8',
  },
  {
    id: 'chadlite',
    min: 7,
    range: '7.0 – <7.5 / 10',
    name: { en: 'Chadlite / Stacylite', vi: 'Chadlite / Stacylite' },
    color: '#a5b4fc',
  },
  {
    id: 'very-strong',
    min: 7.5,
    range: '7.5 – 10.0 / 10',
    name: { en: 'Chad / Stacy', vi: 'Chad / Stacy' },
    color: '#ec4899',
  },
];

const scoreLevelFor = (score: number): ScoreLevel => {
  const bounded = Math.max(0, Math.min(10, score));
  return [...SCORE_LEVELS].reverse().find((level) => bounded >= level.min) ?? SCORE_LEVELS[0];
};

const getTierInfo = (p: number, lang: 'en' | 'vi' = 'en'): TierInfo => {
  const level = scoreLevelFor(getScoreFromPercentile(p));
  return {
    name: level.name[lang], scoreRange: level.range, color: level.color,
    description: lang === 'vi'
      ? 'Nhãn cộng đồng theo thang hiển thị của trang. Phép đổi percentile cũ được giữ để đọc lịch sử; không phải phân bố dân số đã được xác thực.'
      : 'Community terminology on this site’s display scale. The legacy percentile conversion is retained for history, not as a validated population distribution.',
  };
};

const getScoreTierInfo = (score: number, lang: 'en' | 'vi' = 'en'): TierInfo => {
  const level = scoreLevelFor(score);
  const description = lang === 'vi'
    ? `Vị trí trên thang điểm cấu hình v2 hiện tại: ${score.toFixed(2)}/10. Đây là dải điểm tham chiếu thử nghiệm, không phải percentile dân số.`
    : `Position on the current v2 configured score scale: ${score.toFixed(2)}/10. This is a provisional reference band, not a population percentile.`;
  return { name: level.name[lang], scoreRange: level.range, color: level.color, description };
};

const getScoreFromPercentile = (p: number): number => {
  const points = [
    [0.1, 1.0],
    [15, 4.0],
    [40, 5.0],
    [75, 6.3],
    [90, 7.5],
    [99, 8.5],
    [99.9, 9.0],
    [100, 10.0]
  ];
  if (p <= points[0][0]) return points[0][1];
  if (p >= points[points.length-1][0]) return points[points.length-1][1];
  for (let i = 0; i < points.length - 1; i++) {
    const [p1, s1] = points[i];
    const [p2, s2] = points[i+1];
    if (p >= p1 && p <= p2) {
      const ratio = (p - p1) / (p2 - p1);
      return s1 + ratio * (s2 - s1);
    }
  }
  return 5.0;
};

const getPercentileFromScore = (s: number): number => {
  const points = [
    [0.1, 1.0],
    [15, 4.0],
    [40, 5.0],
    [75, 6.3],
    [90, 7.5],
    [99, 8.5],
    [99.9, 9.0],
    [100, 10.0]
  ];
  if (s <= points[0][1]) return points[0][0];
  if (s >= points[points.length-1][1]) return points[points.length-1][0];
  for (let i = 0; i < points.length - 1; i++) {
    const [p1, s1] = points[i];
    const [p2, s2] = points[i+1];
    if (s >= s1 && s <= s2) {
      const ratio = (s - s1) / (s2 - s1);
      return p1 + ratio * (p2 - p1);
    }
  }
  return 50;
};

// Calculate height along a standard normal bell curve centered at x=50 with sigma=18
const getBellY = (x: number): number => {
  const mean = 50;
  const sigma = 18;
  const exponent = -Math.pow(x - mean, 2) / (2 * Math.pow(sigma, 2));
  const normalVal = Math.exp(exponent);
  return 48 - normalVal * 42;
};

export const BellCurve: React.FC<BellCurveProps> = ({ score, percentile, language = 'en', mode = 'legacy-percentile', source }) => {
  const chartId = useId();
  const lang = language as 'en' | 'vi';
  const scoreSpectrum = mode === 'score-spectrum';
  const hasScore = score !== undefined && Number.isFinite(score);
  const boundedScore = Math.max(0, Math.min(10, score ?? 5));
  const basePercentile = scoreSpectrum ? hasScore ? boundedScore * 10 : 50 : hasScore ? getPercentileFromScore(score!) : (percentile || 50);
  
  const [interactivePercentile, setInteractivePercentile] = useState<number>(basePercentile);
  const [isExploring, setIsExploring] = useState<boolean>(false);

  const activePercentile = isExploring ? interactivePercentile : basePercentile;
  const activeScore = scoreSpectrum ? activePercentile / 10 : getScoreFromPercentile(activePercentile);
  const withheldTier: TierInfo = {
    name: lang === 'vi' ? 'Điểm đang được giữ lại' : 'Score withheld',
    scoreRange: '—',
    description: lang === 'vi'
      ? 'Biểu đồ vẫn được giữ lại để xem giao diện, nhưng không đặt marker khi chất lượng ảnh hoặc độ phủ số đo chưa đủ để tạo điểm.'
      : 'The graph remains available for context, but no marker is shown until capture quality and measurement coverage are sufficient for a score.',
    color: '#fbbf24',
  };
  const tier = scoreSpectrum ? hasScore ? getScoreTierInfo(activeScore, lang) : withheldTier : getTierInfo(activePercentile, lang);
  const activeLevel = scoreSpectrum && !hasScore ? null : scoreLevelFor(activeScore);
  const markerX = Math.max(2, Math.min(98, activePercentile));
  const markerY = getBellY(markerX);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsExploring(true);
    setInteractivePercentile(parseFloat(e.target.value));
  };

  const handleReset = () => {
    setIsExploring(false);
    setInteractivePercentile(basePercentile);
  };

  const texts = {
    title: scoreSpectrum
      ? source === 'geometric-harmony'
        ? language === 'vi' ? 'Thang điểm Hài hòa hình học' : 'Geometric Harmony score spectrum'
        : source === 'appearance-psl'
          ? language === 'vi' ? 'Thang điểm Ước tính ngoại hình / PSL' : 'Appearance / PSL Estimate score spectrum'
          : language === 'vi' ? 'Biểu Đồ Phổ Điểm PSL' : 'Interactive PSL Score Spectrum'
      : language === 'vi' ? 'Biểu Đồ Phân Bố & Xếp Hạng Tỷ Lệ Vàng' : 'Interactive Distribution & Ranking',
    subtitle: scoreSpectrum
      ? language === 'vi' ? 'Biểu đồ cũ đã trở lại dưới dạng thang điểm. Kéo thanh trượt để khám phá từng dải; đây không phải phân bố dân số đã được xác thực.' : 'The original interactive graph, now plotted as a score scale. Drag to explore each band; it is not a validated population distribution.'
      : language === 'vi' ? 'Khám phá phổ xếp hạng thẩm mỹ. Kéo thanh trượt bên dưới để xem ý nghĩa của từng phần trăm.' : 'Explore the aesthetic distribution. Drag the slider below or hover across percentiles.',
    snapBtn: scoreSpectrum
      ? language === 'vi' ? `Quay Về Điểm Của Bạn (${boundedScore.toFixed(2)}/10)` : `Snap to Your Score (${boundedScore.toFixed(2)}/10)`
      : language === 'vi' ? `Quay Về Điểm Của Bạn (${basePercentile.toFixed(1)}%)` : `Snap to Your Score (${basePercentile.toFixed(1)}%)`,
    exploring: scoreSpectrum ? language === 'vi' ? 'Đang Khám Phá Dải Điểm' : 'Exploring Score Band' : language === 'vi' ? 'Đang Khám Phá Nhóm' : 'Exploring Percentile',
    detected: scoreSpectrum ? hasScore ? language === 'vi' ? 'Điểm Của Bạn' : 'Your Current Score' : language === 'vi' ? 'Điểm đang được giữ lại' : 'Score withheld' : language === 'vi' ? 'Xếp Hạng Phát Hiện' : 'Your Detected Percentile',
    scoreEq: language === 'vi' ? 'Điểm Quy Đổi' : 'Score Equivalent',
    dragLabel: scoreSpectrum ? language === 'vi' ? 'Khám phá thang điểm:' : 'Explore the score scale:' : language === 'vi' ? 'Kéo thanh trượt dọc biểu đồ:' : 'Drag along the curve:',
  };

  return (
    <div className="glass-card bell-curve-container" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem', padding: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h3 className="title" style={{ fontSize: '1.75rem', marginBottom: '0.25rem' }}>
            {texts.title}
          </h3>
          <p className="subtitle" style={{ fontSize: '0.95rem' }}>
            {texts.subtitle}
          </p>
        </div>
        {isExploring && (
          <button 
            onClick={handleReset} 
            className="btn btn-secondary" 
            style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <span>{texts.snapBtn}</span>
          </button>
        )}
      </div>

      {/* Interactive Status Banner */}
      <div 
        className="tier-banner animate-fade-in" 
        data-score-tier={activeLevel?.id}
        style={{ 
          background: 'rgba(255, 255, 255, 0.03)', 
          border: `1px solid ${tier.color}66`, 
          borderRadius: '1rem', 
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          boxShadow: `0 0 20px ${tier.color}15`
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, color: tier.color }}>
            {isExploring ? texts.exploring : texts.detected}: {scoreSpectrum ? hasScore ? `${activeScore.toFixed(2)}/10` : '—' : `${activePercentile.toFixed(1)}th`}
          </span>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            {texts.scoreEq}: <strong style={{ color: 'var(--text-primary)' }}>{scoreSpectrum && !hasScore ? '—' : `${activeScore.toFixed(2)} / 10`}</strong>
          </span>
        </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)' }}>
           {tier.name}
          </div>
          <strong style={{ fontSize: '1rem', color: tier.color }}>
            {tier.scoreRange}
          </strong>
          <p style={{ fontSize: '0.925rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {tier.description}
          </p>
      </div>

      {/* SVG Bell Curve Visualization */}
      <div style={{ position: 'relative', width: '100%', height: '15rem', marginTop: '0.5rem' }}>
        <svg width="100%" height="100%" viewBox="0 0 100 55" preserveAspectRatio="none">
          <defs>
            <linearGradient id={`${chartId}-fill`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" style={{ stopColor: '#f43f5e', stopOpacity: 0.2 }} />
              <stop offset="35%" style={{ stopColor: '#fbbf24', stopOpacity: 0.35 }} />
              <stop offset="50%" style={{ stopColor: '#a3e635', stopOpacity: 0.4 }} />
              <stop offset="75%" style={{ stopColor: '#38bdf8', stopOpacity: 0.5 }} />
              <stop offset="92%" style={{ stopColor: '#ec4899', stopOpacity: 0.65 }} />
              <stop offset="100%" style={{ stopColor: '#a855f7', stopOpacity: 0.8 }} />
            </linearGradient>
            
            <linearGradient id={`${chartId}-stroke`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" style={{ stopColor: '#f43f5e' }} />
              <stop offset="35%" style={{ stopColor: '#fbbf24' }} />
              <stop offset="50%" style={{ stopColor: '#a3e635' }} />
              <stop offset="75%" style={{ stopColor: '#38bdf8' }} />
              <stop offset="92%" style={{ stopColor: '#ec4899' }} />
              <stop offset="100%" style={{ stopColor: '#a855f7' }} />
            </linearGradient>
          </defs>

          {/* Grid lines & background reference */}
          <line x1="0" y1="48" x2="100" y2="48" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />
          <line x1="50" y1="6" x2="50" y2="48" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" strokeDasharray="1 1" />
          <line x1="84" y1="18" x2="84" y2="48" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" strokeDasharray="1 1" />
          <line x1="16" y1="18" x2="16" y2="48" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" strokeDasharray="1 1" />

          {/* Bell curve area and curve line */}
          <path 
            d={`M 0 48 ${Array.from({ length: 101 }, (_, i) => `L ${i} ${getBellY(i)}`).join(' ')} L 100 48 Z`}
            fill={`url(#${chartId}-fill)`}
          />
          <path 
            d={`M 0 ${getBellY(0)} ${Array.from({ length: 101 }, (_, i) => `L ${i} ${getBellY(i)}`).join(' ')}`}
            fill="none" 
            stroke={`url(#${chartId}-stroke)`}
            strokeWidth="0.8"
          />

          {/* Active Marker Line */}
          {(!scoreSpectrum || hasScore) && <line
            x1={markerX} 
            y1="48" 
            x2={markerX} 
            y2={markerY} 
            stroke={tier.color} 
            strokeWidth="0.8" 
            strokeDasharray="1.5 1.5" 
          />}
          
          {/* Active Marker Glowing Dot */}
          {(!scoreSpectrum || hasScore) && <>
            <circle cx={markerX} cy={markerY} r="3" fill={tier.color} opacity="0.3" />
            <circle cx={markerX} cy={markerY} r="1.8" fill={tier.color} stroke="#0a0a0f" strokeWidth="0.4" />
          </>}

          {/* X-axis labels */}
          {[0, 25, 50, 75, 100].map(value => <text key={value} x={value} y="53" fontFamily="inherit" fontSize="2.2" fill="var(--text-secondary)" textAnchor={value === 0 ? 'start' : value === 100 ? 'end' : 'middle'}>{scoreSpectrum ? `${value / 10}` : `${value}%`}</text>)}
        </svg>
      </div>

      <section className="bell-curve-levels" aria-label={language === 'vi' ? 'Các mức điểm' : 'Score levels'}>
        <div className="bell-curve-levels-heading">
          <strong>{language === 'vi' ? 'Các mức điểm' : 'Score levels'}</strong>
          <span>{language === 'vi' ? 'Tên bậc cộng đồng; ngưỡng /10 do trang cấu hình, không phải ngưỡng PSL tiêu chuẩn.' : 'Community tier names; /10 cutoffs are this site’s mapping, not standard PSL thresholds.'}</span>
        </div>
        <div className="bell-curve-levels-grid">
          {SCORE_LEVELS.map((level) => (
            <div
              key={level.id}
              className={`bell-curve-level${activeLevel?.id === level.id ? ' active' : ''}`}
              style={{ '--level-color': level.color } as React.CSSProperties}
            >
              <span className="bell-curve-level-name">{level.name[lang]}</span>
              <strong>{level.range}</strong>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Range Slider */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <label htmlFor={`${chartId}-slider`} style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
          <span>{texts.dragLabel}</span>
          <span style={{ color: tier.color }}>{scoreSpectrum ? hasScore ? `${activeScore.toFixed(2)}/10` : '—' : `${activePercentile.toFixed(1)}%`}</span>
        </label>
        <input 
          id={`${chartId}-slider`}
          type="range" 
          min={scoreSpectrum ? 0 : 1}
          max={scoreSpectrum ? 100 : 99.9}
          step="0.1" 
          value={activePercentile} 
          onChange={handleSliderChange}
          disabled={scoreSpectrum && !hasScore}
          className="custom-range-slider"
          style={{
            width: '100%',
            accentColor: tier.color,
            cursor: 'pointer'
          }}
        />
      </div>
    </div>
  );
};
