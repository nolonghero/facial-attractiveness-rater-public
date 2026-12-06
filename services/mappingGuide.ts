import type { AnalysisResultV2, LandmarkPoint, LandmarkSet, ViewKind } from '../types';
import { definitionsFor } from './landmarkSchema';
import { measurementDefinitionsFor } from './measurementEngine';

export interface MappingRegion {
  id: string;
  view: ViewKind;
  label: { en: string; vi: string };
  description: { en: string; vi: string };
  pointIds: string[];
  guideLines: string[][];
}

export const MAPPING_REGIONS: MappingRegion[] = [
  {
    id: 'front-frame', view: 'front', label: { en: 'Face frame', vi: 'Khung khuôn mặt' },
    description: { en: 'Hairline, temples, and the widest cheekbone points.', vi: 'Đường chân tóc, thái dương và điểm rộng nhất của gò má.' },
    pointIds: ['trichion', 'temple_left', 'temple_right', 'zygion_left', 'zygion_right'],
    guideLines: [['temple_left', 'trichion', 'temple_right'], ['zygion_left', 'zygion_right']],
  },
  {
    id: 'front-brows-center', view: 'front', label: { en: 'Brows & facial center', vi: 'Chân mày & tâm mặt' },
    description: { en: 'Center the brow endpoints and the forehead-to-nose transition.', vi: 'Đặt các đầu chân mày và vùng chuyển tiếp từ trán sang mũi.' },
    pointIds: ['glabella', 'nasion', 'brow_inner_left', 'brow_outer_left', 'brow_inner_right', 'brow_outer_right'],
    guideLines: [['brow_outer_left', 'brow_inner_left'], ['glabella', 'nasion'], ['brow_inner_right', 'brow_outer_right']],
  },
  {
    id: 'front-eyes', view: 'front', label: { en: 'Eyes', vi: 'Mắt' },
    description: { en: 'Eye corners, pupil centers, and upper/lower eyelid edges.', vi: 'Khóe mắt, tâm đồng tử và bờ mi trên/dưới.' },
    pointIds: ['exocanthion_left', 'endocanthion_left', 'iris_left', 'eye_top_left', 'eye_bottom_left', 'endocanthion_right', 'exocanthion_right', 'iris_right', 'eye_top_right', 'eye_bottom_right'],
    guideLines: [['exocanthion_left', 'endocanthion_left', 'endocanthion_right', 'exocanthion_right'], ['eye_top_left', 'iris_left', 'eye_bottom_left'], ['eye_top_right', 'iris_right', 'eye_bottom_right']],
  },
  {
    id: 'front-nose', view: 'front', label: { en: 'Nose', vi: 'Mũi' },
    description: { en: 'Bridge edges, nostril wings, tip, and base of the nose.', vi: 'Bờ sống mũi, cánh mũi, đầu mũi và chân mũi.' },
    pointIds: ['nose_bridge_left', 'nose_bridge_right', 'alare_left', 'alare_right', 'pronasale', 'subnasale'],
    guideLines: [['nose_bridge_left', 'nose_bridge_right'], ['alare_left', 'pronasale', 'alare_right'], ['pronasale', 'subnasale']],
  },
  {
    id: 'front-mouth', view: 'front', label: { en: 'Mouth', vi: 'Miệng' },
    description: { en: 'Mouth corners and the central upper/lower lip landmarks.', vi: 'Khóe miệng và các mốc giữa của môi trên/dưới.' },
    pointIds: ['cheilion_left', 'crista_philtri_left', 'labiale_superius', 'crista_philtri_right', 'cheilion_right', 'stomion', 'labiale_inferius'],
    guideLines: [
      ['cheilion_left', 'crista_philtri_left', 'labiale_superius', 'crista_philtri_right', 'cheilion_right'],
      ['labiale_superius', 'stomion', 'labiale_inferius'],
    ],
  },
  {
    id: 'front-jaw-neck', view: 'front', label: { en: 'Jaw & neck', vi: 'Hàm & cổ' },
    description: { en: 'Chin, jaw corners, and the visible neck edges.', vi: 'Cằm, góc hàm và hai bờ cổ nhìn thấy.' },
    pointIds: ['pogonion', 'menton', 'gonion_left', 'gonion_right', 'neck_left', 'neck_right'],
    guideLines: [['gonion_left', 'pogonion', 'gonion_right'], ['pogonion', 'menton'], ['neck_left', 'neck_right']],
  },
  {
    id: 'front-ears', view: 'front', label: { en: 'Ears', vi: 'Tai' },
    description: { en: 'Ear roots and outer edges. Mark hidden ears unavailable.', vi: 'Chân tai và bờ tai ngoài. Đánh dấu không khả dụng nếu tai bị che.' },
    pointIds: ['ear_root_left', 'ear_outer_left', 'ear_root_right', 'ear_outer_right'],
    guideLines: [['ear_root_left', 'ear_outer_left'], ['ear_root_right', 'ear_outer_right']],
  },
  {
    id: 'side-forehead-orbit', view: 'side', label: { en: 'Forehead & eye', vi: 'Trán & mắt' },
    description: { en: 'Forehead contour, nasal root, pupil, and lower orbital rim.', vi: 'Đường trán, gốc mũi, đồng tử và bờ dưới ổ mắt.' },
    pointIds: ['trichion', 'forehead_upper', 'glabella', 'nasion', 'iris', 'orbitale'],
    guideLines: [['trichion', 'forehead_upper', 'glabella', 'nasion'], ['iris', 'orbitale']],
  },
  {
    id: 'side-ear', view: 'side', label: { en: 'Ear references', vi: 'Mốc tham chiếu tai' },
    description: { en: 'Two ear references used to establish the horizontal plane.', vi: 'Hai mốc tai dùng để thiết lập mặt phẳng ngang.' },
    pointIds: ['porion', 'tragion'],
    guideLines: [['porion', 'tragion']],
  },
  {
    id: 'side-nose', view: 'side', label: { en: 'Nose', vi: 'Mũi' },
    description: { en: 'Nasal tip, columella, and the base where the nose meets the lip.', vi: 'Đầu mũi, trụ mũi và chân mũi nơi tiếp giáp môi.' },
    pointIds: ['pronasale', 'columella', 'subnasale'],
    guideLines: [['pronasale', 'columella', 'subnasale']],
  },
  {
    id: 'side-lips-chin', view: 'side', label: { en: 'Lips & chin', vi: 'Môi & cằm' },
    description: { en: 'Lip contour, mentolabial fold, and the front/bottom of the chin.', vi: 'Đường môi, nếp cằm–môi và phần trước/dưới của cằm.' },
    pointIds: ['labiale_superius', 'stomion', 'labiale_inferius', 'mentolabial', 'pogonion', 'menton'],
    guideLines: [['labiale_superius', 'stomion', 'labiale_inferius', 'mentolabial', 'pogonion', 'menton']],
  },
  {
    id: 'side-jaw-neck', view: 'side', label: { en: 'Jaw & neck', vi: 'Hàm & cổ' },
    description: { en: 'Jaw corner and the underside-of-chin to neck transition.', vi: 'Góc hàm và vùng chuyển tiếp từ dưới cằm đến cổ.' },
    pointIds: ['gonion', 'submental', 'cervical'],
    guideLines: [['gonion', 'submental', 'cervical']],
  },
];

