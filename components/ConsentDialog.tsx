import React, { useId, useState } from 'react';
import { CaretDown, ShieldCheck } from '@phosphor-icons/react';
import { Modal } from './Modal';

interface ConsentDialogProps {
  language: 'en' | 'vi';
  onAccept: () => void;
  onDecline: () => void;
}

const CONSENT_KEY = 'face-rating-data-consent';

export type ConsentStatus = 'accepted' | 'declined' | 'pending';

function consentStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Privacy settings and opaque browser contexts may deny storage access.
    return null;
  }
}

/**
 * Browser storage is optional: privacy settings and sandboxed contexts can deny it
 * synchronously. Keep preference persistence from becoming an application failure.
 */
export function safeGetLocalStorageItem(key: string): string | null {
  try {
    return consentStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function safeSetLocalStorageItem(key: string, value: string): boolean {
  try {
    const storage = consentStorage();
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function getConsentStatus(): ConsentStatus {
  const status = safeGetLocalStorageItem(CONSENT_KEY);
  // Never infer permission when a prior choice cannot be read.
  return status === 'accepted' || status === 'declined' || status === 'pending' ? status : 'pending';
}

export function setConsentStatus(status: ConsentStatus): void {
  // Keep the in-memory choice usable for this session; do not retry or promote it.
  safeSetLocalStorageItem(CONSENT_KEY, status);
}

export const ConsentDialog: React.FC<ConsentDialogProps> = ({ language, onAccept, onDecline }) => {
  const [expanded, setExpanded] = useState(false);
  const id = useId();

  const t = {
    title: language === 'vi'
      ? 'Phân Tích Ngoại Hình Trên Đám Mây'
      : 'AI Appearance, Misc & Visible-Indicator Analysis',
    description: language === 'vi'
      ? 'Bản đồ mốc và số đo hình học luôn chạy trong trình duyệt. Bạn có muốn cho phép gửi ảnh lên Gemini chỉ khi chủ động bật ước tính ngoại hình dành cho người lớn không?'
      : 'Landmark mapping and geometric measurements run in your browser. Allow the two photos and derived measurements to be sent to Gemini for the adult Misc, angularity, Male/Female-fit, visible-indicator, advice, and verdict sections?',
    detailsToggle: language === 'vi' ? 'Xem chi tiết' : 'View details',
    details: language === 'vi'
      ? [
          'Bản đồ mốc, tỷ lệ và điểm hình học được tính cục bộ trong trình duyệt.',
          'Ảnh chính diện, ảnh nghiêng và các số đo dẫn xuất chỉ được gửi khi bạn bật Báo cáo ngoại hình AI.',
          'Gemini đánh giá Misc, độ góc cạnh, độ phù hợp khung Nam/Nữ, dấu hiệu nhìn thấy, lời khuyên và kết luận; không thể thay đổi hình học đã mapping.',
          'Các dấu hiệu sức khỏe nhìn thấy chỉ là quan sát từ ảnh, không phải chẩn đoán y khoa.',
          'Tắt Báo cáo ngoại hình AI nghĩa là không gửi ảnh. Bạn có thể đổi quyết định bằng nút Báo cáo ngoại hình AI ở đầu trang.',
          'Ước tính ngoại hình không dành cho người dưới 18 tuổi.'
        ]
      : [
          'Landmarks, ratios, and geometric scoring are calculated locally in your browser.',
          'Front/side photos and derived measurements are sent only when you enable the AI report.',
          'Gemini judges the Misc, angularity, Male/Female-fit, visible-indicator, advice, and verdict sections; it cannot overwrite mapped geometry.',
          'Visible wellness indicators are photograph-based observations, not medical diagnoses.',
          'Leaving the appearance option off means no photos are sent for cloud analysis.',
          'You can change your decision with the AI appearance report toggle in the page header.',
          'Appearance estimates are unavailable to users under 18.'
        ],
    accept: language === 'vi' ? 'Cho Phép Báo Cáo AI' : 'Allow AI Report',
    decline: language === 'vi' ? 'Không, Cảm Ơn' : 'No, Thanks',
    note: language === 'vi'
      ? 'Bạn có thể thay đổi lựa chọn này bất cứ lúc nào.'
      : 'You can change this choice at any time.',
  };

  return (
    <Modal overlayClassName="consent-overlay" labelledBy={`${id}-title`} describedBy={`${id}-description`} onDismiss={onDecline} dismissOnBackdrop={false}>
      <div className="consent-dialog animate-fade-in">
        {/* Icon */}
        <div className="consent-icon">
          <ShieldCheck size={40} weight="thin" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
        </div>

        {/* Title */}
        <h2 id={`${id}-title`} className="consent-title" tabIndex={-1} autoFocus>{t.title}</h2>

        {/* Description */}
        <p id={`${id}-description`} className="consent-description">{t.description}</p>

        {/* Expandable Details */}
        <button
          className="consent-details-toggle"
          aria-expanded={expanded}
          aria-controls={`${id}-details`}
          onClick={() => setExpanded(!expanded)}
        >
          {t.detailsToggle}
          <CaretDown size={16} weight="bold" aria-hidden="true" style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }} />
        </button>

          <ul id={`${id}-details`} className="consent-details-list" hidden={!expanded}>
            {t.details.map((item, idx) => (
              <li key={idx}>
                <span className="consent-bullet">•</span>
                {item}
              </li>
            ))}
          </ul>

        {/* Actions — Decline is visually equal to Accept, no dark patterns */}
        <div className="consent-actions">
          <button className="btn consent-btn-decline" onClick={onDecline}>
            {t.decline}
          </button>
          <button className="btn consent-btn-accept" onClick={onAccept}>
            {t.accept}
          </button>
        </div>

        {/* Note */}
        <p className="consent-note">{t.note}</p>
      </div>
    </Modal>
  );
};

// Small toggle for settings area to change consent later
export const ConsentToggle: React.FC<{
  language: 'en' | 'vi';
  status: ConsentStatus;
  onChange: (status: ConsentStatus) => void;
}> = ({ language, status, onChange }) => {
  const isSharing = status === 'accepted';

  const t = {
    label: language === 'vi' ? 'Báo cáo ngoại hình AI' : 'AI appearance report',
    on: language === 'vi' ? 'Đang bật' : 'Enabled',
    off: language === 'vi' ? 'Đã tắt' : 'Disabled',
  };

  return (
    <button
      className={`consent-toggle-btn ${isSharing ? 'active' : ''}`}
      onClick={() => onChange(isSharing ? 'declined' : 'accepted')}
      title={t.label}
      aria-pressed={isSharing}
    >
      <ShieldCheck size={14} weight="bold" aria-hidden="true" />
      <span className="consent-toggle-text">{t.label}: {isSharing ? t.on : t.off}</span>
      <div className={`consent-toggle-track ${isSharing ? 'on' : ''}`}>
        <div className="consent-toggle-thumb" />
      </div>
    </button>
  );
};
