import type { ViewKind } from '../types';
import { guidedPointIds, mappingRegionsFor } from './mappingGuide';
import { landmarkPlacementInstruction } from './landmarkSchema';
import referenceAnchors from './referenceAnchors.json';

export type GuideDiagramKind =
  | 'front-face'
  | 'side-profile'
  | 'eye-pair'
  | 'nose-front'
  | 'nose-side'
  | 'mouth-front'
  | 'mouth-side'
  | 'jaw-front'
  | 'jaw-side'
  | 'ear';

export interface LandmarkGuideDefinition {
  view: ViewKind;
  id: string;
  diagram: GuideDiagramKind;
  region: string;
  contextIds: string[];
  lookFor: { en: string; vi: string };
  avoid: { en: string; vi: string };
  /** Pixel-reviewed position normalized to the bundled reference portrait. */
  marker: { x: number; y: number } | null;
  approximate?: boolean;
  referenceAsset: string;
}

export interface LandmarkReferenceCrop {
  zoom: number;
  imageWidthPercent: number;
  imageHeightPercent: number;
  imageLeftPercent: number;
  imageTopPercent: number;
  markerXPercent: number;
  markerYPercent: number;
}

const REFERENCE_IMAGE_WIDTH = referenceAnchors.width;
const REFERENCE_IMAGE_HEIGHT = referenceAnchors.height;
const REFERENCE_CROP_ASPECT_RATIO = 1.55;

const BASE_REFERENCE_ZOOM: Record<GuideDiagramKind, number> = {
  'front-face': 2.8,
  'side-profile': 3.2,
  'eye-pair': 4.8,
  'nose-front': 4.2,
  'nose-side': 4.8,
  'mouth-front': 4.5,
  'mouth-side': 4.6,
  'jaw-front': 3.1,
  'jaw-side': 3.3,
  ear: 3.6,
};

/**
 * Positions the real portrait behind a fixed crop window while keeping the
 * requested anatomy at the exact centre. The adaptive minimum zoom prevents
 * an edge landmark (for example the tip of a side-profile nose) from exposing
 * empty space on the opposite side of the crop.
 */
export function referenceCropFor(definition: LandmarkGuideDefinition): LandmarkReferenceCrop {
  if (!definition.marker) throw new Error(`Reference portrait is not calibrated for ${definition.view}:${definition.id}.`);
  const markerX = Math.max(.001, Math.min(.999, definition.marker.x));
  const markerY = Math.max(.001, Math.min(.999, definition.marker.y));
  const heightPerWidth = REFERENCE_CROP_ASPECT_RATIO * REFERENCE_IMAGE_HEIGHT / REFERENCE_IMAGE_WIDTH;
  const horizontalCoverageZoom = Math.max(.5 / markerX, .5 / (1 - markerX));
  const verticalCoverageZoom = Math.max(.5 / markerY, .5 / (1 - markerY)) / heightPerWidth;
  const zoom = Math.max(BASE_REFERENCE_ZOOM[definition.diagram], horizontalCoverageZoom, verticalCoverageZoom);
  const imageWidthPercent = zoom * 100;
  const imageHeightPercent = zoom * heightPerWidth * 100;
  const imageLeftPercent = 50 - markerX * imageWidthPercent;
  const imageTopPercent = 50 - markerY * imageHeightPercent;

  return {
    zoom,
    imageWidthPercent,
    imageHeightPercent,
    imageLeftPercent,
    imageTopPercent,
    markerXPercent: imageLeftPercent + markerX * imageWidthPercent,
    markerYPercent: imageTopPercent + markerY * imageHeightPercent,
  };
}

/** Contain the whole portrait in the same reference window; keep its marker attached. */
export function referenceOverviewFor(definition: LandmarkGuideDefinition): LandmarkReferenceCrop {
  if (!definition.marker) throw new Error(`Reference portrait is not calibrated for ${definition.view}:${definition.id}.`);
  const heightPerWidth = REFERENCE_CROP_ASPECT_RATIO * REFERENCE_IMAGE_HEIGHT / REFERENCE_IMAGE_WIDTH;
  const zoom = Math.min(1, 1 / heightPerWidth);
  const imageWidthPercent = zoom * 100;
  const imageHeightPercent = zoom * heightPerWidth * 100;
  const imageLeftPercent = (100 - imageWidthPercent) / 2;
  const imageTopPercent = (100 - imageHeightPercent) / 2;
  return {
    zoom, imageWidthPercent, imageHeightPercent, imageLeftPercent, imageTopPercent,
    markerXPercent: imageLeftPercent + definition.marker.x * imageWidthPercent,
    markerYPercent: imageTopPercent + definition.marker.y * imageHeightPercent,
  };
}

interface GuideGroup {
  view: ViewKind;
  regionId: string;
  diagram: GuideDiagramKind;
  pointIds: string[];
}

