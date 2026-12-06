// IndexedDB service for persisting rating history locally in the browser.
import type { AgeBand, AnalysisResultV2, PresentationFrame, RatingResult } from '../types';

const DB_NAME = 'face-rating-history';
const DB_VERSION = 2;
const STORE_NAME = 'ratings';

export interface RatingRecord {
  id?: number;
  timestamp: number;
  frontImageDataUrl: string;
  sideImageDataUrl: string;
  version?: 1 | 2;
  result: RatingResult | AnalysisResultV2;
  gender?: 'Male' | 'Female';
  ageBand?: AgeBand;
  presentationFrame?: PresentationFrame | 'neutral' | 'masculine' | 'feminine';
  totalScore: number;
  /** Language the AI narrative was generated in; old records may lack it (assume 'en'). */
  resultLanguage?: 'en' | 'vi';
  /** Tiny (~200px) front-image thumbnail for grid rendering; legacy records may lack it. */
  thumbDataUrl?: string;
}

/**
 * Lightweight projection used by the gallery grid. Deliberately excludes the two
 * full-size image data URLs so opening the tab never materializes tens of MB of strings.
 */
export interface RatingSummary {
  id: number;
  timestamp: number;
  version: 1 | 2;
  gender?: 'Male' | 'Female';
  ageBand?: AgeBand;
  presentationFrame?: PresentationFrame | 'neutral' | 'masculine' | 'feminine';
  totalScore: number;
  /** Derived when reading, never written back to legacy history. Zero is a valid score. */
  scoreAvailable?: boolean;
  scoreKind?: 'geometry' | 'appearance' | 'legacy';
  resultLanguage?: 'en' | 'vi';
  summary: string;
  thumbDataUrl: string;
}

export function summarizeRating(r: RatingRecord): RatingSummary {
  const scores = r.version === 2 ? (r.result as AnalysisResultV2).scores : undefined;
  const hasAppearance = typeof scores?.appearanceScore === 'number' && Number.isFinite(scores.appearanceScore);
  const hasGeometry = typeof scores?.geometryScore === 'number' && Number.isFinite(scores.geometryScore);
  return {
    id: r.id as number, timestamp: r.timestamp, version: r.version === 2 ? 2 : 1,
    gender: r.gender, ageBand: r.ageBand, presentationFrame: r.presentationFrame,
    totalScore: r.totalScore,
    scoreAvailable: Number.isFinite(r.totalScore) && (r.version !== 2 || hasAppearance || hasGeometry),
    scoreKind: r.version !== 2 ? 'legacy' : hasAppearance ? 'appearance' : 'geometry',
    resultLanguage: r.resultLanguage,
    summary: r.version === 2 ? ((r.result as AnalysisResultV2).appearance?.summary || '') : ((r.result as RatingResult)?.summary || ''),
    thumbDataUrl: r.thumbDataUrl || r.frontImageDataUrl,
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('gender', 'gender', { unique: false });
        store.createIndex('totalScore', 'totalScore', { unique: false });
      }
      // Version 2 intentionally keeps the same store. Existing records are read
      // as immutable legacy analyses and new records carry `version: 2`.
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** A request succeeding is not a commit: later errors can still roll it back. */
async function withTransaction<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => () => T,
): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction | undefined;
    let failure: unknown;
    try {
      tx = db.transaction(STORE_NAME, mode);
      tx.onerror = (event) => {
        failure = (event.target as IDBRequest | null)?.error ?? tx?.error;
        // Do not preventDefault: an unhandled request error must abort writes.
      };
      tx.onabort = () => {
        db.close();
        reject(failure ?? tx?.error ?? new Error('History transaction was aborted'));
      };
      const readResult = work(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => {
        db.close();
        try { resolve(readResult()); } catch (error) { reject(error); }
      };
    } catch (error) {
      // Roll back any requests already queued before a synchronous failure.
      if (tx) {
        tx.onabort = null;
        try { tx.abort(); } catch { /* Already inactive. */ }
      }
      db.close();
      reject(error);
    }
  });
}

export function saveRating(record: Omit<RatingRecord, 'id'>): Promise<number> {
  return withTransaction('readwrite', store => {
    const request = store.add(record);
    return () => request.result as number;
  });
}

/**
 * Cursor-walks the store newest-first, keeping only the small fields the grid renders.
 * The full-size images stay in IndexedDB until a card is actually opened.
 */
export function getRatingSummaries(): Promise<RatingSummary[]> {
  return withTransaction('readonly', store => {
    const summaries: RatingSummary[] = [];
    let req: IDBRequest<IDBCursorWithValue | null>;
    try {
      req = store.index('timestamp').openCursor(null, 'prev');
    } catch {
      req = store.openCursor(null, 'prev');
    }
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const r = cursor.value as RatingRecord;
        summaries.push(summarizeRating(r));
        cursor.continue();
      }
    };
    return () => summaries;
  });
}

/** Loads one full record (both images) — only when a card is opened. */
export function getRatingById(id: number): Promise<RatingRecord | undefined> {
  return withTransaction('readonly', store => {
    const req = store.get(id);
    return () => req.result as RatingRecord | undefined;
  });
}

// Lightweight count query — avoids loading full records (with image data) just for a badge.
export function countRatings(): Promise<number> {
  return withTransaction('readonly', store => {
    const req = store.count();
    return () => req.result;
  });
}

export function deleteRating(id: number): Promise<void> {
  return withTransaction('readwrite', store => {
    store.delete(id);
    return () => undefined;
  });
}

export function clearAllRatings(): Promise<void> {
  return withTransaction('readwrite', store => {
    store.clear();
    return () => undefined;
  });
}