export function mappingRegionsFor(view: ViewKind): MappingRegion[] {
  return MAPPING_REGIONS.filter((region) => region.view === view);
}

export function guidedPointIds(view: ViewKind): string[] {
  return mappingRegionsFor(view).flatMap((region) => region.pointIds);
}

export function regionForPoint(view: ViewKind, pointId: string): MappingRegion | undefined {
  return mappingRegionsFor(view).find((region) => region.pointIds.includes(pointId));
}

/**
 * The guided canvas needs regional context, not a whole-face landmark tangle. Keep the current
 * region present from the start, then reveal a prior region only after two of
 * its points have been reviewed and can form a meaningful reference line.
 */
export function premapGuideRegions(
  view: ViewKind,
  activePointId: string,
  set: Pick<LandmarkSet, 'points' | 'verified'>,
): MappingRegion[] {
  const points = new Map(set.points.map((point) => [point.id, point]));
  const activeRegion = regionForPoint(view, activePointId);
  return mappingRegionsFor(view).filter((region) => {
    if (region.id === activeRegion?.id) return true;
    return region.pointIds.reduce((count, id) => {
      const point = points.get(id);
      return count + Number(Boolean(point?.visible && isPointReviewed(point, set.verified)));
    }, 0) >= 2;
  });
}

export function isPointReviewed(point: LandmarkPoint, legacyVerified = false): boolean {
  if (point.pendingConfirmation) return false;
  // A generic face template is a placement aid, never a detected landmark.
  // Older sessions may already have an inflated confidence/confirmed state.
  if (point.source === 'template' && point.reviewState !== 'unavailable') return false;
  return point.reviewState !== undefined ? point.reviewState !== 'pending' : legacyVerified;
}

export function reviewedCount(set: LandmarkSet): number {
  return set.points.filter((point) => isPointReviewed(point, set.verified)).length;
}

export function deriveMappingVerification(set: LandmarkSet): LandmarkSet {
  const view = set.points[0]?.view;
  const expected = view ? guidedPointIds(view) : [];
  const verified = expected.length > 0 && expected.length === set.points.length
    && expected.every((id) => set.points.filter((point) => point.id === id && point.view === view).length === 1)
    && set.points.every((point) => isPointReviewed(point, set.verified));
  return {
    ...set,
    verified,
    points: set.points.map((point) => ({ ...point, locked: verified })),
  };
}

