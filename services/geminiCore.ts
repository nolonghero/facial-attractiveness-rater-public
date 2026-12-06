import { GoogleGenAI, Type } from "@google/genai";
import type { RatingResult } from '../types';

export const femaleParams = `
[FRONT PROFILE CRITERIA]
- Forehead / Upper Third: Facial thirds (30.6–36%), Forehead width to height ratio (2.0–2.3), Bitemporal to Bizygomatic ratio (0.84–0.95)
- Eyes & Brows: Interpupillary distance (0.46–0.47, perfect 0.465), Eye space ratio (0.95–1.05), Palpebral fissure length (Eye aspect ratio) (1:2.8–1:3.6), Canthal tilt (4–6°, 6–10° acceptable), Brow tilt (5–13°), Eyebrows setness (90% ≤ x ≤ 94%), Eye–mouth–eye angle (45–49°), Intercanthal angle to Jaw frontal angle (84.5–95°)
- Midface / Nose Region: Midface ratio (0.95–1.05, perfect 1:1), Nose to Bizygomatic ratio (0.23–0.26), Nose height to width ratio (1.3–1.45), Nasal tip projection (nasofrontal angle) (35–40°), Bony width alar base (70–80%)
- Mouth / Lower Midface: Mouth to nose ratio (1.5–1.62), Lower lips to upper lips (1.2–1.45, perfect 1.55–1.62), Vertical alignment: inner eye → nostril edge (straight line ideal), Diagonal alignment: outer eye → mouth corner (slight up)
- Chin & Jaw / Lower Third: Lower third proportions (30–34%), Nose to chin ratio (0.85–0.95, perfect 0.9–1.0), Chin to philtrum ratio (1:2–1:2.5), Bigonial width (0.81–0.86), Lower full face ratio (0.58–0.63, perfect 0.618), Neck width (0.95–1.00)
- Overall Balance: Facial width to height ratio (1.85–2.00), Total facial width to height ratio (1.33–1.38), Cheekbones setness (81–100%), Symmetry (90–100%)

[SIDE PROFILE GOLDEN RATIO EVALUATION SYSTEM - FEMALE]
- Forehead & Upper Profile:
  * Forehead Slope Angle: Target 0° – 5° (Vertical, rounded, and smooth)
  * Glabella / Brow Ridge Depth: Target Flat / Flat-smooth transition (No brow ridge bone)
  * Nasofrontal Angle: Target 120° – 135° (Softer, wider, continuous curve)
- Orbit & Periorbital Depth:
  * Orbital Vector Type: Target Positive (Prevents hollow under-eye/dark circles)
  * Eyebrow Position (Lateral View): Target Sits completely above the supraorbital rim
  * Suprameatal Apex Depth: Target Shallow (Smooth, seamless lateral transition)
  * Lateral Canthal Position: Target Flush or slightly forward for a wider appearance
- Midface Projection & Nose:
  * Nasal Ridge Profile: Target Slightly concave (Button / Ski-slope aesthetic)
  * Nasolabial Angle: Target 95° – 105° (Slightly upturned, feminine tip)
  * Subnasale Projection (Maxilla): Target Moderate forward growth (Clean, no alveolar protrusion)`;

export const maleParams = `
[FRONT PROFILE CRITERIA]
- Forehead / Upper Third: Facial thirds (30.6–36%), Forehead width to height ratio (2.35–2.55), Bitemporal to Bizygomatic ratio (0.84–0.95)
- Eyes & Brows: Interpupillary distance (0.46–0.47, perfect 0.465), Eye space ratio (0.95–1.05), Palpebral fissure length (Eye aspect ratio) (1:2.8–1:3.6), Canthal tilt (4–6°, 6–10° acceptable), Brow tilt (5–13°), Eyebrows setness (90% ≤ x ≤ 94%), Eye–mouth–eye angle (45–49°), Intercanthal angle to Jaw frontal angle (84.5–95°)
- Midface / Nose Region: Midface ratio (0.95–1.05, perfect 1:1), Nose to Bizygomatic ratio (0.23–0.26), Nose height to width ratio (1.4–1.6), Nasal tip projection (nasofrontal angle) (33–37°), Bony width alar base (70–80%)
- Mouth / Lower Midface: Mouth to nose ratio (1.5–1.62), Lower lips to upper lips (1.4–1.6, perfect 1.55–1.62), Vertical alignment: inner eye → nostril edge (straight line ideal), Diagonal alignment: outer eye → mouth corner (slight up)
- Chin & Jaw / Lower Third: Lower third proportions (30–34%), Nose to chin ratio (0.95–1.05, perfect 1.0), Chin to philtrum ratio (1:2–1:2.5, 1:2.5–1:2.75 acceptable), Bigonial width (0.86–0.92), Lower full face ratio (0.62–0.66, perfect 0.618), Neck width (0.95–1.00)
- Overall Balance: Facial width to height ratio (1.9–2.05), Total facial width to height ratio (1.33–1.38), Cheekbones setness (81–100%), Symmetry (90–100%)

[SIDE PROFILE GOLDEN RATIO EVALUATION SYSTEM - MALE]
- Forehead & Upper Profile:
  * Forehead Slope Angle: Target 10° – 15° (Masculine backward slope)
  * Glabella / Brow Ridge Depth: Target Prominent (Creates deep-set eye appearance)
  * Nasofrontal Angle: Target 115° – 130° (Sharp, angular bridge transition)
- Orbit & Periorbital Depth:
  * Orbital Vector Type: Target Strongly Positive (Maxilla fully supports the eye)
  * Eyebrow Position (Lateral View): Target Sits low, level with or below the supraorbital rim
  * Suprameatal Apex Depth: Target Deep (Creates high-contrast temple definition)
  * Lateral Canthal Position: Target Deep-set, well-supported by lateral orbital rim
- Midface Projection & Nose:
  * Nasal Ridge Profile: Target Straight (Dorsal plane) or slight dorsal hump
  * Nasolabial Angle: Target 90° – 95° (Sharp, straight masculine nasal tip)
  * Subnasale Projection (Maxilla): Target High forward growth (Sn-point is prominent)`;

