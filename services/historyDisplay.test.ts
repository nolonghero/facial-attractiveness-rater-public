import { describe, expect, it } from 'vitest';
import { summarizeRating, type RatingRecord, type RatingSummary } from './historyDB';
import { filterHistory, historyScore, historySex } from './historyDisplay';
import type { AnalysisResultV2 } from '../types';

const summary = (id: number, score: number, available = true): RatingSummary => ({
  id, timestamp: id, version: 2, totalScore: score, scoreAvailable: available,
  presentationFrame: 'male', summary: '', thumbDataUrl: '/photo.jpg',
});
const filters = { gender: 'all', min: 0, max: 10, sort: 'newest' } as const;

describe('history presentation without rewriting stored analyses', () => {
  it('distinguishes a genuine zero from an unscored placeholder', () => {
    expect(historyScore(summary(1, 0))).toBe(0);
    expect(historyScore(summary(2, 0, false))).toBeNull();
    expect(historyScore(summary(3, NaN))).toBeNull();
  });
  it.each(['highest', 'lowest'] as const)('puts unscored reports last for %s', sort => {
    const records = [summary(1, 0, false), summary(2, 0), summary(3, 7)];
    const result = filterHistory(records, { ...filters, sort });
    expect(result.map(r => r.id)).toEqual(sort === 'highest' ? [3, 2, 1] : [2, 3, 1]);
    expect(records.map(r => r.id)).toEqual([1, 2, 3]);
  });
  it('includes unscored records by default but excludes them from numerical ranges', () => {
    const records = [summary(1, 0, false), summary(2, 0), summary(3, 7)];
    expect(filterHistory(records, filters)).toHaveLength(3);
    expect(filterHistory(records, { ...filters, max: 1 }).map(r => r.id)).toEqual([2]);
    expect(filterHistory(records, { ...filters, min: 8, max: 2 })).toEqual([]);
  });
  it.each([['male', 'Male'], ['masculine', 'Male'], ['female', 'Female'], ['feminine', 'Female']] as const)('normalizes stored %s only for display/filtering', (frame, sex) => {
    const record = { ...summary(1, 5), presentationFrame: frame };
    expect(historySex(record)).toBe(sex);
    expect(filterHistory([record], { ...filters, gender: sex })).toHaveLength(1);
    expect(record.presentationFrame).toBe(frame);
  });
  it('does not invent a sex for unspecified legacy records', () => {
    expect(historySex({ ...summary(1, 4), version: 1, gender: undefined })).toBeNull();
  });
  it.each([null, 0, 5])('projects stored geometry %s without treating zero as missing or recalculating', geometryScore => {
    const record: RatingRecord = {
      id: 1, timestamp: 1, version: 2, totalScore: geometryScore ?? 0,
      frontImageDataUrl: '/front.jpg', sideImageDataUrl: '/side.jpg',
      result: { scores: { geometryScore } } as AnalysisResultV2,
    };
    const before = structuredClone(record);
    const projection = summarizeRating(record);
    expect(projection.scoreAvailable).toBe(geometryScore !== null);
    expect(projection.totalScore).toBe(record.totalScore);
    expect(projection.scoreKind).toBe('geometry');
    expect(record).toEqual(before);
  });
  it('labels saved appearance values separately from geometry', () => {
    const result = summarizeRating({ id: 1, timestamp: 1, version: 2, totalScore: 4.25,
      frontImageDataUrl: '/front', sideImageDataUrl: '/side',
      result: { scores: { geometryScore: 6, appearanceScore: 4.25 } } as AnalysisResultV2 });
    expect(result).toMatchObject({ scoreAvailable: true, scoreKind: 'appearance', totalScore: 4.25 });
  });
});