export function updateLandmarkReview(
  points: LandmarkPoint[],
  pointId: string,
  reviewState: NonNullable<LandmarkPoint['reviewState']>,
  changes: Partial<LandmarkPoint> = {},
): LandmarkPoint[] {
  return points.map((point) => point.id === pointId ? {
    ...point,
    ...changes,
    reviewState,
    pendingConfirmation: false,
    locked: false,
    ...(reviewState === 'unavailable' ? { visible: false, source: 'manual' as const } : {}),
    // Confirmation records review, not new detector evidence. In particular,
    // repeatedly clicking Next cannot promote generic template coordinates.
    ...(reviewState === 'confirmed' && point.source === 'template' ? { reviewState: 'pending' as const } : {}),
    ...(reviewState === 'adjusted' ? { visible: true, source: 'manual' as const, confidence: .99 } : {}),
  } : point);
}

export function nudgeLandmarkBySourcePixels(
  point: LandmarkPoint,
  set: Pick<LandmarkSet, 'imageWidth' | 'imageHeight'>,
  dx: number,
  dy: number,
  pixels = 1,
): Pick<LandmarkPoint, 'x' | 'y'> {
  return {
    x: Math.max(0, Math.min(1, point.x + dx * pixels / Math.max(1, set.imageWidth))),
    y: Math.max(0, Math.min(1, point.y + dy * pixels / Math.max(1, set.imageHeight))),
  };
}

/**
 * Establishes the unzoomed canvas stage without distorting the original
 * image. Portrait photos fit the available viewport height so a mapping
 * session opens on useful facial context; landscape photos fit its width.
 * Both the image and SVG use these exact dimensions, preserving normalized
 * source-coordinate pointer math at every zoom level.
 */
export function containedImageStageSize(
  image: Pick<LandmarkSet, 'imageWidth' | 'imageHeight'>,
  viewport: { width: number; height: number },
  zoom: number,
): { width: number; height: number; axis: 'width' | 'height' } {
  const imageWidth = Math.max(1, image.imageWidth);
  const imageHeight = Math.max(1, image.imageHeight);
  const viewportWidth = Math.max(1, viewport.width);
  const viewportHeight = Math.max(1, viewport.height);
  const scale = Math.max(1, zoom);
  const portrait = imageHeight > imageWidth;
  const baseHeight = portrait ? viewportHeight : viewportWidth * imageHeight / imageWidth;
  const baseWidth = portrait ? viewportHeight * imageWidth / imageHeight : viewportWidth;
  return {
    width: baseWidth * scale,
    height: baseHeight * scale,
    axis: portrait ? 'height' : 'width',
  };
}

/** Width / height; applied to the CSS loupe so image maths and rendered box agree. */
export const GUIDED_LOUPE_ASPECT_RATIO = 1.35;
export const GUIDED_LOUPE_COMPACT_HEIGHT_PX = 128;
export const GUIDED_LOUPE_COMPACT_WIDTH_PX = GUIDED_LOUPE_ASPECT_RATIO * GUIDED_LOUPE_COMPACT_HEIGHT_PX;

/**
 * CSS background-position is relative to the free space left after scaling,
 * not directly to the source-image coordinate. This converts a normalized
 * landmark into the position that puts that exact source pixel at the centre
 * of a magnifier using `background-size: <zoom * 100>% auto`.
 */
export function magnifierBackgroundPosition(
  point: Pick<LandmarkPoint, 'x' | 'y'>,
  image: Pick<LandmarkSet, 'imageWidth' | 'imageHeight'>,
  zoom = 5,
  loupeAspectRatio = GUIDED_LOUPE_ASPECT_RATIO,
): { xPercent: number; yPercent: number } {
  const widthScale = Math.max(1.0001, zoom);
  const aspect = image.imageWidth > 0 ? image.imageHeight / image.imageWidth : 1;
  // `background-size` is expressed against the loupe width. For a wide
  // loupe, convert that scaled image height back into box-height units before
  // deriving background-position's free-space percentage.
  const heightScale = widthScale * Math.max(.0001, loupeAspectRatio) * aspect;
  const position = (coordinate: number, scale: number) => (0.5 - coordinate * scale) / (1 - scale) * 100;
  return {
    xPercent: position(Math.max(0, Math.min(1, point.x)), widthScale),
    yPercent: Math.abs(1 - heightScale) < 1e-6 ? 50 : position(Math.max(0, Math.min(1, point.y)), heightScale),
  };
}

