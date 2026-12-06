import type { QualityCheck, ViewKind } from '../types';

/**
 * Localized copy for the deterministic capture-quality checks.  The detector
 * keeps the English message as the source of truth for logs and legacy data;
 * the UI uses this helper so a Vietnamese session never exposes a raw English
 * quality warning by accident.
 */
export function captureQualityCheckLabel(
  check: QualityCheck,
  language: 'en' | 'vi',
  view: ViewKind,
): string {
  if (language === 'en') return check.message;

  switch (check.id) {
    case 'landmarks':
      return check.passed
        ? 'Đã phát hiện lưới khuôn mặt'
        : 'Không có lưới tự động; hãy kiểm tra thủ công mọi mốc';
    case 'face-size':
      return 'Vùng khuôn mặt sử dụng được phải cao ít nhất 512 pixel';
    case 'pose':
      return view === 'front' ? 'Góc quay chính diện phải trong ±3°' : 'Góc nghiêng phải trong 87–93°';
    case 'pitch':
      return 'Độ ngửa hoặc cúi đầu phải trong ±3°';
    case 'roll':
      return 'Độ xoay đầu phải trong ±3°';
    case 'expression':
      return 'Giữ miệng và chân mày thư giãn';
    case 'occlusion':
      return 'Phải nhìn rõ mắt, mũi, miệng, hàm và các mốc biên dạng';
    case 'exposure':
      return 'Dùng ánh sáng đều, không bị đen bệt hoặc cháy sáng';
    case 'sharpness':
      return 'Ảnh cần rõ nét';
    default:
      return check.message;
  }
}

/** Translate the small set of detector/refinement warnings that can surface
 * above the mapping editor. Unknown technical details are preserved so the
 * user still has something actionable to report. */
export function mappingWarningLabel(warning: string, language: 'en' | 'vi'): string {
  if (language === 'en') return warning;
  const normalized = warning.toLowerCase();
  if (normalized.includes('side stability pass unavailable')) return 'Không khả dụng bước kiểm tra ổn định góc nghiêng';
  if (normalized.includes('contour refinement unavailable')) return 'Không khả dụng bước tinh chỉnh đường viền';
  if (normalized.includes('automatic mapping was unavailable')) return 'Không khả dụng bản đồ tự động';
  if (normalized.includes('side image could not be mirrored')) return 'Không thể lật ảnh góc nghiêng để kiểm tra lại';
  if (normalized.includes('side image could not be decoded')) return 'Không thể đọc ảnh góc nghiêng để tinh chỉnh đường viền';
  if (normalized.includes('face landmark worker failed')) return 'Bộ phát hiện mốc khuôn mặt gặp lỗi';
  if (normalized.includes('face landmark detection failed')) return 'Phát hiện mốc khuôn mặt thất bại';
  if (normalized.includes('canvas is unavailable')) return 'Trình duyệt không hỗ trợ vùng xử lý ảnh cần thiết';
  return `Chi tiết kỹ thuật: ${warning}`;
}
