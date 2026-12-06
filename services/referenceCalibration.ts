import referenceAnchorsJson from './referenceAnchors.json';

export const REFERENCE_VIEWS = ['front', 'side'] as const;
export type ReferenceView = (typeof REFERENCE_VIEWS)[number];
export type ReferencePixel = [number, number];
export type ReferenceAnchor = ReferencePixel | null;

export interface ReferenceAnchorsData {
  version: string;
  width: number;
  height: number;
  front: Record<string, ReferenceAnchor>;
  side: Record<string, ReferenceAnchor>;
  approximate: Record<ReferenceView, string[]>;
}

export interface ReferenceCalibrationDraft {
  front: Record<string, ReferencePixel | null>;
  side: Record<string, ReferencePixel | null>;
}

export interface ReferenceCalibrationWorkspace {
  language: 'en' | 'vi';
  view: ReferenceView;
  selectedByView: Record<ReferenceView, string>;
  zoom: number;
  pan: { x: number; y: number };
  panMode: boolean;
}

export interface ReferenceCalibrationStorageWriter {
  setItem(key: string, value: string): void;
}

export interface ReferenceCalibrationStorageReader {
  getItem(key: string): string | null;
}

export interface ImageTransformInput {
  sourceWidth: number;
  sourceHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom?: number;
  panX?: number;
  panY?: number;
}

export interface ImageTransform {
  scale: number;
  renderedWidth: number;
  renderedHeight: number;
  left: number;
  top: number;
}

interface Point {
  x: number;
  y: number;
}

const rawReference = referenceAnchorsJson as unknown;
export const LEGACY_REFERENCE_DRAFT_FORMAT = 'reference-calibration-draft-v1';
export const REFERENCE_DRAFT_FORMAT = 'reference-calibration-draft-v2';
export const REFERENCE_WORKSPACE_FORMAT = 'reference-calibration-workspace-v1';
export const LEGACY_REFERENCE_VERSION = 'reference-portraits-pixels-v2';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertExactKeys(value: Record<string, unknown>, expected: readonly string[], path: string): void {
  const actual = Object.keys(value).sort();
  const wanted = [...expected].sort();
  const missing = wanted.filter((key) => !actual.includes(key));
  const extra = actual.filter((key) => !wanted.includes(key));
  if (missing.length || extra.length) {
    const details = [
      missing.length ? `missing ${missing.join(', ')}` : '',
      extra.length ? `extra ${extra.join(', ')}` : '',
    ].filter(Boolean).join('; ');
    throw new Error(`${path} has the wrong keys (${details}).`);
  }
}

function readReferenceShape(value: unknown): ReferenceAnchorsData {
  if (!isPlainObject(value)) throw new Error('Reference anchors must be a JSON object.');
  assertExactKeys(value, ['version', 'width', 'height', 'front', 'side', 'approximate'], 'Reference anchors');
  if (typeof value.version !== 'string' || !value.version) throw new Error('Reference version must be a non-empty string.');
  if (!Number.isFinite(value.width) || !Number.isFinite(value.height)) throw new Error('Reference dimensions must be finite numbers.');
  if (!isPlainObject(value.front) || !isPlainObject(value.side)) throw new Error('Reference front and side maps are required.');
  if (!isPlainObject(value.approximate)) throw new Error('Reference approximate map is required.');
  assertExactKeys(value.approximate, REFERENCE_VIEWS, 'Reference approximate map');

  const width = value.width as number;
  const height = value.height as number;
  const result = {
    version: value.version,
    width,
    height,
    // Null-prototype maps make every JSON key inert data. In particular,
    // `__proto__` cannot mutate the temporary object and disappear before the
    // exact-ID check runs.
    front: Object.create(null) as Record<string, ReferenceAnchor>,
    side: Object.create(null) as Record<string, ReferenceAnchor>,
    approximate: { front: [], side: [] } as Record<ReferenceView, string[]>,
  };

  for (const view of REFERENCE_VIEWS) {
    const source = value[view] as Record<string, unknown>;
    for (const [id, point] of Object.entries(source)) {
      if (point === null) {
        result[view][id] = null;
        continue;
      }
      if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
        throw new Error(`${view}.${id} must be null or a finite [x, y] pixel pair.`);
      }
      const [x, y] = point as number[];
      if (x < 0 || x >= width || y < 0 || y >= height) {
        throw new Error(`${view}.${id} is outside the ${width} x ${height} source image.`);
      }
      result[view][id] = [x, y];
    }

    const approximate = value.approximate[view];
    if (!Array.isArray(approximate) || !approximate.every((id) => typeof id === 'string')) {
      throw new Error(`Reference approximate.${view} must be an array of landmark IDs.`);
    }
    if (new Set(approximate).size !== approximate.length || approximate.some((id) => !(id in source))) {
      throw new Error(`Reference approximate.${view} contains a duplicate or unknown landmark ID.`);
    }
    result.approximate[view] = [...approximate];
  }
  return result;
}