export function mappingFocusTarget(
  activePoint: Pick<LandmarkPoint, 'x' | 'y' | 'source' | 'confidence'>,
  _regionPoints: Array<Pick<LandmarkPoint, 'x' | 'y' | 'visible'>>,
): { x: number; y: number; usedFallback: boolean } {
  // A low-confidence template point is intentionally still a point in the
  // fitted semantic face frame. Moving it to a regional average conflates a
  // viewing convenience with geometry and can put a hairline/ear/profile
  // anchor in the eyes or nose. Focus the coordinate the user is reviewing.
  return { x: activePoint.x, y: activePoint.y, usedFallback: false };
}

export function stabilizeUnreliableSeed(
  activePoint: LandmarkPoint,
  regionPoints: Array<Pick<LandmarkPoint, 'x' | 'y' | 'visible'>>,
): LandmarkPoint {
  // Keep this compatibility helper side-effect free. The fitted template seed
  // is the only geometry we have for fragile landmarks until the user adjusts
  // it; a region-centroid substitute is anatomically misleading.
  mappingFocusTarget(activePoint, regionPoints);
  return activePoint;
}

/** Creates an editable session copy without mutating a saved history result. */
export function prepareLandmarksForReview(set: LandmarkSet, pendingPointIds?: Iterable<string>): LandmarkSet {
  const selected = pendingPointIds ? new Set(pendingPointIds) : new Set(set.points.map((point) => point.id));
  const points = set.points.map((point) => {
    const reviewState = selected.has(point.id)
      ? 'pending' as const
      : point.reviewState ?? (set.verified ? 'confirmed' as const : 'pending' as const);
    return { ...point, reviewState, locked: false };
  });
  return deriveMappingVerification({ ...set, points, verified: false });
}

export interface SuggestedRemapPoint {
  view: ViewKind;
  pointId: string;
  priority: number;
  reasons: Array<'unavailable' | 'template' | 'low-confidence' | 'required-by-unavailable-measurement' | 'low-measurement-confidence'>;
}

/**
 * Ranks only mapping reliability signals. Measurement score/reference-range
 * fields are deliberately never inspected so this cannot become score chasing.
 */
export function suggestedRemapPoints(result: Pick<AnalysisResultV2, 'landmarks' | 'measurements'>, confidenceThreshold = .7): SuggestedRemapPoint[] {
  const ranked = new Map<string, SuggestedRemapPoint>();
  const currentIds = {
    front: new Set(guidedPointIds('front')),
    side: new Set(guidedPointIds('side')),
  };
  const add = (view: ViewKind, pointId: string, priority: number, reason: SuggestedRemapPoint['reasons'][number]) => {
    if (!currentIds[view].has(pointId)) return;
    const key = `${view}:${pointId}`;
    const current = ranked.get(key);
    if (current) {
      current.priority = Math.min(current.priority, priority);
      if (!current.reasons.includes(reason)) current.reasons.push(reason);
    } else ranked.set(key, { view, pointId, priority, reasons: [reason] });
  };

  (['front', 'side'] as ViewKind[]).forEach((view) => {
    result.landmarks[view].points.forEach((point) => {
      if (!point.visible || point.reviewState === 'unavailable') add(view, point.id, 1, 'unavailable');
      if (point.source === 'template') add(view, point.id, 2, 'template');
      if (point.confidence < confidenceThreshold) add(view, point.id, 3, 'low-confidence');
    });
    const definitions = new Map(measurementDefinitionsFor(view).map((definition) => [definition.id, definition.pointIds]));
    result.measurements.filter((measurement) => measurement.view === view).forEach((measurement) => {
      const pointIds = definitions.get(measurement.id) ?? [];
      if (measurement.value === null || measurement.unavailableReason) {
        pointIds.forEach((pointId) => add(view, pointId, 4, 'required-by-unavailable-measurement'));
      } else if (measurement.confidence < confidenceThreshold) {
        pointIds.forEach((pointId) => add(view, pointId, 5, 'low-measurement-confidence'));
      }
    });
  });

  const order = new Map((['front', 'side'] as ViewKind[]).flatMap((view) => guidedPointIds(view).map((id, index) => [`${view}:${id}`, index + (view === 'side' ? 100 : 0)])));
  return [...ranked.values()].sort((a, b) => a.priority - b.priority || (order.get(`${a.view}:${a.pointId}`) ?? 999) - (order.get(`${b.view}:${b.pointId}`) ?? 999));
}

export function assertMappingCatalogue(): void {
  (['front', 'side'] as ViewKind[]).forEach((view) => {
    const expected = definitionsFor(view).map((definition) => definition.id);
    const actual = guidedPointIds(view);
    if (new Set(actual).size !== actual.length || actual.length !== expected.length || actual.some((id) => !expected.includes(id))) {
      throw new Error(`Guided ${view} landmark catalogue does not match the semantic schema.`);
    }
  });
}

assertMappingCatalogue();
