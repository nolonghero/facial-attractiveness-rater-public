// Defined the comprehensive RatingResult and PSL criteria interfaces for type safety and clarity.

export interface FeatureMeasurement {
  name: string;
  measurement: string;
  idealRange: string;
  isIdeal: boolean;
  comment: string;
}

export interface AnalysisSection {
  sectionName: string;
  features: FeatureMeasurement[];
}

export interface PslCriteria {
  misc: number;
  dimorphism: number;
  angularity: number;
  harmony: number;
}

export interface RatingResult {
  genderDetected: 'Male' | 'Female';
  frontScore: number;
  sideScore: number;
  totalScore: number;
  percentile: number;
  isImageInvalid?: boolean;
  warningDisclaimer?: string;
  /** One short sentence when photos are gradable but sub-ideal (≤~20% of analyses); empty otherwise. */
  angleNote?: string;
  summary: string;
  pslCriteria: PslCriteria;
  finalVerdict: string;
  relevantAdvice: string[];
  detailedAnalysis: AnalysisSection[];
}

// Precision mapping v2 -------------------------------------------------------

export type ViewKind = 'front' | 'side';
export type LandmarkSource = 'automatic' | 'contour' | 'manual' | 'template';
export type ProfileDirection = 'left' | 'right';
export type PresentationFrame = 'male' | 'female';
/** Retained only for legacy history and benchmark stratification. Current analyses are adult-only. */
export type AgeBand = 'under-6' | '6-9' | '10-12' | '13-15' | '16-17' | '18-39' | '40-59' | '60-plus';
export type MeasurementUnit = 'ratio' | 'percent' | 'degree' | 'normalized_distance';
export type LandmarkReviewState = 'pending' | 'confirmed' | 'adjusted' | 'unavailable';

export interface LandmarkPoint {
  id: string;
  view: ViewKind;
  x: number;
  y: number;
  z?: number;
  confidence: number;
  source: LandmarkSource;
  visible: boolean;
  locked: boolean;
  /** Optional so legacy v2 history remains readable without migration. */
  reviewState?: LandmarkReviewState;
  /** A moved point still needs Save & next before it counts as reviewed. */
  pendingConfirmation?: boolean;
}

export interface LandmarkSet {
  schemaVersion: string;
  imageWidth: number;
  imageHeight: number;
  /** Row-major 3×3 source-pixel → upright analysis-pixel transform. */
  normalizationTransform: number[];
  points: LandmarkPoint[];
  rawMesh?: Array<{ x: number; y: number; z?: number }>;
  topology?: Array<[number, number]>;
  profileDirection?: ProfileDirection;
  verified: boolean;
}

export interface QualityCheck {
  id: 'face-size' | 'pose' | 'pitch' | 'roll' | 'expression' | 'exposure' | 'sharpness' | 'landmarks' | 'occlusion';
  passed: boolean;
  value?: number;
  message: string;
  severity?: 'blocking' | 'caution' | 'info';
}

export interface CaptureQuality {
  view: ViewKind;
  yaw: number | null;
  pitch: number | null;
  roll: number | null;
  faceHeightPixels: number | null;
  confidence: number;
  passed: boolean;
  checks: QualityCheck[];
}

export interface Measurement {
  id: string;
  label: string;
  category: string;
  view: ViewKind;
  value: number | null;
  unit: MeasurementUnit;
  confidence: number;
  targetConfigVersion: string;
  score?: number;
  preferredRange?: [number, number];
  unavailableReason?: string;
  formulaVersion?: string;
  landmarkIds?: string[];
  normalizationBasis?: 'interpupillary_width' | 'facial_height';
  scoringExcludedReason?: string;
}

export interface ViewScoreBreakdown {
  score: number | null;
  coverage: number;
  confidence: number;
  qualityOverride: boolean;
  unavailableReason?: 'coverage' | 'capture-quality';
}

export interface ScoreBreakdown {
  geometryScore: number | null;
  /** True when the user explicitly calculated despite failed capture checks. */
  qualityOverride?: boolean;
  appearanceScore?: number;
  appearanceScoringVersion?: string;
  confidence: number;
  confidenceBand: [number, number] | null;
  coverage: number;
  frontScore: number | null;
  sideScore: number | null;
  viewScores?: Record<ViewKind, ViewScoreBreakdown>;
  categoryScores: Record<string, number | null>;
  categoryCoverage?: Record<string, number>;
  scoringVersion: string;
}

export interface AppearanceAssessment {
  angularity: number;
  presentationFit: number;
  skinAndGrooming: number;
  summary: string;
  evidence: string[];
  visibleIndicators: Array<{
    label: string;
    status: 'positive' | 'neutral' | 'attention';
    observation: string;
  }>;
  strengths: string[];
  improvements: string[];
  verdict: string;
  modelVersion: string;
  promptVersion: string;
}

export interface AnalysisResultV2 {
  /** Immutable language snapshot from when this analysis was requested. */
  resultLanguage?: 'en' | 'vi';
  version: 2;
  adultOnlyConfirmed: true;
  presentationFrame: PresentationFrame;
  captureQuality: Record<ViewKind, CaptureQuality>;
  landmarks: Record<ViewKind, LandmarkSet>;
  measurements: Measurement[];
  scores: ScoreBreakdown;
  appearance?: AppearanceAssessment;
  appearanceUnavailableReason?: string;
  narrative?: string;
  createdAt: number;
}
