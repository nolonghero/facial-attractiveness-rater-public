import type { AppearanceAssessment, CaptureQuality, Measurement, PresentationFrame, ScoreBreakdown, ViewKind, ViewScoreBreakdown } from '../types';
import { measurementDefinitionsFor, TARGET_CONFIG_VERSION } from './measurementEngine';

export const SCORING_VERSION = 'continuous-harmony-v2.4.0';
export const COMMUNITY_PSL_VERSION = 'balanced-psl-v2';
export const COMMUNITY_PSL_LABEL = 'Balanced PSL v2';
export const COMMUNITY_PSL_WEIGHTS = {
  harmony: .32,
  misc: .26,
  angularity: .22,
  dimorphism: .20,
} as const;

export interface CommunityPslBreakdown {
  weightedBase: number;
  spread: number;
  balancePenalty: number;
  finalScore: number;
}

interface Target {
  range: [number, number];
  sigma: number;
  optimum: number;
}

const target = (
  low: number,
  high: number,
  sigma = Math.max((high - low) * .65, .0001),
  optimum = low === 0 ? low : (low + high) / 2,
): Target => ({ range: [low, high], sigma, optimum });

const ADULT_TARGETS: Record<string, Target> = {
  'front.upper_third_percent': target(30, 36, 4),
  'front.middle_third_percent': target(30, 36, 4),
  'front.lower_third_percent': target(30, 36, 4),
  'front.forehead_width_height': target(2, 2.55, .35),
  'front.midface_ratio': target(.32, .43, .08),
  'front.lower_third_subdivision': target(.35, .58, .16),
  'front.chin_philtrum': target(2, 2.75, .45),
  'front.bitemporal_bizygomatic': target(.84, .95, .07),
  'front.upper_fwh': target(1.75, 2.1, .22),
  // The stored formula is width / height; the former interval was inverted.
  'front.total_fwh': target(1 / 1.45, 1 / 1.3, .055),
  'front.cheekbone_height': target(45, 75, 16),
  'front.bigonial_bizygomatic': target(.81, .92, .08),
  'front.jaw_frontal_angle': target(82, 96, 9),
  'front.jaw_slope': target(8, 24, 10),
  'front.neck_bigonial': target(.75, 1, .16),
  'front.ipd_bizygomatic': target(.44, .49, .035),
  'front.one_eye_apart': target(.9, 1.1, .13),
  'front.eye_aspect_left': target(2.8, 3.8, .55),
  'front.eye_aspect_right': target(2.8, 3.8, .55),
  'front.eye_aspect_asymmetry': target(0, 8, 6),
  'front.canthal_tilt_left': target(2, 10, 5),
  'front.canthal_tilt_right': target(2, 10, 5),
  'front.canthal_asymmetry': target(0, 3, 2.5),
  'front.brow_tilt_left': target(2, 15, 8),
  'front.brow_tilt_right': target(2, 15, 8),
  'front.brow_eye_setness': target(.2, .8, .35),
  'front.brow_length_face_width': target(.18, .3, .08),
  'front.eye_mouth_eye_angle': target(42, 52, 7),
  'front.bridge_alar_width': target(.2, .5, .18),
  'front.alar_bizygomatic': target(.23, .3, .05),
  'front.nose_height_alar_width': target(1.3, 1.7, .25),
  'front.ipsilateral_alar_angle': target(80, 100, 13),
  'front.jfa_iaa_deviation': target(0, 8, 6),
  'front.intercanthal_alar': target(.8, 1.2, .25),
  'front.nose_tip_midline': target(0, .015, .012),
  'front.inner_canthus_ala_residual': target(0, 5, 4),
  'front.mouth_alar': target(1.45, 1.75, .2),
  'front.ipd_mouth': target(.75, 1.05, .2),
  'front.lower_upper_lip': target(1.2, 1.7, .3),
  'front.mouth_corner_cant': target(0, 2.5, 2),
  'front.outer_canthus_mouth_residual': target(0, 10, 7),
  'front.global_asymmetry': target(0, 2.5, 2),
  'front.philtrum_midline': target(0, .015, .012),
  'front.chin_midline': target(0, .02, .015),
  'front.ear_protrusion_ratio': target(0, 12, 8),
  'front.ear_protrusion_angle': target(0, 20, 12),
  'side.forehead_slope': target(0, 15, 9),
  'side.nasofrontal_angle': target(115, 135, 12),
  'side.browridge_inclination': target(8, 25, 11),
  'side.orbital_vector': target(0, .035, .025),
  'side.z_angle': target(70, 85, 10),
  'side.facial_depth_height': target(.55, .75, .13),
  'side.convexity_nasion': target(165, 180, 10),
  'side.convexity_glabella': target(165, 180, 10),
  'side.total_convexity': target(135, 150, 10),
  'side.interior_midface_projection': target(45, 58, 9),
  'side.anterior_facial_depth': target(58, 72, 9),
  'side.nose_tip_rotation': target(20, 40, 12),
  'side.goode_projection': target(.55, .7, .1),
  'side.frankfort_tip': target(30, 45, 10),
  'side.nasal_depth_height': target(.55, .9, .22),
  'side.nasolabial_angle': target(90, 115, 15),
  'side.nasal_tip_angle': target(120, 140, 13),
  'side.nasomental_angle': target(120, 135, 10),
  'side.nasofacial_angle': target(30, 38, 6),
  'side.upper_lip_e_line': target(0, .04, .025),
  'side.lower_lip_e_line': target(0, .04, .025),
  'side.upper_lip_s_line': target(0, .035, .022),
  'side.lower_lip_s_line': target(0, .035, .022),
  'side.upper_lip_burstone': target(0, .03, .02),
  'side.lower_lip_burstone': target(0, .03, .02),
  'side.mentolabial_angle': target(120, 145, 15),
  'side.holdaway_h': target(0, .02, .015),
  'side.gonial_angle': target(115, 130, 10),
  'side.mandibular_plane': target(10, 28, 11),
  'side.ramus_mandible': target(.55, .8, .16),
  'side.gonion_mouth_offset': target(.08, .2, .08),
  'side.pogonion_recession': target(0, .03, .022),
  'side.submental_cervical_angle': target(95, 120, 15),
};

