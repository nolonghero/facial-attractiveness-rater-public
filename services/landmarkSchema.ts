import type { LandmarkPoint, LandmarkSet, ProfileDirection, ViewKind } from '../types';

export const LANDMARK_SCHEMA_VERSION = 'semantic-face-v2.2.0';
export const LEGACY_LANDMARK_SCHEMA_VERSION = 'semantic-face-v2.1.0';

export interface LandmarkDefinition {
  id: string;
  label: string;
  x: number;
  y: number;
  fragile?: boolean;
  meshIndex?: number;
  meshIndexByDirection?: Partial<Record<ProfileDirection, number>>;
}

export const FRONT_LANDMARKS: LandmarkDefinition[] = [
  { id: 'trichion', label: 'Hairline center', x: .50, y: .07, fragile: true },
  { id: 'temple_left', label: 'Photo-left temple', x: .24, y: .20, fragile: true, meshIndex: 127 },
  { id: 'temple_right', label: 'Photo-right temple', x: .76, y: .20, fragile: true, meshIndex: 356 },
  { id: 'glabella', label: 'Between brows', x: .50, y: .23, meshIndex: 9 },
  { id: 'nasion', label: 'Nose bridge dip', x: .50, y: .30, meshIndex: 168 },
  { id: 'brow_outer_left', label: 'Photo-left outer brow', x: .29, y: .30, meshIndex: 70 },
  { id: 'brow_inner_left', label: 'Photo-left inner brow', x: .44, y: .29, meshIndex: 107 },
  { id: 'brow_inner_right', label: 'Photo-right inner brow', x: .56, y: .29, meshIndex: 336 },
  { id: 'brow_outer_right', label: 'Photo-right outer brow', x: .71, y: .30, meshIndex: 300 },
  { id: 'exocanthion_left', label: 'Photo-left outer eye corner', x: .29, y: .38, meshIndex: 33 },
  { id: 'endocanthion_left', label: 'Photo-left inner eye corner', x: .43, y: .38, meshIndex: 133 },
  { id: 'iris_left', label: 'Photo-left pupil center', x: .36, y: .38, meshIndex: 468 },
  { id: 'eye_top_left', label: 'Photo-left upper eyelid', x: .36, y: .36, meshIndex: 159 },
  { id: 'eye_bottom_left', label: 'Photo-left lower eyelid', x: .36, y: .40, meshIndex: 145 },
  { id: 'endocanthion_right', label: 'Photo-right inner eye corner', x: .57, y: .38, meshIndex: 362 },
  { id: 'exocanthion_right', label: 'Photo-right outer eye corner', x: .71, y: .38, meshIndex: 263 },
  { id: 'iris_right', label: 'Photo-right pupil center', x: .64, y: .38, meshIndex: 473 },
  { id: 'eye_top_right', label: 'Photo-right upper eyelid', x: .64, y: .36, meshIndex: 386 },
  { id: 'eye_bottom_right', label: 'Photo-right lower eyelid', x: .64, y: .40, meshIndex: 374 },
  { id: 'zygion_left', label: 'Photo-left cheekbone edge', x: .18, y: .49, fragile: true, meshIndex: 234 },
  { id: 'zygion_right', label: 'Photo-right cheekbone edge', x: .82, y: .49, fragile: true, meshIndex: 454 },
  { id: 'nose_bridge_left', label: 'Photo-left nose bridge edge', x: .46, y: .35, fragile: true, meshIndex: 193 },
  { id: 'nose_bridge_right', label: 'Photo-right nose bridge edge', x: .54, y: .35, fragile: true, meshIndex: 417 },
  { id: 'alare_left', label: 'Photo-left nostril edge', x: .42, y: .55, meshIndex: 98 },
  { id: 'alare_right', label: 'Photo-right nostril edge', x: .58, y: .55, meshIndex: 327 },
  { id: 'pronasale', label: 'Nose tip', x: .50, y: .52, meshIndex: 1 },
  { id: 'subnasale', label: 'Base of nose', x: .50, y: .58, meshIndex: 2 },
  { id: 'cheilion_left', label: 'Photo-left mouth corner', x: .38, y: .69, meshIndex: 61 },
  { id: 'cheilion_right', label: 'Photo-right mouth corner', x: .62, y: .69, meshIndex: 291 },
  { id: 'crista_philtri_left', label: 'Photo-left Cupid peak', x: .44, y: .66, fragile: true },
  { id: 'labiale_superius', label: 'Upper lip trough', x: .50, y: .66, meshIndex: 0 },
  { id: 'crista_philtri_right', label: 'Photo-right Cupid peak', x: .56, y: .66, fragile: true },
  { id: 'stomion', label: 'Lip contact point', x: .50, y: .69, meshIndex: 13 },
  { id: 'labiale_inferius', label: 'Lower lip edge', x: .50, y: .72, meshIndex: 17 },
  { id: 'pogonion', label: 'Chin front', x: .50, y: .83, meshIndex: 199 },
  { id: 'menton', label: 'Chin bottom', x: .50, y: .91, meshIndex: 152 },
  { id: 'gonion_left', label: 'Photo-left jaw corner', x: .25, y: .80, fragile: true, meshIndex: 172 },
  { id: 'gonion_right', label: 'Photo-right jaw corner', x: .75, y: .80, fragile: true, meshIndex: 397 },
  { id: 'neck_left', label: 'Photo-left neck edge', x: .35, y: .97, fragile: true },
  { id: 'neck_right', label: 'Photo-right neck edge', x: .65, y: .97, fragile: true },
  { id: 'ear_outer_left', label: 'Photo-left outer ear edge', x: .08, y: .50, fragile: true },
  { id: 'ear_root_left', label: 'Photo-left ear base', x: .16, y: .50, fragile: true },
  { id: 'ear_outer_right', label: 'Photo-right outer ear edge', x: .92, y: .50, fragile: true },
  { id: 'ear_root_right', label: 'Photo-right ear base', x: .84, y: .50, fragile: true },
];

