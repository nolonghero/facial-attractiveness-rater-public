import type { AgeBand, LandmarkSet, MeasurementUnit, PresentationFrame } from '../types';
import { calculateMeasurements } from './measurementEngine';

export interface BenchmarkMetadata {
  ageBand: AgeBand;
  presentationFrame: PresentationFrame;
  skinToneBand: string;
  deviceClass: string;
  lightingBand: string;
  orientationBand: string;
}

/**
 * Deliberately image-free and identifier-free benchmark record. `sampleId` must
 * be a study-issued opaque ID, never a name, email address, file path, or URL.
 */
export interface DeidentifiedBenchmarkRecord {
  sampleId: string;
  metadata: BenchmarkMetadata;
  reference: Record<'front' | 'side', LandmarkSet>;
  automatic: Record<'front' | 'side', LandmarkSet>;
  repeatedManual?: Array<Record<'front' | 'side', LandmarkSet>>;
  correctionTimeMs?: number;
  adultAppearanceRatings?: number[];
}

export interface BenchmarkSummary {
  samples: number;
  medianLandmarkErrorPx: number | null;
  medianRepeatPlacementPx: number | null;
  measurementMaeByUnit: Partial<Record<MeasurementUnit, number>>;
  medianCoverage: number | null;
  medianCorrectionTimeMs: number | null;
  appearanceIcc: number | null;
}

const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};

function commonLandmarkErrors(reference: LandmarkSet, candidate: LandmarkSet): number[] {
  const candidateMap = new Map(candidate.points.filter((point) => point.visible).map((point) => [point.id, point]));
  return reference.points
    .filter((point) => point.visible && candidateMap.has(point.id))
    .map((point) => {
      const other = candidateMap.get(point.id)!;
      return Math.hypot(
        (point.x - other.x) * reference.imageWidth,
        (point.y - other.y) * reference.imageHeight,
      );
    });
}

/** ICC(2,1): two-way random-effects, absolute-agreement, single rating. */
export function intraclassCorrelation(ratingRows: number[][]): number | null {
  const rows = ratingRows.filter((row) => row.length >= 2 && row.every(Number.isFinite));
  if (rows.length < 2) return null;
  const raterCount = rows[0].length;
  if (!rows.every((row) => row.length === raterCount)) return null;
  const subjectCount = rows.length;
  const rowMeans = rows.map((row) => row.reduce((sum, value) => sum + value, 0) / raterCount);
  const columnMeans = Array.from({ length: raterCount }, (_, column) =>
    rows.reduce((sum, row) => sum + row[column], 0) / subjectCount);
  const grandMean = rowMeans.reduce((sum, value) => sum + value, 0) / subjectCount;
  const msRows = raterCount * rowMeans.reduce((sum, value) => sum + (value - grandMean) ** 2, 0) / (subjectCount - 1);
  const msColumns = subjectCount * columnMeans.reduce((sum, value) => sum + (value - grandMean) ** 2, 0) / (raterCount - 1);
  const residual = rows.reduce((total, row, subject) => total + row.reduce((sum, value, rater) =>
    sum + (value - rowMeans[subject] - columnMeans[rater] + grandMean) ** 2, 0), 0);
  const msError = residual / ((subjectCount - 1) * (raterCount - 1));
  const denominator = msRows + (raterCount - 1) * msError + raterCount * (msColumns - msError) / subjectCount;
  return denominator ? (msRows - msError) / denominator : null;
}

export function summarizeBenchmark(records: DeidentifiedBenchmarkRecord[]): BenchmarkSummary {
  const landmarkErrors: number[] = [];
  const repeatErrors: number[] = [];
  const coverage: number[] = [];
  const correctionTimes: number[] = [];
  const measurementErrors: Partial<Record<MeasurementUnit, number[]>> = {};
  for (const record of records) {
    for (const view of ['front', 'side'] as const) {
      landmarkErrors.push(...commonLandmarkErrors(record.reference[view], record.automatic[view]));
      for (const repeated of record.repeatedManual ?? []) {
        repeatErrors.push(...commonLandmarkErrors(record.reference[view], repeated[view]));
      }
    }
    if (Number.isFinite(record.correctionTimeMs)) correctionTimes.push(record.correctionTimeMs!);
    const referenceMeasurements = calculateMeasurements(record.reference.front, record.reference.side);
    const automaticMeasurements = calculateMeasurements(record.automatic.front, record.automatic.side);
    const automaticMap = new Map(automaticMeasurements.map((measurement) => [measurement.id, measurement]));
    let available = 0;
    for (const referenceMeasurement of referenceMeasurements) {
      const automaticMeasurement = automaticMap.get(referenceMeasurement.id);
      if (referenceMeasurement.value === null || automaticMeasurement?.value === null || automaticMeasurement?.value === undefined) continue;
      available++;
      (measurementErrors[referenceMeasurement.unit] ||= []).push(Math.abs(referenceMeasurement.value - automaticMeasurement.value));
    }
    coverage.push(referenceMeasurements.length ? available / referenceMeasurements.length : 0);
  }
  const ratingRows = records.map((record) => record.adultAppearanceRatings ?? []).filter((row) => row.length >= 2);
  return {
    samples: records.length,
    medianLandmarkErrorPx: median(landmarkErrors),
    medianRepeatPlacementPx: median(repeatErrors),
    measurementMaeByUnit: Object.fromEntries(Object.entries(measurementErrors).map(([unit, values]) => [
      unit,
      values!.reduce((sum, value) => sum + value, 0) / values!.length,
    ])),
    medianCoverage: median(coverage),
    medianCorrectionTimeMs: median(correctionTimes),
    appearanceIcc: intraclassCorrelation(ratingRows),
  };
}

export function stratifyBenchmark(
  records: DeidentifiedBenchmarkRecord[],
  dimension: keyof BenchmarkMetadata,
): Record<string, BenchmarkSummary> {
  const groups: Record<string, DeidentifiedBenchmarkRecord[]> = {};
  for (const record of records) (groups[String(record.metadata[dimension])] ||= []).push(record);
  return Object.fromEntries(Object.entries(groups).map(([key, group]) => [key, summarizeBenchmark(group)]));
}