const canonicalReference = readReferenceShape(rawReference);
const expectedRootKeys = ['version', 'width', 'height', 'front', 'side', 'approximate'] as const;

export const REFERENCE_VERSION = canonicalReference.version;
export const REFERENCE_WIDTH = canonicalReference.width;
export const REFERENCE_HEIGHT = canonicalReference.height;
export const REFERENCE_IDS: Record<ReferenceView, readonly string[]> = {
  front: Object.freeze(Object.keys(canonicalReference.front)),
  side: Object.freeze(Object.keys(canonicalReference.side)),
};

function cloneData(source: ReferenceAnchorsData): ReferenceAnchorsData {
  return {
    version: source.version,
    width: source.width,
    height: source.height,
    front: Object.fromEntries(Object.entries(source.front).map(([id, point]) => [id, point ? [point[0], point[1]] : null])),
    side: Object.fromEntries(Object.entries(source.side).map(([id, point]) => [id, point ? [point[0], point[1]] : null])),
    approximate: {
      front: [...source.approximate.front],
      side: [...source.approximate.side],
    },
  };
}

export function currentReferenceAnchors(): ReferenceAnchorsData {
  return cloneData(canonicalReference);
}

export function createReferenceDraft(source: ReferenceAnchorsData = canonicalReference): ReferenceCalibrationDraft {
  return {
    front: Object.fromEntries(Object.entries(source.front).map(([id, point]) => [id, point ? [point[0], point[1]] : null])),
    side: Object.fromEntries(Object.entries(source.side).map(([id, point]) => [id, point ? [point[0], point[1]] : null])),
  };
}

export function cloneReferenceDraft(source: ReferenceCalibrationDraft): ReferenceCalibrationDraft {
  return {
    front: Object.fromEntries(Object.entries(source.front).map(([id, point]) => [id, point ? [point[0], point[1]] : null])),
    side: Object.fromEntries(Object.entries(source.side).map(([id, point]) => [id, point ? [point[0], point[1]] : null])),
  };
}

function sameReferenceAnchor(left: ReferenceAnchor, right: ReferenceAnchor): boolean {
  return left === null || right === null
    ? left === right
    : left[0] === right[0] && left[1] === right[1];
}

export function mergeReferenceDraftMutation(
  baseValue: ReferenceCalibrationDraft,
  nextValue: ReferenceCalibrationDraft,
  storedValue: ReferenceCalibrationDraft,
): { draft: ReferenceCalibrationDraft; conflicts: string[] } {
  const base = validateReferenceDraft(baseValue);
  const next = validateReferenceDraft(nextValue);
  const stored = validateReferenceDraft(storedValue);
  const conflicts: string[] = [];

  for (const view of REFERENCE_VIEWS) {
    for (const id of REFERENCE_IDS[view]) {
      if (sameReferenceAnchor(base[view][id], next[view][id])) continue;
      if (!sameReferenceAnchor(stored[view][id], base[view][id])
        && !sameReferenceAnchor(stored[view][id], next[view][id])) {
        conflicts.push(`${view}.${id}`);
      }
    }
  }
  if (conflicts.length) return { draft: cloneReferenceDraft(stored), conflicts };

  const merged = cloneReferenceDraft(stored);
  for (const view of REFERENCE_VIEWS) {
    for (const id of REFERENCE_IDS[view]) {
      if (sameReferenceAnchor(base[view][id], next[view][id])) continue;
      const point = next[view][id];
      merged[view][id] = point ? [point[0], point[1]] : null;
    }
  }
  return { draft: merged, conflicts };
}

