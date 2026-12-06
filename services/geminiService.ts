import { GoogleGenAI } from "@google/genai";
import type { AppearanceAssessment, CaptureQuality, Measurement, PresentationFrame, RatingResult, ScoreBreakdown } from '../types';
import { generateRatingWithGemini } from './geminiCore.js';
import { generateAppearanceAssessment } from './appearanceCore.js';
import { combineAppearanceScore, SCORING_VERSION } from './scoringEngine.js';
import { TARGET_CONFIG_VERSION } from './measurementEngine.js';

export async function rateImages(
    frontImage: { base64: string; mimeType: string },
    sideImage: { base64: string; mimeType: string },
    language: 'en' | 'vi' = 'en'
): Promise<RatingResult> {
  // When running on production (Vercel), call our secure serverless backend proxy (/api/rate)
  // so the API key is never exposed to the client browser.
  if (import.meta.env.PROD) {
    const response = await fetch('/api/rate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ frontImage, sideImage, language })
    });
    if (!response.ok) {
      let errorMsg = `Server Error: ${response.status}`;
      try {
        const text = await response.text();
        try {
          const json = JSON.parse(text);
          if (json.error) errorMsg = json.error;
        } catch {
          if (text && text.length < 300) errorMsg = `${errorMsg} (${text.trim()})`;
        }
      } catch {}
      throw new Error(errorMsg);
    }
    return await response.json();
  }

  // When running locally (`npm run dev`), call direct using local environment variable
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || process.env.GEMINI_API_KEY });
  return await generateRatingWithGemini(ai, frontImage, sideImage, language);
}

export async function rateAppearance(input: {
  frontImage: { base64: string; mimeType: string };
  sideImage: { base64: string; mimeType: string };
  geometryScore: number | null;
  measurements: Measurement[];
  captureQuality: Record<'front' | 'side', CaptureQuality>;
  presentationFrame: PresentationFrame;
  language: 'en' | 'vi';
  allowQualityOverride?: boolean;
}): Promise<{ appearance: AppearanceAssessment; appearanceScore?: number; scores?: ScoreBreakdown; measurements?: Measurement[] }> {
  if (import.meta.env.PROD) {
    const response = await fetch('/api/rate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version: 2,
        ...input,
        adultOnlyConfirmed: true,
        appearanceConsent: true,
        scoringVersion: SCORING_VERSION,
        targetConfigVersion: TARGET_CONFIG_VERSION,
      }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || `Server Error: ${response.status}`);
    }
    const payload = await response.json();
    return {
      appearance: payload.appearance,
      appearanceScore: payload.scores.appearanceScore,
      scores: payload.scores,
      measurements: payload.measurements,
    };
  }
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || process.env.GEMINI_API_KEY });
  const appearance = await generateAppearanceAssessment(ai, input);
  return {
    appearance,
    appearanceScore: input.geometryScore === null ? undefined : combineAppearanceScore(input.geometryScore, appearance),
  };
}
