import { describe, expect, it, vi } from 'vitest';
import {
  AnalysisPersistenceUnresolvedError,
  createAnalysisPersistenceController,
  type AnalysisSavePayload,
} from './analysisPersistence';

const payload = (timestamp: number, totalScore = 7): AnalysisSavePayload => ({
  timestamp,
  frontImageDataUrl: `front-${timestamp}`,
  sideImageDataUrl: `side-${timestamp}`,
  totalScore,
  result: {
    summary: `analysis-${timestamp}`,
    detailedAnalysis: [{ title: 'shape', content: 'balanced' }],
  } as unknown as AnalysisSavePayload['result'],
});

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

describe('analysis persistence lifecycle', () => {
  it('rejects a second result during a pending save instead of claiming it shares the first record', async () => {
    const commit = deferred<number>();
    const write = vi.fn(() => commit.promise);
    const controller = createAnalysisPersistenceController(write);
    const first = controller.persist(payload(10));
    await expect(controller.persist(payload(11))).rejects.toBeInstanceOf(AnalysisPersistenceUnresolvedError);
    expect(controller.getSnapshot().payload?.timestamp).toBe(10);
    expect(controller.retry()).toBe(first);
    expect(write).toHaveBeenCalledTimes(1);
    commit.resolve(100);
    await expect(first).resolves.toBe(100);
  });

  it('cannot discard a pending write, but allows explicit abandonment after failure', async () => {
    const commit = deferred<number>();
    const write = vi.fn().mockImplementationOnce(() => commit.promise).mockResolvedValueOnce(102);
    const controller = createAnalysisPersistenceController(write);
    const first = controller.persist(payload(12));
    expect(controller.discardFailed()).toBe(false);
    expect(controller.getSnapshot().status).toBe('pending');
    commit.reject(new Error('quota exceeded'));
    await expect(first).rejects.toThrow('quota exceeded');
    expect(controller.getSnapshot().payload?.timestamp).toBe(12);
    expect(controller.discardFailed()).toBe(true);
    expect(controller.getSnapshot()).toEqual({ status: 'idle', payload: null, error: null, recordId: null });
    await expect(controller.retry()).rejects.toThrow('no analysis save');
    await expect(controller.persist(payload(13))).resolves.toBe(102);
    expect(controller.discardFailed()).toBe(false);
    expect(controller.getSnapshot().recordId).toBe(102);
  });

  it('stays pending until the history write commits, then publishes the saved record id', async () => {
    const commit = deferred<number>();
    const write = vi.fn(() => commit.promise);
    const controller = createAnalysisPersistenceController(write);
    const states: string[] = [];
    controller.subscribe((snapshot) => states.push(snapshot.status));

    const saving = controller.persist(payload(1));

    expect(controller.getSnapshot()).toMatchObject({ status: 'pending', recordId: null, error: null });
    expect(states).toEqual(['pending']);
    commit.resolve(41);

    await expect(saving).resolves.toBe(41);
    expect(controller.getSnapshot()).toEqual({ status: 'saved', payload: null, recordId: 41, error: null });
    expect(states).toEqual(['pending', 'saved']);
  });

  it('retains an immutable failed payload even if the caller mutates its working result', async () => {
    const failure = new Error('quota transaction aborted');
    const abortedCommit = deferred<number>();
    const write = vi.fn(() => abortedCommit.promise);
    const controller = createAnalysisPersistenceController(write);
    const original = payload(2, 8);

    const saving = controller.persist(original);
    expect(controller.getSnapshot().status).toBe('pending');
    abortedCommit.reject(failure);
    await expect(saving).rejects.toBe(failure);
    original.totalScore = 1;
    (original.result as { summary: string }).summary = 'changed after navigation';

    const snapshot = controller.getSnapshot();
    expect(snapshot.status).toBe('failed');
    if (snapshot.status !== 'failed') throw new Error('Expected a failed persistence snapshot');
    expect(snapshot.error).toBe(failure);
    expect(snapshot.payload.totalScore).toBe(8);
    expect((snapshot.payload.result as { summary: string }).summary).toBe('analysis-2');
    expect(Object.isFrozen(snapshot.payload)).toBe(true);
    expect(Object.isFrozen(snapshot.payload.result)).toBe(true);
  });

  it('retries the retained failed snapshot rather than reconstructing it from current UI state', async () => {
    const failure = new Error('first commit failed');
    const committed = deferred<number>();
    const writes: AnalysisSavePayload[] = [];
    const controller = createAnalysisPersistenceController((record) => {
      writes.push(record);
      return writes.length === 1 ? Promise.reject(failure) : committed.promise;
    });

    await expect(controller.persist(payload(3))).rejects.toBe(failure);
    const failed = controller.getSnapshot();
    if (failed.status !== 'failed') throw new Error('Expected a failed persistence snapshot');

    const retrying = controller.retry();
    expect(controller.getSnapshot()).toMatchObject({ status: 'pending', payload: failed.payload });
    expect(writes[1]).toBe(failed.payload);
    committed.resolve(73);

    await expect(retrying).resolves.toBe(73);
    expect(controller.getSnapshot()).toMatchObject({ status: 'saved', recordId: 73 });
  });

  it('coalesces concurrent retry clicks into one additional history write', async () => {
    const retryCommit = deferred<number>();
    const write = vi.fn()
      .mockRejectedValueOnce(new Error('offline storage'))
      .mockImplementationOnce(() => retryCommit.promise);
    const controller = createAnalysisPersistenceController(write);

    await expect(controller.persist(payload(4))).rejects.toThrow('offline storage');
    const firstRetry = controller.retry();
    const secondRetry = controller.retry();

    expect(secondRetry).toBe(firstRetry);
    expect(write).toHaveBeenCalledTimes(2);
    retryCommit.resolve(94);
    await expect(firstRetry).resolves.toBe(94);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('does not silently replace an unresolved failed snapshot with a later payload', async () => {
    const controller = createAnalysisPersistenceController(() => Promise.reject(new Error('storage unavailable')));
    const retained = payload(5);

    await expect(controller.persist(retained)).rejects.toThrow('storage unavailable');
    await expect(controller.persist(payload(6))).rejects.toBeInstanceOf(AnalysisPersistenceUnresolvedError);

    const snapshot = controller.getSnapshot();
    expect(snapshot.status).toBe('failed');
    if (snapshot.status !== 'failed') throw new Error('Expected a failed persistence snapshot');
    expect(snapshot.payload.timestamp).toBe(5);
  });
});