export const SIDE_LANDMARKS: LandmarkDefinition[] = [
  { id: 'trichion', label: 'Hairline', x: .45, y: .07, fragile: true },
  { id: 'forehead_upper', label: 'Upper forehead', x: .52, y: .14, fragile: true, meshIndex: 10 },
  { id: 'glabella', label: 'Between brows', x: .59, y: .27, meshIndex: 9 },
  { id: 'nasion', label: 'Nose bridge dip', x: .57, y: .33, meshIndex: 168 },
  { id: 'orbitale', label: 'Undereye edge', x: .54, y: .43, fragile: true },
  { id: 'iris', label: 'Pupil center', x: .59, y: .40 },
  { id: 'porion', label: 'Top of ear opening', x: .31, y: .40, fragile: true },
  { id: 'tragion', label: 'Front ear notch', x: .29, y: .44, fragile: true },
  { id: 'pronasale', label: 'Nose tip', x: .77, y: .49, meshIndex: 1 },
  { id: 'columella', label: 'Underside of nose', x: .67, y: .56, fragile: true },
  { id: 'subnasale', label: 'Base of nose', x: .62, y: .58, meshIndex: 2 },
  { id: 'labiale_superius', label: 'Upper lip', x: .67, y: .64, meshIndex: 0 },
  { id: 'stomion', label: 'Lip contact', x: .64, y: .67, meshIndex: 13 },
  { id: 'labiale_inferius', label: 'Lower lip', x: .66, y: .70, meshIndex: 17 },
  { id: 'mentolabial', label: 'Crease below lower lip', x: .61, y: .75, fragile: true },
  { id: 'pogonion', label: 'Chin front', x: .65, y: .81, fragile: true, meshIndex: 199 },
  { id: 'menton', label: 'Chin bottom', x: .58, y: .89, fragile: true, meshIndex: 152 },
  { id: 'gonion', label: 'Jaw corner', x: .35, y: .78, fragile: true, meshIndexByDirection: { right: 172, left: 397 } },
  { id: 'submental', label: 'Under-chin turn', x: .49, y: .87, fragile: true },
  { id: 'cervical', label: 'Jaw–neck dip', x: .32, y: .93, fragile: true },
];

export function definitionsFor(view: ViewKind): LandmarkDefinition[] {
  return view === 'front' ? FRONT_LANDMARKS : SIDE_LANDMARKS;
}

export function createTemplateLandmarkSet(view: ViewKind, imageWidth: number, imageHeight: number): LandmarkSet {
  return {
    schemaVersion: LANDMARK_SCHEMA_VERSION,
    imageWidth,
    imageHeight,
    normalizationTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    points: definitionsFor(view).map((definition): LandmarkPoint => ({
      id: definition.id,
      view,
      x: definition.x,
      y: definition.y,
      confidence: definition.fragile ? .2 : .35,
      source: 'template',
      visible: true,
      locked: false,
      reviewState: 'pending',
    })),
    verified: false,
  };
}

export interface LandmarkSetMigration {
  set: LandmarkSet;
  pendingIds: string[];
  migrated: boolean;
}

/**
 * Creates a current-schema editing copy without mutating an older mapping or
 * history record. Compatible coordinates and provenance are preserved by ID.
 * New front peaks get a nearby, explicitly low-confidence seed from the
 * mapped trough/corners; it is only an editing aid and never a canonical
 * reference or detector claim.
 */
