import { describe, expect, it } from 'vitest';
import { definitionsFor, landmarkLabel, landmarkPlacementInstruction } from './landmarkSchema';

const STABLE_IDS = {
  front: [
    'trichion', 'temple_left', 'temple_right', 'glabella', 'nasion',
    'brow_outer_left', 'brow_inner_left', 'brow_inner_right', 'brow_outer_right',
    'exocanthion_left', 'endocanthion_left', 'iris_left', 'eye_top_left', 'eye_bottom_left',
    'endocanthion_right', 'exocanthion_right', 'iris_right', 'eye_top_right', 'eye_bottom_right',
    'zygion_left', 'zygion_right', 'nose_bridge_left', 'nose_bridge_right',
    'alare_left', 'alare_right', 'pronasale', 'subnasale', 'cheilion_left', 'cheilion_right',
    'crista_philtri_left', 'labiale_superius', 'crista_philtri_right', 'stomion', 'labiale_inferius', 'pogonion', 'menton',
    'gonion_left', 'gonion_right', 'neck_left', 'neck_right', 'ear_outer_left', 'ear_root_left',
    'ear_outer_right', 'ear_root_right',
  ],
  side: [
    'trichion', 'forehead_upper', 'glabella', 'nasion', 'orbitale', 'iris', 'porion', 'tragion',
    'pronasale', 'columella', 'subnasale', 'labiale_superius', 'stomion', 'labiale_inferius',
    'mentolabial', 'pogonion', 'menton', 'gonion', 'submental', 'cervical',
  ],
} as const;

// Frozen template coordinates from before the copy cleanup. Do not derive these
// expectations from definitionsFor: copy edits must not silently move anchors.
const STABLE_COORDINATES = {
  front: [
    [.50, .07], [.24, .20], [.76, .20], [.50, .23], [.50, .30],
    [.29, .30], [.44, .29], [.56, .29], [.71, .30],
    [.29, .38], [.43, .38], [.36, .38], [.36, .36], [.36, .40],
    [.57, .38], [.71, .38], [.64, .38], [.64, .36], [.64, .40],
    [.18, .49], [.82, .49], [.46, .35], [.54, .35],
    [.42, .55], [.58, .55], [.50, .52], [.50, .58], [.38, .69], [.62, .69],
    [.44, .66], [.50, .66], [.56, .66], [.50, .69], [.50, .72], [.50, .83], [.50, .91],
    [.25, .80], [.75, .80], [.35, .97], [.65, .97], [.08, .50], [.16, .50],
    [.92, .50], [.84, .50],
  ],
  side: [
    [.45, .07], [.52, .14], [.59, .27], [.57, .33], [.54, .43], [.59, .40],
    [.31, .40], [.29, .44], [.77, .49], [.67, .56], [.62, .58], [.67, .64],
    [.64, .67], [.66, .70], [.61, .75], [.65, .81], [.58, .89], [.35, .78],
    [.49, .87], [.32, .93],
  ],
} as const;

const TECHNICAL_DEFAULT_LABELS = /\b(?:glabella|nasion|orbitale|porion|tragion|columella|mentolabial|pogonion|menton|gonion)\b/i;

const PLAIN_ENGLISH_LABELS = [
  ['front', 'glabella', 'Between brows'],
  ['front', 'nasion', 'Nose bridge dip'],
  ['front', 'alare_left', 'Photo-left nostril edge'],
  ['front', 'alare_right', 'Photo-right nostril edge'],
  ['front', 'crista_philtri_left', 'Photo-left Cupid peak'],
  ['front', 'crista_philtri_right', 'Photo-right Cupid peak'],
  ['front', 'gonion_left', 'Photo-left jaw corner'],
  ['front', 'gonion_right', 'Photo-right jaw corner'],
  ['side', 'glabella', 'Between brows'],
  ['side', 'nasion', 'Nose bridge dip'],
  ['side', 'orbitale', 'Undereye edge'],
  ['side', 'porion', 'Top of ear opening'],
  ['side', 'tragion', 'Front ear notch'],
  ['side', 'columella', 'Underside of nose'],
  ['side', 'mentolabial', 'Crease below lower lip'],
  ['side', 'pogonion', 'Chin front'],
  ['side', 'menton', 'Chin bottom'],
  ['side', 'gonion', 'Jaw corner'],
  ['side', 'submental', 'Under-chin turn'],
  ['side', 'cervical', 'Jaw–neck dip'],
] as const;