function validateDraftAgainstIds(
  value: unknown,
  ids: Record<ReferenceView, readonly string[]>,
): ReferenceCalibrationDraft {
  if (!isPlainObject(value)) throw new Error('Calibration draft must be an object.');
  assertExactKeys(value, REFERENCE_VIEWS, 'Calibration draft');
  const result = {
    front: Object.create(null),
    side: Object.create(null),
  } as ReferenceCalibrationDraft;
  for (const view of REFERENCE_VIEWS) {
    const source = value[view];
    if (!isPlainObject(source)) throw new Error(`Draft ${view} map is required.`);
    assertExactKeys(source, ids[view], `Draft ${view} map`);
    for (const id of ids[view]) {
      const point = source[id];
      if (point === null) {
        result[view][id] = null;
        continue;
      }
      if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
        throw new Error(`Draft ${view}.${id} must be null or a finite [x, y] pixel pair.`);
      }
      const [x, y] = point as number[];
      if (x < 0 || x >= REFERENCE_WIDTH || y < 0 || y >= REFERENCE_HEIGHT) {
        throw new Error(`Draft ${view}.${id} is outside the source image.`);
      }
      result[view][id] = [x, y];
    }
  }
  return result;
}

export function validateReferenceDraft(value: unknown): ReferenceCalibrationDraft {
  return validateDraftAgainstIds(value, REFERENCE_IDS);
}

const LEGACY_REFERENCE_IDS: Record<ReferenceView, readonly string[]> = {
  front: Object.freeze([
    ...REFERENCE_IDS.front.filter(id => id !== 'crista_philtri_left' && id !== 'crista_philtri_right'),
    'cupids_bow',
  ]),
  side: REFERENCE_IDS.side,
};

function migrateLegacyDraft(value: unknown): ReferenceCalibrationDraft {
  const legacy = validateDraftAgainstIds(value, LEGACY_REFERENCE_IDS);
  const migrated = createReferenceDraft();
  for (const view of REFERENCE_VIEWS) {
    for (const id of REFERENCE_IDS[view]) {
      if (id === 'crista_philtri_left' || id === 'crista_philtri_right') {
        migrated[view][id] = null;
      } else {
        const point = legacy[view][id];
        migrated[view][id] = point ? [point[0], point[1]] : null;
      }
    }
  }
  return migrated;
}

export function validateReferenceAnchors(value: unknown): ReferenceAnchorsData {
  const candidate = readReferenceShape(value);
  if (candidate.version !== REFERENCE_VERSION) {
    throw new Error(`Reference version must be ${REFERENCE_VERSION}.`);
  }
  if (candidate.width !== REFERENCE_WIDTH || candidate.height !== REFERENCE_HEIGHT) {
    throw new Error(`Reference dimensions must be ${REFERENCE_WIDTH} x ${REFERENCE_HEIGHT}.`);
  }
  assertExactKeys(candidate as unknown as Record<string, unknown>, expectedRootKeys, 'Reference anchors');
  for (const view of REFERENCE_VIEWS) {
    assertExactKeys(candidate[view], REFERENCE_IDS[view], `Reference ${view} map`);
    for (const id of REFERENCE_IDS[view]) {
      if (candidate[view][id] === null && canonicalReference[view][id] !== null) {
        throw new Error(`${view}.${id} cannot be null in the current reference format.`);
      }
    }
    const expectedApproximate = canonicalReference.approximate[view];
    if (candidate.approximate[view].length !== expectedApproximate.length
      || candidate.approximate[view].some((id, index) => id !== expectedApproximate[index])) {
      throw new Error(`Reference approximate.${view} must match the current format.`);
    }
  }
  return cloneData(candidate);
}