const CATEGORY_WEIGHTS: Record<string, number> = {
  front_vertical: .20,
  front_eyes: .20,
  front_nose: .15,
  front_mouth: .10,
  front_jaw: .20,
  front_symmetry: .15,
  side_forehead: .15,
  side_profile: .25,
  side_nose: .15,
  side_lips: .15,
  side_jaw: .30,
};

function presentationTarget(id: string, frame: PresentationFrame): Target | undefined {
  const base = ADULT_TARGETS[id];
  if (!base) return base;
  // Male/female reference selection affects only a small, declared subset.
  // Most harmony targets are shared, and every adjustment is versioned here.
  if (id === 'side.gonial_angle') return frame === 'male' ? target(112, 126, 9) : target(120, 134, 9);
  if (id === 'front.bigonial_bizygomatic') return frame === 'male' ? target(.86, .94, .06) : target(.79, .88, .06);
  if (id === 'side.nasolabial_angle') return frame === 'male' ? target(88, 105, 11) : target(95, 115, 12);
  if (id.startsWith('front.canthal_tilt_')) return frame === 'female' ? target(4, 12, 5) : target(1, 9, 5);
  return base;
}

const UNSCORED_METRICS: Record<string, string> = {
  'front.cupids_bow_peak_chord_depth': 'Descriptive image-plane geometry pending validation; no preferred adult target has been adopted.',
  'side.goode_projection': 'Projection proxy: the alar-groove anchor required by Goode is not captured.',
  'side.interior_midface_projection': 'Same landmark angle as facial convexity; excluded to avoid counting it twice.',
  'front.ear_protrusion_angle': 'A frontal photo cannot establish the anatomical ear protrusion angle.',
};

function scoreTargetValue(measurement: Measurement): number {
  // Keep signed profile positions in reports; existing provisional distance
  // targets refer to the magnitude, not to anterior/posterior direction.
  return measurement.unit === 'normalized_distance' && measurement.view === 'side'
    ? Math.abs(measurement.value!) : measurement.value!;
}

export function continuousMetricScore(
  value: number,
  preferredRange: [number, number],
  sigma: number,
  optimum = (preferredRange[0] + preferredRange[1]) / 2,
): number {
  const [low, high] = preferredRange;
  const safeOptimum = Math.max(low, Math.min(high, optimum));
  if (value >= low && value <= high) {
    const edgeDistance = value <= safeOptimum ? safeOptimum - low : high - safeOptimum;
    const normalized = edgeDistance > 0 ? Math.abs(value - safeOptimum) / edgeDistance : 0;
    return 10 - 2 * normalized ** 2;
  }
  const distance = value < low ? low - value : value - high;
  return 8 * Math.exp(-.5 * (distance / Math.max(sigma, .0001)) ** 2);
}