export function migrateLandmarkSetToCurrentSchema(source: LandmarkSet): LandmarkSetMigration {
  if (source.schemaVersion !== LANDMARK_SCHEMA_VERSION && source.schemaVersion !== LEGACY_LANDMARK_SCHEMA_VERSION) {
    throw new Error(`Unsupported landmark schema: ${source.schemaVersion}.`);
  }
  const view = source.points[0]?.view;
  if (view !== 'front' && view !== 'side') throw new Error('Landmark set has no supported view.');
  if (source.points.some(point => point.view !== view)) throw new Error('Landmark set mixes front and side points.');
  const byId = new Map<string, LandmarkPoint>();
  for (const point of source.points) {
    if (byId.has(point.id)) throw new Error(`Landmark set has duplicate ${point.id}.`);
    byId.set(point.id, point);
  }

  const template = createTemplateLandmarkSet(view, source.imageWidth, source.imageHeight);
  const pendingIds: string[] = [];
  const migratedFromLegacy = source.schemaVersion !== LANDMARK_SCHEMA_VERSION;
  const trough = byId.get('labiale_superius');
  const leftCorner = byId.get('cheilion_left');
  const rightCorner = byId.get('cheilion_right');
  const lipSeed = (id: string, fallback: LandmarkPoint): LandmarkPoint => {
    const corner = id.endsWith('_left') ? leftCorner : rightCorner;
    if (!trough || !corner || ![trough.x, trough.y, corner.x, corner.y].every(Number.isFinite)) return fallback;
    return {
      ...fallback,
      x: (trough.x + corner.x) / 2,
      y: trough.y,
    };
  };

  const points = template.points.map((fallback) => {
    const existing = byId.get(fallback.id);
    const guidanceChanged = migratedFromLegacy && view === 'side'
      && (fallback.id === 'labiale_superius' || fallback.id === 'labiale_inferius');
    if (existing && !guidanceChanged) return {
      ...existing,
      ...(migratedFromLegacy && source.verified && existing.reviewState === undefined
        ? { reviewState: existing.visible ? 'confirmed' as const : 'unavailable' as const }
        : {}),
    };
    pendingIds.push(fallback.id);
    const base = existing ? { ...existing } : view === 'front' && fallback.id.startsWith('crista_philtri_')
      ? lipSeed(fallback.id, fallback) : fallback;
    return {
      ...base,
      source: existing?.source ?? 'template',
      confidence: existing?.confidence ?? .2,
      reviewState: 'pending' as const,
      pendingConfirmation: true,
      locked: false,
    };
  });

  return {
    set: {
      ...source,
      schemaVersion: LANDMARK_SCHEMA_VERSION,
      points,
      verified: pendingIds.length === 0 ? source.verified : false,
    },
    pendingIds,
    migrated: migratedFromLegacy || pendingIds.length > 0 || source.points.length !== points.length,
  };
}

export function isCurrentLandmarkSet(source: LandmarkSet, view: ViewKind): boolean {
  const expected = definitionsFor(view).map(definition => definition.id);
  return source.schemaVersion === LANDMARK_SCHEMA_VERSION
    && source.points.length === expected.length
    && new Set(source.points.map(point => point.id)).size === expected.length
    && source.points.every(point => point.view === view)
    && expected.every(id => source.points.some(point => point.id === id));
}

export function detectProfileDirection(mesh: Array<{ x: number; y: number }>): ProfileDirection | undefined {
  const nose = mesh[1];
  const references = [mesh[168], mesh[199], mesh[152]].filter((point) => point && Number.isFinite(point.x));
  if (!nose || !Number.isFinite(nose.x) || !references.length) return undefined;
  const centerX = references.reduce((sum, point) => sum + point.x, 0) / references.length;
  return nose.x < centerX ? 'left' : 'right';
}

function semanticTemplateX(definition: LandmarkDefinition, direction: ProfileDirection | undefined): number {
  return direction === 'left' ? 1 - definition.x : definition.x;
}

