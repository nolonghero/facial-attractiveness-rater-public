# MOGWATCH — Facial Mapping and Rating

Experimental source release. Measurements and scores are not clinically validated, and the reference intervals and attractiveness weights remain provisional.

Local-first React/Vite facial geometry analysis with a MediaPipe-seeded correction editor, 80 deterministic measurements (47 front, 33 side), continuous versioned scoring, bilingual English/Vietnamese display, and local IndexedDB history.

## What runs where

- Face Landmarker runs in a module Web Worker. The MediaPipe WASM runtime and model are downloaded by the browser, but the photo is not uploaded for landmark detection.
- Side mapping is direction-aware and runs the detector twice (original plus a horizontally mirrored repeat). Per-anchor confidence falls when those passes disagree; the profile outline is refined against local image gradients. The active crosshair is cyan, saved anchors are green, and upcoming anchors are dimmed.
- Points MediaPipe does not anatomically define—hairline, orbitale, porion, tragion, gonion, and cervical point—need explicit review. Confirmation applies a heuristic reliability floor of 0.85; manual placement uses 0.99. These are interaction heuristics, not empirically calibrated probabilities.
- Users verify semantic anatomical anchors in the browser. The saved record retains the semantic anchors, the 478-point automatic mesh when available, tessellation topology, original oriented image dimensions, and the source-pixel normalization transform.
- Calibration is point-first: one photo, one region, one active crosshair, a placement example, and a magnifier. Users can jump between regions, resume mapping after visiting upload, and inspect ratios under Advanced measurements. Moved points require Save & next. Progress lasts for the current app session.
- Measurement formulas and geometric scoring are deterministic TypeScript. Gemini cannot author or replace geometric values.
- `/api/rate` version 2 accepts geometry-only requests without images or a Gemini key. With explicit image consent, Gemini supplies the non-geometric report: Misc, angularity, Male/Female reference fit, visible non-diagnostic wellness/presentation indicators, strengths, priorities, and verdict. It cannot replace mapped geometry.
- Balanced PSL v2 starts from 32% geometric harmony, 26% AI Misc, 22% angularity and 20% reference fit. Its final value is half that weighted base plus half the lowest pillar. This preserves a balance adjustment while guaranteeing that improving any pillar cannot lower the total. Saved Community PSL v1 results retain the old half-spread penalty and are never recalculated in place.
- The public flow is adult-only and uses a simple Male/Female reference selector instead of age brackets. A visible 18+ disclaimer precedes mapping.

The adult reference intervals are provisional configuration, not medical norms, validated population percentiles, or FaceIQ ranges.

## Run locally

Prerequisite: Node.js 22.

```bash
git clone https://github.com/nolonghero/facial-attractiveness-rater-public.git
cd facial-attractiveness-rater-public
npm ci
npm run dev
```

The app is served at `http://localhost:3000`.

Local landmark mapping and geometry-only scoring do not require a Gemini key. On first use, the browser downloads the MediaPipe WASM runtime and model, so automatic mapping initially needs internet access.

For the optional cloud appearance report, copy `.env.example` to an ignored `.env.local` and set your own `GEMINI_API_KEY`. In development, Vite supplies this key to the local browser code so it can contact Gemini directly; keep that development server local and do not share its browser bundle. The default listener is `127.0.0.1`.

Production builds do not embed that key. The optional cloud report uses the included Vercel `/api/rate` function with `GEMINI_API_KEY` configured as a server environment variable. `npm run preview` serves the frontend only; it does not emulate that serverless API. Cloud image analysis sends the selected front and side photos to Gemini only through the separate appearance-consent flow.

## Release flag

The v2 UI is guarded by `VITE_MEASUREMENT_V2`:

- development mode: v2 enabled for local testing;
- production with `VITE_MEASUREMENT_V2=true`: v2 enabled;
- production with the flag unset or any other value: v2 UI gated.

This flag is intended for staged rollout while repeatability and benchmark targets are evaluated.

## Validation commands

```bash
npm run typecheck
npm test
npm run build
```

Vitest covers catalogue completeness, deterministic replay, the adult-only API contract, Male/Female reference selection, continuous score decay, missing/occluded ear behavior, degenerate geometry, low-confidence coverage rejection, translation/uniform-scale invariance, normalization-rotation invariance, geometry-only API requests, profile-direction detection, mirrored-pass stability confidence, unsupported profile-anchor handling, and image-contour refinement.

