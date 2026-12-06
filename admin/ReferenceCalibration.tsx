import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { landmarkLabel, landmarkPlacementInstruction } from '../services/landmarkSchema';
import {
  calculateImageTransform,
  clampReferencePixel,
  cloneReferenceDraft,
  createReferenceDraft,
  currentReferenceAnchors,
  parseReferenceAnchorsJsonWithMigration,
  parseStoredReferenceCalibrationWorkspace,
  readStoredReferenceDraft,
  REFERENCE_HEIGHT,
  REFERENCE_IDS,
  REFERENCE_VERSION,
  REFERENCE_VIEWS,
  REFERENCE_WIDTH,
  referenceDataFromDraft,
  saveReferenceCalibrationWorkspace,
  saveStoredReferenceDraftMutation,
  serializeReferenceAnchors,
  sourcePointToViewport,
  viewportPointToSource,
  type ReferenceCalibrationDraft,
  type ReferenceCalibrationWorkspace,
  type ReferencePixel,
  type ReferenceView,
} from '../services/referenceCalibration';
import './referenceCalibration.css';

type Language = 'en' | 'vi';

const LEGACY_STORAGE_KEY = 'facial-attractiveness-rater.admin.reference-calibration.v1';
const STORAGE_KEY = 'facial-attractiveness-rater.admin.reference-calibration.v2';
const RECOVERY_STORAGE_KEY = 'facial-attractiveness-rater.admin.reference-calibration.v2.recovery';
const WORKSPACE_STORAGE_KEY = 'facial-attractiveness-rater.admin.reference-calibration.workspace.v1';
const MAX_UNDO = 100;

let flushBeforeModuleDisposal: (() => void) | null = null;
if (import.meta.hot) {
  import.meta.hot.dispose(() => flushBeforeModuleDisposal?.());
}

