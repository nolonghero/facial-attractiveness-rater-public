import { GoogleGenAI, Type } from '@google/genai';
import type { AppearanceAssessment, Measurement, PresentationFrame } from '../types';

export const APPEARANCE_MODEL = 'gemini-3.1-flash-lite';
export const APPEARANCE_PROMPT_VERSION = 'appearance-rubric-v2.3.0';

const appearanceSchema = {
  type: Type.OBJECT,
  properties: {
    angularity: { type: Type.NUMBER },
    presentationFit: { type: Type.NUMBER },
    skinAndGrooming: { type: Type.NUMBER },
    summary: { type: Type.STRING },
    evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
    visibleIndicators: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          status: { type: Type.STRING, enum: ['positive', 'neutral', 'attention'] },
          observation: { type: Type.STRING },
        },
        required: ['label', 'status', 'observation'],
      },
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
    verdict: { type: Type.STRING },
  },
  required: ['angularity', 'presentationFit', 'skinAndGrooming', 'summary', 'evidence', 'visibleIndicators', 'strengths', 'improvements', 'verdict'],
};

const clampScore = (value: unknown): number => Math.max(0, Math.min(10, Number(value) || 0));

export async function generateAppearanceAssessment(
  ai: GoogleGenAI,
  input: {
    frontImage: { base64: string; mimeType: string };
    sideImage: { base64: string; mimeType: string };
    geometryScore: number | null;
    measurements: Measurement[];
    presentationFrame: PresentationFrame;
    language: 'en' | 'vi';
  },
): Promise<AppearanceAssessment> {
  const measurementEvidence = input.measurements
    .filter((measurement) => measurement.value !== null)
    .map(({ id, value, unit, confidence }) => ({ id, value, unit, confidence }));
  const targetLanguage = input.language === 'vi' ? 'Vietnamese' : 'English';
  const response = await ai.models.generateContent({
    model: APPEARANCE_MODEL,
    contents: {
      parts: [
        {
          text: `You are providing an explicitly subjective adult appearance assessment. The user has confirmed they are an adult and selected a ${input.presentationFrame} reference.

The deterministic geometric harmony score is ${input.geometryScore === null ? 'unavailable because capture quality or measurement coverage did not pass' : `${input.geometryScore.toFixed(2)}/10`}. Geometric measurements were calculated locally from user-verified landmarks and are supplied below. Use them as evidence when available, but never recalculate, contradict, replace, or fabricate geometric measurements.

Score only three bounded visual rubrics from 0 to 10. They are subjective visual estimates, not scientific measurements:
1. skinAndGrooming (Misc): visible complexion evenness, eye-area clarity, grooming, hair presentation, and soft-tissue presentation, noting lighting, makeup, filter, and image-quality uncertainty;
2. angularity: visible bone definition and contour clarity, discounting lighting tricks;
3. presentationFit (Dimorphism): visible facial traits in relation to the user-selected ${input.presentationFrame} adult reference only. Do not infer gender identity, and do not score against the other reference frame.

Also return:
- 3-6 visibleIndicators covering only photograph-visible wellness/presentation signals such as complexion evenness, visible redness, under-eye appearance, puffiness, eye clarity, lip dryness, and grooming. Each indicator must be positive, neutral, or attention. These are non-diagnostic observations: never name a disease, disorder, deficiency, or medical condition and never infer internal health.
- 2-4 strengths.
- 3-6 specific, practical, non-surgical improvement priorities covering the highest-impact grooming, skin-presentation, hair, posture/expression, photography, or other realistically changeable factors visible in the supplied images. Do not recommend changing immutable anatomy as if it were a routine.
- a concise direct verdict.

Write all prose in ${targetLanguage}. Be candid and evidence-based without insults. Avoid diagnostic claims, surgical recommendations, percentile claims, celebrity comparisons, or assertions that attractiveness is scientifically objective. Provide 2-6 short evidence statements. If geometry is unavailable, state that the AI pillars remain visual estimates and do not invent a harmony score.`,
        },
        { text: JSON.stringify(measurementEvidence) },
        { inlineData: { data: input.frontImage.base64, mimeType: input.frontImage.mimeType } },
        { inlineData: { data: input.sideImage.base64, mimeType: input.sideImage.mimeType } },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: appearanceSchema,
      temperature: 0,
      seed: 42,
    },
  });
  const parsed = JSON.parse(response.text.trim());
  const indicators = Array.isArray(parsed.visibleIndicators) ? parsed.visibleIndicators.slice(0, 6).map((indicator: Record<string, unknown>) => ({
    label: String(indicator.label || ''),
    status: ['positive', 'neutral', 'attention'].includes(String(indicator.status))
      ? String(indicator.status) as 'positive' | 'neutral' | 'attention'
      : 'neutral',
    observation: String(indicator.observation || ''),
  })) : [];
  return {
    angularity: clampScore(parsed.angularity),
    presentationFit: clampScore(parsed.presentationFit),
    skinAndGrooming: clampScore(parsed.skinAndGrooming),
    summary: String(parsed.summary || ''),
    evidence: Array.isArray(parsed.evidence) ? parsed.evidence.map(String).slice(0, 6) : [],
    visibleIndicators: indicators,
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String).slice(0, 4) : [],
    improvements: Array.isArray(parsed.improvements) ? parsed.improvements.map(String).slice(0, 6) : [],
    verdict: String(parsed.verdict || ''),
    modelVersion: APPEARANCE_MODEL,
    promptVersion: APPEARANCE_PROMPT_VERSION,
  };
}