`services/benchmark.ts` provides an image-free, de-identified benchmark record format plus landmark error, repeat-placement error, measurement MAE by unit, coverage, correction time, ICC(2,1), and metadata-slice summaries. Study-issued sample IDs and consent governance remain the responsibility of the benchmark operator.

## Version identifiers

- Semantic landmark schema: `semantic-face-v2.2.0`
- Measurement formulas: `photo-geometry-v2.3.0`
- Target configuration: `adult-provisional-v2.3.0`
- Geometry scoring: `continuous-harmony-v2.4.0`
- Appearance scoring: `balanced-psl-v2`
- Appearance prompt: `appearance-rubric-v2.2.0`

Changing formulas, target intervals, category aggregation, or prompt semantics requires a new version identifier so saved analyses remain interpretable.

## Capture and privacy constraints

- Front pose target: yaw, pitch, and roll within about ±3°.
- Side pose target: 87–93° rotation, with pitch and roll within about ±3°.
- The usable face crop must be at least 512 pixels high, evenly exposed, sharp, relaxed, and unobscured at required anchors.
- Failed capture checks display advisories and allow an explicit Calculate Anyway action after mapping. Missing required measurements still reduce coverage (85% overall, 70% per category); they are not assigned zero beauty scores. The report exposes coverage and measurement dependencies for correction.
- Photo-derived output is limited to ratios, percentages, degrees, and normalized facial units. The app does not report millimetres without physical/depth calibration.
- History remains on the device in IndexedDB. Version-1 records are preserved and labeled “Legacy AI-estimated analysis.”

## Validation status

The repository contains the implementation and automated synthetic checks, not an empirical clinical or attractiveness validation dataset. The provisional target configuration must remain behind the release flag until a consented, de-identified benchmark establishes landmark error, measurement MAE, repeatability, coverage, and demographic error slices on held-out data.

## Measurement consistency corrections

Values and reference ranges use the same formatter and unit. Front midline distances are percentages of pupil distance; profile distances are percentages of facial height. Profile line distances preserve an anterior-positive/posterior-negative sign across mirrored images. Existing provisional profile distance targets apply to magnitude.

Facial convexity uses subnasale as the vertex: N–Sn–Pg or G–Sn–Pg. Canthal and brow tilts are positive when their outer point is higher. The width/height target is expressed in width/height units. Zero-length axes, invalid transforms, nonfinite coordinates, duplicate anchors and missing dependencies produce unavailable values instead of plausible-looking zeroes.

The current 64-anchor schema does not contain the alar-groove point needed for the clinical Goode method, so its existing subnasale-based ratio is explicitly a projection proxy and excluded from scoring. The duplicate interior-midface angle and frontal ear-inclination proxy are also retained as raw reference measurements without score weight. The former duplicated Cupid anchor has been replaced for new mappings by separate left/right peaks and a central trough; its perpendicular peak-chord depth descriptor is descriptive and unscored because no validated adult target has been adopted. Other photographic soft-tissue proxies and all target intervals still require empirical validation.

Definition references: [signed lip reference-line positions](https://pmc.ncbi.nlm.nih.gov/articles/PMC4416099/), [N–Sn–Pg facial convexity](https://progressinorthodontics.springeropen.com/articles/10.1186/2196-1042-14-32/tables/3), and [Goode projection landmarks](https://jamanetwork.com/journals/jamaotolaryngology/fullarticle/509982). These sources support geometric definitions; they do not validate this app's attractiveness weights.

Results support searchable measurements, a needs-review filter, per-measurement anchor details, and local JSON export of anchors, geometry, versions and results. The export contains no photograph bytes.


## Public source contents

This repository contains the application, automated tests, landmark reference assets, and configuration needed to build it. Browser profiles, cookies, local environment files, private test photos, audit screenshots, and the original private Git history are excluded. The bundled reference imagery illustrates the workflow; users supply their own authorized photographs for analysis.

## License

The application source is available under the [MIT License](LICENSE). Dependencies, MediaPipe runtime/model files, external services, fonts, and third-party content retain their own licenses and terms.