const FRONT_PAIRED_IDS = STABLE_IDS.front.filter((id) => /_(?:left|right)$/.test(id));

const FRONT_MIDLINE_LABELS = [
  ['trichion', 'Hairline center', 'Đường chân tóc giữa'],
  ['glabella', 'Between brows', 'Giữa hai chân mày'],
  ['nasion', 'Nose bridge dip', 'Chỗ lõm sống mũi'],
  ['pronasale', 'Nose tip', 'Đầu mũi'],
  ['subnasale', 'Base of nose', 'Chân mũi'],
  ['labiale_superius', 'Upper lip trough', 'Đáy giữa môi trên'],
  ['stomion', 'Lip contact point', 'Điểm tiếp xúc môi'],
  ['labiale_inferius', 'Lower lip edge', 'Bờ môi dưới'],
  ['pogonion', 'Chin front', 'Điểm nhô cằm'],
  ['menton', 'Chin bottom', 'Điểm thấp nhất cằm'],
] as const;

const SIDE_LABELS = [
  ['trichion', 'Hairline', 'Đường chân tóc'],
  ['forehead_upper', 'Upper forehead', 'Trán trên'],
  ['glabella', 'Between brows', 'Giữa hai chân mày'],
  ['nasion', 'Nose bridge dip', 'Chỗ lõm sống mũi'],
  ['orbitale', 'Undereye edge', 'Bờ dưới mắt'],
  ['iris', 'Pupil center', 'Tâm đồng tử'],
  ['porion', 'Top of ear opening', 'Bờ trên lỗ tai'],
  ['tragion', 'Front ear notch', 'Hõm trước tai'],
  ['pronasale', 'Nose tip', 'Đầu mũi'],
  ['columella', 'Underside of nose', 'Mặt dưới mũi'],
  ['subnasale', 'Base of nose', 'Chân mũi'],
  ['labiale_superius', 'Upper lip', 'Môi trên'],
  ['stomion', 'Lip contact', 'Điểm tiếp xúc môi'],
  ['labiale_inferius', 'Lower lip', 'Môi dưới'],
  ['mentolabial', 'Crease below lower lip', 'Nếp dưới môi'],
  ['pogonion', 'Chin front', 'Mặt trước cằm'],
  ['menton', 'Chin bottom', 'Điểm thấp nhất cằm'],
  ['gonion', 'Jaw corner', 'Góc hàm'],
  ['submental', 'Under-chin turn', 'Điểm dưới cằm'],
  ['cervical', 'Jaw–neck dip', 'Điểm cổ'],
] as const;

