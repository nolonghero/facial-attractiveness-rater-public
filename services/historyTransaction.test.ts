import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAllRatings, countRatings, deleteRating, getRatingById, getRatingSummaries, saveRating, type RatingRecord } from './historyDB';

// Drive request and transaction events independently: a successful request can
// still be rolled back by a later transaction abort (quota, storage, other tab).
function storageHarness() {
  const request = { result: 42, error: null, onsuccess: null as null | (() => void), onerror: null as null | (() => void) };
  const store = { add: () => request, get: () => request, count: () => request, delete: () => request, clear: () => request,
    index: () => ({ openCursor: () => request }), openCursor: () => request };
  const tx = { objectStore: () => store, error: null as Error | null, oncomplete: null as null | (() => void),
    onerror: null as null | (() => void), onabort: null as null | (() => void), abort: vi.fn() };
  const db = { transaction: vi.fn(() => tx), close: vi.fn(), onversionchange: null };
  vi.stubGlobal('indexedDB', { open: () => {
    const opening = { result: db, onsuccess: null as null | (() => void) };
    queueMicrotask(() => opening.onsuccess?.());
    return opening;
  } });
  return { request, tx, db };
}

const record = { timestamp: 1, frontImageDataUrl: 'front', sideImageDataUrl: 'side', totalScore: 4, result: {} } as RatingRecord;
const operations = [
  ['save', () => saveRating(record)], ['read', () => getRatingById(42)],
  ['count', () => countRatings()], ['delete', () => deleteRating(42)], ['clear', () => clearAllRatings()],
] as const;

afterEach(() => vi.unstubAllGlobals());
describe('history transaction durability', () => {
  it.each(operations)('%s does not report success until the transaction commits', async (_name, operation) => {
    const { request, tx, db } = storageHarness();
    let settled = false;
    const pending = operation().then(value => { settled = true; return value; });
    await Promise.resolve(); await Promise.resolve();
    request.onsuccess?.();
    await Promise.resolve(); await Promise.resolve();
    expect(settled).toBe(false);
    tx.oncomplete?.();
    await pending;
    expect(settled).toBe(true);
    expect(db.close).toHaveBeenCalledOnce();
  });
  it.each(operations)('%s rejects a late abort after request success and closes the connection', async (_name, operation) => {
    const { request, tx, db } = storageHarness();
    const pending = operation();
    await Promise.resolve(); await Promise.resolve();
    request.onsuccess?.();
    tx.error = new Error('storage commit failed');
    tx.onabort?.();
    await expect(pending).rejects.toThrow('storage commit failed');
    expect(db.close).toHaveBeenCalledOnce();
  });
  it('does not publish a partial cursor result on abort', async () => {
    const { request, tx, db } = storageHarness();
    const pending = getRatingSummaries();
    await Promise.resolve(); await Promise.resolve();
    request.result = null as unknown as number;
    request.onsuccess?.();
    tx.error = new Error('read aborted');
    tx.onabort?.();
    await expect(pending).rejects.toThrow('read aborted');
    expect(db.close).toHaveBeenCalledOnce();
  });
  it('closes the connection when transaction creation throws', async () => {
    const { db } = storageHarness();
    db.transaction.mockImplementation(() => { throw new Error('database closed'); });
    await expect(countRatings()).rejects.toThrow('database closed');
    expect(db.close).toHaveBeenCalledOnce();
  });
});