function meshIndexFor(
  definition: LandmarkDefinition,
  mesh: Array<{ x: number; y: number; z?: number }>,
  direction: ProfileDirection | undefined,
): number | undefined {
  if (definition.id === 'iris' && direction) {
    const candidates = [468, 473].filter((index) => {
      const point = mesh[index];
      return point && Number.isFinite(point.x) && Number.isFinite(point.y);
    });
    if (!candidates.length) return undefined;
    const eyeSpan = (index: number) => {
      const [outer, inner] = index === 468 ? [mesh[33], mesh[133]] : [mesh[263], mesh[362]];
      if (!outer || !inner) return 0;
      const span = Math.hypot(outer.x - inner.x, outer.y - inner.y);
      return Number.isFinite(span) ? span : 0;
    };
    return candidates.reduce((selected, index) => {
      // MediaPipe z is camera-relative; smaller values are closer to the camera.
      // Choosing the most anterior x selected the occluded far eye on profiles.
      const a = mesh[index].z, b = mesh[selected].z;
      if (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a! - b!) > 1e-5) return a! < b! ? index : selected;
      return eyeSpan(index) > eyeSpan(selected) ? index : selected;
    });
  }
  return direction ? definition.meshIndexByDirection?.[direction] ?? definition.meshIndex : definition.meshIndex;
}

function semanticMeshPoint(definition: LandmarkDefinition, mesh: Array<{ x: number; y: number; z?: number }>, index: number | undefined) {
  if (definition.id === 'stomion') {
    // 0/17 are outer vermilion borders; 13/14 are the inner lip edges.
    // With relaxed, closed lips their midpoint seeds the contact point. An
    // open mouth still needs correction; this seed is never auto-confirmed.
    const a = mesh[13], b = mesh[14];
    if (![a, b].every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))) return undefined;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      z: Number.isFinite(a.z) && Number.isFinite(b.z) ? (a.z! + b.z!) / 2 : undefined };
  }
  return index === undefined ? undefined : mesh[index];
}

export function mergeMeshIntoSemantic(
  template: LandmarkSet,
  mesh: Array<{ x: number; y: number; z?: number }>,
  detectionConfidence: number,
  topology?: Array<[number, number]>,
  profileDirection?: ProfileDirection,
): LandmarkSet {
  const view = template.points[0]?.view ?? 'front';
  const direction = view === 'side' ? profileDirection ?? detectProfileDirection(mesh) : undefined;
  const schemaDefinitions = definitionsFor(view);
  const definitions = new Map(schemaDefinitions.map((item) => [item.id, item]));
  const usedMeshIndices = new Set<number>();
  const controlPoints = schemaDefinitions.flatMap((definition) => {
    const meshIndex = meshIndexFor(definition, mesh, direction);
    if (meshIndex === undefined || usedMeshIndices.has(meshIndex)) return [];
    const automatic = semanticMeshPoint(definition, mesh, meshIndex);
    if (!automatic || !Number.isFinite(automatic.x) || !Number.isFinite(automatic.y)) return [];
    usedMeshIndices.add(meshIndex);
    return [{ definition, automatic }];
  });
  const fitAxis = (source: number[], target: number[]) => {
    if (source.length < 2) return { scale: 1, offset: 0 };
    const sourceMean = source.reduce((sum, value) => sum + value, 0) / source.length;
    const targetMean = target.reduce((sum, value) => sum + value, 0) / target.length;
    const covariance = source.reduce((sum, value, index) => sum + (value - sourceMean) * (target[index] - targetMean), 0);
    const variance = source.reduce((sum, value) => sum + (value - sourceMean) ** 2, 0);
    // The semantic template and MediaPipe controls are both normalized to the
    // original image. Constrain a least-squares face-frame fit so a partial or
    // degenerate mesh cannot fling unsupported hairline/ear/neck anchors into
    // unrelated anatomy. The range comfortably covers ordinary framing while
    // preserving the canonical template when controls are unavailable.
    const unconstrainedScale = variance ? covariance / variance : 1;
    const scale = Math.max(.35, Math.min(1.6, unconstrainedScale));
    return { scale, offset: targetMean - scale * sourceMean };
  };
  const xFit = fitAxis(controlPoints.map(({ definition }) => semanticTemplateX(definition, direction)), controlPoints.map(({ automatic }) => automatic.x));
  const yFit = fitAxis(controlPoints.map(({ definition }) => definition.y), controlPoints.map(({ automatic }) => automatic.y));
  return {
    ...template,
    rawMesh: mesh,
    topology,
    profileDirection: direction,
    points: template.points.map((point) => {
      const definition = definitions.get(point.id);
      const index = definition ? meshIndexFor(definition, mesh, direction) : undefined;
      const automatic = definition ? semanticMeshPoint(definition, mesh, index) : undefined;
      if (!automatic || !Number.isFinite(automatic.x) || !Number.isFinite(automatic.y)) {
        if (!definition) return point;
        // Keep the template provenance/confidence for unsupported anatomical
        // anchors, but place it in the same bounded face frame as reliable
        // mesh controls. This gives trichion, ears, jaw and profile anchors a
        // useful starting location without inventing detector confidence.
        if (controlPoints.length < 4) {
          return {
            ...point,
            x: semanticTemplateX(definition, direction),
          };
        }
        return {
          ...point,
          x: Math.max(0, Math.min(1, xFit.scale * semanticTemplateX(definition, direction) + xFit.offset)),
          y: Math.max(0, Math.min(1, yFit.scale * definition.y + yFit.offset)),
        };
      }
      return {
        ...point,
        x: automatic.x,
        y: automatic.y,
        z: automatic.z,
        confidence: Math.min(.98, detectionConfidence * (definitions.get(point.id)?.fragile ? .65 : .92)),
        source: 'automatic' as const,
        reviewState: 'pending' as const,
      };
    }),
  };
}

