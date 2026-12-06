import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
import { generateRatingWithGemini } from '../services/geminiCore.js';
import { generateAppearanceAssessment } from '../services/appearanceCore.js';
import { combineAppearanceScore, scoreMeasurements, SCORING_VERSION } from '../services/scoringEngine.js';
import { MEASUREMENT_FORMULA_VERSION, TARGET_CONFIG_VERSION, measurementDefinitionsFor } from '../services/measurementEngine.js';
import type { CaptureQuality, Measurement, PresentationFrame } from '../types.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    if (!req.body || typeof req.body !== 'object') return res.status(400).json({ error: 'A JSON request body is required.' });
    const { frontImage, sideImage, language = 'en' } = req.body;

    if (req.body.version === 2) {
      const {
        measurements,
        captureQuality,
        presentationFrame,
        adultOnlyConfirmed,
        scoringVersion,
        targetConfigVersion,
        appearanceConsent,
        allowQualityOverride,
      } = req.body as {
        measurements: Measurement[];
        captureQuality: Record<'front' | 'side', CaptureQuality>;
        presentationFrame: PresentationFrame;
        adultOnlyConfirmed: boolean;
        scoringVersion: string;
        targetConfigVersion: string;
        appearanceConsent?: boolean;
        allowQualityOverride?: boolean;
      };
      const catalogue = [...measurementDefinitionsFor('front'), ...measurementDefinitionsFor('side')];
      const measurementsValid = Array.isArray(measurements) && measurements.length === catalogue.length
        && new Set(measurements.map((measurement) => measurement?.id)).size === catalogue.length
        && measurements.every((measurement) =>
        measurement
        && catalogue.some((definition) => definition.id === measurement.id && definition.category === measurement.category
          && definition.unit === measurement.unit && definition.view === measurement.view)
        && measurement.targetConfigVersion === TARGET_CONFIG_VERSION
        && measurement.formulaVersion === MEASUREMENT_FORMULA_VERSION
        && (measurement.value === null || Number.isFinite(measurement.value))
        && Number.isFinite(measurement.confidence) && measurement.confidence >= 0 && measurement.confidence <= 1);
      const qualityValid = (['front', 'side'] as const).every((view) => {
        const quality = captureQuality?.[view];
        return quality?.view === view && typeof quality.passed === 'boolean'
          && Number.isFinite(quality.confidence) && quality.confidence >= 0 && quality.confidence <= 1
          && Array.isArray(quality.checks);
      });
      if (
        !measurementsValid
        || !qualityValid
        || !['male', 'female'].includes(presentationFrame)
        || adultOnlyConfirmed !== true
        || scoringVersion !== SCORING_VERSION
        || targetConfigVersion !== TARGET_CONFIG_VERSION
        || (allowQualityOverride !== undefined && typeof allowQualityOverride !== 'boolean')
      ) {
        return res.status(400).json({ error: 'Invalid or version-mismatched v2 geometry payload.' });
      }

      const scored = scoreMeasurements(measurements, presentationFrame, captureQuality, { allowQualityOverride });
      const geometryResponse = {
        version: 2,
        measurements: scored.measurements,
        scores: scored.scores,
      };
      const hasImages = Boolean(frontImage || sideImage);
      if (!hasImages) return res.status(200).json(geometryResponse);
      if (!appearanceConsent) {
        return res.status(400).json({ error: 'Separate appearance-image consent is required.' });
      }
      if (!frontImage?.base64 || !sideImage?.base64 || frontImage.base64.length < 100 || sideImage.base64.length < 100) {
        return res.status(400).json({ error: 'Both adult appearance-analysis images are required.' });
      }
      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: 'Server configuration error: GEMINI_API_KEY environment variable is missing on Vercel Dashboard.' });
      }
      const ai = new GoogleGenAI({ apiKey });
      const appearance = await generateAppearanceAssessment(ai, {
        frontImage,
        sideImage,
        geometryScore: scored.scores.geometryScore,
        measurements: scored.measurements,
        presentationFrame,
        language,
      });
      return res.status(200).json({
        ...geometryResponse,
        appearance,
        scores: {
          ...scored.scores,
          ...(scored.scores.geometryScore === null
            ? {}
            : { appearanceScore: combineAppearanceScore(scored.scores.geometryScore, appearance) }),
        },
      });
    }

    if (!frontImage?.base64 || !sideImage?.base64 || frontImage.base64.length < 100 || sideImage.base64.length < 100) {
      return res.status(400).json({ error: 'Missing or invalid frontImage/sideImage data.' });
    }
    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Server configuration error: GEMINI_API_KEY environment variable is missing on Vercel Dashboard.' });
    }
    const ai = new GoogleGenAI({ apiKey });
    const result = await generateRatingWithGemini(ai, frontImage, sideImage, language);

    return res.status(200).json(result);
  } catch (error) {
    console.error('Error in /api/rate serverless proxy:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown server error';
    return res.status(500).json({ error: errorMessage });
  }
}
