import type { LandmarkPoint, LandmarkSet, Measurement, MeasurementUnit, ViewKind } from '../types';
import { isCurrentLandmarkSet } from './landmarkSchema';

export const TARGET_CONFIG_VERSION = 'adult-provisional-v2.3.0';
export const MEASUREMENT_FORMULA_VERSION = 'photo-geometry-v2.3.0';

type PixelPoint = LandmarkPoint & { px: number; py: number };

interface MeasurementSpec {
  id: string;
  label: string;
  category: string;
  view: ViewKind;
  unit: MeasurementUnit;
  points: string[];
  calculate: (points: Record<string, PixelPoint>, set: LandmarkSet) => number;
}

export interface MeasurementCalibrationDefinition {
  id: string;
  label: string;
  category: string;
  view: ViewKind;
  unit: MeasurementUnit;
  pointIds: string[];
}

const dist = (a: PixelPoint, b: PixelPoint) => Math.hypot(a.px - b.px, a.py - b.py);
const vertical = (a: PixelPoint, b: PixelPoint) => Math.abs(a.py - b.py);
const midpoint = (a: PixelPoint, b: PixelPoint): PixelPoint => ({
  ...a,
  id: `${a.id}_${b.id}_mid`,
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  px: (a.px + b.px) / 2,
  py: (a.py + b.py) / 2,
  confidence: Math.min(a.confidence, b.confidence),
});

function angle(a: PixelPoint, vertex: PixelPoint, c: PixelPoint): number {
  const ab = { x: a.px - vertex.px, y: a.py - vertex.py };
  const cb = { x: c.px - vertex.px, y: c.py - vertex.py };
  const denominator = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y);
  if (!denominator) return Number.NaN;
  const cosine = Math.max(-1, Math.min(1, (ab.x * cb.x + ab.y * cb.y) / denominator));
  return Math.acos(cosine) * 180 / Math.PI;
}

function lineAngle(a: PixelPoint, b: PixelPoint): number {
  if (dist(a, b) < 1e-8) return Number.NaN;
  return Math.atan2(b.py - a.py, b.px - a.px) * 180 / Math.PI;
}

// Positive when the outer end sits above the inner end, independent of the
// photo's facing direction. Image y increases downwards.
function outwardTilt(inner: PixelPoint, outer: PixelPoint): number {
  if (dist(inner, outer) < 1e-8) return Number.NaN;
  return Math.atan2(inner.py - outer.py, Math.abs(outer.px - inner.px)) * 180 / Math.PI;
}

/** Signed distance: positive anterior to the line, negative posterior. */
function anteriorLineDistance(point: PixelPoint, a: PixelPoint, b: PixelPoint): number {
  const top = a.py <= b.py ? a : b;
  const bottom = a.py <= b.py ? b : a;
  const dx = bottom.px - top.px;
  const dy = bottom.py - top.py;
  return ratio(dy * (point.px - top.px) - dx * (point.py - top.py), Math.hypot(dx, dy));
}

function acuteLineDifference(a: PixelPoint, b: PixelPoint, c: PixelPoint, d: PixelPoint): number {
  let difference = Math.abs(lineAngle(a, b) - lineAngle(c, d)) % 180;
  if (difference > 90) difference = 180 - difference;
  return difference;
}

function pointLineDistance(point: PixelPoint, lineA: PixelPoint, lineB: PixelPoint): number {
  const dx = lineB.px - lineA.px;
  const dy = lineB.py - lineA.py;
  const denominator = Math.hypot(dx, dy);
  if (!denominator) return Number.NaN;
  return Math.abs(dy * point.px - dx * point.py + lineB.px * lineA.py - lineB.py * lineA.px) / denominator;
}

