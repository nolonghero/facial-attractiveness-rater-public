import type { Measurement } from '../types';
import { measurementLabel } from './measurementLabels';

/** Search labels in either UI language, with or without Vietnamese diacritics. */
export function normalizeMeasurementQuery(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd')
    .toLowerCase().trim().replace(/\s+/g, ' ');
}

export function measurementMatchesSearch(measurement: Pick<Measurement, 'id' | 'label'> & Partial<Pick<Measurement, 'category'>>, query: string): boolean {
  const terms = normalizeMeasurementQuery(query).split(' ').filter(Boolean);
  const searchable = normalizeMeasurementQuery([
    measurement.id,
    measurement.category?.replace(/_/g, ' ') ?? '',
    measurementLabel(measurement.id, measurement.label, 'en'),
    measurementLabel(measurement.id, measurement.label, 'vi'),
  ].join(' '));
  return terms.every(term => searchable.includes(term));
}