const GUIDE_GROUPS: GuideGroup[] = [
  {
    view: 'front',
    regionId: 'front-frame',
    diagram: 'front-face',
    pointIds: ['trichion', 'temple_left', 'temple_right', 'zygion_left', 'zygion_right'],
  },
  {
    view: 'front',
    regionId: 'front-brows-center',
    diagram: 'front-face',
    pointIds: ['glabella', 'nasion', 'brow_inner_left', 'brow_outer_left', 'brow_inner_right', 'brow_outer_right'],
  },
  {
    view: 'front',
    regionId: 'front-eyes',
    diagram: 'eye-pair',
    pointIds: ['exocanthion_left', 'endocanthion_left', 'iris_left', 'eye_top_left', 'eye_bottom_left', 'endocanthion_right', 'exocanthion_right', 'iris_right', 'eye_top_right', 'eye_bottom_right'],
  },
  {
    view: 'front',
    regionId: 'front-nose',
    diagram: 'nose-front',
    pointIds: ['nose_bridge_left', 'nose_bridge_right', 'alare_left', 'alare_right', 'pronasale', 'subnasale'],
  },
  {
    view: 'front',
    regionId: 'front-mouth',
    diagram: 'mouth-front',
    pointIds: ['cheilion_left', 'crista_philtri_left', 'labiale_superius', 'crista_philtri_right', 'cheilion_right', 'stomion', 'labiale_inferius'],
  },
  {
    view: 'front',
    regionId: 'front-jaw-neck',
    diagram: 'jaw-front',
    pointIds: ['pogonion', 'menton', 'gonion_left', 'gonion_right', 'neck_left', 'neck_right'],
  },
  {
    view: 'front',
    regionId: 'front-ears',
    diagram: 'ear',
    pointIds: ['ear_root_left', 'ear_outer_left', 'ear_root_right', 'ear_outer_right'],
  },
  {
    view: 'side',
    regionId: 'side-forehead-orbit',
    diagram: 'side-profile',
    pointIds: ['trichion', 'forehead_upper', 'glabella', 'nasion', 'iris', 'orbitale'],
  },
  {
    view: 'side',
    regionId: 'side-ear',
    diagram: 'ear',
    pointIds: ['porion', 'tragion'],
  },
  {
    view: 'side',
    regionId: 'side-nose',
    diagram: 'nose-side',
    pointIds: ['pronasale', 'columella', 'subnasale'],
  },
  {
    view: 'side',
    regionId: 'side-lips-chin',
    diagram: 'mouth-side',
    pointIds: ['labiale_superius', 'stomion', 'labiale_inferius', 'mentolabial', 'pogonion', 'menton'],
  },
  {
    view: 'side',
    regionId: 'side-jaw-neck',
    diagram: 'jaw-side',
    pointIds: ['gonion', 'submental', 'cervical'],
  },
];

const SPECIAL_AVOID: Partial<Record<string, { en: string; vi: string }>> = {
  trichion: {
    en: 'Avoid loose fringe, flyaway hair, shadows, and the edge of the photograph.',
    vi: 'Tránh tóc xõa, tóc con, bóng đổ và mép ảnh.',
  },
  iris: {
    en: 'Avoid the catchlight or eyelid edge; use the centre of the visible pupil.',
    vi: 'Tránh điểm phản sáng hoặc bờ mi; chọn tâm đồng tử nhìn thấy.',
  },
  iris_left: {
    en: 'Avoid the catchlight or eyelid edge; use the centre of the visible pupil.',
    vi: 'Tránh điểm phản sáng hoặc bờ mi; chọn tâm đồng tử nhìn thấy.',
  },
  iris_right: {
    en: 'Avoid the catchlight or eyelid edge; use the centre of the visible pupil.',
    vi: 'Tránh điểm phản sáng hoặc bờ mi; chọn tâm đồng tử nhìn thấy.',
  },
  porion: {
    en: 'Avoid the ear rim or hair; mark unavailable if the canal entrance is hidden.',
    vi: 'Tránh vành tai hoặc tóc; đánh dấu không khả dụng nếu cửa ống tai bị che.',
  },
  tragion: {
    en: 'Avoid the ear rim; use the small notch where the ear meets the cheek.',
    vi: 'Tránh vành tai; chọn hõm nhỏ nơi tai tiếp giáp má.',
  },
  ear_root_left: {
    en: 'Avoid the ear rim and hair; use the attachment point closest to the head.',
    vi: 'Tránh vành tai và tóc; chọn điểm gắn gần đầu nhất.',
  },
  ear_root_right: {
    en: 'Avoid the ear rim and hair; use the attachment point closest to the head.',
    vi: 'Tránh vành tai và tóc; chọn điểm gắn gần đầu nhất.',
  },
};

const DEFAULT_AVOID = {
  en: 'Avoid shadows, highlights, reflections, hair edges, and clothing edges.',
  vi: 'Tránh bóng đổ, vùng sáng, phản quang, mép tóc và mép quần áo.',
};