const VI_LANDMARK_LABELS: Record<ViewKind, Record<string, string>> = {
  front: {
    trichion: 'Đường chân tóc giữa',
    temple_left: 'Thái dương trái ảnh',
    temple_right: 'Thái dương phải ảnh',
    glabella: 'Giữa hai chân mày',
    nasion: 'Chỗ lõm sống mũi',
    brow_outer_left: 'Đuôi chân mày trái ảnh',
    brow_inner_left: 'Đầu chân mày trái ảnh',
    brow_inner_right: 'Đầu chân mày phải ảnh',
    brow_outer_right: 'Đuôi chân mày phải ảnh',
    exocanthion_left: 'Khóe mắt ngoài trái ảnh',
    endocanthion_left: 'Khóe mắt trong trái ảnh',
    iris_left: 'Tâm đồng tử trái ảnh',
    eye_top_left: 'Mi mắt trên trái ảnh',
    eye_bottom_left: 'Mi mắt dưới trái ảnh',
    endocanthion_right: 'Khóe mắt trong phải ảnh',
    exocanthion_right: 'Khóe mắt ngoài phải ảnh',
    iris_right: 'Tâm đồng tử phải ảnh',
    eye_top_right: 'Mi mắt trên phải ảnh',
    eye_bottom_right: 'Mi mắt dưới phải ảnh',
    zygion_left: 'Điểm rộng nhất gò má trái ảnh',
    zygion_right: 'Điểm rộng nhất gò má phải ảnh',
    nose_bridge_left: 'Bờ sống mũi trái ảnh',
    nose_bridge_right: 'Bờ sống mũi phải ảnh',
    alare_left: 'Bờ cánh mũi trái ảnh',
    alare_right: 'Bờ cánh mũi phải ảnh',
    pronasale: 'Đầu mũi',
    subnasale: 'Chân mũi',
    cheilion_left: 'Khóe miệng trái ảnh',
    cheilion_right: 'Khóe miệng phải ảnh',
    crista_philtri_left: 'Đỉnh cung môi trái ảnh',
    labiale_superius: 'Đáy giữa môi trên',
    crista_philtri_right: 'Đỉnh cung môi phải ảnh',
    stomion: 'Điểm tiếp xúc môi',
    labiale_inferius: 'Bờ môi dưới',
    pogonion: 'Điểm nhô cằm',
    menton: 'Điểm thấp nhất cằm',
    gonion_left: 'Góc hàm trái ảnh',
    gonion_right: 'Góc hàm phải ảnh',
    neck_left: 'Bờ cổ trái ảnh',
    neck_right: 'Bờ cổ phải ảnh',
    ear_outer_left: 'Bờ tai ngoài trái ảnh',
    ear_root_left: 'Chân tai trái ảnh',
    ear_outer_right: 'Bờ tai ngoài phải ảnh',
    ear_root_right: 'Chân tai phải ảnh',
  },
  side: {
    trichion: 'Đường chân tóc',
    forehead_upper: 'Trán trên',
    glabella: 'Giữa hai chân mày',
    nasion: 'Chỗ lõm sống mũi',
    orbitale: 'Bờ dưới mắt',
    iris: 'Tâm đồng tử',
    porion: 'Bờ trên lỗ tai',
    tragion: 'Hõm trước tai',
    pronasale: 'Đầu mũi',
    columella: 'Mặt dưới mũi',
    subnasale: 'Chân mũi',
    labiale_superius: 'Môi trên',
    stomion: 'Điểm tiếp xúc môi',
    labiale_inferius: 'Môi dưới',
    mentolabial: 'Nếp dưới môi',
    pogonion: 'Mặt trước cằm',
    menton: 'Điểm thấp nhất cằm',
    gonion: 'Góc hàm',
    submental: 'Điểm dưới cằm',
    cervical: 'Điểm cổ',
  },
};