const ratio = (numerator: number, denominator: number) => denominator ? numerator / denominator : Number.NaN;
const percent = (numerator: number, denominator: number) => 100 * ratio(numerator, denominator);
const mean = (...values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;

function frontSpecs(): MeasurementSpec[] {
  return [
    { id: 'front.upper_third_percent', label: 'Upper third', category: 'front_vertical', view: 'front', unit: 'percent', points: ['trichion', 'glabella', 'subnasale', 'menton'], calculate: p => percent(vertical(p.trichion, p.glabella), vertical(p.trichion, p.menton)) },
    { id: 'front.middle_third_percent', label: 'Middle third', category: 'front_vertical', view: 'front', unit: 'percent', points: ['trichion', 'glabella', 'subnasale', 'menton'], calculate: p => percent(vertical(p.glabella, p.subnasale), vertical(p.trichion, p.menton)) },
    { id: 'front.lower_third_percent', label: 'Lower third', category: 'front_vertical', view: 'front', unit: 'percent', points: ['trichion', 'subnasale', 'menton'], calculate: p => percent(vertical(p.subnasale, p.menton), vertical(p.trichion, p.menton)) },
    { id: 'front.forehead_width_height', label: 'Forehead width / height', category: 'front_vertical', view: 'front', unit: 'ratio', points: ['temple_left', 'temple_right', 'trichion', 'glabella'], calculate: p => ratio(dist(p.temple_left, p.temple_right), vertical(p.trichion, p.glabella)) },
    { id: 'front.midface_ratio', label: 'Midface height / cheekbone width', category: 'front_vertical', view: 'front', unit: 'ratio', points: ['nasion', 'subnasale', 'zygion_left', 'zygion_right'], calculate: p => ratio(vertical(p.nasion, p.subnasale), dist(p.zygion_left, p.zygion_right)) },
    { id: 'front.lower_third_subdivision', label: 'Upper / lower subdivision of lower third', category: 'front_vertical', view: 'front', unit: 'ratio', points: ['subnasale', 'stomion', 'menton'], calculate: p => ratio(vertical(p.subnasale, p.stomion), vertical(p.stomion, p.menton)) },
    { id: 'front.chin_philtrum', label: 'Chin height / philtrum height', category: 'front_vertical', view: 'front', unit: 'ratio', points: ['labiale_inferius', 'menton', 'subnasale', 'labiale_superius'], calculate: p => ratio(vertical(p.labiale_inferius, p.menton), vertical(p.subnasale, p.labiale_superius)) },

    { id: 'front.bitemporal_bizygomatic', label: 'Bitemporal / bizygomatic width', category: 'front_jaw', view: 'front', unit: 'ratio', points: ['temple_left', 'temple_right', 'zygion_left', 'zygion_right'], calculate: p => ratio(dist(p.temple_left, p.temple_right), dist(p.zygion_left, p.zygion_right)) },
    { id: 'front.upper_fwh', label: 'Upper facial width / height', category: 'front_jaw', view: 'front', unit: 'ratio', points: ['zygion_left', 'zygion_right', 'glabella', 'labiale_superius'], calculate: p => ratio(dist(p.zygion_left, p.zygion_right), vertical(p.glabella, p.labiale_superius)) },
    { id: 'front.total_fwh', label: 'Total facial width / height', category: 'front_jaw', view: 'front', unit: 'ratio', points: ['zygion_left', 'zygion_right', 'trichion', 'menton'], calculate: p => ratio(dist(p.zygion_left, p.zygion_right), vertical(p.trichion, p.menton)) },
    { id: 'front.cheekbone_height', label: 'Cheekbone height position', category: 'front_jaw', view: 'front', unit: 'percent', points: ['zygion_left', 'zygion_right', 'glabella', 'subnasale'], calculate: p => percent(vertical(p.glabella, midpoint(p.zygion_left, p.zygion_right)), vertical(p.glabella, p.subnasale)) },
    { id: 'front.bigonial_bizygomatic', label: 'Bigonial / bizygomatic width', category: 'front_jaw', view: 'front', unit: 'ratio', points: ['gonion_left', 'gonion_right', 'zygion_left', 'zygion_right'], calculate: p => ratio(dist(p.gonion_left, p.gonion_right), dist(p.zygion_left, p.zygion_right)) },
    { id: 'front.jaw_frontal_angle', label: 'Jaw frontal angle', category: 'front_jaw', view: 'front', unit: 'degree', points: ['gonion_left', 'menton', 'gonion_right'], calculate: p => angle(p.gonion_left, p.menton, p.gonion_right) },
    { id: 'front.jaw_slope', label: 'Jaw slope', category: 'front_jaw', view: 'front', unit: 'degree', points: ['gonion_left', 'gonion_right', 'menton'], calculate: p => mean(Math.abs(outwardTilt(p.gonion_left, p.menton)), Math.abs(outwardTilt(p.gonion_right, p.menton))) },
    { id: 'front.neck_bigonial', label: 'Neck / bigonial width', category: 'front_jaw', view: 'front', unit: 'ratio', points: ['neck_left', 'neck_right', 'gonion_left', 'gonion_right'], calculate: p => ratio(dist(p.neck_left, p.neck_right), dist(p.gonion_left, p.gonion_right)) },

    { id: 'front.ipd_bizygomatic', label: 'Interpupillary / bizygomatic width', category: 'front_eyes', view: 'front', unit: 'ratio', points: ['iris_left', 'iris_right', 'zygion_left', 'zygion_right'], calculate: p => ratio(dist(p.iris_left, p.iris_right), dist(p.zygion_left, p.zygion_right)) },
    { id: 'front.one_eye_apart', label: 'Intercanthal width / mean eye width', category: 'front_eyes', view: 'front', unit: 'ratio', points: ['endocanthion_left', 'endocanthion_right', 'exocanthion_left', 'exocanthion_right'], calculate: p => ratio(dist(p.endocanthion_left, p.endocanthion_right), mean(dist(p.exocanthion_left, p.endocanthion_left), dist(p.endocanthion_right, p.exocanthion_right))) },
    { id: 'front.eye_aspect_left', label: 'Left eye aspect ratio', category: 'front_eyes', view: 'front', unit: 'ratio', points: ['exocanthion_left', 'endocanthion_left', 'eye_top_left', 'eye_bottom_left'], calculate: p => ratio(dist(p.exocanthion_left, p.endocanthion_left), dist(p.eye_top_left, p.eye_bottom_left)) },
    { id: 'front.eye_aspect_right', label: 'Right eye aspect ratio', category: 'front_eyes', view: 'front', unit: 'ratio', points: ['endocanthion_right', 'exocanthion_right', 'eye_top_right', 'eye_bottom_right'], calculate: p => ratio(dist(p.endocanthion_right, p.exocanthion_right), dist(p.eye_top_right, p.eye_bottom_right)) },
    { id: 'front.eye_aspect_asymmetry', label: 'Eye aspect asymmetry', category: 'front_symmetry', view: 'front', unit: 'percent', points: ['exocanthion_left', 'endocanthion_left', 'eye_top_left', 'eye_bottom_left', 'endocanthion_right', 'exocanthion_right', 'eye_top_right', 'eye_bottom_right'], calculate: p => { const l = ratio(dist(p.exocanthion_left, p.endocanthion_left), dist(p.eye_top_left, p.eye_bottom_left)); const r = ratio(dist(p.endocanthion_right, p.exocanthion_right), dist(p.eye_top_right, p.eye_bottom_right)); return percent(Math.abs(l - r), mean(l, r)); } },
    { id: 'front.canthal_tilt_left', label: 'Left canthal tilt', category: 'front_eyes', view: 'front', unit: 'degree', points: ['exocanthion_left', 'endocanthion_left'], calculate: p => outwardTilt(p.endocanthion_left, p.exocanthion_left) },
    { id: 'front.canthal_tilt_right', label: 'Right canthal tilt', category: 'front_eyes', view: 'front', unit: 'degree', points: ['endocanthion_right', 'exocanthion_right'], calculate: p => outwardTilt(p.endocanthion_right, p.exocanthion_right) },
    { id: 'front.canthal_asymmetry', label: 'Canthal tilt asymmetry', category: 'front_symmetry', view: 'front', unit: 'degree', points: ['exocanthion_left', 'endocanthion_left', 'endocanthion_right', 'exocanthion_right'], calculate: p => Math.abs(outwardTilt(p.endocanthion_left, p.exocanthion_left) - outwardTilt(p.endocanthion_right, p.exocanthion_right)) },
    { id: 'front.brow_tilt_left', label: 'Left brow tilt', category: 'front_eyes', view: 'front', unit: 'degree', points: ['brow_outer_left', 'brow_inner_left'], calculate: p => outwardTilt(p.brow_inner_left, p.brow_outer_left) },
    { id: 'front.brow_tilt_right', label: 'Right brow tilt', category: 'front_eyes', view: 'front', unit: 'degree', points: ['brow_inner_right', 'brow_outer_right'], calculate: p => outwardTilt(p.brow_inner_right, p.brow_outer_right) },
    { id: 'front.brow_eye_setness', label: 'Brow-to-eye distance / eye height', category: 'front_eyes', view: 'front', unit: 'ratio', points: ['brow_inner_left', 'brow_outer_left', 'eye_top_left', 'eye_bottom_left', 'brow_inner_right', 'brow_outer_right', 'eye_top_right', 'eye_bottom_right'], calculate: p => mean(ratio(vertical(midpoint(p.brow_inner_left, p.brow_outer_left), p.eye_top_left), dist(p.eye_top_left, p.eye_bottom_left)), ratio(vertical(midpoint(p.brow_inner_right, p.brow_outer_right), p.eye_top_right), dist(p.eye_top_right, p.eye_bottom_right))) },
    { id: 'front.brow_length_face_width', label: 'Brow length / face width', category: 'front_eyes', view: 'front', unit: 'ratio', points: ['brow_inner_left', 'brow_outer_left', 'brow_inner_right', 'brow_outer_right', 'zygion_left', 'zygion_right'], calculate: p => ratio(mean(dist(p.brow_inner_left, p.brow_outer_left), dist(p.brow_inner_right, p.brow_outer_right)), dist(p.zygion_left, p.zygion_right)) },
    { id: 'front.eye_mouth_eye_angle', label: 'Eye–mouth–eye angle', category: 'front_eyes', view: 'front', unit: 'degree', points: ['iris_left', 'stomion', 'iris_right'], calculate: p => angle(p.iris_left, p.stomion, p.iris_right) },

    { id: 'front.bridge_alar_width', label: 'Nasal bridge / alar width', category: 'front_nose', view: 'front', unit: 'ratio', points: ['nose_bridge_left', 'nose_bridge_right', 'alare_left', 'alare_right'], calculate: p => ratio(dist(p.nose_bridge_left, p.nose_bridge_right), dist(p.alare_left, p.alare_right)) },
    { id: 'front.alar_bizygomatic', label: 'Alar / bizygomatic width', category: 'front_nose', view: 'front', unit: 'ratio', points: ['alare_left', 'alare_right', 'zygion_left', 'zygion_right'], calculate: p => ratio(dist(p.alare_left, p.alare_right), dist(p.zygion_left, p.zygion_right)) },
    { id: 'front.nose_height_alar_width', label: 'Nose height / alar width', category: 'front_nose', view: 'front', unit: 'ratio', points: ['nasion', 'subnasale', 'alare_left', 'alare_right'], calculate: p => ratio(vertical(p.nasion, p.subnasale), dist(p.alare_left, p.alare_right)) },
    { id: 'front.ipsilateral_alar_angle', label: 'Ipsilateral alar angle', category: 'front_nose', view: 'front', unit: 'degree', points: ['endocanthion_left', 'alare_left', 'subnasale', 'endocanthion_right', 'alare_right'], calculate: p => mean(angle(p.endocanthion_left, p.alare_left, p.subnasale), angle(p.endocanthion_right, p.alare_right, p.subnasale)) },
    { id: 'front.jfa_iaa_deviation', label: 'Alar / jaw angle deviation', category: 'front_nose', view: 'front', unit: 'degree', points: ['endocanthion_left', 'alare_left', 'endocanthion_right', 'alare_right', 'subnasale', 'gonion_left', 'menton', 'gonion_right'], calculate: p => Math.abs(mean(angle(p.endocanthion_left, p.alare_left, p.subnasale), angle(p.endocanthion_right, p.alare_right, p.subnasale)) - angle(p.gonion_left, p.menton, p.gonion_right)) },
    { id: 'front.intercanthal_alar', label: 'Intercanthal / alar width', category: 'front_nose', view: 'front', unit: 'ratio', points: ['endocanthion_left', 'endocanthion_right', 'alare_left', 'alare_right'], calculate: p => ratio(dist(p.endocanthion_left, p.endocanthion_right), dist(p.alare_left, p.alare_right)) },
    { id: 'front.nose_tip_midline', label: 'Nose-tip midline displacement', category: 'front_symmetry', view: 'front', unit: 'normalized_distance', points: ['trichion', 'menton', 'pronasale', 'iris_left', 'iris_right'], calculate: p => ratio(pointLineDistance(p.pronasale, p.trichion, p.menton), dist(p.iris_left, p.iris_right)) },
    { id: 'front.inner_canthus_ala_residual', label: 'Inner canthus–ala alignment residual', category: 'front_nose', view: 'front', unit: 'percent', points: ['endocanthion_left', 'endocanthion_right', 'alare_left', 'alare_right', 'iris_left', 'iris_right'], calculate: p => percent(mean(Math.abs(p.endocanthion_left.px - p.alare_left.px), Math.abs(p.endocanthion_right.px - p.alare_right.px)), dist(p.iris_left, p.iris_right)) },

    { id: 'front.mouth_alar', label: 'Mouth / alar width', category: 'front_mouth', view: 'front', unit: 'ratio', points: ['cheilion_left', 'cheilion_right', 'alare_left', 'alare_right'], calculate: p => ratio(dist(p.cheilion_left, p.cheilion_right), dist(p.alare_left, p.alare_right)) },
    { id: 'front.ipd_mouth', label: 'Interpupillary / mouth width', category: 'front_mouth', view: 'front', unit: 'ratio', points: ['iris_left', 'iris_right', 'cheilion_left', 'cheilion_right'], calculate: p => ratio(dist(p.iris_left, p.iris_right), dist(p.cheilion_left, p.cheilion_right)) },
    { id: 'front.lower_upper_lip', label: 'Lower / upper vermilion height', category: 'front_mouth', view: 'front', unit: 'ratio', points: ['labiale_superius', 'stomion', 'labiale_inferius'], calculate: p => ratio(vertical(p.stomion, p.labiale_inferius), vertical(p.labiale_superius, p.stomion)) },
    { id: 'front.mouth_corner_cant', label: 'Mouth-corner cant', category: 'front_symmetry', view: 'front', unit: 'degree', points: ['cheilion_left', 'cheilion_right'], calculate: p => Math.abs(outwardTilt(p.cheilion_left, p.cheilion_right)) },
    {
      id: 'front.cupids_bow_peak_chord_depth',
      label: "Cupid's-bow trough depth / mouth width",
      category: 'front_mouth',
      view: 'front',
      unit: 'ratio',
      points: ['crista_philtri_left', 'crista_philtri_right', 'labiale_superius', 'cheilion_left', 'cheilion_right'],
      calculate: p => ratio(
        pointLineDistance(p.labiale_superius, p.crista_philtri_left, p.crista_philtri_right),
        dist(p.cheilion_left, p.cheilion_right),
      ),
    },
    { id: 'front.outer_canthus_mouth_residual', label: 'Outer canthus–mouth alignment residual', category: 'front_mouth', view: 'front', unit: 'percent', points: ['exocanthion_left', 'exocanthion_right', 'cheilion_left', 'cheilion_right', 'iris_left', 'iris_right'], calculate: p => percent(mean(Math.abs(p.exocanthion_left.px - p.cheilion_left.px), Math.abs(p.exocanthion_right.px - p.cheilion_right.px)), dist(p.iris_left, p.iris_right)) },

    { id: 'front.global_asymmetry', label: 'Global mirrored landmark error', category: 'front_symmetry', view: 'front', unit: 'percent', points: ['trichion', 'menton', 'exocanthion_left', 'exocanthion_right', 'endocanthion_left', 'endocanthion_right', 'zygion_left', 'zygion_right', 'alare_left', 'alare_right', 'cheilion_left', 'cheilion_right', 'gonion_left', 'gonion_right'], calculate: p => { const axis = (p.trichion.px + p.menton.px) / 2; const pairs = [['exocanthion_left', 'exocanthion_right'], ['endocanthion_left', 'endocanthion_right'], ['zygion_left', 'zygion_right'], ['alare_left', 'alare_right'], ['cheilion_left', 'cheilion_right'], ['gonion_left', 'gonion_right']] as const; const error = mean(...pairs.map(([l, r]) => Math.hypot((axis - p[l].px) - (p[r].px - axis), p[l].py - p[r].py))); return percent(error, dist(p.zygion_left, p.zygion_right)); } },
    { id: 'front.philtrum_midline', label: 'Philtrum midline displacement', category: 'front_symmetry', view: 'front', unit: 'normalized_distance', points: ['trichion', 'menton', 'labiale_superius', 'iris_left', 'iris_right'], calculate: p => ratio(pointLineDistance(p.labiale_superius, p.trichion, p.menton), dist(p.iris_left, p.iris_right)) },
    { id: 'front.chin_midline', label: 'Chin midline displacement', category: 'front_symmetry', view: 'front', unit: 'normalized_distance', points: ['trichion', 'menton', 'pogonion', 'iris_left', 'iris_right'], calculate: p => ratio(pointLineDistance(p.pogonion, p.trichion, p.menton), dist(p.iris_left, p.iris_right)) },
    { id: 'front.ear_protrusion_ratio', label: 'Ear protrusion / face width', category: 'front_jaw', view: 'front', unit: 'percent', points: ['ear_outer_left', 'ear_root_left', 'ear_outer_right', 'ear_root_right', 'zygion_left', 'zygion_right'], calculate: p => percent(mean(dist(p.ear_outer_left, p.ear_root_left), dist(p.ear_outer_right, p.ear_root_right)), dist(p.zygion_left, p.zygion_right)) },
    { id: 'front.ear_protrusion_angle', label: 'Ear root–edge inclination (photo proxy)', category: 'front_jaw', view: 'front', unit: 'degree', points: ['ear_outer_left', 'ear_root_left', 'ear_outer_right', 'ear_root_right'], calculate: p => mean(Math.abs(outwardTilt(p.ear_root_left, p.ear_outer_left)), Math.abs(outwardTilt(p.ear_root_right, p.ear_outer_right))) },
  ];
}

function sideSpecs(): MeasurementSpec[] {
  const faceHeight = (p: Record<string, PixelPoint>) => vertical(p.trichion, p.menton);
  return [
    { id: 'side.forehead_slope', label: 'Upper forehead slope', category: 'side_forehead', view: 'side', unit: 'degree', points: ['trichion', 'forehead_upper'], calculate: p => Math.abs(90 - Math.abs(lineAngle(p.trichion, p.forehead_upper))) },
    { id: 'side.nasofrontal_angle', label: 'Nasofrontal angle', category: 'side_forehead', view: 'side', unit: 'degree', points: ['glabella', 'nasion', 'pronasale'], calculate: p => angle(p.glabella, p.nasion, p.pronasale) },
    { id: 'side.browridge_inclination', label: 'Brow contour deflection', category: 'side_forehead', view: 'side', unit: 'degree', points: ['forehead_upper', 'glabella', 'nasion'], calculate: p => 180 - angle(p.forehead_upper, p.glabella, p.nasion) },
    { id: 'side.orbital_vector', label: 'Orbital-vector distance', category: 'side_forehead', view: 'side', unit: 'normalized_distance', points: ['iris', 'orbitale', 'trichion', 'menton'], calculate: p => ratio(p.orbitale.px - p.iris.px, faceHeight(p)) },

    { id: 'side.z_angle', label: 'Z angle', category: 'side_profile', view: 'side', unit: 'degree', points: ['porion', 'orbitale', 'labiale_superius', 'pogonion'], calculate: p => acuteLineDifference(p.porion, p.orbitale, p.labiale_superius, p.pogonion) },
    { id: 'side.facial_depth_height', label: 'Facial depth / height', category: 'side_profile', view: 'side', unit: 'ratio', points: ['tragion', 'pronasale', 'trichion', 'menton'], calculate: p => ratio(dist(p.tragion, p.pronasale), faceHeight(p)) },
    { id: 'side.convexity_nasion', label: 'Facial convexity: nasion–subnasale–pogonion', category: 'side_profile', view: 'side', unit: 'degree', points: ['nasion', 'subnasale', 'pogonion'], calculate: p => angle(p.nasion, p.subnasale, p.pogonion) },
    { id: 'side.convexity_glabella', label: 'Facial convexity: glabella–subnasale–pogonion', category: 'side_profile', view: 'side', unit: 'degree', points: ['glabella', 'subnasale', 'pogonion'], calculate: p => angle(p.glabella, p.subnasale, p.pogonion) },
    { id: 'side.total_convexity', label: 'Total facial convexity', category: 'side_profile', view: 'side', unit: 'degree', points: ['glabella', 'pronasale', 'pogonion'], calculate: p => angle(p.glabella, p.pronasale, p.pogonion) },
    { id: 'side.interior_midface_projection', label: 'Interior midface projection angle', category: 'side_profile', view: 'side', unit: 'degree', points: ['nasion', 'subnasale', 'pogonion'], calculate: p => angle(p.nasion, p.subnasale, p.pogonion) },
    { id: 'side.anterior_facial_depth', label: 'Anterior facial depth', category: 'side_profile', view: 'side', unit: 'degree', points: ['nasion', 'tragion', 'pogonion'], calculate: p => angle(p.nasion, p.tragion, p.pogonion) },

    { id: 'side.nose_tip_rotation', label: 'Nasal-tip rotation', category: 'side_nose', view: 'side', unit: 'degree', points: ['porion', 'orbitale', 'subnasale', 'pronasale'], calculate: p => acuteLineDifference(p.porion, p.orbitale, p.subnasale, p.pronasale) },
    { id: 'side.goode_projection', label: 'Subnasale–tip / nasion–tip (projection proxy)', category: 'side_nose', view: 'side', unit: 'ratio', points: ['subnasale', 'pronasale', 'nasion'], calculate: p => ratio(dist(p.subnasale, p.pronasale), dist(p.nasion, p.pronasale)) },
    { id: 'side.frankfort_tip', label: 'Frankfort-to-tip angle', category: 'side_nose', view: 'side', unit: 'degree', points: ['porion', 'orbitale', 'nasion', 'pronasale'], calculate: p => acuteLineDifference(p.porion, p.orbitale, p.nasion, p.pronasale) },
    { id: 'side.nasal_depth_height', label: 'Nasal depth / height', category: 'side_nose', view: 'side', unit: 'ratio', points: ['subnasale', 'pronasale', 'nasion'], calculate: p => ratio(dist(p.subnasale, p.pronasale), vertical(p.nasion, p.subnasale)) },
    { id: 'side.nasolabial_angle', label: 'Nasolabial angle', category: 'side_nose', view: 'side', unit: 'degree', points: ['columella', 'subnasale', 'labiale_superius'], calculate: p => angle(p.columella, p.subnasale, p.labiale_superius) },
    { id: 'side.nasal_tip_angle', label: 'Nasal-tip angle', category: 'side_nose', view: 'side', unit: 'degree', points: ['nasion', 'pronasale', 'subnasale'], calculate: p => angle(p.nasion, p.pronasale, p.subnasale) },
    { id: 'side.nasomental_angle', label: 'Nasomental angle', category: 'side_nose', view: 'side', unit: 'degree', points: ['nasion', 'pronasale', 'pogonion'], calculate: p => angle(p.nasion, p.pronasale, p.pogonion) },
    { id: 'side.nasofacial_angle', label: 'Nasofacial angle', category: 'side_nose', view: 'side', unit: 'degree', points: ['nasion', 'pronasale', 'glabella', 'pogonion'], calculate: p => acuteLineDifference(p.nasion, p.pronasale, p.glabella, p.pogonion) },

    { id: 'side.upper_lip_e_line', label: 'Upper lip to E-line', category: 'side_lips', view: 'side', unit: 'normalized_distance', points: ['labiale_superius', 'pronasale', 'pogonion', 'trichion', 'menton'], calculate: p => ratio(anteriorLineDistance(p.labiale_superius, p.pronasale, p.pogonion), faceHeight(p)) },
    { id: 'side.lower_lip_e_line', label: 'Lower lip to E-line', category: 'side_lips', view: 'side', unit: 'normalized_distance', points: ['labiale_inferius', 'pronasale', 'pogonion', 'trichion', 'menton'], calculate: p => ratio(anteriorLineDistance(p.labiale_inferius, p.pronasale, p.pogonion), faceHeight(p)) },
    { id: 'side.upper_lip_s_line', label: 'Upper lip to S-line', category: 'side_lips', view: 'side', unit: 'normalized_distance', points: ['labiale_superius', 'columella', 'pogonion', 'trichion', 'menton'], calculate: p => ratio(anteriorLineDistance(p.labiale_superius, p.columella, p.pogonion), faceHeight(p)) },
    { id: 'side.lower_lip_s_line', label: 'Lower lip to S-line', category: 'side_lips', view: 'side', unit: 'normalized_distance', points: ['labiale_inferius', 'columella', 'pogonion', 'trichion', 'menton'], calculate: p => ratio(anteriorLineDistance(p.labiale_inferius, p.columella, p.pogonion), faceHeight(p)) },
    { id: 'side.upper_lip_burstone', label: 'Upper lip to Burstone line', category: 'side_lips', view: 'side', unit: 'normalized_distance', points: ['labiale_superius', 'subnasale', 'pogonion', 'trichion', 'menton'], calculate: p => ratio(anteriorLineDistance(p.labiale_superius, p.subnasale, p.pogonion), faceHeight(p)) },
    { id: 'side.lower_lip_burstone', label: 'Lower lip to Burstone line', category: 'side_lips', view: 'side', unit: 'normalized_distance', points: ['labiale_inferius', 'subnasale', 'pogonion', 'trichion', 'menton'], calculate: p => ratio(anteriorLineDistance(p.labiale_inferius, p.subnasale, p.pogonion), faceHeight(p)) },
    { id: 'side.mentolabial_angle', label: 'Mentolabial angle', category: 'side_lips', view: 'side', unit: 'degree', points: ['labiale_inferius', 'mentolabial', 'pogonion'], calculate: p => angle(p.labiale_inferius, p.mentolabial, p.pogonion) },
    { id: 'side.holdaway_h', label: 'Holdaway H-line distance', category: 'side_lips', view: 'side', unit: 'normalized_distance', points: ['labiale_inferius', 'labiale_superius', 'pogonion', 'trichion', 'menton'], calculate: p => ratio(anteriorLineDistance(p.labiale_inferius, p.labiale_superius, p.pogonion), faceHeight(p)) },

    { id: 'side.gonial_angle', label: 'Gonial angle', category: 'side_jaw', view: 'side', unit: 'degree', points: ['tragion', 'gonion', 'menton'], calculate: p => angle(p.tragion, p.gonion, p.menton) },
    { id: 'side.mandibular_plane', label: 'Mandibular-plane angle', category: 'side_jaw', view: 'side', unit: 'degree', points: ['gonion', 'menton', 'porion', 'orbitale'], calculate: p => acuteLineDifference(p.gonion, p.menton, p.porion, p.orbitale) },
    { id: 'side.ramus_mandible', label: 'Ramus / mandibular body ratio', category: 'side_jaw', view: 'side', unit: 'ratio', points: ['tragion', 'gonion', 'menton'], calculate: p => ratio(dist(p.tragion, p.gonion), dist(p.gonion, p.menton)) },
    { id: 'side.gonion_mouth_offset', label: 'Gonion-to-mouth vertical offset', category: 'side_jaw', view: 'side', unit: 'normalized_distance', points: ['gonion', 'stomion', 'trichion', 'menton'], calculate: p => ratio(vertical(p.gonion, p.stomion), faceHeight(p)) },
    { id: 'side.pogonion_recession', label: 'Pogonion recession from Frankfort vertical', category: 'side_jaw', view: 'side', unit: 'normalized_distance', points: ['pogonion', 'nasion', 'porion', 'orbitale', 'trichion', 'menton'], calculate: p => { const frankfortAngle = lineAngle(p.porion, p.orbitale) * Math.PI / 180; const virtual = { ...p.nasion, px: p.nasion.px - Math.sin(frankfortAngle), py: p.nasion.py + Math.cos(frankfortAngle) }; return ratio(-anteriorLineDistance(p.pogonion, p.nasion, virtual), faceHeight(p)); } },
    { id: 'side.submental_cervical_angle', label: 'Submental–cervical angle', category: 'side_jaw', view: 'side', unit: 'degree', points: ['submental', 'cervical', 'tragion'], calculate: p => angle(p.submental, p.cervical, p.tragion) },
  ];
}

function evaluate(spec: MeasurementSpec, set: LandmarkSet): Measurement {
  const { calculate: _calculate, points: _requiredPointIds, ...measurement } = spec;
  const metadata = {
    formulaVersion: MEASUREMENT_FORMULA_VERSION,
    landmarkIds: [...spec.points],
    ...(spec.unit === 'normalized_distance' ? {
      normalizationBasis: spec.view === 'front' ? 'interpupillary_width' as const : 'facial_height' as const,
    } : {}),
  };
  const unavailable = (reason: string): Measurement => ({ ...measurement, ...metadata, value: null, confidence: 0, targetConfigVersion: TARGET_CONFIG_VERSION, unavailableReason: reason });
  if (!Number.isFinite(set.imageWidth) || !Number.isFinite(set.imageHeight) || set.imageWidth <= 0 || set.imageHeight <= 0) {
    return unavailable('Invalid source image dimensions');
  }
  if (set.normalizationTransform.length !== 9 || !set.normalizationTransform.every(Number.isFinite)) {
    return unavailable('Invalid normalization transform');
  }
  const matrix = set.normalizationTransform.length === 9
    ? set.normalizationTransform
    : [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const pointMap = Object.fromEntries(set.points.map((point) => [point.id, {
    ...point,
    ...(() => {
      const sourceX = point.x * set.imageWidth;
      const sourceY = point.y * set.imageHeight;
      const homogeneous = matrix[6] * sourceX + matrix[7] * sourceY + matrix[8];
      const scale = Math.abs(homogeneous) > 1e-12 ? homogeneous : Number.NaN;
      return {
        px: (matrix[0] * sourceX + matrix[1] * sourceY + matrix[2]) / scale,
        py: (matrix[3] * sourceX + matrix[4] * sourceY + matrix[5]) / scale,
      };
    })(),
  }])) as Record<string, PixelPoint>;
  // Canonical analysis space faces right. Uploaded coordinates and images
  // remain untouched so both profile orientations produce the same geometry.
  if (spec.view === 'side') {
    const nose = pointMap.pronasale;
    const ear = pointMap.tragion;
    const facingLeft = nose && ear && Number.isFinite(nose.px - ear.px)
      ? nose.px < ear.px : set.profileDirection === 'left';
    if (facingLeft) Object.values(pointMap).forEach((point) => { point.px *= -1; });
  }
  const required = spec.points.map((id) => pointMap[id]);
  const missing = spec.points.filter((_, index) => !required[index] || !required[index].visible);
  if (missing.length) {
    return unavailable(`Missing or hidden landmark: ${missing.join(', ')}`);
  }
  if (required.some((point) => !Number.isFinite(point.px) || !Number.isFinite(point.py) || !Number.isFinite(point.confidence) || point.confidence < 0 || point.confidence > 1)) {
    return unavailable('Invalid landmark coordinates or confidence');
  }
  const duplicate = spec.points.some((id) => set.points.filter((point) => point.id === id).length !== 1);
  if (duplicate) return unavailable('Duplicate landmark IDs');
  // Restrict formulas to the published dependencies. A future missing
  // dependency fails safely instead of silently using an unreviewed point.
  const dependencies = Object.fromEntries(spec.points.map((id) => [id, pointMap[id]]));
  let value: number;
  try { value = spec.calculate(dependencies, set); }
  catch { return unavailable('Incomplete formula dependencies'); }
  if (!Number.isFinite(value)) {
    return unavailable('Degenerate landmark geometry');
  }
  return {
    ...measurement,
    ...metadata,
    value: Number(value.toFixed(4)),
    // Keep numeric previews useful while mapping, but never treat a fitted
    // template as evidence, including old confidence-inflated sessions.
    confidence: Math.min(...required.map((point) => point.source === 'template' ? 0 : point.confidence)),
    targetConfigVersion: TARGET_CONFIG_VERSION,
  };
}

function specsFor(view: ViewKind): MeasurementSpec[] {
  return (view === 'front' ? frontSpecs() : sideSpecs()).map((spec) => ({
    ...spec,
    // Signed side distances also depend on the direction reference used to
    // canonicalize the photo. Publish and validate those dependencies too.
    points: [...new Set([...spec.points, ...(view === 'side' && spec.unit === 'normalized_distance' ? ['tragion', 'pronasale'] : [])])],
  }));
}

export function calculateMeasurements(front: LandmarkSet, side: LandmarkSet): Measurement[] {
  if (!isCurrentLandmarkSet(front, 'front') || !isCurrentLandmarkSet(side, 'side')) {
    throw new Error('Landmark schema mismatch. Migrate and review the mapping before recalculating.');
  }
  return [...specsFor('front').map((spec) => evaluate(spec, front)), ...specsFor('side').map((spec) => evaluate(spec, side))];
}

export function measurementDefinitionsFor(view: ViewKind): MeasurementCalibrationDefinition[] {
  const specs = specsFor(view);
  return specs.map(({ calculate: _calculate, points, ...definition }) => ({ ...definition, pointIds: [...new Set(points)] }));
}

export function calculateViewMeasurements(view: ViewKind, set: LandmarkSet): Measurement[] {
  const specs = specsFor(view);
  return specs.map((spec) => evaluate(spec, set));
}

export const measurementCount = { front: frontSpecs().length, side: sideSpecs().length } as const;
