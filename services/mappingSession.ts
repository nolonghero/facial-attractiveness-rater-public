import type { CaptureQuality, LandmarkSet, ViewKind } from '../types';
import { migrateLandmarkSetToCurrentSchema } from './landmarkSchema';
import { prepareLandmarksForReview } from './mappingGuide';

interface MappingImage {
  dataUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  normalizationTransform: number[];
}
interface MappingOutput {
  landmarks: LandmarkSet;
  quality: CaptureQuality;
  warning?: string;
}

/** Callers invalidate only the replaced view's landmarks when accepting a photo. */
export async function prepareMappingView(
  view: ViewKind,
  image: MappingImage,
  retained: LandmarkSet | null,
  quality: CaptureQuality | undefined,
  detect: (view: ViewKind, dataUrl: string) => Promise<MappingOutput>,
): Promise<MappingOutput> {
  if (retained && quality) {
    return { landmarks: migrateLandmarkSetToCurrentSchema(retained).set, quality };
  }
  const detected = await detect(view, image.dataUrl);
  return {
    ...detected,
    landmarks: prepareLandmarksForReview({
      ...detected.landmarks,
      imageWidth: image.sourceWidth,
      imageHeight: image.sourceHeight,
      normalizationTransform: image.normalizationTransform,
    }),
  };
}