describe('plain-language landmark labels', () => {
  it.each(['front', 'side'] as const)('gives every %s anchor an English and Vietnamese name', (view) => {
    for (const definition of definitionsFor(view)) {
      expect(landmarkLabel(view, definition.id, 'en')).toBeTruthy();
      expect(landmarkLabel(view, definition.id, 'vi')).toBeTruthy();
      expect(landmarkLabel(view, definition.id, 'en')).not.toBe(definition.id);
      expect(landmarkLabel(view, definition.id, 'vi')).not.toBe(definition.id);
    }
  });

  it.each(['front', 'side'] as const)('keeps %s semantic IDs stable while using plain English defaults', (view) => {
    expect(STABLE_COORDINATES[view]).toHaveLength(STABLE_IDS[view].length);
    expect(definitionsFor(view).map(({ id, x, y }) => ({ id, x, y }))).toEqual(
      STABLE_IDS[view].map((id, index) => ({
        id, x: STABLE_COORDINATES[view][index][0], y: STABLE_COORDINATES[view][index][1],
      })),
    );
    expect(definitionsFor(view).every((definition) => !TECHNICAL_DEFAULT_LABELS.test(definition.label))).toBe(true);
  });

  it.each(PLAIN_ENGLISH_LABELS)('uses a plain English location for %s.%s', (view, id, expected) => {
    expect(landmarkLabel(view, id, 'en')).toBe(expected);
  });

  it('makes the photo side explicit for every paired front landmark in both languages', () => {
    expect(FRONT_PAIRED_IDS).toHaveLength(34);
    for (const id of FRONT_PAIRED_IDS) {
      const side = id.endsWith('_left') ? 'left' : 'right';
      const viSide = side === 'left' ? 'trái ảnh' : 'phải ảnh';
      expect(landmarkLabel('front', id, 'en')).toMatch(new RegExp(`^Photo-${side}\\b`));
      expect(landmarkLabel('front', id, 'vi')).toContain(viSide);
      expect(landmarkPlacementInstruction('front', id, 'en')).toMatch(new RegExp(`\\bphoto-${side}\\b`, 'i'));
      expect(landmarkPlacementInstruction('front', id, 'vi')).toContain(viSide);
    }
  });

  it.each(FRONT_MIDLINE_LABELS)('keeps the front midline label %s unchanged', (id, expectedEn, expectedVi) => {
    expect(landmarkLabel('front', id, 'en')).toBe(expectedEn);
    expect(landmarkLabel('front', id, 'vi')).toBe(expectedVi);
    expect(landmarkPlacementInstruction('front', id, 'en')).not.toMatch(/photo-(?:left|right)/i);
    expect(landmarkPlacementInstruction('front', id, 'vi')).not.toMatch(/(?:trái|phải) ảnh/i);
  });

  it.each(SIDE_LABELS)('keeps the side-view label %s unchanged', (id, expectedEn, expectedVi) => {
    expect(landmarkLabel('side', id, 'en')).toBe(expectedEn);
    expect(landmarkLabel('side', id, 'vi')).toBe(expectedVi);
    expect(landmarkPlacementInstruction('side', id, 'en')).not.toMatch(/photo-(?:left|right)/i);
    expect(landmarkPlacementInstruction('side', id, 'vi')).not.toMatch(/(?:trái|phải) ảnh/i);
  });

  it('removes opaque technical names from the changed Vietnamese labels', () => {
    const labels = [
      landmarkLabel('front', 'glabella', 'vi'),
      landmarkLabel('front', 'nasion', 'vi'),
      landmarkLabel('front', 'crista_philtri_left', 'vi'),
      landmarkLabel('side', 'glabella', 'vi'),
      landmarkLabel('side', 'nasion', 'vi'),
      landmarkLabel('side', 'orbitale', 'vi'),
      landmarkLabel('side', 'porion', 'vi'),
      landmarkLabel('side', 'tragion', 'vi'),
      landmarkLabel('side', 'columella', 'vi'),
      landmarkLabel('side', 'mentolabial', 'vi'),
      landmarkLabel('side', 'pogonion', 'vi'),
    ];
    expect(labels.every((label) => !/\b(?:glabella|nasion|tragion|pogonion|Cupid)\b/i.test(label))).toBe(true);
  });

  it('distinguishes front trough guidance from side anterior lip contours in both languages', () => {
    expect(landmarkPlacementInstruction('front', 'labiale_superius', 'en')).toMatch(/central.*trough|trough.*central/i);
    expect(landmarkPlacementInstruction('side', 'labiale_superius', 'en')).toMatch(/most anterior.*upper[- ]lip/i);
    expect(landmarkPlacementInstruction('side', 'labiale_inferius', 'en')).toMatch(/most anterior.*lower[- ]lip/i);
    expect(landmarkPlacementInstruction('front', 'labiale_superius', 'vi')).toMatch(/đáy.*giữa|giữa.*đáy/i);
    expect(landmarkPlacementInstruction('side', 'labiale_superius', 'vi')).toMatch(/nhô ra trước.*môi trên/i);
    expect(landmarkPlacementInstruction('side', 'labiale_inferius', 'vi')).toMatch(/nhô ra trước.*môi dưới/i);
  });
});
