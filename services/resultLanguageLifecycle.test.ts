import { describe, expect, it } from 'vitest';
import { languageForCompletedResult, snapshotResultLanguage, type ResultLanguage } from './resultLanguageLifecycle';

describe('analysis result-language lifecycle', () => {
  it('keeps an in-flight request and its completed report in the requested language after the UI language changes', () => {
    let selectedResultLanguage: ResultLanguage = 'en';
    const request = snapshotResultLanguage(selectedResultLanguage);

    // The untouched selector follows a later UI-language switch while the AI
    // request is pending. It must not retag that request or its result.
    selectedResultLanguage = 'vi';

    expect(request.resultLanguage).toBe('en');
    expect(languageForCompletedResult(request.resultLanguage, selectedResultLanguage)).toBe('en');
  });

  it('takes a fresh immutable language snapshot for each analysis request', () => {
    const firstRequest = snapshotResultLanguage('vi');
    const secondRequest = snapshotResultLanguage('en');

    expect(firstRequest.resultLanguage).toBe('vi');
    expect(secondRequest.resultLanguage).toBe('en');
    expect(Object.isFrozen(firstRequest)).toBe(true);
    expect(Object.isFrozen(secondRequest)).toBe(true);
  });

  it('uses the current selector only for legacy results without a snapshot', () => {
    expect(languageForCompletedResult(undefined, 'vi')).toBe('vi');
  });
});
