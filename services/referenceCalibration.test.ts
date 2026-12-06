import { describe, expect, it } from 'vitest';
import {
  calculateImageTransform,
  cloneReferenceDraft,
  createReferenceDraft,
  currentReferenceAnchors,
  parseReferenceAnchorsJson,
  parseReferenceAnchorsJsonWithMigration,
  parseStoredReferenceDraft,
  REFERENCE_HEIGHT,
  REFERENCE_IDS,
  REFERENCE_VERSION,
  REFERENCE_WIDTH,
  referenceDataFromDraft,
  serializeReferenceAnchors,
  sourcePointToViewport,
  validateReferenceAnchors,
  viewportPointToSource,
} from './referenceCalibration';

describe('reference calibration coordinate conversion', () => {
  it('accounts for contain letterboxing', () => {
    const transform = calculateImageTransform({
      sourceWidth: 1122,
      sourceHeight: 1402,
      viewportWidth: 1000,
      viewportHeight: 1000,
    });
    expect(transform.top).toBe(0);
    expect(transform.left).toBeCloseTo(99.8573466, 6);
    const center = sourcePointToViewport({ x: 561, y: 701 }, transform);
    expect(center.x).toBeCloseTo(500, 10);
    expect(center.y).toBeCloseTo(500, 10);
    expect(viewportPointToSource(center, transform)).toEqual({ x: 561, y: 701 });
  });

  it('round-trips source coordinates through zoom and pan', () => {
    const transform = calculateImageTransform({
      sourceWidth: 1122,
      sourceHeight: 1402,
      viewportWidth: 860,
      viewportHeight: 640,
      zoom: 3.25,
      panX: -137,
      panY: 84,
    });
    const source = { x: 966, y: 833 };
    const restored = viewportPointToSource(sourcePointToViewport(source, transform), transform);
    expect(restored.x).toBeCloseTo(source.x, 10);
    expect(restored.y).toBeCloseTo(source.y, 10);
  });
});

describe('reference calibration import validation', () => {
  it('rejects missing and extra landmark IDs', () => {
    const missing = currentReferenceAnchors();
    delete missing.front.trichion;
    expect(() => validateReferenceAnchors(missing)).toThrow(/missing trichion/i);

    const extra = currentReferenceAnchors();
    extra.side.not_a_landmark = [1, 1];
    expect(() => validateReferenceAnchors(extra)).toThrow(/extra not_a_landmark/i);
  });

  it('rejects prototype-sensitive property names as unknown landmark IDs', () => {
    const text = JSON.stringify(currentReferenceAnchors()).replace('"front":{', '"front":{"__proto__":[1,1],"constructor":[2,2],');
    expect(() => parseReferenceAnchorsJson(text)).toThrow(/extra.*(__proto__|constructor)/i);
  });

  it('rejects non-finite and out-of-bounds coordinates', () => {
    const nan = currentReferenceAnchors();
    nan.front.trichion = [Number.NaN, 1];
    expect(() => validateReferenceAnchors(nan)).toThrow(/finite/i);

    const outOfBounds = currentReferenceAnchors();
    outOfBounds.side.trichion = [REFERENCE_WIDTH, REFERENCE_HEIGHT];
    expect(() => validateReferenceAnchors(outOfBounds)).toThrow(/outside/i);
  });

  it('requires the current dimensions and reference version', () => {
    const wrongDimensions = currentReferenceAnchors();
    wrongDimensions.width += 1;
    expect(() => validateReferenceAnchors(wrongDimensions)).toThrow(`${REFERENCE_WIDTH} x ${REFERENCE_HEIGHT}`);

    const wrongVersion = currentReferenceAnchors();
    wrongVersion.version = 'future-schema';
    expect(() => validateReferenceAnchors(wrongVersion)).toThrow(REFERENCE_VERSION);
  });

  it('allows null only for the two explicitly uncalibrated peak references', () => {
    const invalid = currentReferenceAnchors();
    invalid.front.trichion = null;
    expect(() => validateReferenceAnchors(invalid)).toThrow(/front\.trichion.*cannot be null/i);
    expect(() => validateReferenceAnchors(currentReferenceAnchors())).not.toThrow();
  });

  it('reports malformed JSON', () => {
    expect(() => parseReferenceAnchorsJson('{broken')).toThrow(/not valid JSON/i);
  });
});

