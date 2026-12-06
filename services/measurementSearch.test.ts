import { describe, expect, it } from 'vitest';
import { measurementMatchesSearch, normalizeMeasurementQuery } from './measurementSearch';

const chin = { id: 'front.chin_philtrum', label: 'Chin height / philtrum height' };
const pupils = { id: 'front.ipd_bizygomatic', label: 'Interpupillary distance / bizygomatic width' };

describe('measurement search across languages', () => {
  it.each(['cam', 'CẰM', 'chieu cao cam', '  chiều   cao cằm  ', 'chin height', 'front.chin_philtrum'])(
    'finds a measurement by %s without depending on the current UI language', query => {
      expect(measurementMatchesSearch(chin, query)).toBe(true);
    },
  );
  it('folds Vietnamese đ as well as combining accent marks', () => {
    expect(normalizeMeasurementQuery(' ĐỘ  RỘNG ')).toBe('do rong');
    expect(measurementMatchesSearch(pupils, 'dong tu')).toBe(true);
    expect(measurementMatchesSearch(pupils, 'đồng tử'.normalize('NFD'))).toBe(true);
  });
  it('requires all query words and does not confuse unrelated anatomy', () => {
    expect(measurementMatchesSearch(chin, 'chin pupils')).toBe(false);
    expect(measurementMatchesSearch(chin, 'nose')).toBe(false);
  });
  it('supports the broad category names suggested by the search placeholder', () => {
    expect(measurementMatchesSearch({ ...pupils, category: 'front_eyes' }, 'eyes')).toBe(true);
    expect(measurementMatchesSearch({ ...pupils, category: 'front_eyes' }, 'side eyes')).toBe(false);
  });
  it('treats whitespace-only input as no search and accepts unknown stored labels', () => {
    expect(measurementMatchesSearch(chin, '  \t ')).toBe(true);
    expect(measurementMatchesSearch({ id: 'legacy.custom', label: 'Custom jaw feature' }, 'custom jaw')).toBe(true);
  });
});