function migrateLegacyReferenceAnchors(value: unknown): ReferenceAnchorsData {
  const legacy = readReferenceShape(value);
  if (legacy.version !== LEGACY_REFERENCE_VERSION) {
    throw new Error(`Reference version must be ${REFERENCE_VERSION}.`);
  }
  if (legacy.width !== REFERENCE_WIDTH || legacy.height !== REFERENCE_HEIGHT) {
    throw new Error(`Reference dimensions must be ${REFERENCE_WIDTH} x ${REFERENCE_HEIGHT}.`);
  }
  for (const view of REFERENCE_VIEWS) {
    assertExactKeys(legacy[view], LEGACY_REFERENCE_IDS[view], `Reference ${view} map`);
    for (const id of LEGACY_REFERENCE_IDS[view]) {
      if (legacy[view][id] === null) {
        throw new Error(`Legacy reference ${view}.${id} must be a finite pixel pair.`);
      }
    }
  }
  const migrated = currentReferenceAnchors();
  for (const view of REFERENCE_VIEWS) {
    for (const id of REFERENCE_IDS[view]) {
      if (id === 'crista_philtri_left' || id === 'crista_philtri_right') {
        migrated[view][id] = null;
      } else {
        const point = legacy[view][id];
        migrated[view][id] = point ? [point[0], point[1]] : null;
      }
    }
  }
  return validateReferenceAnchors(migrated);
}

export function parseReferenceAnchorsJsonWithMigration(text: string): { data: ReferenceAnchorsData; migrated: boolean } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  if (!isPlainObject(parsed)) throw new Error('Reference anchors must be a JSON object.');
  if (parsed.version === LEGACY_REFERENCE_VERSION) {
    return { data: migrateLegacyReferenceAnchors(parsed), migrated: true };
  }
  return { data: validateReferenceAnchors(parsed), migrated: false };
}

export function parseReferenceAnchorsJson(text: string): ReferenceAnchorsData {
  return parseReferenceAnchorsJsonWithMigration(text).data;
}

function parseReferenceCalibrationWorkspace(value: unknown): ReferenceCalibrationWorkspace | null {
  if (!isPlainObject(value)
    || (value.language !== 'en' && value.language !== 'vi')
    || !REFERENCE_VIEWS.includes(value.view as ReferenceView)
    || !isPlainObject(value.selectedByView)
    || !REFERENCE_VIEWS.every((view) => typeof value.selectedByView[view] === 'string'
      && REFERENCE_IDS[view].includes(value.selectedByView[view] as string))
    || !Number.isFinite(value.zoom)
    || (value.zoom as number) < 1
    || (value.zoom as number) > 4
    || !isPlainObject(value.pan)
    || !Number.isFinite(value.pan.x)
    || !Number.isFinite(value.pan.y)
    || typeof value.panMode !== 'boolean') {
    return null;
  }
  const zoom = value.zoom as number;
  return {
    language: value.language,
    view: value.view as ReferenceView,
    selectedByView: {
      front: value.selectedByView.front as string,
      side: value.selectedByView.side as string,
    },
    zoom,
    pan: { x: value.pan.x as number, y: value.pan.y as number },
    panMode: zoom > 1 && value.panMode,
  };
}

function cloneReferenceCalibrationWorkspace(
  workspace: ReferenceCalibrationWorkspace,
): ReferenceCalibrationWorkspace {
  return {
    language: workspace.language,
    view: workspace.view,
    selectedByView: {
      front: workspace.selectedByView.front,
      side: workspace.selectedByView.side,
    },
    zoom: workspace.zoom,
    pan: { x: workspace.pan.x, y: workspace.pan.y },
    panMode: workspace.panMode,
  };
}

