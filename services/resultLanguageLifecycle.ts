/**
 * Captures the language selected for one analysis before any asynchronous work
 * begins. The UI language may continue to change while that work is pending,
 * but a report must retain the language it was requested in.
 */
export type ResultLanguage = 'en' | 'vi';

export interface AnalysisLanguageSnapshot {
  readonly resultLanguage: ResultLanguage;
}

export const snapshotResultLanguage = (resultLanguage: ResultLanguage): AnalysisLanguageSnapshot =>
  Object.freeze({ resultLanguage });

/** Uses a completed report's language in preference to the current draft selector. */
export const languageForCompletedResult = (
  completedResultLanguage: ResultLanguage | undefined,
  selectedResultLanguage: ResultLanguage,
): ResultLanguage => completedResultLanguage ?? selectedResultLanguage;