function groupRegion(view: ViewKind, regionId: string): string {
  return mappingRegionsFor(view).find((region) => region.id === regionId)?.label.en ?? regionId;
}

function markerFor(view: ViewKind, id: string): { x: number; y: number } | null {
  const pixels = (referenceAnchors[view] as Record<string, number[] | null>)[id];
  if (pixels === null) return null;
  if (!pixels) throw new Error(`Reference portrait has no catalogue entry for ${view}:${id}`);
  return { x: pixels[0] / REFERENCE_IMAGE_WIDTH, y: pixels[1] / REFERENCE_IMAGE_HEIGHT };
}

function lookForFor(view: ViewKind, id: string): { en: string; vi: string } {
  return {
    en: landmarkPlacementInstruction(view, id, 'en'),
    vi: landmarkPlacementInstruction(view, id, 'vi'),
  };
}

function entryFor(group: GuideGroup, id: string): LandmarkGuideDefinition {
  const contextIds = group.pointIds.filter((candidate) => candidate !== id);
  return {
    view: group.view,
    id,
    diagram: group.diagram,
    region: groupRegion(group.view, group.regionId),
    contextIds,
    lookFor: lookForFor(group.view, id),
    avoid: SPECIAL_AVOID[id] ?? DEFAULT_AVOID,
    marker: markerFor(group.view, id),
    approximate: referenceAnchors.approximate[group.view].includes(id),
    referenceAsset: `/guides/landmark-reference-${group.view}.png`,
  };
}

const CATALOGUE_ENTRIES = GUIDE_GROUPS.flatMap((group) => group.pointIds.map((id) => entryFor(group, id)));

export const GUIDE_CATALOGUE: Record<string, LandmarkGuideDefinition> = Object.fromEntries(
  CATALOGUE_ENTRIES.map((definition) => [`${definition.view}:${definition.id}`, definition]),
);

const FALLBACK_COPY = {
  en: {
    lookFor: 'Find the visible feature named in the step, then place the crosshair intersection on it.',
    avoid: 'Avoid shadows, highlights, hair edges, and anything outside the face.',
  },
  vi: {
    lookFor: 'Tìm điểm nhìn thấy được nêu trong bước, rồi đặt giao điểm chữ thập lên đó.',
    avoid: 'Tránh bóng đổ, vùng sáng, mép tóc và mọi phần nằm ngoài khuôn mặt.',
  },
} as const;

export function guideFor(view: ViewKind, landmarkId: string): LandmarkGuideDefinition {
  const exact = GUIDE_CATALOGUE[`${view}:${landmarkId}`];
  if (exact) return exact;

  return {
    view,
    id: landmarkId,
    diagram: view === 'front' ? 'front-face' : 'side-profile',
    region: view === 'front' ? 'Face' : 'Profile',
    contextIds: [],
    lookFor: { en: FALLBACK_COPY.en.lookFor, vi: FALLBACK_COPY.vi.lookFor },
    avoid: { en: FALLBACK_COPY.en.avoid, vi: FALLBACK_COPY.vi.avoid },
    marker: { x: .5, y: .5 },
    referenceAsset: `/guides/landmark-reference-${view}.png`,
  };
}

export function guideIdsFor(view: ViewKind): string[] {
  return guidedPointIds(view).filter((id) => Boolean(GUIDE_CATALOGUE[`${view}:${id}`]));
}

export function assertGuideCatalogue(): void {
  for (const view of ['front', 'side'] as const) {
    const expected = guidedPointIds(view);
    const entries = CATALOGUE_ENTRIES.filter((definition) => definition.view === view);
    const ids = entries.map((definition) => definition.id);

    if (new Set(ids).size !== ids.length || ids.length !== expected.length || ids.some((id) => !expected.includes(id))) {
      throw new Error(`Landmark visual guide catalogue does not match the ${view} mapping catalogue.`);
    }

    for (const definition of entries) {
      if (definition.contextIds.includes(definition.id) || definition.contextIds.some((id) => !expected.includes(id))) {
        throw new Error(`Invalid context IDs for ${definition.view}:${definition.id}.`);
      }
      if (definition.marker === null) {
        if (definition.view !== 'front' || !['crista_philtri_left', 'crista_philtri_right'].includes(definition.id)) {
          throw new Error(`Unexpected uncalibrated guide marker for ${definition.view}:${definition.id}.`);
        }
        continue;
      }
      if (!Number.isFinite(definition.marker.x) || !Number.isFinite(definition.marker.y)
        || definition.marker.x < 0 || definition.marker.x > 1
        || definition.marker.y < 0 || definition.marker.y > 1) {
        throw new Error(`Invalid guide marker for ${definition.view}:${definition.id}.`);
      }
    }
  }
}

assertGuideCatalogue();