const copy = {
  en: {
    eyebrow: 'Local admin tool',
    title: 'Reference calibration',
    subtitle: 'Place semantic anchors directly on the original source portraits.',
    localOnly: 'This draft stays in this browser. It is not published and never changes the source images.',
    exportHelp: 'Exported JSON can be reviewed, then applied to the repository by a developer.',
    front: 'Front portrait',
    side: 'Side portrait',
    landmark: 'Landmark',
    previous: 'Previous',
    next: 'Next',
    sourcePixels: 'Source pixels',
    cleared: 'Cleared — click the portrait to place this point.',
    x: 'X',
    y: 'Y',
    nudge: 'Pixel nudge',
    nudgeHint: 'Arrow keys move 1 px; hold Shift for 5 px.',
    clear: 'Clear point',
    resetPoint: 'Reset selected',
    undo: 'Undo',
    resetAll: 'Reset whole draft',
    resetConfirm: 'Reset every reference point to the repository values? This only replaces this calibration draft; it does not delete assessment history.',
    import: 'Import JSON',
    export: 'Export JSON',
    exportBlocked: 'Place every cleared point before exporting.',
    zoom: 'Zoom',
    fit: 'Fit',
    panMode: 'Move image',
    placeMode: 'Place point',
    panHint: 'Zoom in, then choose Move image to drag the photo without moving any points.',
    instructions: 'Placement note',
    pointCount: 'points',
    clearedCount: 'cleared',
    changedCount: 'changed',
    exactFormat: 'Current schema and dimensions are enforced on import.',
    duplicateNote: 'The two peak references are intentionally unplaced until an admin calibrates them; this does not endorse guessed anatomy.',
    draftSaved: 'Draft saved locally',
    recoverySaved: 'Recovery copy saved; unreadable original preserved',
    recovered: 'Recovered local draft',
    imported: 'JSON imported into the local draft',
    migrated: 'Legacy corrections preserved. Place the two new Cupid peaks before exporting.',
    exported: 'Validated JSON downloaded',
    resetDone: 'Whole draft reset to repository values',
    pointReset: 'Selected point reset',
    pointCleared: 'Selected point cleared',
    noUndo: 'Nothing to undo',
    dismiss: 'Dismiss message',
    language: 'Language',
    loadingDraft: 'Loading saved calibration draft…',
    draftReadError: 'Local draft could not be read',
    draftSaveError: 'Local draft could not be saved',
    draftConflict: 'Another tab changed the same landmark. Its saved point was kept; review the point and try again.',
    recoveryRestored: 'The separate recovery draft was restored and the unreadable original remains untouched.',
    recoveryBlocked: 'Both the original and recovery drafts are unreadable, so neither will be overwritten.',
  },
  vi: {
    eyebrow: 'Công cụ quản trị cục bộ',
    title: 'Hiệu chỉnh ảnh tham chiếu',
    subtitle: 'Đặt các mốc ngữ nghĩa trực tiếp trên ảnh chân dung nguồn gốc.',
    localOnly: 'Bản nháp chỉ nằm trong trình duyệt này. Nội dung không được xuất bản và ảnh nguồn không bao giờ bị sửa.',
    exportHelp: 'JSON đã xuất có thể được kiểm tra rồi mới được lập trình viên áp dụng vào kho mã.',
    front: 'Ảnh chính diện',
    side: 'Ảnh nghiêng',
    landmark: 'Mốc',
    previous: 'Mốc trước',
    next: 'Mốc sau',
    sourcePixels: 'Tọa độ pixel nguồn',
    cleared: 'Đã xóa — nhấp vào ảnh để đặt mốc này.',
    x: 'X',
    y: 'Y',
    nudge: 'Tinh chỉnh pixel',
    nudgeHint: 'Phím mũi tên dịch 1 px; giữ Shift để dịch 5 px.',
    clear: 'Xóa mốc',
    resetPoint: 'Đặt lại mốc',
    undo: 'Hoàn tác',
    resetAll: 'Đặt lại toàn bộ',
    resetConfirm: 'Đặt lại tất cả mốc theo dữ liệu trong kho mã? Thao tác này chỉ thay bản nháp hiệu chỉnh và không xóa lịch sử đánh giá.',
    import: 'Nhập JSON',
    export: 'Xuất JSON',
    exportBlocked: 'Hãy đặt lại mọi mốc đã xóa trước khi xuất.',
    zoom: 'Thu phóng',
    fit: 'Vừa khung',
    panMode: 'Di chuyển ảnh',
    placeMode: 'Đặt mốc',
    panHint: 'Phóng lớn rồi chọn Di chuyển ảnh để kéo ảnh mà không làm lệch các mốc.',
    instructions: 'Hướng dẫn đặt mốc',
    pointCount: 'mốc',
    clearedCount: 'đã xóa',
    changedCount: 'đã đổi',
    exactFormat: 'Phiên bản lược đồ và kích thước hiện tại được kiểm tra khi nhập.',
    duplicateNote: 'Hai mốc đỉnh cung chưa được đặt cho đến khi quản trị viên hiệu chỉnh; không dùng tọa độ giải phẫu phỏng đoán.',
    draftSaved: 'Đã lưu bản nháp cục bộ',
    recoverySaved: 'Đã lưu bản phục hồi; bản gốc không đọc được vẫn được giữ nguyên',
    recovered: 'Đã khôi phục bản nháp cục bộ',
    imported: 'Đã nhập JSON vào bản nháp cục bộ',
    migrated: 'Đã giữ các chỉnh sửa cũ. Hãy đặt hai đỉnh cung môi mới trước khi xuất.',
    exported: 'Đã tải xuống JSON hợp lệ',
    resetDone: 'Đã đặt lại toàn bộ theo dữ liệu trong kho mã',
    pointReset: 'Đã đặt lại mốc đang chọn',
    pointCleared: 'Đã xóa mốc đang chọn',
    noUndo: 'Không có thao tác để hoàn tác',
    dismiss: 'Đóng thông báo',
    language: 'Ngôn ngữ',
    loadingDraft: 'Đang tải bản nháp hiệu chỉnh đã lưu…',
    draftReadError: 'Không thể đọc bản nháp cục bộ',
    draftSaveError: 'Không thể lưu bản nháp cục bộ',
    draftConflict: 'Một thẻ khác đã đổi cùng mốc. Điểm đã lưu của thẻ đó được giữ lại; hãy kiểm tra rồi thử lại.',
    recoveryRestored: 'Đã khôi phục bản nháp phục hồi riêng; bản gốc không đọc được vẫn không bị thay đổi.',
    recoveryBlocked: 'Cả bản gốc và bản phục hồi đều không đọc được nên sẽ không bản nào bị ghi đè.',
  },
} as const;