export function serializeReferenceCalibrationWorkspace(
  workspace: ReferenceCalibrationWorkspace,
): string {
  return JSON.stringify({
    format: REFERENCE_WORKSPACE_FORMAT,
    workspace: cloneReferenceCalibrationWorkspace(workspace),
  });
}

export function parseStoredReferenceCalibrationWorkspace(
  text: string,
): ReferenceCalibrationWorkspace | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!isPlainObject(value) || value.format !== REFERENCE_WORKSPACE_FORMAT) return null;
    return parseReferenceCalibrationWorkspace(value.workspace);
  } catch {
    return null;
  }
}

export function saveReferenceCalibrationWorkspace(
  storage: ReferenceCalibrationStorageWriter,
  key: string,
  workspace: ReferenceCalibrationWorkspace,
): string {
  const text = serializeReferenceCalibrationWorkspace(workspace);
  storage.setItem(key, text);
  return text;
}

export function serializeStoredReferenceDraft(
  draft: ReferenceCalibrationDraft,
  workspace?: ReferenceCalibrationWorkspace | null,
): string {
  return JSON.stringify({
    format: REFERENCE_DRAFT_FORMAT,
    referenceVersion: REFERENCE_VERSION,
    width: REFERENCE_WIDTH,
    height: REFERENCE_HEIGHT,
    draft: cloneReferenceDraft(draft),
    ...(workspace ? { workspace: cloneReferenceCalibrationWorkspace(workspace) } : {}),
  });
}

export function saveStoredReferenceDraft(
  storage: ReferenceCalibrationStorageWriter,
  key: string,
  draft: ReferenceCalibrationDraft,
  workspace?: ReferenceCalibrationWorkspace | null,
): string {
  const text = serializeStoredReferenceDraft(draft, workspace);
  storage.setItem(key, text);
  return text;
}

export function saveStoredReferenceDraftMutation(
  storage: ReferenceCalibrationStorageReader & ReferenceCalibrationStorageWriter,
  key: string,
  base: ReferenceCalibrationDraft,
  next: ReferenceCalibrationDraft,
): { draft: ReferenceCalibrationDraft; conflicts: string[]; text: string | null } {
  const raw = storage.getItem(key);
  const stored = raw === null ? validateReferenceDraft(base) : parseStoredReferenceDraft(raw).draft;
  const merged = mergeReferenceDraftMutation(base, next, stored);
  if (merged.conflicts.length) return { ...merged, text: null };

  const text = saveStoredReferenceDraft(storage, key, merged.draft);
  if (storage.getItem(key) !== text) {
    throw new Error('The saved draft could not be verified.');
  }
  return { ...merged, text };
}

export function parseStoredReferenceDraft(text: string): {
  draft: ReferenceCalibrationDraft;
  migrated: boolean;
  workspace: ReferenceCalibrationWorkspace | null;
} {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('The saved draft is not valid JSON.');
  }
  if (!isPlainObject(value)
    || (value.format !== REFERENCE_DRAFT_FORMAT && value.format !== LEGACY_REFERENCE_DRAFT_FORMAT)
    || value.width !== REFERENCE_WIDTH
    || value.height !== REFERENCE_HEIGHT) {
    throw new Error('The saved draft belongs to a different reference format.');
  }
  const workspace = parseReferenceCalibrationWorkspace(value.workspace);
  if (value.referenceVersion === REFERENCE_VERSION) {
    try {
      return { draft: validateReferenceDraft(value.draft), migrated: false, workspace };
    } catch (currentError) {
      // During Vite Fast Refresh, the new version constant can be evaluated
      // while the mounted component still holds the preceding exact landmark
      // inventory. Recover that known shape instead of stranding the admin's
      // saved coordinates behind a mismatched version stamp.
      try {
        return { draft: migrateLegacyDraft(value.draft), migrated: true, workspace };
      } catch {
        throw currentError;
      }
    }
  }
  if (value.referenceVersion === LEGACY_REFERENCE_VERSION) {
    try {
      return { draft: migrateLegacyDraft(value.draft), migrated: true, workspace };
    } catch (legacyError) {
      // The inverse Fast Refresh skew is possible as well: current component
      // state can be serialized while the preceding version value is live.
      try {
        return { draft: validateReferenceDraft(value.draft), migrated: true, workspace };
      } catch {
        throw legacyError;
      }
    }
  }
  throw new Error('The saved draft belongs to a different reference format.');
}

