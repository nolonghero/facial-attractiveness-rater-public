import type { saveRating } from './historyDB';

export type AnalysisSavePayload = Parameters<typeof saveRating>[0];
export type AnalysisSaveWriter = (payload: AnalysisSavePayload) => Promise<number>;

type Immutable<T> =
  T extends (...args: never[]) => unknown ? T
    : T extends readonly (infer Item)[] ? ReadonlyArray<Immutable<Item>>
      : T extends object ? { readonly [Key in keyof T]: Immutable<T[Key]> }
        : T;

type RetainedPayload = Immutable<AnalysisSavePayload>;

export type AnalysisPersistenceSnapshot =
  | { readonly status: 'idle'; readonly payload: null; readonly error: null; readonly recordId: null }
  | { readonly status: 'pending'; readonly payload: RetainedPayload; readonly error: null; readonly recordId: null }
  | { readonly status: 'saved'; readonly payload: null; readonly error: null; readonly recordId: number }
  | { readonly status: 'failed'; readonly payload: RetainedPayload; readonly error: unknown; readonly recordId: null };

export class AnalysisPersistenceUnresolvedError extends Error {
  constructor() {
    super('Resolve the pending or failed analysis save before persisting another result.');
    this.name = 'AnalysisPersistenceUnresolvedError';
  }
}

export interface AnalysisPersistenceController {
  getSnapshot: () => AnalysisPersistenceSnapshot;
  subscribe: (listener: (snapshot: AnalysisPersistenceSnapshot) => void) => () => void;
  persist: (payload: AnalysisSavePayload) => Promise<number>;
  retry: () => Promise<number>;
  /** Explicit user-confirmed abandonment only; never clears an in-flight write. */
  discardFailed: () => boolean;
}

const freezeRecursively = <T>(value: T): Immutable<T> => {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeRecursively);
    Object.freeze(value);
  }
  return value as Immutable<T>;
};

const retainPayload = (payload: AnalysisSavePayload): RetainedPayload =>
  freezeRecursively(structuredClone(payload));

/**
 * Owns the history-write lifecycle independently of the currently visible report.
 * Failed payloads remain retryable until their write succeeds; a new payload cannot
 * silently replace one whose failure has not been resolved.
 */
export const createAnalysisPersistenceController = (
  write: AnalysisSaveWriter,
): AnalysisPersistenceController => {
  let snapshot: AnalysisPersistenceSnapshot = Object.freeze({
    status: 'idle', payload: null, error: null, recordId: null,
  });
  let inFlight: Promise<number> | null = null;
  const listeners = new Set<(next: AnalysisPersistenceSnapshot) => void>();

  const publish = (next: AnalysisPersistenceSnapshot) => {
    snapshot = Object.freeze(next);
    listeners.forEach((listener) => listener(snapshot));
  };

  const start = (retained: RetainedPayload): Promise<number> => {
    if (inFlight) return inFlight;

    let attempt: Promise<number>;
    try {
      attempt = Promise.resolve(write(retained as AnalysisSavePayload));
    } catch (error) {
      attempt = Promise.reject(error);
    }
    inFlight = attempt;
    publish({ status: 'pending', payload: retained, error: null, recordId: null });

    void attempt.then(
      (recordId) => {
        if (inFlight !== attempt) return;
        inFlight = null;
        // The durable database now owns the record; release the potentially large
        // cloned image payload from memory once commit is confirmed.
        publish({ status: 'saved', payload: null, error: null, recordId });
      },
      (error: unknown) => {
        if (inFlight !== attempt) return;
        inFlight = null;
        publish({ status: 'failed', payload: retained, error, recordId: null });
      },
    );
    return attempt;
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    persist: (payload) => {
      if (snapshot.status === 'pending' || snapshot.status === 'failed') {
        return Promise.reject(new AnalysisPersistenceUnresolvedError());
      }
      return start(retainPayload(payload));
    },
    retry: () => {
      if (snapshot.status === 'pending' && inFlight) return inFlight;
      if (snapshot.status === 'saved') return Promise.resolve(snapshot.recordId);
      if (snapshot.status === 'failed') return start(snapshot.payload);
      return Promise.reject(new Error('There is no analysis save to retry.'));
    },
    discardFailed: () => {
      if (snapshot.status !== 'failed') return false;
      publish({ status: 'idle', payload: null, error: null, recordId: null });
      return true;
    },
  };
};