describe('reference calibration export', () => {
  it('round-trips the exact landmark inventory without aliasing', () => {
    const draft = createReferenceDraft();
    const clone = cloneReferenceDraft(draft);
    clone.front.crista_philtri_left = [520, 875];
    clone.front.crista_philtri_right = [596, 875];
    clone.front.trichion![0] += 7;
    expect(draft.front.trichion![0]).not.toBe(clone.front.trichion![0]);

    const output = serializeReferenceAnchors(clone);
    const parsed = parseReferenceAnchorsJson(output);
    expect(Object.keys(parsed.front)).toEqual([...REFERENCE_IDS.front]);
    expect(Object.keys(parsed.side)).toEqual([...REFERENCE_IDS.side]);
    expect(parsed.front.trichion[0]).toBe(clone.front.trichion![0]);

    parsed.front.trichion[0] += 3;
    const second = referenceDataFromDraft(clone);
    expect(second.front.trichion[0]).toBe(clone.front.trichion![0]);
  });

  it('keeps new canonical peaks uncalibrated and blocks export until both are placed', () => {
    const draft = createReferenceDraft();
    expect(draft.front.crista_philtri_left).toBeNull();
    expect(draft.front.crista_philtri_right).toBeNull();
    expect(() => serializeReferenceAnchors(draft)).toThrow(/crista_philtri_left is cleared/i);
    draft.front.crista_philtri_left = [520, 875];
    draft.front.crista_philtri_right = [596, 875];
    expect(() => serializeReferenceAnchors(draft)).not.toThrow();
  });

  it('migrates exact legacy reference JSON while preserving corrections and leaving peaks unplaced', () => {
    const current = currentReferenceAnchors();
    const { crista_philtri_left: _left, crista_philtri_right: _right, ...front } = current.front;
    const legacy = {
      ...current,
      version: 'reference-portraits-pixels-v2',
      front: { ...front, cupids_bow: [777, 888] } as Record<string, [number, number] | null>,
    };
    legacy.front.trichion = [551, 221];
    const migrated = parseReferenceAnchorsJsonWithMigration(JSON.stringify(legacy));
    expect(migrated.migrated).toBe(true);
    expect(migrated.data.front.trichion).toEqual([551, 221]);
    expect(migrated.data.front.crista_philtri_left).toBeNull();
    expect(migrated.data.front.crista_philtri_right).toBeNull();
    expect('cupids_bow' in migrated.data.front).toBe(false);
  });

  it('rejects malformed legacy inventories instead of partially migrating them', () => {
    const current = currentReferenceAnchors();
    const { crista_philtri_left: _left, crista_philtri_right: _right, ...front } = current.front;
    const legacy = { ...current, version: 'reference-portraits-pixels-v2', front: { ...front, cupids_bow: [1, 1], surprise: [2, 2] } };
    expect(() => parseReferenceAnchorsJsonWithMigration(JSON.stringify(legacy))).toThrow(/extra surprise/i);
  });

  it('rejects nulls in legacy exported JSON while allowing them in a saved legacy draft', () => {
    const current = currentReferenceAnchors();
    const { crista_philtri_left: _left, crista_philtri_right: _right, ...front } = current.front;
    const legacy = {
      ...current,
      version: 'reference-portraits-pixels-v2',
      front: { ...front, cupids_bow: null },
    };
    expect(() => parseReferenceAnchorsJsonWithMigration(JSON.stringify(legacy))).toThrow(/legacy.*cupids_bow.*pixel pair/i);
  });

  it('migrates a v1 stored draft without changing the caller value', () => {
    const current = currentReferenceAnchors();
    const { crista_philtri_left: _left, crista_philtri_right: _right, ...front } = current.front;
    const legacyDraft = { front: { ...front, cupids_bow: null } as Record<string, [number, number] | null>, side: current.side };
    legacyDraft.front.trichion = [545, 219];
    const stored = JSON.stringify({
      format: 'reference-calibration-draft-v1', referenceVersion: 'reference-portraits-pixels-v2',
      width: REFERENCE_WIDTH, height: REFERENCE_HEIGHT, draft: legacyDraft,
    });
    const migrated = parseStoredReferenceDraft(stored);
    expect(migrated.migrated).toBe(true);
    expect(migrated.draft.front.trichion).toEqual([545, 219]);
    expect(migrated.draft.front.crista_philtri_left).toBeNull();
    expect(migrated.draft.front.crista_philtri_right).toBeNull();
  });

  it('recovers an exact legacy draft whose version stamp changed during hot reload', () => {
    const current = currentReferenceAnchors();
    const { crista_philtri_left: _left, crista_philtri_right: _right, ...front } = current.front;
    const legacyDraft = {
      front: { ...front, cupids_bow: null } as Record<string, [number, number] | null>,
      side: current.side,
    };
    legacyDraft.front.trichion = [537, 211];

    const stored = JSON.stringify({
      format: 'reference-calibration-draft-v1',
      // Fast Refresh can evaluate the new version constant while component
      // state still has the preceding landmark inventory.
      referenceVersion: REFERENCE_VERSION,
      width: REFERENCE_WIDTH,
      height: REFERENCE_HEIGHT,
      draft: legacyDraft,
    });

    const recovered = parseStoredReferenceDraft(stored);
    expect(recovered.migrated).toBe(true);
    expect(recovered.draft.front.trichion).toEqual([537, 211]);
    expect(recovered.draft.front.crista_philtri_left).toBeNull();
    expect(recovered.draft.front.crista_philtri_right).toBeNull();
    expect('cupids_bow' in recovered.draft.front).toBe(false);
  });

  it('recovers a current landmark inventory with a stale legacy version stamp', () => {
    const draft = createReferenceDraft();
    draft.front.trichion = [533, 209];
    const stored = JSON.stringify({
      format: 'reference-calibration-draft-v1',
      referenceVersion: 'reference-portraits-pixels-v2',
      width: REFERENCE_WIDTH,
      height: REFERENCE_HEIGHT,
      draft,
    });

    const recovered = parseStoredReferenceDraft(stored);
    expect(recovered.migrated).toBe(true);
    expect(recovered.draft.front.trichion).toEqual([533, 209]);
    expect(Object.keys(recovered.draft.front)).toEqual([...REFERENCE_IDS.front]);
    expect(Object.keys(recovered.draft.side)).toEqual([...REFERENCE_IDS.side]);
  });

  it('restores the editor workspace without coupling it to the saved coordinates', () => {
    const draft = createReferenceDraft();
    draft.front.trichion = [531, 207];
    const workspace = {
      language: 'vi',
      view: 'side',
      selectedByView: {
        front: REFERENCE_IDS.front[3],
        side: REFERENCE_IDS.side[4],
      },
      zoom: 3.25,
      pan: { x: -84.5, y: 37.25 },
      panMode: true,
    };
    const stored = JSON.stringify({
      format: 'reference-calibration-draft-v1',
      referenceVersion: REFERENCE_VERSION,
      width: REFERENCE_WIDTH,
      height: REFERENCE_HEIGHT,
      draft,
      workspace,
    });

    const restored = parseStoredReferenceDraft(stored) as ReturnType<typeof parseStoredReferenceDraft> & {
      workspace?: unknown;
    };
    expect(restored.draft.front.trichion).toEqual([531, 207]);
    expect(restored.workspace).toEqual(workspace);
  });

  it('writes a detached calibration snapshot synchronously', async () => {
    const module = await import('./referenceCalibration');
    const saveStoredReferenceDraft = Reflect.get(module, 'saveStoredReferenceDraft') as undefined | ((
      storage: { setItem(key: string, value: string): void },
      key: string,
      draft: ReturnType<typeof createReferenceDraft>,
      workspace: {
        language: 'en' | 'vi';
        view: 'front' | 'side';
        selectedByView: { front: string; side: string };
        zoom: number;
        pan: { x: number; y: number };
        panMode: boolean;
      },
    ) => string);
    expect(typeof saveStoredReferenceDraft).toBe('function');

    const values = new Map<string, string>();
    const storage = { setItem: (key: string, value: string) => values.set(key, value) };
    const draft = createReferenceDraft();
    draft.front.trichion = [529, 205];
    const workspace = {
      language: 'vi' as const,
      view: 'front' as const,
      selectedByView: { front: REFERENCE_IDS.front[0], side: REFERENCE_IDS.side[0] },
      zoom: 2.5,
      pan: { x: 18, y: -42 },
      panMode: true,
    };

    const text = saveStoredReferenceDraft!(storage, 'draft', draft, workspace);
    expect(values.get('draft')).toBe(text);
    expect(JSON.parse(text).format).toBe('reference-calibration-draft-v2');

    draft.front.trichion![0] = 1;
    workspace.pan.x = 999;
    const restored = parseStoredReferenceDraft(text);
    expect(restored.draft.front.trichion).toEqual([529, 205]);
    expect(restored.workspace?.pan.x).toBe(18);
  });

  it('loads the first existing draft key without mutating the legacy bytes', async () => {
    const module = await import('./referenceCalibration');
    const readStoredReferenceDraft = Reflect.get(module, 'readStoredReferenceDraft') as undefined | ((
      storage: { getItem(key: string): string | null },
      keys: readonly string[],
    ) => null | (ReturnType<typeof parseStoredReferenceDraft> & { sourceKey: string; raw: string }));
    expect(typeof readStoredReferenceDraft).toBe('function');

    const legacyKey = 'calibration.v1';
    const primaryKey = 'calibration.v2';
    const legacyRaw = JSON.stringify({
      format: 'reference-calibration-draft-v1',
      referenceVersion: REFERENCE_VERSION,
      width: REFERENCE_WIDTH,
      height: REFERENCE_HEIGHT,
      draft: createReferenceDraft(),
    });
    const values = new Map([[legacyKey, legacyRaw]]);
    const loaded = readStoredReferenceDraft!(
      { getItem: (key: string) => values.get(key) ?? null },
      [primaryKey, legacyKey],
    );

    expect(loaded?.sourceKey).toBe(legacyKey);
    expect(loaded?.raw).toBe(legacyRaw);
    expect(values.get(legacyKey)).toBe(legacyRaw);
  });

  it('does not fall through an unreadable primary draft to an older editable baseline', async () => {
    const module = await import('./referenceCalibration');
    const readStoredReferenceDraft = Reflect.get(module, 'readStoredReferenceDraft') as undefined | ((
      storage: { getItem(key: string): string | null },
      keys: readonly string[],
    ) => unknown);
    expect(typeof readStoredReferenceDraft).toBe('function');

    const values = new Map([
      ['calibration.v2', '{broken-current'],
      ['calibration.v1', JSON.stringify({
        format: 'reference-calibration-draft-v1',
        referenceVersion: REFERENCE_VERSION,
        width: REFERENCE_WIDTH,
        height: REFERENCE_HEIGHT,
        draft: createReferenceDraft(),
      })],
    ]);

    expect(() => readStoredReferenceDraft!(
      { getItem: (key: string) => values.get(key) ?? null },
      ['calibration.v2', 'calibration.v1'],
    )).toThrow(/saved draft is not valid JSON/i);
    expect(values.get('calibration.v2')).toBe('{broken-current');
  });

  it('restores a designated recovery draft while preserving an unreadable primary', async () => {
    const module = await import('./referenceCalibration');
    const readStoredReferenceDraft = Reflect.get(module, 'readStoredReferenceDraft') as undefined | ((
      storage: { getItem(key: string): string | null },
      keys: readonly string[],
      recoveryKeys: readonly string[],
    ) => null | (ReturnType<typeof parseStoredReferenceDraft> & {
      sourceKey: string;
      raw: string;
      preservedUnreadable?: { sourceKey: string; raw: string; message: string };
    }));
    expect(typeof readStoredReferenceDraft).toBe('function');

    const primaryKey = 'calibration.v2';
    const recoveryKey = 'calibration.v2.recovery';
    const brokenPrimary = '{broken-current';
    const recoveryDraft = createReferenceDraft();
    recoveryDraft.front.trichion = [643, 217];
    const recoveryRaw = JSON.stringify({
      format: 'reference-calibration-draft-v2',
      referenceVersion: REFERENCE_VERSION,
      width: REFERENCE_WIDTH,
      height: REFERENCE_HEIGHT,
      draft: recoveryDraft,
    });
    const values = new Map([
      [primaryKey, brokenPrimary],
      [recoveryKey, recoveryRaw],
    ]);

    const loaded = readStoredReferenceDraft!(
      { getItem: (key: string) => values.get(key) ?? null },
      [primaryKey, 'calibration.v1'],
      [recoveryKey],
    );

    expect(loaded?.sourceKey).toBe(recoveryKey);
    expect(loaded?.draft.front.trichion).toEqual([643, 217]);
    expect(loaded?.preservedUnreadable).toEqual({
      sourceKey: primaryKey,
      raw: brokenPrimary,
      message: 'The saved draft is not valid JSON.',
    });
    expect(values.get(primaryKey)).toBe(brokenPrimary);
    expect(values.get(recoveryKey)).toBe(recoveryRaw);
  });

  it('merges disjoint stale-tab edits and reports same-landmark conflicts', async () => {
    const module = await import('./referenceCalibration');
    const mergeReferenceDraftMutation = Reflect.get(module, 'mergeReferenceDraftMutation') as undefined | ((
      base: ReturnType<typeof createReferenceDraft>,
      next: ReturnType<typeof createReferenceDraft>,
      stored: ReturnType<typeof createReferenceDraft>,
    ) => { draft: ReturnType<typeof createReferenceDraft>; conflicts: string[] });
    expect(typeof mergeReferenceDraftMutation).toBe('function');

    const base = createReferenceDraft();
    const fromTabA = cloneReferenceDraft(base);
    fromTabA.front.trichion = [601, 221];
    const fromStaleTabB = cloneReferenceDraft(base);
    fromStaleTabB.front.glabella = [555, 490];

    const merged = mergeReferenceDraftMutation!(base, fromStaleTabB, fromTabA);
    expect(merged.conflicts).toEqual([]);
    expect(merged.draft.front.trichion).toEqual([601, 221]);
    expect(merged.draft.front.glabella).toEqual([555, 490]);

    const sameLandmarkEdit = cloneReferenceDraft(base);
    sameLandmarkEdit.front.trichion = [602, 222];
    const conflict = mergeReferenceDraftMutation!(base, sameLandmarkEdit, fromTabA);
    expect(conflict.conflicts).toEqual(['front.trichion']);
    expect(conflict.draft.front.trichion).toEqual([601, 221]);
  });

  it('preserves both disjoint edits across two stale storage writers', async () => {
    const module = await import('./referenceCalibration');
    const saveMutation = Reflect.get(module, 'saveStoredReferenceDraftMutation') as undefined | ((
      storage: { getItem(key: string): string | null; setItem(key: string, value: string): void },
      key: string,
      base: ReturnType<typeof createReferenceDraft>,
      next: ReturnType<typeof createReferenceDraft>,
    ) => { draft: ReturnType<typeof createReferenceDraft>; conflicts: string[]; text: string | null });
    expect(typeof saveMutation).toBe('function');

    const key = 'calibration.v2';
    const base = createReferenceDraft();
    const values = new Map<string, string>();
    values.set(key, JSON.stringify({
      format: 'reference-calibration-draft-v2',
      referenceVersion: REFERENCE_VERSION,
      width: REFERENCE_WIDTH,
      height: REFERENCE_HEIGHT,
      draft: base,
    }));
    const storage = {
      getItem: (candidate: string) => values.get(candidate) ?? null,
      setItem: (candidate: string, value: string) => values.set(candidate, value),
    };

    const tabANext = cloneReferenceDraft(base);
    tabANext.front.trichion = [601, 221];
    expect(saveMutation!(storage, key, base, tabANext).conflicts).toEqual([]);

    const tabBNext = cloneReferenceDraft(base);
    tabBNext.front.glabella = [555, 490];
    const tabBResult = saveMutation!(storage, key, base, tabBNext);
    expect(tabBResult.conflicts).toEqual([]);
    expect(parseStoredReferenceDraft(values.get(key)!).draft.front.trichion).toEqual([601, 221]);
    expect(parseStoredReferenceDraft(values.get(key)!).draft.front.glabella).toEqual([555, 490]);

    const conflictingTabNext = cloneReferenceDraft(base);
    conflictingTabNext.front.trichion = [602, 222];
    const rawBeforeConflict = values.get(key);
    const conflict = saveMutation!(storage, key, base, conflictingTabNext);
    expect(conflict.conflicts).toEqual(['front.trichion']);
    expect(conflict.text).toBeNull();
    expect(values.get(key)).toBe(rawBeforeConflict);
  });

  it('stores workspace preferences independently from coordinate data', async () => {
    const module = await import('./referenceCalibration');
    const saveWorkspace = Reflect.get(module, 'saveReferenceCalibrationWorkspace') as undefined | ((
      storage: { setItem(key: string, value: string): void },
      key: string,
      workspace: {
        language: 'en' | 'vi';
        view: 'front' | 'side';
        selectedByView: { front: string; side: string };
        zoom: number;
        pan: { x: number; y: number };
        panMode: boolean;
      },
    ) => string);
    const parseWorkspace = Reflect.get(module, 'parseStoredReferenceCalibrationWorkspace') as undefined | ((
      text: string,
    ) => unknown);
    expect(typeof saveWorkspace).toBe('function');
    expect(typeof parseWorkspace).toBe('function');

    const workspace = {
      language: 'vi' as const,
      view: 'side' as const,
      selectedByView: { front: REFERENCE_IDS.front[2], side: REFERENCE_IDS.side[7] },
      zoom: 3.5,
      pan: { x: -71, y: 28 },
      panMode: true,
    };
    const values = new Map<string, string>();
    const text = saveWorkspace!({ setItem: (key, value) => values.set(key, value) }, 'workspace', workspace);

    expect(values.get('workspace')).toBe(text);
    expect(parseWorkspace!(text)).toEqual(workspace);
    expect(parseWorkspace!('{broken')).toBeNull();
  });
});
