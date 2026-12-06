import React, { useId, useState } from 'react';
import { RatingResult as RatingResultType, AnalysisSection } from '../types';
import { BellCurve } from './BellCurve';
import { translateTerm } from '../services/dictionary';

interface RatingResultProps {
  result: RatingResultType;
  imageUrls: { front: string; side: string };
  language?: 'en' | 'vi';
}

const AccordionItem: React.FC<{ section: AnalysisSection, isOpen: boolean, onClick: () => void, language: 'en' | 'vi' }> = ({ section, isOpen, onClick, language }) => {
  const id = useId();
  const texts = {
    feature: language === 'vi' ? 'Chỉ Số' : 'Feature',
    measurement: language === 'vi' ? 'Kết Quả Đo' : 'Measurement',
    idealRange: language === 'vi' ? 'Tiêu Chuẩn Vàng' : 'Ideal Range',
    status: language === 'vi' ? 'Trạng Thái' : 'Status',
    notes: language === 'vi' ? 'Nhận Xét' : 'Notes',
    ideal: language === 'vi' ? 'Chuẩn Vàng' : 'Ideal',
    subOptimal: language === 'vi' ? 'Cần Cải Thiện' : 'Sub-optimal'
  };

  return (
    <div className="accordion-item">
      <button type="button" id={`${id}-toggle`} onClick={onClick} className="accordion-header" aria-expanded={isOpen} aria-controls={`${id}-panel`}>
        <span>{translateTerm(section.sectionName, language)}</span>
        <svg
          className={`accordion-icon ${isOpen ? 'open' : ''}`}
          width="24" height="24"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
        <div id={`${id}-panel`} role="region" aria-labelledby={`${id}-toggle`} hidden={!isOpen} className="accordion-content">
          <div style={{ overflowX: 'auto' }} tabIndex={0} aria-label={texts.measurement}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{texts.feature}</th>
                  <th>{texts.measurement}</th>
                  <th>{texts.idealRange}</th>
                  <th>{texts.status}</th>
                  <th>{texts.notes}</th>
                </tr>
              </thead>
              <tbody>
                {(section.features ?? []).map((feature, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{translateTerm(feature.name, language)}</td>
                    <td>{feature.measurement}</td>
                    <td>{feature.idealRange}</td>
                    <td>
                      {feature.isIdeal ? (
                        <span className="badge-ideal">{texts.ideal}</span>
                      ) : (
                        <span className="badge-warning">{texts.subOptimal}</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{feature.comment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
    </div>
  );
};

const storedScore = (value: number | undefined | null): string => typeof value === 'number' && Number.isFinite(value) ? value.toFixed(1) : '—';

export const RatingResult: React.FC<RatingResultProps> = ({ result, imageUrls, language = 'en' }) => {
  const [openSection, setOpenSection] = useState<string | null>(null);

  const toggleSection = (sectionName: string) => {
    setOpenSection(openSection === sectionName ? null : sectionName);
  };

  const pslList = [
    { 
      name: language === 'vi' ? 'Misc (Độ Sạch/Da/Mắt)' : 'Misc (Grooming / Skin / Clarity)', 
      score: result.pslCriteria?.misc,
      desc: language === 'vi' ? 'Sức khỏe mô mềm, làn da, độ sáng mắt và độ chăm sóc ngoại hình' : 'Soft tissue health, complexion, and eye clarity' 
    },
    { 
      name: language === 'vi' ? 'Dimorphism (Khung Xương Giới Tính)' : 'Dimorphism (Sexual Robustness)', 
      score: result.pslCriteria?.dimorphism,
      desc: language === 'vi' ? 'Khung xương hàm dày nam tính hoặc tỷ lệ nhỏ nhắn thanh thoát nữ tính' : 'Masculine bone mass or feminine delicate proportions' 
    },
    { 
      name: language === 'vi' ? 'Angularity (Độ Sắc Nét & Góc Cạnh)' : 'Angularity (Bone Definition)', 
      score: result.pslCriteria?.angularity,
      desc: language === 'vi' ? 'Độ gai góc xương gò má/quai hàm, độ thon gọn và tạo khối bóng mờ' : 'Skeletal sharpness, leanness, and zygomatic dominance' 
    },
    { 
      name: language === 'vi' ? 'Harmony (Độ Hài Hòa Tổng Thể)' : 'Harmony (Facial Balance)', 
      score: result.pslCriteria?.harmony,
      desc: language === 'vi' ? 'Cân đối tỷ lệ 3 tầng mặt và sự hài hòa giữa các bộ phận mắt - mũi - miệng' : 'Ratio balance across facial thirds and inter-feature alignment' 
    }
  ];

  const texts = {
    finalRating: language === 'vi' ? 'Điểm AI đã lưu' : 'Saved AI appearance estimate',
    frontScore: language === 'vi' ? 'Chính Diện:' : 'Front:',
    sideScore: language === 'vi' ? 'Nghiêng:' : 'Side:',
    gender: language === 'vi' ? 'Giới Tính:' : 'Subject:',
    genderVal: result.genderDetected === 'Male' 
      ? (language === 'vi' ? 'Nam' : 'Male')
      : result.genderDetected === 'Female' ? (language === 'vi' ? 'Nữ' : 'Female') : '—',
    frontImg: language === 'vi' ? 'Ảnh Phân Tích Góc Chính Diện' : 'Front Profile View',
    sideImg: language === 'vi' ? 'Ảnh góc nghiêng đã phân tích' : 'Side Profile View',
    pslTitle: language === 'vi' ? '4 Trụ Cột PSL' : 'The 4 PSL Pillars',
    pslSub: language === 'vi' ? 'Các thành phần AI đã lưu; không tính lại bằng hệ thống đo hiện tại.' : 'Stored AI components; not recalculated using the current measurement system.',
    verdictTitle: language === 'vi' ? 'Phán Quyết' : 'The Verdict',
    adviceTitle: language === 'vi' ? 'Lộ Trình Looksmaxxing' : 'Your Looksmax Routine',
    adviceSub: language === 'vi' ? 'Nhắm thẳng vào các chỉ số bạn đang trượt chuẩn:' : 'Targeted at the checks you failed:',
    tableTitle: language === 'vi' ? 'Bảng Chỉ Số Chi Tiết' : 'Full Measurement Sheet',
    tableSub: language === 'vi' ? 'Nhấn từng mục để xem số đo và trạng thái từng chỉ số:' : 'Tap any section for feature-by-feature measurements and status:',
    idealCount: language === 'vi' ? 'chỉ số đạt chuẩn' : 'checks passed',
  };

  // Derived stats — computed locally, no extra tokens.
  const allFeatures = (result.detailedAnalysis || []).flatMap((s) => s.features || []);
  const idealCount = allFeatures.filter((f) => f.isIdeal).length;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
      
      {/* Photo-quality note — only appears when the rater flagged a sub-ideal but gradable shot */}
      {(result.angleNote?.trim() || (result.isImageInvalid && result.warningDisclaimer)) && (
        <div className="angle-note animate-fade-in">
          <span className="angle-note-icon" aria-hidden="true">
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </span>
          <div>
            <strong>{language === 'vi' ? 'Ảnh chưa tối ưu' : 'Sub-optimal photo'}</strong>
            <p lang={language} translate="no">{result.angleNote?.trim() || result.warningDisclaimer}</p>
          </div>
        </div>
      )}

      {/* Main Total Score Banner */}
      <div className="glass-card animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '2.5rem 2rem' }}>
        <span style={{ textTransform: 'uppercase', fontSize: '0.8rem', letterSpacing: '0.15em', fontWeight: 700, color: 'var(--accent-secondary)', marginBottom: '0.5rem' }}>
          {texts.finalRating}
        </span>
        <h2 className="title text-gradient" style={{ fontSize: '4.5rem', lineHeight: 1.1, marginBottom: '0.75rem' }}>
          {storedScore(result.totalScore)} <span style={{ fontSize: '2rem', color: 'var(--text-secondary)' }}>/ 10</span>
        </h2>
        
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', margin: '0.75rem 0 1.5rem 0' }}>
          <div className="score-badge">
            <span>{texts.frontScore}</span>
            <strong>{storedScore(result.frontScore)} / 10</strong>
          </div>
          <div className="score-badge">
            <span>{texts.sideScore}</span>
            <strong>{storedScore(result.sideScore)} / 10</strong>
          </div>
          <div className="score-badge" style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}>
            <span>{texts.gender}</span>
            <strong>{texts.genderVal}</strong>
          </div>
          {allFeatures.length > 0 && (
            <div className="score-badge">
              <span>{texts.idealCount}</span>
              <strong>{idealCount} / {allFeatures.length}</strong>
            </div>
          )}
        </div>

        <div lang={language} translate="no" style={{ fontSize: '1.125rem', maxWidth: '750px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {result.summary}
        </div>
      </div>

      {/* Profile Images Display */}
      <div className="flex-row">
        <div className="glass-card" style={{ flex: 1, padding: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{texts.frontImg}</span>
          <img src={imageUrls.front} alt="Front Profile" style={{ width: '100%', maxWidth: '320px', borderRadius: '0.75rem', objectFit: 'cover', border: '1px solid var(--border-glass)' }} />
        </div>
        <div className="glass-card" style={{ flex: 1, padding: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{texts.sideImg}</span>
          <img src={imageUrls.side} alt="Side Profile" style={{ width: '100%', maxWidth: '320px', borderRadius: '0.75rem', objectFit: 'cover', border: '1px solid var(--border-glass)' }} />
        </div>
      </div>

      {/* 4 Core PSL Criteria Metric Cards */}
      <div className="glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div>
          <h3 className="title" style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>{texts.pslTitle}</h3>
          <p className="subtitle" style={{ fontSize: '0.9rem' }}>{texts.pslSub}</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
          {pslList.map((item, idx) => (
            <div key={idx} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-glass)', borderRadius: '0.75rem', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{item.name.split(' (')[0]}</span>
                <span className="text-gradient" style={{ fontWeight: 800, fontSize: '1.2rem' }}>{storedScore(item.score)}</span>
              </div>
              <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '999px', overflow: 'hidden' }}>
                <div style={{ width: `${Number.isFinite(item.score) ? Math.min(100, Math.max(0, item.score * 10)) : 0}%`, height: '100%', background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))', borderRadius: '999px' }} />
              </div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{item.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Final Verdict Section */}
      {result.finalVerdict && (
        <div className="glass-card verdict-card animate-fade-in" style={{ padding: '2rem', borderLeft: '4px solid var(--accent-tertiary)', background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.08), rgba(20, 20, 30, 0.6))' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
            <span style={{ fontSize: '1.5rem' }}>⚖️</span>
            <h3 className="title" style={{ fontSize: '1.5rem', margin: 0, color: 'var(--text-primary)' }}>{texts.verdictTitle}</h3>
          </div>
          <div lang={language} translate="no" style={{ fontSize: '1.15rem', color: 'var(--text-primary)', fontStyle: 'italic', lineHeight: 1.6, padding: '1rem', background: 'rgba(0,0,0,0.3)', borderRadius: '0.5rem', border: '1px solid rgba(255,255,255,0.05)' }}>
            "{result.finalVerdict}"
          </div>
        </div>
      )}

      {/* Interactive Bell Curve Distribution */}
      <BellCurve score={result.totalScore} language={language} mode="score-spectrum" source="appearance-psl" />

      {/* Relevant Actionable Advice */}
      {result.relevantAdvice && result.relevantAdvice.length > 0 && (
        <div className="glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div>
            <h3 className="title" style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>{texts.adviceTitle}</h3>
            <p className="subtitle" style={{ fontSize: '0.9rem' }}>{texts.adviceSub}</p>
          </div>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', listStyle: 'none', padding: 0 }}>
            {result.relevantAdvice.map((advice, idx) => (
              <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', background: 'rgba(255,255,255,0.02)', padding: '1rem', borderRadius: '0.5rem', border: '1px solid var(--border-glass)' }}>
                <span style={{ color: 'var(--accent-primary)', fontWeight: 800, fontSize: '1.1rem' }}>🔹</span>
                <div style={{ flex: 1 }}>
                  <span lang={language} translate="no" style={{ color: 'var(--text-primary)', fontSize: '0.98rem', lineHeight: 1.5 }}>{advice}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Detailed Facial Analysis Accordion Table */}
      <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-glass)' }}>
          <h3 className="title" style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>{texts.tableTitle}</h3>
          <p className="subtitle" style={{ fontSize: '0.9rem' }}>{texts.tableSub}</p>
        </div>
        <div>
          {!result.detailedAnalysis?.length && <p className="legacy-measurements-empty">{language === 'vi' ? 'Báo cáo này không lưu số đo chi tiết.' : 'No detailed measurements were saved with this report.'}</p>}
          {result.detailedAnalysis && result.detailedAnalysis.map((section, idx) => (
            <AccordionItem
              key={idx}
              section={section}
              isOpen={openSection === section.sectionName}
              onClick={() => toggleSection(section.sectionName)}
              language={language}
            />
          ))}
        </div>
      </div>

    </div>
  );
};