export function landmarkLabel(view: ViewKind, id: string, language: 'en' | 'vi' = 'en'): string {
  if (language === 'vi') return VI_LANDMARK_LABELS[view][id] ?? definitionsFor(view).find((item) => item.id === id)?.label ?? id;
  return definitionsFor(view).find((item) => item.id === id)?.label ?? id;
}

const PLACEMENT_GUIDANCE: Record<string, string> = {
  trichion: 'Place at the center of the visible skin-to-hairline boundary; do not follow loose fringe or a shadow.',
  temple_left: 'Place on the photo-left temporal contour at the widest stable upper-face boundary.',
  temple_right: 'Place on the photo-right temporal contour at the widest stable upper-face boundary.',
  glabella: 'Place on the midline prominence between the eyebrows, just above the nasal root.',
  nasion: 'Place at the deepest midline depression where the forehead transitions into the nasal bridge.',
  brow_outer_left: 'Place at the center of the photo-left brow hair at its outer endpoint.',
  brow_inner_left: 'Place at the center of the photo-left brow hair at its inner endpoint.',
  brow_inner_right: 'Place at the center of the photo-right brow hair at its inner endpoint.',
  brow_outer_right: 'Place at the center of the photo-right brow hair at its outer endpoint.',
  exocanthion_left: 'Place exactly where the upper and lower eyelids meet at the photo-left outer eye corner.',
  endocanthion_left: 'Place exactly where the upper and lower eyelids meet at the photo-left inner eye corner.',
  iris_left: 'Place at the visible center of the photo-left pupil/iris, not on the light reflection.',
  eye_top_left: 'Place on the photo-left upper eyelid margin directly above the pupil center.',
  eye_bottom_left: 'Place on the photo-left lower eyelid margin directly below the pupil center.',
  endocanthion_right: 'Place exactly where the upper and lower eyelids meet at the photo-right inner eye corner.',
  exocanthion_right: 'Place exactly where the upper and lower eyelids meet at the photo-right outer eye corner.',
  iris_right: 'Place at the visible center of the photo-right pupil/iris, not on the light reflection.',
  eye_top_right: 'Place on the photo-right upper eyelid margin directly above the pupil center.',
  eye_bottom_right: 'Place on the photo-right lower eyelid margin directly below the pupil center.',
  zygion_left: 'Place on the widest visible photo-left cheekbone contour, not on a highlight or hair edge.',
  zygion_right: 'Place on the widest visible photo-right cheekbone contour, not on a highlight or hair edge.',
  nose_bridge_left: 'Place on the visible photo-left edge of the upper nasal bridge at the same height as its opposite point.',
  nose_bridge_right: 'Place on the visible photo-right edge of the upper nasal bridge at the same height as its opposite point.',
  alare_left: 'Place on the furthest lateral edge of the photo-left nostril wing.',
  alare_right: 'Place on the furthest lateral edge of the photo-right nostril wing.',
  pronasale: 'Place on the most projecting visible point of the nasal tip.',
  subnasale: 'Place on the midline where the base of the columella meets the upper lip.',
  cheilion_left: 'Place exactly at the photo-left mouth corner where the upper and lower vermilion borders meet.',
  cheilion_right: 'Place exactly at the photo-right mouth corner where the upper and lower vermilion borders meet.',
  crista_philtri_left: 'Place at the photo-left peak of the Cupid’s bow where the upper vermilion border reaches its local high point.',
  labiale_superius: 'Place at the central trough of the Cupid’s bow between its two peaks.',
  crista_philtri_right: 'Place at the photo-right peak of the Cupid’s bow where the upper vermilion border reaches its local high point.',
  stomion: 'Place at the center of the line where relaxed upper and lower lips touch.',
  labiale_inferius: 'Place at the lowest midline point of the lower-lip vermilion border.',
  pogonion: 'Place on the most forward point of the soft-tissue chin contour.',
  menton: 'Place on the lowest midline point of the visible chin contour.',
  gonion_left: 'Place at the photo-left back corner of the jaw, where the lower edge turns up toward the ear.',
  gonion_right: 'Place at the photo-right back corner of the jaw, where the lower edge turns up toward the ear.',
  neck_left: 'Place on the photo-left visible neck edge at the same vertical level as the photo-right neck point.',
  neck_right: 'Place on the photo-right visible neck edge at the same vertical level as the photo-left neck point.',
  ear_outer_left: 'Place on the furthest lateral point of the photo-left outer ear helix.',
  ear_root_left: 'Place where the photo-left ear attaches closest to the side of the head.',
  ear_outer_right: 'Place on the furthest lateral point of the photo-right outer ear helix.',
  ear_root_right: 'Place where the photo-right ear attaches closest to the side of the head.',
  forehead_upper: 'Place on the upper midline forehead contour below the hairline, avoiding loose hair.',
  orbitale: 'Place at the lowest point of the visible lower orbital rim; mark unavailable if it cannot be located reliably.',
  iris: 'Place at the visible center of the pupil/iris in profile, not on the reflection.',
  porion: 'Place at the upper margin of the external ear canal; mark unavailable if the canal is obscured.',
  tragion: 'Place at the notch immediately above the tragus where the ear meets the face.',
  columella: 'Place on the lowest forward point of the soft-tissue columella in profile.',
  mentolabial: 'Place at the deepest point of the fold between the lower lip and chin.',
  gonion: 'Place at the back corner of the jaw, where the lower edge turns up toward the ear.',
  submental: 'Place where the underside of the chin begins turning toward the neck.',
  cervical: 'Place at the deepest visible junction between the underside of the jaw and the front of the neck.',
};