export function readStoredReferenceDraft(
  storage: ReferenceCalibrationStorageReader,
  keys: readonly string[],
  recoveryKeys: readonly string[] = [],
): null | (ReturnType<typeof parseStoredReferenceDraft> & {
  sourceKey: string;
  raw: string;
  preservedUnreadable?: { sourceKey: string; raw: string; message: string };
}) {
  let preservedUnreadable: { sourceKey: string; raw: string; message: string } | undefined;
  for (const sourceKey of keys) {
    const raw = storage.getItem(sourceKey);
    if (raw === null) continue;
    try {
      return { ...parseStoredReferenceDraft(raw), sourceKey, raw };
    } catch (error) {
      preservedUnreadable = {
        sourceKey,
        raw,
        message: error instanceof Error ? error.message : String(error),
      };
      break;
    }
  }
  for (const sourceKey of recoveryKeys) {
    const raw = storage.getItem(sourceKey);
    if (raw === null) continue;
    return { ...parseStoredReferenceDraft(raw), sourceKey, raw, ...(preservedUnreadable ? { preservedUnreadable } : {}) };
  }
  if (preservedUnreadable) throw new Error(preservedUnreadable.message);
  return null;
}

export function referenceDataFromDraft(draft: ReferenceCalibrationDraft): ReferenceAnchorsData {
  const candidate = currentReferenceAnchors();
  for (const view of REFERENCE_VIEWS) {
    assertExactKeys(draft[view], REFERENCE_IDS[view], `Draft ${view} map`);
    for (const id of REFERENCE_IDS[view]) {
      const point = draft[view][id];
      if (!point) throw new Error(`${view}.${id} is cleared. Place it before exporting.`);
      candidate[view][id] = [point[0], point[1]];
    }
  }
  return validateReferenceAnchors(candidate);
}

export function serializeReferenceAnchors(value: ReferenceAnchorsData | ReferenceCalibrationDraft): string {
  const data = 'version' in value ? referenceDataFromDraft(createReferenceDraft(validateReferenceAnchors(value))) : referenceDataFromDraft(value);
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function calculateImageTransform(input: ImageTransformInput): ImageTransform {
  const values = [input.sourceWidth, input.sourceHeight, input.viewportWidth, input.viewportHeight];
  if (values.some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new Error('Source and viewport dimensions must be positive finite numbers.');
  }
  const zoom = input.zoom ?? 1;
  if (!Number.isFinite(zoom) || zoom <= 0) throw new Error('Zoom must be a positive finite number.');
  const scale = Math.min(input.viewportWidth / input.sourceWidth, input.viewportHeight / input.sourceHeight) * zoom;
  const renderedWidth = input.sourceWidth * scale;
  const renderedHeight = input.sourceHeight * scale;
  return {
    scale,
    renderedWidth,
    renderedHeight,
    left: (input.viewportWidth - renderedWidth) / 2 + (input.panX ?? 0),
    top: (input.viewportHeight - renderedHeight) / 2 + (input.panY ?? 0),
  };
}

export function viewportPointToSource(point: Point, transform: ImageTransform): Point {
  return {
    x: (point.x - transform.left) / transform.scale,
    y: (point.y - transform.top) / transform.scale,
  };
}

export function sourcePointToViewport(point: Point, transform: ImageTransform): Point {
  return {
    x: transform.left + point.x * transform.scale,
    y: transform.top + point.y * transform.scale,
  };
}

export function clampReferencePixel(point: Point): ReferencePixel {
  return [
    Math.max(0, Math.min(REFERENCE_WIDTH - 1, Math.round(point.x))),
    Math.max(0, Math.min(REFERENCE_HEIGHT - 1, Math.round(point.y))),
  ];
}
