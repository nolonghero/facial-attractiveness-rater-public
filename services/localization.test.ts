import { describe, expect, it } from 'vitest';
import type { QualityCheck } from '../types';
import { landmarkLabel, landmarkPlacementInstruction } from './landmarkSchema';
import { captureQualityCheckLabel, mappingWarningLabel } from './qualityLabels';

const check = (id: QualityCheck['id'], passed = false): QualityCheck => ({
  id,
  passed,
  message: passed ? 'English pass message' : 'English warning message',
});

describe('Vietnamese precision UI localization', () => {
  it('translates semantic landmark labels and placement guidance for both views', () => {
    expect(landmarkLabel('front', 'exocanthion_left', 'vi')).toBe('Khóe mắt ngoài trái ảnh');
    expect(landmarkLabel('side', 'pronasale', 'vi')).toBe('Đầu mũi');
    expect(landmarkPlacementInstruction('front', 'pronasale', 'vi')).toContain('Đặt tại điểm nhô');
    expect(landmarkPlacementInstruction('side', 'cervical', 'vi')).toContain('chỗ lõm sâu nhất');
  });

  it('translates deterministic quality checks without changing English mode', () => {
    expect(captureQualityCheckLabel(check('pose'), 'vi', 'front')).toContain('chính diện');
    expect(captureQualityCheckLabel(check('pose'), 'vi', 'side')).toContain('87–93°');
    expect(captureQualityCheckLabel(check('sharpness'), 'en', 'front')).toBe('English warning message');
  });

  it('translates known mapping warnings and keeps unknown details reportable', () => {
    expect(mappingWarningLabel('Side stability pass unavailable', 'vi')).toContain('ổn định góc nghiêng');
    expect(mappingWarningLabel('Unexpected detector detail', 'vi')).toBe('Chi tiết kỹ thuật: Unexpected detector detail');
  });
});