export const responseSchema = {
  type: Type.OBJECT,
  properties: {
    genderDetected: { type: Type.STRING, enum: ['Male', 'Female'] },
    frontScore: { type: Type.NUMBER },
    sideScore: { type: Type.NUMBER },
    totalScore: { type: Type.NUMBER },
    percentile: { type: Type.NUMBER },
    isImageInvalid: { type: Type.BOOLEAN },
    warningDisclaimer: { type: Type.STRING },
    angleNote: { type: Type.STRING },
    summary: { type: Type.STRING },
    pslCriteria: {
      type: Type.OBJECT,
      properties: {
        misc: { type: Type.NUMBER },
        dimorphism: { type: Type.NUMBER },
        angularity: { type: Type.NUMBER },
        harmony: { type: Type.NUMBER },
      },
      required: ['misc', 'dimorphism', 'angularity', 'harmony'],
    },
    finalVerdict: { type: Type.STRING },
    relevantAdvice: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    detailedAnalysis: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sectionName: { type: Type.STRING },
          features: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                measurement: { type: Type.STRING },
                idealRange: { type: Type.STRING },
                isIdeal: { type: Type.BOOLEAN },
                comment: { type: Type.STRING },
              },
              required: ['name', 'measurement', 'idealRange', 'isIdeal', 'comment'],
            },
          },
        },
        required: ['sectionName', 'features'],
      },
    },
  },
  required: ['genderDetected', 'frontScore', 'sideScore', 'totalScore', 'percentile', 'summary', 'pslCriteria', 'finalVerdict', 'relevantAdvice', 'detailedAnalysis'],
};