function clampPan(
  pan: { x: number; y: number },
  viewport: { width: number; height: number },
  zoom: number,
): { x: number; y: number } {
  if (!viewport.width || !viewport.height) return { x: 0, y: 0 };
  const transform = calculateImageTransform({
    sourceWidth: REFERENCE_WIDTH,
    sourceHeight: REFERENCE_HEIGHT,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    zoom,
  });
  const maxX = Math.max(0, (transform.renderedWidth - viewport.width) / 2);
  const maxY = Math.max(0, (transform.renderedHeight - viewport.height) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, pan.x)),
    y: Math.max(-maxY, Math.min(maxY, pan.y)),
  };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('.rc-marker, .rc-viewport')) return false;
  return Boolean(target.closest('input, select, textarea, button'));
}

export function ReferenceCalibration(): React.ReactElement {
  const baseline = useMemo(() => currentReferenceAnchors(), []);
  const [language, setLanguage] = useState<Language>('en');
  const t = copy[language];
  const [view, setView] = useState<ReferenceView>('front');
  const [selectedByView, setSelectedByView] = useState<Record<ReferenceView, string>>({
    front: REFERENCE_IDS.front[0],
    side: REFERENCE_IDS.side[0],
  });
  const selectedId = selectedByView[view];
  const [draft, setDraft] = useState<ReferenceCalibrationDraft>(() => createReferenceDraft(baseline));
  const [history, setHistory] = useState<ReferenceCalibrationDraft[]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const [viewportMeasured, setViewportMeasured] = useState(false);
  const [ready, setReady] = useState(false);
  const [preservingOriginal, setPreservingOriginal] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ pointerId: number; view: ReferenceView; id: string } | null>(null);
  const panDragRef = useRef<{ pointerId: number; x: number; y: number; origin: { x: number; y: number } } | null>(null);
  const draftRef = useRef(draft);
  const persistedBaseRef = useRef<ReferenceCalibrationDraft | null>(null);
  const hydratedRef = useRef(false);
  const saveEnabledRef = useRef(false);
  const saveKeyRef = useRef<string | null>(STORAGE_KEY);

  const selectedPoint = draft[view][selectedId];
  const ids = REFERENCE_IDS[view];
  const selectedIndex = ids.indexOf(selectedId);
  const imageTransform = useMemo(() => calculateImageTransform({
    sourceWidth: REFERENCE_WIDTH,
    sourceHeight: REFERENCE_HEIGHT,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    zoom,
    panX: pan.x,
    panY: pan.y,
  }), [pan.x, pan.y, viewport.height, viewport.width, zoom]);
  const workspace = useMemo<ReferenceCalibrationWorkspace>(() => ({
    language,
    view,
    selectedByView: { front: selectedByView.front, side: selectedByView.side },
    zoom,
    pan: { x: pan.x, y: pan.y },
    panMode,
  }), [language, pan.x, pan.y, panMode, selectedByView.front, selectedByView.side, view, zoom]);
  const workspaceRef = useRef(workspace);
  draftRef.current = draft;
  workspaceRef.current = workspace;

  const totals = useMemo(() => {
    let cleared = 0;
    let changed = 0;
    let points = 0;
    for (const candidateView of REFERENCE_VIEWS) {
      for (const id of REFERENCE_IDS[candidateView]) {
        points += 1;
        const point = draft[candidateView][id];
        const original = baseline[candidateView][id];
        if (!point) cleared += 1;
        else if (!original || point[0] !== original[0] || point[1] !== original[1]) changed += 1;
      }
    }
    return { points, cleared, changed };
  }, [baseline, draft]);

  const pushUndo = useCallback((snapshot: ReferenceCalibrationDraft) => {
    setHistory((current) => [...current.slice(-(MAX_UNDO - 1)), cloneReferenceDraft(snapshot)]);
  }, []);

  const persistSnapshot = useCallback((
    nextDraft = draftRef.current,
    nextWorkspace = workspaceRef.current,
    reportStatus = true,
    baseDraft = persistedBaseRef.current ?? draftRef.current,
  ): ReferenceCalibrationDraft | null => {
    if (!hydratedRef.current) return null;
    if (!saveEnabledRef.current) {
      if (reportStatus && !saveKeyRef.current) {
        setSavedAt(null);
        setNotice({ tone: 'error', text: copy[nextWorkspace.language].recoveryBlocked });
      }
      return null;
    }
    try {
      const storage = globalThis.localStorage;
      if (!storage) throw new Error('Local storage is unavailable.');
      const saveKey = saveKeyRef.current;
      if (!saveKey) throw new Error(copy[nextWorkspace.language].recoveryBlocked);
      const result = saveStoredReferenceDraftMutation(storage, saveKey, baseDraft, nextDraft);
      persistedBaseRef.current = result.draft;
      if (result.conflicts.length) {
        if (reportStatus) {
          setSavedAt(null);
          setNotice({ tone: 'error', text: copy[nextWorkspace.language].draftConflict });
        }
        return result.draft;
      }
      if (reportStatus) setSavedAt(Date.now());
      return result.draft;
    } catch (error) {
      if (reportStatus) {
        setSavedAt(null);
        const message = error instanceof Error ? error.message : String(error);
        setNotice({ tone: 'error', text: `${copy[nextWorkspace.language].draftSaveError}: ${message}` });
      }
      return null;
    }
  }, []);

  const persistWorkspace = useCallback((nextWorkspace = workspaceRef.current): boolean => {
    if (!hydratedRef.current) return false;
    try {
      const storage = globalThis.localStorage;
      if (!storage) return false;
      const text = saveReferenceCalibrationWorkspace(storage, WORKSPACE_STORAGE_KEY, nextWorkspace);
      return storage.getItem(WORKSPACE_STORAGE_KEY) === text;
    } catch {
      // Workspace preferences are best-effort and must never affect whether
      // coordinate data can be recovered or saved.
      return false;
    }
  }, []);

  const commitDraft = useCallback((nextDraft: ReferenceCalibrationDraft) => {
    // Keep every local change made since the last verified write. If an earlier
    // write failed, comparing only with the immediately preceding UI state
    // would make that unsaved change look unchanged on the next attempt.
    const base = persistedBaseRef.current ?? draftRef.current;
    const detached = cloneReferenceDraft(nextDraft);
    if (saveKeyRef.current) saveEnabledRef.current = true;
    const persisted = persistSnapshot(detached, workspaceRef.current, true, base);
    const visible = persisted ?? detached;
    draftRef.current = visible;
    setDraft(visible);
  }, [persistSnapshot]);

  const setPoint = useCallback((targetView: ReferenceView, id: string, point: ReferencePixel | null, recordUndo = true) => {
    const current = draftRef.current;
    if (recordUndo) pushUndo(current);
    const next = cloneReferenceDraft(current);
    next[targetView][id] = point ? [point[0], point[1]] : null;
    commitDraft(next);
  }, [commitDraft, pushUndo]);

  const sourcePointFromEvent = useCallback((event: ReactPointerEvent): ReferencePixel | null => {
    const node = viewportRef.current;
    const rect = node?.getBoundingClientRect();
    if (!rect || !node) return null;
    const source = viewportPointToSource({
      x: event.clientX - rect.left - node.clientLeft,
      y: event.clientY - rect.top - node.clientTop,
    }, imageTransform);
    if (source.x < 0 || source.x >= REFERENCE_WIDTH || source.y < 0 || source.y >= REFERENCE_HEIGHT) return null;
    return clampReferencePixel(source);
  }, [imageTransform]);

  const beginPointDrag = useCallback((event: ReactPointerEvent, id: string, moveImmediately: boolean) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    viewportRef.current?.focus({ preventScroll: true });
    if (panMode) {
      panDragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, origin: pan };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    setSelectedByView((current) => ({ ...current, [view]: id }));
    const point = sourcePointFromEvent(event);
    pushUndo(draftRef.current);
    if (moveImmediately && point) setPoint(view, id, point, false);
    dragRef.current = { pointerId: event.pointerId, view, id };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, [pan, panMode, pushUndo, setPoint, sourcePointFromEvent, view]);

  const handleBackgroundPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    beginPointDrag(event, selectedId, true);
  }, [beginPointDrag, selectedId]);

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const panDrag = panDragRef.current;
    if (panDrag?.pointerId === event.pointerId) {
      setPan(clampPan({ x: panDrag.origin.x + event.clientX - panDrag.x, y: panDrag.origin.y + event.clientY - panDrag.y }, viewport, zoom));
      return;
    }
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    const point = sourcePointFromEvent(event);
    if (point) setPoint(drag.view, drag.id, point, false);
  }, [setPoint, sourcePointFromEvent, viewport, zoom]);

  const endPointerDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
    if (panDragRef.current?.pointerId === event.pointerId) panDragRef.current = null;
  }, []);

  const nudge = useCallback((dx: number, dy: number) => {
    const point = draft[view][selectedId];
    if (!point) return;
    setPoint(view, selectedId, clampReferencePixel({ x: point[0] + dx, y: point[1] + dy }));
  }, [draft, selectedId, setPoint, view]);

  useEffect(() => {
    if (!ready) return;
    const node = viewportRef.current;
    if (!node) return;
    // Preserve fractional CSS pixels. clientWidth/clientHeight round to integers,
    // which can crop the contained source image at fractional layout sizes.
    const measure = () => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      setViewport({
        width: Math.max(1, rect.width - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth)),
        height: Math.max(1, rect.height - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth)),
      });
      setViewportMeasured(true);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ready]);

  useEffect(() => {
    try {
      const storage = globalThis.localStorage;
      if (!storage) throw new Error('Local storage is unavailable.');
      const restored = readStoredReferenceDraft(
        storage,
        [STORAGE_KEY, LEGACY_STORAGE_KEY],
        [RECOVERY_STORAGE_KEY],
      );
      const storedWorkspaceText = storage.getItem(WORKSPACE_STORAGE_KEY);
      const restoredWorkspace = (storedWorkspaceText
        ? parseStoredReferenceCalibrationWorkspace(storedWorkspaceText)
        : null) ?? restored?.workspace ?? null;
      const recoveryMode = restored?.sourceKey === RECOVERY_STORAGE_KEY;
      const preservingUnreadable = Boolean(restored?.preservedUnreadable) || recoveryMode;
      saveKeyRef.current = recoveryMode ? RECOVERY_STORAGE_KEY : STORAGE_KEY;
      hydratedRef.current = true;
      saveEnabledRef.current = true;
      setPreservingOriginal(preservingUnreadable);
      if (restored) {
        draftRef.current = restored.draft;
        persistedBaseRef.current = restored.draft;
        setDraft(restored.draft);
        if (restoredWorkspace) workspaceRef.current = restoredWorkspace;
        if (restored.preservedUnreadable) {
          setNotice({
            tone: 'error',
            text: `${copy.en.draftReadError}: ${restored.preservedUnreadable.message} ${copy.en.recoveryRestored}`,
          });
        } else {
          setNotice({ tone: 'info', text: restored.migrated ? copy.en.migrated : copy.en.recovered });
        }
        setSavedAt(Date.now());
        if (restored.sourceKey === LEGACY_STORAGE_KEY) {
          // Create a detached current snapshot without changing the legacy bytes.
          const persisted = saveStoredReferenceDraftMutation(
            storage,
            STORAGE_KEY,
            restored.draft,
            restored.draft,
          );
          draftRef.current = persisted.draft;
          persistedBaseRef.current = persisted.draft;
          setDraft(persisted.draft);
        }
      } else {
        persistedBaseRef.current = draftRef.current;
        const persisted = saveStoredReferenceDraftMutation(
          storage,
          STORAGE_KEY,
          draftRef.current,
          draftRef.current,
        );
        draftRef.current = persisted.draft;
        persistedBaseRef.current = persisted.draft;
        setDraft(persisted.draft);
        setSavedAt(Date.now());
      }
      if (restoredWorkspace) {
        setLanguage(restoredWorkspace.language);
        setView(restoredWorkspace.view);
        setSelectedByView(restoredWorkspace.selectedByView);
        setZoom(restoredWorkspace.zoom);
        setPan(restoredWorkspace.pan);
        setPanMode(restoredWorkspace.panMode);
      }
      persistWorkspace(restoredWorkspace ?? workspaceRef.current);
    } catch (error) {
      // Never replace an unreadable primary/legacy value. If the admin elects
      // to keep working, new edits go to a separate recovery key.
      let recoveryAlreadyExists = true;
      try {
        recoveryAlreadyExists = globalThis.localStorage?.getItem(RECOVERY_STORAGE_KEY) !== null;
      } catch {
        // If storage itself cannot be read, no key is safe to overwrite.
      }
      saveKeyRef.current = recoveryAlreadyExists ? null : RECOVERY_STORAGE_KEY;
      persistedBaseRef.current = draftRef.current;
      hydratedRef.current = true;
      saveEnabledRef.current = false;
      setPreservingOriginal(true);
      setNotice({ tone: 'error', text: `${copy.en.draftReadError}: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setReady(true);
    }
  }, [persistSnapshot, persistWorkspace]);

  useLayoutEffect(() => {
    workspaceRef.current = workspace;
    if (ready) persistWorkspace(workspace);
  }, [persistWorkspace, ready, workspace]);

  useEffect(() => {
    const flush = () => {
      const persisted = persistSnapshot(draftRef.current, workspaceRef.current, false);
      if (persisted) draftRef.current = persisted;
      persistWorkspace(workspaceRef.current);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    globalThis.addEventListener('pagehide', flush);
    globalThis.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    flushBeforeModuleDisposal = flush;
    return () => {
      globalThis.removeEventListener('pagehide', flush);
      globalThis.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (flushBeforeModuleDisposal === flush) flushBeforeModuleDisposal = null;
      flush();
    };
  }, [persistSnapshot, persistWorkspace]);

  useEffect(() => {
    if (!viewportMeasured) return;
    setPan((current) => clampPan(current, viewport, zoom));
    if (zoom <= 1) setPanMode(false);
  }, [viewport, viewportMeasured, zoom]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target) || panMode) return;
      const step = event.shiftKey ? 5 : 1;
      const direction: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const delta = direction[event.key];
      if (!delta) return;
      event.preventDefault();
      nudge(delta[0], delta[1]);
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [nudge, panMode]);

  const goToOffset = (offset: number) => {
    const nextIndex = (selectedIndex + offset + ids.length) % ids.length;
    setSelectedByView((current) => ({ ...current, [view]: ids[nextIndex] }));
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    event.preventDefault();
    const horizontal = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    const vertical = event.shiftKey && !event.deltaX ? 0 : event.deltaY;
    setPan((current) => clampPan({ x: current.x - horizontal, y: current.y - vertical }, viewport, zoom));
  };

  const handleUndo = () => {
    const previous = history.at(-1);
    if (!previous) {
      setNotice({ tone: 'info', text: t.noUndo });
      return;
    }
    commitDraft(previous);
    setHistory(history.slice(0, -1));
  };

  const handleResetSelected = () => {
    setNotice({ tone: 'info', text: t.pointReset });
    setPoint(view, selectedId, baseline[view][selectedId]);
  };

  const handleResetAll = () => {
    if (!globalThis.confirm(t.resetConfirm)) return;
    pushUndo(draftRef.current);
    setNotice({ tone: 'info', text: t.resetDone });
    commitDraft(createReferenceDraft(baseline));
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = parseReferenceAnchorsJsonWithMigration(await file.text());
      pushUndo(draftRef.current);
      setNotice({ tone: 'info', text: imported.migrated ? t.migrated : t.imported });
      commitDraft(createReferenceDraft(imported.data));
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    }
  };

  const handleExport = () => {
    try {
      const validated = referenceDataFromDraft(draft);
      const blob = new Blob([serializeReferenceAnchors(validated)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'referenceAnchors.json';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setNotice({ tone: 'info', text: t.exported });
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    }
  };

  const updateCoordinate = (axis: 0 | 1, raw: string) => {
    if (!selectedPoint) return;
    if (!raw.trim()) return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    const next: ReferencePixel = [selectedPoint[0], selectedPoint[1]];
    next[axis] = Math.round(value);
    setPoint(view, selectedId, clampReferencePixel({ x: next[0], y: next[1] }));
  };

  if (!ready) {
    return (
      <main className="rc-page" aria-busy="true">
        <header className="rc-header">
          <div>
            <p className="rc-eyebrow">{t.eyebrow}</p>
            <h1>{t.title}</h1>
            <p className="rc-subtitle">{t.loadingDraft}</p>
          </div>
        </header>
      </main>
    );
  }

  return (
    <main className="rc-page">
      <header className="rc-header">
        <div>
          <p className="rc-eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          <p className="rc-subtitle">{t.subtitle}</p>
        </div>
        <div className="rc-header-meta">
          <div className="rc-language" role="group" aria-label={t.language}>
            <button className={language === 'en' ? 'is-active' : ''} onClick={() => setLanguage('en')}>EN</button>
            <button className={language === 'vi' ? 'is-active' : ''} onClick={() => setLanguage('vi')}>VI</button>
          </div>
          <span className="rc-schema">{REFERENCE_VERSION} · {REFERENCE_WIDTH} × {REFERENCE_HEIGHT}</span>
        </div>
      </header>

      <section className="rc-local-note" aria-label="Storage and publication notice">
        <span className="rc-local-dot" aria-hidden="true" />
        <div><strong>{t.localOnly}</strong><span>{t.exportHelp}</span></div>
      </section>

      {notice && (
        <div className={`rc-notice rc-notice--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          <span>{notice.text === copy.en.recovered ? t.recovered : notice.text === copy.en.migrated ? t.migrated : notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label={t.dismiss}>×</button>
        </div>
      )}

      <div className="rc-workspace">
        <aside className="rc-panel">
          <div className="rc-tabs" role="tablist" aria-label="Reference view">
            {REFERENCE_VIEWS.map((candidateView) => (
              <button
                key={candidateView}
                role="tab"
                aria-selected={view === candidateView}
                className={view === candidateView ? 'is-active' : ''}
                onClick={() => setView(candidateView)}
              >
                {candidateView === 'front' ? t.front : t.side}
                <span>{REFERENCE_IDS[candidateView].length}</span>
              </button>
            ))}
          </div>

          <section className="rc-control-section">
            <label className="rc-field-label" htmlFor="rc-landmark">{t.landmark}</label>
            <select
              id="rc-landmark"
              value={selectedId}
              onChange={(event) => setSelectedByView((current) => ({ ...current, [view]: event.target.value }))}
            >
              {ids.map((id, index) => (
                <option key={id} value={id}>{String(index + 1).padStart(2, '0')} · {landmarkLabel(view, id, language)} ({id})</option>
              ))}
            </select>
            <div className="rc-prev-next">
              <button onClick={() => goToOffset(-1)}><span aria-hidden="true">←</span> {t.previous}</button>
              <span>{selectedIndex + 1} / {ids.length}</span>
              <button onClick={() => goToOffset(1)}>{t.next} <span aria-hidden="true">→</span></button>
            </div>
          </section>

          <section className="rc-selected-card">
            <div className="rc-selected-heading">
              <span className="rc-active-symbol" aria-hidden="true"><i /><b /></span>
              <div><strong>{landmarkLabel(view, selectedId, language)}</strong><code>{selectedId}</code></div>
            </div>
            <p className="rc-placement">{landmarkPlacementInstruction(view, selectedId, language)}</p>
          </section>

          <section className="rc-control-section">
            <div className="rc-section-heading"><span>{t.sourcePixels}</span><small>{REFERENCE_WIDTH} × {REFERENCE_HEIGHT}</small></div>
            {selectedPoint ? (
              <div className="rc-coordinate-inputs">
                <label>{t.x}<input type="number" min="0" max={REFERENCE_WIDTH - 1} value={selectedPoint[0]} onChange={(event) => updateCoordinate(0, event.target.value)} /></label>
                <label>{t.y}<input type="number" min="0" max={REFERENCE_HEIGHT - 1} value={selectedPoint[1]} onChange={(event) => updateCoordinate(1, event.target.value)} /></label>
              </div>
            ) : <p className="rc-cleared">{t.cleared}</p>}

            <div className="rc-nudge-heading"><span>{t.nudge}</span><small>{t.nudgeHint}</small></div>
            <div className="rc-nudge-grid">
              <button aria-label="Nudge up" disabled={!selectedPoint} onClick={() => nudge(0, -1)}>↑</button>
              <button aria-label="Nudge left" disabled={!selectedPoint} onClick={() => nudge(-1, 0)}>←</button>
              <button aria-label="Nudge down" disabled={!selectedPoint} onClick={() => nudge(0, 1)}>↓</button>
              <button aria-label="Nudge right" disabled={!selectedPoint} onClick={() => nudge(1, 0)}>→</button>
            </div>
          </section>

          <div className="rc-action-grid">
            <button onClick={() => { setNotice({ tone: 'info', text: t.pointCleared }); setPoint(view, selectedId, null); }}>{t.clear}</button>
            <button onClick={handleResetSelected}>{t.resetPoint}</button>
            <button onClick={handleUndo} disabled={!history.length}>{t.undo}</button>
            <button className="rc-danger" onClick={handleResetAll}>{t.resetAll}</button>
          </div>

          <section className="rc-io">
            <input ref={importRef} type="file" accept="application/json,.json" onChange={handleImport} hidden />
            <button onClick={() => importRef.current?.click()}>{t.import}</button>
            <button className="rc-primary" onClick={handleExport} disabled={totals.cleared > 0} title={totals.cleared ? t.exportBlocked : undefined}>{t.export}</button>
            <p>{t.exactFormat}</p>
          </section>
        </aside>

        <section className="rc-canvas-column">
          <div className="rc-canvas-toolbar">
            <div className="rc-view-title">
              <span>{view === 'front' ? t.front : t.side}</span>
              <small>{ids.length} {t.pointCount}</small>
            </div>
            <div className="rc-zoom-controls">
              <label htmlFor="rc-zoom">{t.zoom} <strong>{zoom.toFixed(2)}×</strong></label>
              <input id="rc-zoom" type="range" min="1" max="4" step="0.25" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
              <button className="rc-pan-toggle" aria-pressed={panMode} disabled={zoom <= 1} onClick={() => setPanMode(current => !current)}>{panMode ? t.placeMode : t.panMode}</button>
              <button onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>{t.fit}</button>
            </div>
          </div>

          <div
            ref={viewportRef}
            className={`rc-viewport ${zoom > 1 ? 'is-zoomed' : ''} ${panMode ? 'is-panning' : ''}`}
            tabIndex={0}
            aria-label={`${view === 'front' ? t.front : t.side}. ${t.panHint}`}
            onPointerDown={handleBackgroundPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onWheel={handleWheel}
          >
            <img
              src={`/guides/landmark-reference-${view}.png`}
              alt={view === 'front' ? t.front : t.side}
              draggable={false}
              style={{
                left: imageTransform.left,
                top: imageTransform.top,
                width: imageTransform.renderedWidth,
                height: imageTransform.renderedHeight,
              }}
            />
            {ids.map((id, index) => {
              const point = draft[view][id];
              if (!point) return null;
              const display = sourcePointToViewport({ x: point[0], y: point[1] }, imageTransform);
              const active = id === selectedId;
              return (
                <button
                  type="button"
                  key={id}
                  className={`rc-marker ${active ? 'is-active' : ''}`}
                  style={{ left: display.x, top: display.y, zIndex: active ? 5 : 2 }}
                  aria-label={`${landmarkLabel(view, id, language)}: ${point[0]}, ${point[1]}`}
                  title={`${index + 1}. ${landmarkLabel(view, id, language)} · ${point[0]}, ${point[1]}`}
                  onFocus={() => setSelectedByView((current) => ({ ...current, [view]: id }))}
                  onClick={() => setSelectedByView((current) => ({ ...current, [view]: id }))}
                  onPointerDown={(event) => beginPointDrag(event, id, false)}
                >
                  {active && <span>{String(index + 1).padStart(2, '0')}</span>}
                </button>
              );
            })}
          </div>
          <div className="rc-canvas-footer">
            <span>{t.panHint}</span>
            <span>{t.duplicateNote}</span>
          </div>
        </section>
      </div>

      <footer className="rc-footer">
        <div><strong>{totals.points}</strong> {t.pointCount}</div>
        <div><strong>{totals.changed}</strong> {t.changedCount}</div>
        <div className={totals.cleared ? 'has-warning' : ''}><strong>{totals.cleared}</strong> {t.clearedCount}</div>
        <span>{savedAt
          ? `${preservingOriginal ? t.recoverySaved : t.draftSaved} · ${new Date(savedAt).toLocaleTimeString()}`
          : t.localOnly}</span>
      </footer>
    </main>
  );
}
