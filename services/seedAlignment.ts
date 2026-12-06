import type { LandmarkPoint, LandmarkSet, ViewKind } from '../types';
import { definitionsFor } from './landmarkSchema';
import { deriveMappingVerification, isPointReviewed } from './mappingGuide';

export type SeedPin = Pick<LandmarkPoint, 'x' | 'y'>;
export type SeedPins = Record<string, SeedPin | undefined>;
export const alignmentPinsFor = (view: ViewKind): string[] => view === 'front'
  ? ['iris_left', 'iris_right', 'menton'] : ['pronasale', 'menton', 'tragion'];
export const isProtectedSeed = (point: LandmarkPoint, set: LandmarkSet): boolean =>
  point.source === 'manual' || point.locked || isPointReviewed(point, set.verified);
export const isAlignableSeed = (point: LandmarkPoint, set: LandmarkSet): boolean =>
  point.visible && !isProtectedSeed(point, set) && (point.source === 'template' || point.confidence < .7);

/** Start keyboard placement at the current suggestion; never confirm it implicitly. */
export function nudgeSeedPin(pin: SeedPin, dx: number, dy: number, width: number, height: number, pixels = 1): SeedPin {
  return { x: Math.max(0, Math.min(1, pin.x + dx * pixels / width)),
    y: Math.max(0, Math.min(1, pin.y + dy * pixels / height)) };
}

export type SeedAlignmentResult =
  | { ok: false; reason: 'missing' | 'invalid-schema' | 'unavailable' | 'degenerate' | 'swapped' | 'inverted' | 'no-candidates' }
  | { ok: true; set: LandmarkSet; moved: number; skipped: number };

/**
 * A placement aid, not an aesthetic template or a measurement transform.
 * Fit the existing semantic starting map to three photo locations. Only
 * uncertain, unreviewed suggestions move; they remain unverified templates.
 * Original pixels, raw detector mesh, normalization and saved maps stay intact.
 */
export function alignUncertainSeeds(set: LandmarkSet, view: ViewKind, suppliedPins: SeedPins): SeedAlignmentResult {
  const ids = alignmentPinsFor(view);
  const source = definitionsFor(view);
  if (set.points.length !== source.length || source.some(def => set.points.filter(p => p.id === def.id && p.view === view).length !== 1)) {
    return { ok: false, reason: 'invalid-schema' };
  }
  // Occluded coordinates are not observations, even if an old review locked them.
  if (ids.some(id => {
    const point = set.points.find(p => p.id === id);
    return point && (!point.visible || point.reviewState === 'unavailable');
  })) return { ok: false, reason: 'unavailable' };
  const target = ids.map(id => {
    const existing = set.points.find(point => point.id === id);
    return existing && isProtectedSeed(existing, set) ? existing : suppliedPins[id];
  });
  if (target.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1)) {
    return { ok: false, reason: 'missing' };
  }
  const [a, b, c] = target as SeedPin[];
  if (view === 'front' && a.x >= b.x) return { ok: false, reason: 'swapped' };
  const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(area) < .002) return { ok: false, reason: 'degenerate' };
  const direction = view === 'side' ? (a.x < c.x ? 'left' : 'right') : undefined;
  const coordinate = (id: string) => {
    const point = source.find(p => p.id === id)!;
    return { x: direction === 'left' ? 1 - point.x : point.x, y: point.y };
  };
  const [s0, s1, s2] = ids.map(coordinate);
  const determinant = (s1.x - s0.x) * (s2.y - s0.y) - (s1.y - s0.y) * (s2.x - s0.x);
  const chin = view === 'front' ? c : b;
  if (area * determinant <= 0 || chin.y <= Math.max(a.y, view === 'front' ? b.y : c.y)) {
    return { ok: false, reason: 'inverted' };
  }
  const preserveReview = (point: LandmarkPoint): LandmarkPoint => point.reviewState === undefined && isPointReviewed(point, set.verified)
    ? { ...point, reviewState: point.visible ? 'confirmed' : 'unavailable' } : point;
  let moved = 0, skipped = 0;
  const points = set.points.map(point => {
    if (isProtectedSeed(point, set)) return preserveReview(point);
    const pinIndex = ids.indexOf(point.id);
    if (pinIndex !== -1) {
      return { ...point, ...target[pinIndex], source: 'manual' as const, confidence: .99,
        visible: true, locked: false, reviewState: 'adjusted' as const, pendingConfirmation: false };
    }
    if (!isAlignableSeed(point, set)) return point;
    const p = coordinate(point.id);
    const u = ((p.x - s0.x) * (s2.y - s0.y) - (p.y - s0.y) * (s2.x - s0.x)) / determinant;
    const v = ((s1.x - s0.x) * (p.y - s0.y) - (s1.y - s0.y) * (p.x - s0.x)) / determinant;
    const x = a.x + u * (b.x - a.x) + v * (c.x - a.x);
    const y = a.y + u * (b.y - a.y) + v * (c.y - a.y);
    // Do not clamp off-image points onto the border or infer their visibility.
    if (![x, y].every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1) { skipped++; return point; }
    moved++;
    return { ...point, x, y, z: undefined, source: 'template' as const, confidence: Math.min(.35, point.confidence),
      reviewState: 'pending' as const, pendingConfirmation: false, locked: false };
  });
  if (!moved) return { ok: false, reason: 'no-candidates' };
  const aligned = deriveMappingVerification({ ...set, points, profileDirection: direction ?? set.profileDirection, verified: false });
  // Verification derives a session-wide lock flag. Preserve protected records
  // here. Legacy aggregate review is materialized before clearing verification.
  aligned.points = aligned.points.map((point, index) => isProtectedSeed(set.points[index], set) ? preserveReview(set.points[index]) : point);
  return { ok: true, set: aligned, moved, skipped };
}