export async function generateRatingWithGemini(
    ai: GoogleGenAI,
    frontImage: { base64: string; mimeType: string },
    sideImage: { base64: string; mimeType: string },
    language: 'en' | 'vi' = 'en'
): Promise<RatingResult> {
  const frontImagePart = { inlineData: { data: frontImage.base64, mimeType: frontImage.mimeType } };
  const sideImagePart = { inlineData: { data: sideImage.base64, mimeType: sideImage.mimeType } };

  const targetLang = language === 'vi' ? 'Vietnamese' : 'English';
  const langInstruction = `
LANGUAGE RULES (STRICT):
- ALWAYS in English, exactly as spelled in the feature list below (these are machine-matched keys): sectionName, feature name, idealRange, measurement, genderDetected.
- In ${targetLang}: summary, finalVerdict, every relevantAdvice item, every feature comment, angleNote.${language === 'vi' ? ' Keep core PSL jargon (canthal tilt, forward growth, hunter eyes, mogs, gonial angle, philtrum...) in English inside Vietnamese sentences, the way Vietnamese looksmaxxing forums write.' : ''}`;

  const textPart = {
    text: `You are an elite, brutally honest PSL (Looksmaxxing / Facial Aesthetics Forum) analyst and cephalometric specialist. Your job is to perform an uncompromising, highly precise mathematical and geometric evaluation of the subject based on their front and side profile photos. DO NOT sugarcoat scores or make evaluations "for fun". Be objective, analytical, and ruthless in your precision.${langInstruction}

NON-NEGOTIABLE JUDGING PRINCIPLES:
- **IDENTITY BLINDNESS (anti-celebrity bias)**: If you recognize the subject (celebrity, model, influencer, public figure), that recognition MUST NOT move any number in any direction. There is no reputation prior. You score only the pixels of THESE two photos. A famous face photographed at a mediocre angle scores mediocre. Never let "this person is considered attractive" substitute for measurement.
- **MAKEUP & FILTER NORMALIZATION**: You score bone structure and true proportions, not cosmetics. Actively detect and discount: drawn/filled eyebrows, eyeliner/lash work exaggerating canthal tilt and eye size, nose/cheek contouring shadows, overlined lips, foundation hiding skin texture, and app-based smoothing/reshaping filters. Where makeup obscures a measurement, estimate the underlying anatomy and say so in that feature's comment. Makeup/grooming may influence ONLY the 'misc' criterion, and by at most ±0.5. If you suspect a beautification filter or heavy retouching, state it in angleNote.
- **NO LAZY GRADING**: Every one of the 40 features must be measured by actually inspecting these images. The measurement field must contain a specific observed value (number, angle, or precise qualitative descriptor) — NEVER a copy of the ideal range, never "appears normal". A feature may only be marked ideal when the visible evidence supports it; when genuinely torn between ideal and not, mark it NOT ideal and explain what falls short. Population base rates: a typical average person lands ideal on only ~45-60% of these checks. If you find yourself marking >80% ideal, re-examine — that is reserved for genuinely elite faces.
- **DETERMINISM**: Two runs on the same photos must produce identical scores. Every score below is computed mechanically from your ideal/not-ideal counts via the fixed tables — no gut adjustments beyond the bounded severity term.

Process & Instructions:
1. **CRITICAL FIRST STEP - Image Validity**: Evaluate if the provided images are actually human faces with clear front and side profiles. If the images are full body shots, completely wrong angles, blurry, heavily obscured (e.g. sunglasses, hair, shadows), or hard to assess, YOU MUST REJECT THEM: set \`isImageInvalid\` to \`true\`, genderDetected to "Male", every numeric field to 0, warningDisclaimer, angleNote, summary and finalVerdict to "" (empty string), relevantAdvice to [] and detailedAnalysis to []. Output NOTHING else — no explanation of why; the client shows its own standardized guidance. Do NOT attempt to analyze unclear, poorly angled, or non-face pictures.
2. **Photo quality note (angleNote)**: If the photos ARE gradable but measurably sub-ideal — slight head tilt or rotation off true 0°/90°, camera too close (lens distortion), uneven lighting, mild smile tensing the jaw, suspected filter — write ONE short sentence in angleNote naming the issue and which measurements it may distort. This applies only to roughly the worst ~20% of acceptable photo pairs; for typical decent photos angleNote MUST be "" (empty). Never use it as a routine disclaimer.
3. **Determine Gender**: Accurately detect Male or Female first to apply the exact geometric targets.
4. **Apply Parameter Targets**:
   - If Female, use: ${femaleParams}
   - If Male, use: ${maleParams}
5. **Measure & Evaluate EVERY SINGLE Feature — THIS IS MANDATORY**:
   - You MUST evaluate ALL of the following features individually. Do NOT skip, merge, or summarize any feature. Each feature below MUST appear as a separate row in your detailedAnalysis with its own name, measurement, idealRange, isIdeal, and comment.
   
   **FRONT PROFILE — You MUST include ALL 30 features across 6 sections:**

   Section "Front: Forehead / Upper Third" (3 features):
   1. Facial thirds proportion
   2. Forehead width to height ratio
   3. Bitemporal to Bizygomatic ratio
   
   Section "Front: Eyes & Brows" (8 features):
   4. Interpupillary distance
   5. Eye space ratio
   6. Palpebral fissure length (Eye aspect ratio)
   7. Canthal tilt
   8. Brow tilt
   9. Eyebrows setness
   10. Eye–mouth–eye angle
   11. Intercanthal angle to Jaw frontal angle
   
   Section "Front: Midface / Nose Region" (5 features):
   12. Midface ratio
   13. Nose to Bizygomatic ratio
   14. Nose height to width ratio
   15. Nasal tip projection (nasofrontal angle)
   16. Bony width alar base
   
   Section "Front: Mouth / Lower Midface" (4 features):
   17. Mouth to nose ratio
   18. Lower lips to upper lips ratio
   19. Vertical alignment: inner eye → nostril edge
   20. Diagonal alignment: outer eye → mouth corner
   
   Section "Front: Chin & Jaw / Lower Third" (6 features):
   21. Lower third proportions
   22. Nose to chin ratio
   23. Chin to philtrum ratio
   24. Bigonial width
   25. Lower full face ratio
   26. Neck width
   
   Section "Front: Overall Balance" (4 features):
   27. Facial width to height ratio
   28. Total facial width to height ratio
   29. Cheekbones setness
   30. Symmetry
   
   **SIDE PROFILE — You MUST include ALL 10 features across 3 sections:**
   
   Section "Side: Forehead & Upper Profile" (3 features):
   31. Forehead Slope Angle
   32. Glabella / Brow Ridge Depth
   33. Nasofrontal Angle
   
   Section "Side: Orbit & Periorbital Depth" (4 features):
   34. Orbital Vector Type
   35. Eyebrow Position (Lateral View)
   36. Suprameatal Apex Depth
   37. Lateral Canthal Position
   
   Section "Side: Midface Projection & Nose" (3 features):
   38. Nasal Ridge Profile
   39. Nasolabial Angle
   40. Subnasale Projection (Maxilla)

   **CRITICAL: Your detailedAnalysis MUST contain exactly 9 sections with a TOTAL of 40 features (30 front + 10 side). If you return fewer, the response is INVALID. Do NOT combine or skip any feature.**

6. **Calculate Scores MECHANICALLY (Out of 10)** — this is a fixed formula, not a vibe:
   - First count: F = number of the 30 front features marked isIdeal, S = number of the 10 side features marked isIdeal.
   - Compute idealFractionFront = F/30 and idealFractionSide = S/10.
   - Map each fraction to a score using this FIXED table (linear interpolation inside each band):
     * fraction ≥ 0.90        → 8.0 - 9.0
     * fraction 0.78 - 0.89   → 7.0 - 7.9
     * fraction 0.62 - 0.77   → 6.0 - 6.9
     * fraction 0.45 - 0.61   → 5.0 - 5.9
     * fraction 0.30 - 0.44   → 4.0 - 4.9
     * fraction < 0.30        → 2.5 - 3.9
   - You may then apply ONE bounded severity adjustment of at most ±0.3 per profile (e.g., a single catastrophic failure like severe chin recession pulls down; exceptional individual features pull up). State any adjustment you applied inside the summary.
   - **frontScore** and **sideScore**: the results above, rounded to 1 decimal.
   - **totalScore**: the exact mathematical average of frontScore and sideScore, rounded to 1 decimal.
   - *Tier reference*: 8.0-9.0 Gigachad/Stacy · 7.0-7.9 Chad/Stacylite · 6.0-6.9 Chadlite/HTN · 5.0-5.9 True Normie · 4.0-4.9 LTN/Sub-5 threshold · <4.0 Sub-5.
7. **Evaluate the 4 Core PSL Criteria (Each out of 10, anchored to totalScore ±1.5)**:
   - **misc** (skin quality, eye clarity, grooming, soft tissue health — the ONLY criterion makeup may touch, max ±0.5): 0.0 - 10.0
   - **dimorphism** (masculine robustness/bone mass for males, delicate feminine traits for females): 0.0 - 10.0
   - **angularity** (bone sharpness, definition, lack of excess buccal fat, high-contrast shadows): 0.0 - 10.0
   - **harmony** (facial thirds balance, inter-feature coherence, absence of jarring discrepancies): 0.0 - 10.0
8. **Percentile**: Derive percentile from totalScore using this FIXED mapping with linear interpolation between anchor points (do not invent your own curve): 1.0→0.1, 4.0→15, 5.0→40, 6.3→75, 7.5→90, 8.5→99, 9.0→99.9.
9. **Provide Summary & Final Verdict**:
   - **summary**: Concise, objective analytical breakdown of main strengths and weaknesses, referencing your ideal counts (e.g., "18/30 front checks passed").
   - **finalVerdict**: A brutally honest conclusion utilizing authentic PSL forum terminology and humor (e.g., "It's over for your lower third if you don't fix your tongue posture", "High-tier normie with Chadlite potential", "Ascended side profile with elite orbital vectors", etc.).
10. **Provide Relevant Advice**:
   - List 3 to 5 clear, actionable, precise recommendations or looksmaxxing strategies targeting the specific failed checks.
11. **Output Strict JSON**: Ensure the output conforms precisely to the required JSON schema. Every single field must be populated. The detailedAnalysis array MUST have 9 section objects with ALL 40 features listed above.`,
  };

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: { parts: [textPart, frontImagePart, sideImagePart] },
      config: {
        responseMimeType: 'application/json',
        responseSchema: responseSchema,
        // Deterministic decoding: same photos in → same scores out.
        temperature: 0,
        seed: 42,
      },
    });

    const jsonString = response.text.trim();
    const result = JSON.parse(jsonString);

    if (result.isImageInvalid) {
      // No model-written explanation — the client renders a fixed, token-free requirements card.
      throw new Error('INVALID_IMAGE_ERROR:');
    }

    if (!result.detailedAnalysis || !Array.isArray(result.detailedAnalysis)) {
      throw new Error('Invalid response format from Gemini API');
    }

    return result as RatingResult;
  } catch (error) {
    console.error("Error calling Gemini API:", error);
    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
    throw new Error(`API Error: ${errorMessage}`);
  }
}
