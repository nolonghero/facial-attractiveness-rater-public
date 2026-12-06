import type { RatingSummary } from './historyDB';

export function historyScore(record: RatingSummary): number | null {
  return record.scoreAvailable === false || !Number.isFinite(record.totalScore) ? null : record.totalScore;
}

export function historySex(record: RatingSummary): 'Male' | 'Female' | null {
  if (record.version === 1) return record.gender ?? null;
  if (record.presentationFrame === 'male' || record.presentationFrame === 'masculine') return 'Male';
  if (record.presentationFrame === 'female' || record.presentationFrame === 'feminine') return 'Female';
  return null;
}

export interface HistoryFilters {
  gender: 'all' | 'Male' | 'Female';
  min: number;
  max: number;
  sort: 'newest' | 'oldest' | 'highest' | 'lowest';
}

export function filterHistory(records: RatingSummary[], filters: HistoryFilters): RatingSummary[] {
  const result = records.filter(record => {
    if (filters.gender !== 'all' && historySex(record) !== filters.gender) return false;
    const score = historyScore(record);
    // Keep unscored reports discoverable by default, but never treat them as 0.
    return score === null ? filters.min === 0 && filters.max === 10 : score >= filters.min && score <= filters.max;
  });
  return result.sort((a, b) => {
    if (filters.sort === 'newest') return b.timestamp - a.timestamp;
    if (filters.sort === 'oldest') return a.timestamp - b.timestamp;
    const left = historyScore(a), right = historyScore(b);
    if (left === null || right === null) return left === right ? b.timestamp - a.timestamp : left === null ? 1 : -1;
    return (filters.sort === 'highest' ? right - left : left - right) || b.timestamp - a.timestamp;
  });
}