function weightedAverage(values: Array<{ value: number; weight: number }>): number | null {
  const totalWeight = values.reduce((sum, item) => sum + item.weight, 0);
  if (!totalWeight) return null;
  return values.reduce((sum, item) => sum + item.value * item.weight, 0) / totalWeight;
}

export function scoreMeasurements(
  measurements: Measurement[],
  frame: PresentationFrame,
  captureQuality: Record<'front' | 'side', CaptureQuality>,
  options: { allowQualityOverride?: boolean } = {},
): { measurements: Measurement[]; scores: ScoreBreakdown } {
  const catalogue = [...measurementDefinitionsFor('front'), ...measurementDefinitionsFor('side')];
  const scoredMeasurements: Measurement[] = catalogue.map((definition) => {
    const matches = measurements.filter((measurement) => measurement.id === definition.id);
    const original = matches.length === 1 ? matches[0] : undefined;
    const { score: _oldScore, preferredRange: _oldRange, scoringExcludedReason: _oldExclusion, ...raw } = original ?? {} as Measurement;
    const measurement: Measurement = {
      ...raw, id: definition.id, label: definition.label, category: definition.category, view: definition.view,
      unit: definition.unit, targetConfigVersion: TARGET_CONFIG_VERSION,
      value: original && original.value !== null && Number.isFinite(original.value) ? original.value : null,
      confidence: original && Number.isFinite(original.confidence) && original.confidence >= 0 && original.confidence <= 1 ? original.confidence : 0,
      ...(!original ? { unavailableReason: matches.length > 1 ? 'Duplicate measurement IDs' : 'Missing measurement' } : {}),
    };
    if (UNSCORED_METRICS[measurement.id]) return { ...measurement, scoringExcludedReason: UNSCORED_METRICS[measurement.id] };
    const metricTarget = presentationTarget(measurement.id, frame);
    if (!metricTarget || measurement.value === null || measurement.confidence < .35) return { ...measurement };
    return {
      ...measurement,
      preferredRange: metricTarget.range,
      score: Number(continuousMetricScore(scoreTargetValue(measurement), metricTarget.range, metricTarget.sigma, metricTarget.optimum).toFixed(3)),
    };
  });
  const scoredCatalogue = scoredMeasurements.filter((item) => !item.scoringExcludedReason);
  const available = scoredCatalogue.filter((item) => item.value !== null && item.confidence >= .35 && Number.isFinite(item.score));
  const coverage = scoredCatalogue.length ? available.length / scoredCatalogue.length : 0;
  const categoryScores: Record<string, number | null> = {};
  const categoryCoverage: Record<string, number> = {};
  for (const category of Object.keys(CATEGORY_WEIGHTS)) {
    const all = scoredCatalogue.filter((item) => item.category === category);
    const valid = all.filter((item) => item.score !== undefined && item.confidence >= .35);
    categoryCoverage[category] = all.length ? valid.length / all.length : 0;
    categoryScores[category] = weightedAverage(valid.map((item) => ({ value: item.score!, weight: item.confidence })));
  }
  const frontScore = weightedAverage(
    Object.entries(categoryScores)
      .filter(([category, value]) => category.startsWith('front_') && value !== null)
      .map(([category, value]) => ({ value: value!, weight: CATEGORY_WEIGHTS[category] })),
  );
  const sideScore = weightedAverage(
    Object.entries(categoryScores)
      .filter(([category, value]) => category.startsWith('side_') && value !== null)
      .map(([category, value]) => ({ value: value!, weight: CATEGORY_WEIGHTS[category] })),
  );
  const criticalCoveragePass = Object.values(categoryCoverage).every((value) => value >= .70);
  const capturePass = captureQuality.front.passed && captureQuality.side.passed;
  const qualityOverride = !capturePass && options.allowQualityOverride === true;
  const assessView = (view: ViewKind, rawScore: number | null): ViewScoreBreakdown => {
    const all = scoredCatalogue.filter((item) => item.view === view);
    const valid = available.filter((item) => item.view === view);
    const viewCoverage = all.length ? valid.length / all.length : 0;
    const categoryPass = Object.entries(categoryCoverage).filter(([category]) => category.startsWith(`${view}_`)).every(([, value]) => value >= .70);
    const mapped = viewCoverage >= .85 && categoryPass && rawScore !== null;
    const overridden = !captureQuality[view].passed && options.allowQualityOverride === true;
    const qualityPass = captureQuality[view].passed || overridden;
    const meanConfidence = valid.length ? valid.reduce((sum, item) => sum + item.confidence, 0) / valid.length : 0;
    return {
      score: mapped && qualityPass ? Number(rawScore!.toFixed(2)) : null,
      coverage: Number(viewCoverage.toFixed(3)),
      confidence: Number((meanConfidence * viewCoverage * (.65 + .35 * captureQuality[view].confidence) * (overridden ? .55 : 1)).toFixed(3)),
      qualityOverride: overridden,
      ...(!mapped ? { unavailableReason: 'coverage' as const } : !qualityPass ? { unavailableReason: 'capture-quality' as const } : {}),
    };
  };
  const viewScores = { front: assessView('front', frontScore), side: assessView('side', sideScore) };
  const eligible = (capturePass || qualityOverride) && coverage >= .85 && criticalCoveragePass
    && viewScores.front.score !== null && viewScores.side.score !== null;
  const geometryScore = eligible ? (frontScore! + sideScore!) / 2 : null;
  const meanMeasurementConfidence = available.length
    ? available.reduce((sum, item) => sum + item.confidence, 0) / available.length
    : 0;
  const qualityConfidence = (captureQuality.front.confidence + captureQuality.side.confidence) / 2;
  const confidence = Math.max(0, Math.min(1, meanMeasurementConfidence * coverage * (.65 + .35 * qualityConfidence) * (qualityOverride ? .55 : 1)));
  const uncertainty = geometryScore === null ? null : Math.max(.15, 1.25 * (1 - confidence));
  return {
    measurements: scoredMeasurements,
    scores: {
      geometryScore: geometryScore === null ? null : Number(geometryScore.toFixed(2)),
      qualityOverride,
      confidence: Number(confidence.toFixed(3)),
      confidenceBand: geometryScore === null || uncertainty === null
        ? null
        : [Number(Math.max(0, geometryScore - uncertainty).toFixed(2)), Number(Math.min(10, geometryScore + uncertainty).toFixed(2))],
      coverage: Number(coverage.toFixed(3)),
      frontScore: viewScores.front.score,
      sideScore: viewScores.side.score,
      viewScores,
      categoryScores: Object.fromEntries(Object.entries(categoryScores).map(([key, value]) => [key, value === null ? null : Number(value.toFixed(2))])),
      categoryCoverage,
      scoringVersion: SCORING_VERSION,
      appearanceScoringVersion: COMMUNITY_PSL_VERSION,
    },
  };
}