const VI_PLACEMENT_GUIDANCE: Record<string, string> = {
  trichion: 'Đặt tại tâm ranh giới da–đường chân tóc nhìn thấy; không bám theo tóc con hoặc bóng.',
  temple_left: 'Đặt trên đường viền thái dương trái ảnh, tại điểm ổn định rộng nhất của phần mặt trên.',
  temple_right: 'Đặt trên đường viền thái dương phải ảnh, tại điểm ổn định rộng nhất của phần mặt trên.',
  glabella: 'Đặt vào vùng nhô giữa hai chân mày, ngay phía trên gốc mũi.',
  nasion: 'Đặt tại chỗ lõm sâu nhất trên đường giữa, nơi trán chuyển sang sống mũi.',
  brow_outer_left: 'Đặt vào tâm sợi lông ở đầu ngoài chân mày trái ảnh.',
  brow_inner_left: 'Đặt vào tâm sợi lông ở đầu trong chân mày trái ảnh.',
  brow_inner_right: 'Đặt vào tâm sợi lông ở đầu trong chân mày phải ảnh.',
  brow_outer_right: 'Đặt vào tâm sợi lông ở đầu ngoài chân mày phải ảnh.',
  exocanthion_left: 'Đặt đúng nơi mi trên và mi dưới gặp nhau ở khóe mắt ngoài trái ảnh.',
  endocanthion_left: 'Đặt đúng nơi mi trên và mi dưới gặp nhau ở khóe mắt trong trái ảnh.',
  iris_left: 'Đặt vào tâm phần đồng tử/mống mắt trái ảnh nhìn thấy, không đặt lên điểm phản sáng.',
  eye_top_left: 'Đặt trên bờ mi trên trái ảnh, thẳng phía trên tâm đồng tử.',
  eye_bottom_left: 'Đặt trên bờ mi dưới trái ảnh, thẳng phía dưới tâm đồng tử.',
  endocanthion_right: 'Đặt đúng nơi mi trên và mi dưới gặp nhau ở khóe mắt trong phải ảnh.',
  exocanthion_right: 'Đặt đúng nơi mi trên và mi dưới gặp nhau ở khóe mắt ngoài phải ảnh.',
  iris_right: 'Đặt vào tâm phần đồng tử/mống mắt phải ảnh nhìn thấy, không đặt lên điểm phản sáng.',
  eye_top_right: 'Đặt trên bờ mi trên phải ảnh, thẳng phía trên tâm đồng tử.',
  eye_bottom_right: 'Đặt trên bờ mi dưới phải ảnh, thẳng phía dưới tâm đồng tử.',
  zygion_left: 'Đặt tại điểm ngoài cùng của đường viền gò má trái ảnh nhìn thấy; không đặt lên vùng sáng hoặc mép tóc.',
  zygion_right: 'Đặt tại điểm ngoài cùng của đường viền gò má phải ảnh nhìn thấy; không đặt lên vùng sáng hoặc mép tóc.',
  nose_bridge_left: 'Đặt trên bờ trái ảnh của phần sống mũi trên, cùng độ cao với điểm đối diện.',
  nose_bridge_right: 'Đặt trên bờ phải ảnh của phần sống mũi trên, cùng độ cao với điểm đối diện.',
  alare_left: 'Đặt tại bờ ngoài cùng của cánh mũi trái ảnh.',
  alare_right: 'Đặt tại bờ ngoài cùng của cánh mũi phải ảnh.',
  pronasale: 'Đặt tại điểm nhô ra phía trước nhiều nhất của đầu mũi nhìn thấy.',
  subnasale: 'Đặt trên đường giữa, nơi chân trụ mũi gặp môi trên.',
  cheilion_left: 'Đặt đúng tại khóe miệng trái ảnh, nơi bờ môi trên và dưới gặp nhau.',
  cheilion_right: 'Đặt đúng tại khóe miệng phải ảnh, nơi bờ môi trên và dưới gặp nhau.',
  crista_philtri_left: 'Đặt tại đỉnh cung môi bên trái ảnh, nơi bờ môi trên đạt điểm cao cục bộ.',
  labiale_superius: 'Đặt tại đáy giữa của cung môi trên, nằm giữa hai đỉnh cung.',
  crista_philtri_right: 'Đặt tại đỉnh cung môi bên phải ảnh, nơi bờ môi trên đạt điểm cao cục bộ.',
  stomion: 'Đặt tại tâm đường tiếp xúc giữa môi trên và môi dưới khi thả lỏng.',
  labiale_inferius: 'Đặt tại điểm giữa thấp nhất của bờ viền môi dưới.',
  pogonion: 'Đặt tại điểm nhô ra trước nhất của đường viền mô mềm ở cằm.',
  menton: 'Đặt tại điểm thấp nhất trên đường viền cằm nhìn thấy ở đường giữa.',
  gonion_left: 'Đặt tại góc sau bên trái ảnh của hàm, nơi đường viền dưới hướng lên về phía tai.',
  gonion_right: 'Đặt tại góc sau bên phải ảnh của hàm, nơi đường viền dưới hướng lên về phía tai.',
  neck_left: 'Đặt trên bờ cổ trái ảnh nhìn thấy, cùng độ cao với điểm cổ bên phải ảnh.',
  neck_right: 'Đặt trên bờ cổ phải ảnh nhìn thấy, cùng độ cao với điểm cổ bên trái ảnh.',
  ear_outer_left: 'Đặt tại điểm ngoài cùng của vành tai trái ảnh.',
  ear_root_left: 'Đặt tại nơi tai trái ảnh gắn gần đầu nhất.',
  ear_outer_right: 'Đặt tại điểm ngoài cùng của vành tai phải ảnh.',
  ear_root_right: 'Đặt tại nơi tai phải ảnh gắn gần đầu nhất.',
  forehead_upper: 'Đặt trên đường viền giữa của phần trán trên, ngay dưới chân tóc; tránh tóc xõa.',
  orbitale: 'Đặt tại điểm thấp nhất của bờ dưới ổ mắt nhìn thấy; nếu không xác định chắc chắn, hãy đánh dấu mốc không khả dụng.',
  iris: 'Đặt vào tâm đồng tử/mống mắt nhìn thấy ở góc nghiêng, không đặt lên điểm phản sáng.',
  porion: 'Đặt tại bờ trên của ống tai ngoài; nếu ống tai bị che, đánh dấu mốc không khả dụng.',
  tragion: 'Đặt vào hõm ngay phía trên nắp tai, nơi tai tiếp giáp với mặt.',
  columella: 'Đặt tại điểm mô mềm của trụ mũi nhô xuống và ra trước nhất khi nhìn nghiêng.',
  mentolabial: 'Đặt tại điểm sâu nhất của nếp giữa môi dưới và cằm.',
  gonion: 'Đặt tại góc sau của hàm, nơi đường viền dưới hướng lên về phía tai.',
  submental: 'Đặt tại nơi mặt dưới cằm bắt đầu chuyển hướng về cổ.',
  cervical: 'Đặt tại chỗ lõm sâu nhất nhìn thấy giữa mặt dưới hàm và phía trước cổ.',
};

export function landmarkPlacementInstruction(view: ViewKind, id: string, language: 'en' | 'vi'): string {
  const label = landmarkLabel(view, id, language);
  if (view === 'side' && id === 'labiale_superius') {
    return language === 'vi'
      ? 'Đặt tại điểm nhô ra trước nhất của đường viền môi trên nhìn nghiêng.'
      : 'Place at the most anterior point of the upper-lip contour in profile.';
  }
  if (view === 'side' && id === 'labiale_inferius') {
    return language === 'vi'
      ? 'Đặt tại điểm nhô ra trước nhất của đường viền môi dưới nhìn nghiêng.'
      : 'Place at the most anterior point of the lower-lip contour in profile.';
  }
  if (language === 'vi') {
    return VI_PLACEMENT_GUIDANCE[id] ?? `Đặt giao điểm tâm của chữ thập chính xác lên mốc “${label}”; tránh tóc, bóng, vùng phản sáng và mép quần áo.`;
  }
  return PLACEMENT_GUIDANCE[id] ?? `Place the crosshair intersection precisely on the anatomical point labeled “${label}”.`;
}
