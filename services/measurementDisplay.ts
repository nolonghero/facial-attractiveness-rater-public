import type { Measurement } from '../types';

export function formatMeasurement(measurement: Measurement | undefined, language: 'en' | 'vi', value = measurement?.value): string {
  if (!measurement || value == null || !Number.isFinite(value)) return '—';
  const number = (digits: number, n = value) => n.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (measurement.unit === 'degree') return `${number(1)}°`;
  if (measurement.unit === 'percent') return `${number(1)}%`;
  if (measurement.unit === 'normalized_distance') {
    const pupilBasis = measurement.normalizationBasis === 'interpupillary_width'
      || (!measurement.normalizationBasis && measurement.view === 'front');
    const basis = pupilBasis
      ? (language === 'vi' ? 'khoảng đồng tử' : 'pupil distance')
      : (language === 'vi' ? 'chiều cao mặt' : 'face height');
    return `${number(2, value * 100)}% ${basis}`;
  }
  return `${number(3)}×`;
}

export function formatReferenceRange(measurement: Measurement, language: 'en' | 'vi'): string {
  if (!measurement.preferredRange) return '—';
  return measurement.preferredRange.map((value) => formatMeasurement(measurement, language, value)).join(' – ');
}

export function measurementStatus(measurement: Measurement, language: 'en' | 'vi'): string {
  if (measurement.value === null) return language === 'vi' ? 'Cần kiểm tra mốc bị thiếu, bị che hoặc trùng vị trí.' : 'Review missing, hidden, or coincident landmarks.';
  if (measurement.scoringExcludedReason) return language === 'vi' ? 'Số đo tham khảo; không tính vào điểm.' : 'Reference measurement; excluded from scoring.';
  if (measurement.confidence < .35) return language === 'vi' ? 'Đặt lại các mốc này trên ảnh để tính điểm; vị trí gợi ý chưa phải số đo đã xác minh.' : 'Place these landmarks on the photo to score them; suggested positions are not verified measurements.';
  return language === 'vi' ? 'Đã sẵn sàng' : 'Ready';
}