export function communityPslBreakdown(geometryScore: number, assessment: AppearanceAssessment, version = COMMUNITY_PSL_VERSION): CommunityPslBreakdown {
  // Harmony is deterministic; Misc, Angularity, and Dimorphism remain AI-assessed.
  const pillars = [
    geometryScore,
    assessment.skinAndGrooming,
    assessment.angularity,
    assessment.presentationFit,
  ];
  const weightedBase = COMMUNITY_PSL_WEIGHTS.harmony * geometryScore
    + COMMUNITY_PSL_WEIGHTS.misc * assessment.skinAndGrooming
    + COMMUNITY_PSL_WEIGHTS.angularity * assessment.angularity
    + COMMUNITY_PSL_WEIGHTS.dimorphism * assessment.presentationFit;
  const spread = Math.max(...pillars) - Math.min(...pillars);
  // v1 could decrease the total when its strongest component improved.
  // v2 = half weighted mean + half weakest pillar, monotone in every input.
  // Keep v1 available solely for interpreting existing saved analyses.
  const balancePenalty = version === 'community-psl-v1'
    ? .5 * spread : .5 * Math.max(0, weightedBase - Math.min(...pillars));
  const finalScore = Math.max(0, Math.min(10, weightedBase - balancePenalty));

  return {
    weightedBase,
    spread,
    balancePenalty,
    finalScore: Number(finalScore.toFixed(2)),
  };
}

export function combineAppearanceScore(geometryScore: number, assessment: AppearanceAssessment, version = COMMUNITY_PSL_VERSION): number {
  return communityPslBreakdown(geometryScore, assessment, version).finalScore;
}
