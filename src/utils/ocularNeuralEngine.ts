import type {
  ActionUnitSignal,
  AffectiveCoordinates,
  ClassMetrics,
  EmotionLabel,
  EmotionScore,
  GameId,
  ModuleId,
  MoodScanResult,
  OcularAlgorithmBreakdown,
  OcularBiometrics,
  OcularDatasetProvenance,
  OcularDatasetSample,
  OcularFeatureImportance,
  OcularIndependentTestResults,
  OcularLabeledDatasetBundle,
  OcularModelValidationStatus,
  OcularRagDocument,
  OcularRagMatch,
  OcularTrainingConfig,
  OcularTrainingReport,
} from "../types";
import { MOOD_CLASSES } from "./moodModelEngine.ts";
import {
  getSyntheticOcularBenchmarkBundle,
  loadExternalLabeledOcularDataset,
  OCULAR_FEATURE_KEYS,
  OCULAR_FEATURE_META,
  OCULAR_RAG_KNOWLEDGE_BASE,
} from "./ocularDataset.ts";

const PERSONAL_CALIBRATION_STORAGE_KEY = "moodverse_personal_ocular_calibration_v3";
const PERSONAL_CALIBRATION_CONSENT_KEY = "moodverse_personal_ocular_consent_v1";

export const OCULAR_MODEL_VERSION = "ocular-hybrid-v1.1-phase1";

export const SYNTHETIC_METRICS_DISCLAIMER =
  "Synthetic benchmark performance – not real-world emotion-recognition accuracy.";

export const REAL_WORLD_UNESTABLISHED_NOTICE =
  "Real-world performance has not yet been independently established.";

export const EXPERIMENTAL_OCULAR_SCAN_NOTICE =
  "Experimental ocular output from an unvalidated synthetic feature benchmark. Scores are relative model scores summing to 100, not calibrated probabilities or confirmed emotional states.";

/**
 * 14 core ocular biomarkers + 2 periocular/lower-face FACS anchors (smileIntensity, frownTension)
 * + 12 clinician-engineered FACS interaction & differential features = 28 dense neural inputs.
 */
const TOTAL_INPUT_DIM = 28;

export const DEFAULT_OCULAR_TRAINING_CONFIG: OcularTrainingConfig = {
  epochs: 18,
  learningRate: 0.032,
  hiddenLayer1: 36,
  hiddenLayer2: 18,
  l2Lambda: 0.001,
  useCustomCalibration: false,
};

interface ResMlpWeights {
  inDim: number;
  h1: number;
  h2: number;
  outDim: number;
  w1: Float64Array; // [h1 * inDim]
  b1: Float64Array; // [h1]
  w2: Float64Array; // [h2 * h1]
  b2: Float64Array; // [h2]
  wSkip: Float64Array; // [h2 * inDim] residual projection from input to hidden2
  w3: Float64Array; // [outDim * h2]
  b3: Float64Array; // [outDim]
  mean: Float64Array; // [inDim] strictly fit on train split
  std: Float64Array; // [inDim] strictly fit on train split
}

interface RbfPrototype {
  emotionIdx: number;
  centroid: Float64Array; // in Z-scored feature space
  invVar: Float64Array; // diagonal precision vector
}

interface RagVectorEntry {
  emotionIdx: number;
  normVec: Float64Array; // L2-normalized dense embedding in Z-scored space
  weight: number;
  doc?: OcularRagDocument;
}

export interface TrainedOcularModel {
  config: OcularTrainingConfig;
  resMlpEnsemble: ResMlpWeights[]; // 2-seed Residual MLP ensemble
  rbfPrototypes: RbfPrototype[]; // Mahalanobis Gaussian RBF prototypes
  ragIndex: RagVectorEntry[]; // Dense Vector RAG index (clinical docs + train exemplars)
  ragDocIndex: RagVectorEntry[]; // 24 Clinical FACS RAG Knowledge Base vectors
  mean: Float64Array;
  std: Float64Array;
  report: OcularTrainingReport;
}

export const OCULAR_BENCHMARK_PRESETS: Array<{
  label: string;
  emotion: EmotionLabel;
  summary: string;
  biometrics: OcularBiometrics;
}> = [
  {
    label: "Genuine Duchenne Smile",
    emotion: "Happy",
    summary: "Active AU6 eye crinkles + AU12 smile & warm gaze",
    biometrics: {
      earLeft: 0.24,
      earRight: 0.24,
      blinkRatePerMin: 15,
      eyeWide: 0.07,
      eyeSquint: 0.36,
      browInnerUp: 0.10,
      browDown: 0.03,
      browOuterUp: 0.20,
      cheekSquint: 0.44,
      gazeStability: 0.81,
      gazeDownward: 0.11,
      gazeAversion: 0.08,
      eyelidPtosis: 0.05,
      browAsymmetry: 0.06,
      smileIntensity: 0.68,
      frownTension: 0.03,
      framesAnalyzed: 48,
      trackingConfidence: 99,
    },
  },
  {
    label: "Wide-Eyed Vigilance",
    emotion: "Anxious",
    summary: "AU5 widened sclera, rapid blinks & lateral saccades",
    biometrics: {
      earLeft: 0.36,
      earRight: 0.36,
      blinkRatePerMin: 30,
      eyeWide: 0.56,
      eyeSquint: 0.13,
      browInnerUp: 0.44,
      browDown: 0.22,
      browOuterUp: 0.40,
      cheekSquint: 0.05,
      gazeStability: 0.32,
      gazeDownward: 0.15,
      gazeAversion: 0.58,
      eyelidPtosis: 0.04,
      browAsymmetry: 0.18,
      smileIntensity: 0.05,
      frownTension: 0.26,
      framesAnalyzed: 48,
      trackingConfidence: 99,
    },
  },
  {
    label: "Corrugator Tension",
    emotion: "Stressed",
    summary: "AU4 brow furrow, AU7 lid tightening & tension",
    biometrics: {
      earLeft: 0.24,
      earRight: 0.23,
      blinkRatePerMin: 23,
      eyeWide: 0.10,
      eyeSquint: 0.46,
      browInnerUp: 0.12,
      browDown: 0.62,
      browOuterUp: 0.07,
      cheekSquint: 0.08,
      gazeStability: 0.56,
      gazeDownward: 0.21,
      gazeAversion: 0.30,
      eyelidPtosis: 0.12,
      browAsymmetry: 0.27,
      smileIntensity: 0.05,
      frownTension: 0.50,
      framesAnalyzed: 48,
      trackingConfidence: 99,
    },
  },
  {
    label: "Heavy Ptosis Fatigue",
    emotion: "Burnout",
    summary: "AU43 eyelid droop, low EAR & slowed blink cadence",
    biometrics: {
      earLeft: 0.15,
      earRight: 0.15,
      blinkRatePerMin: 7,
      eyeWide: 0.03,
      eyeSquint: 0.21,
      browInnerUp: 0.10,
      browDown: 0.18,
      browOuterUp: 0.04,
      cheekSquint: 0.04,
      gazeStability: 0.44,
      gazeDownward: 0.52,
      gazeAversion: 0.18,
      eyelidPtosis: 0.72,
      browAsymmetry: 0.12,
      smileIntensity: 0.03,
      frownTension: 0.22,
      framesAnalyzed: 48,
      trackingConfidence: 99,
    },
  },
  {
    label: "Omega-Brow Sorrow",
    emotion: "Sad",
    summary: "AU1 inner-brow lift, M64 downcast gaze & AU15",
    biometrics: {
      earLeft: 0.25,
      earRight: 0.25,
      blinkRatePerMin: 11,
      eyeWide: 0.06,
      eyeSquint: 0.17,
      browInnerUp: 0.58,
      browDown: 0.28,
      browOuterUp: 0.05,
      cheekSquint: 0.05,
      gazeStability: 0.58,
      gazeDownward: 0.62,
      gazeAversion: 0.24,
      eyelidPtosis: 0.22,
      browAsymmetry: 0.12,
      smileIntensity: 0.04,
      frownTension: 0.56,
      framesAnalyzed: 48,
      trackingConfidence: 99,
    },
  },
  {
    label: "Grounded Steady Gaze",
    emotion: "Calm",
    summary: "Balanced aperture, relaxed brow & steady fixation",
    biometrics: {
      earLeft: 0.29,
      earRight: 0.29,
      blinkRatePerMin: 14,
      eyeWide: 0.06,
      eyeSquint: 0.10,
      browInnerUp: 0.06,
      browDown: 0.05,
      browOuterUp: 0.07,
      cheekSquint: 0.07,
      gazeStability: 0.88,
      gazeDownward: 0.16,
      gazeAversion: 0.08,
      eyelidPtosis: 0.09,
      browAsymmetry: 0.05,
      smileIntensity: 0.09,
      frownTension: 0.05,
      framesAnalyzed: 48,
      trackingConfidence: 99,
    },
  },
];

const OCULAR_RECOMMENDATIONS: Record<
  EmotionLabel,
  {
    module: ModuleId;
    title: string;
    reason: string;
    gameId: GameId;
    insight: string;
    affect: AffectiveCoordinates;
  }
> = {
  Calm: {
    module: "vr",
    title: "VR Sanctuary & Mindful Horizon",
    reason:
      "Your ocular fixation is steady and your brow muscles are relaxed—ideal for deepening restorative mindfulness.",
    gameId: "meadow",
    insight:
      "Your eye telemetry reflects a calm, grounded state with steady gaze fixation, balanced eyelid openness, and low periorbital brow tension.",
    affect: { valence: 74, arousal: 28, dominance: 78 },
  },
  Happy: {
    module: "games",
    title: "Mochi Sky Jump & Gratitude Note",
    reason:
      "Authentic Duchenne eye-crinkle engagement (AU6) signals genuine positive affect—capture what sparked this energy.",
    gameId: "mochi",
    insight:
      "Your periocular markers show genuine positive engagement, with active Duchenne cheek-squint (AU6), relaxed brow lines, and bright, responsive gaze.",
    affect: { valence: 86, arousal: 66, dominance: 80 },
  },
  Stressed: {
    module: "breathing",
    title: "4-7-8 Tension Release Breathing",
    reason:
      "Elevated corrugator brow furrow (AU4) and lower-lid tightening (AU7) indicate acute strain—slow exhales release periorbital tension.",
    gameId: "kintsugi",
    insight:
      "Your eye and brow cues point toward heightened stress, marked by corrugator brow furrowing (AU4), tightened lower eyelids (AU7), and elevated blink load.",
    affect: { valence: 28, arousal: 78, dominance: 34 },
  },
  Anxious: {
    module: "breathing",
    title: "Box Breathing & Visual Grounding",
    reason:
      "Wide-eyed vigilance (AU5), rapid blinks, and active gaze scanning benefit from anchoring your gaze and slowing respiratory rhythm.",
    gameId: "bubbles",
    insight:
      "Your ocular patterns suggest anxious hypervigilance, with widened upper eyelids (AU5), frequent saccadic shifts, and accelerated blink cadence.",
    affect: { valence: 24, arousal: 86, dominance: 26 },
  },
  Sad: {
    module: "voice",
    title: "Warm Voice Companion Check-In",
    reason:
      "Inner-brow oblique lift (AU1) and downward gaze drift reflect emotional heaviness—gentle, compassionate conversation can help.",
    gameId: "starlight",
    insight:
      "Your eye cues carry tender, low-valence markers—including inner-brow elevation (AU1), softer gaze focus, and a downward gaze inclination.",
    affect: { valence: 22, arousal: 30, dominance: 32 },
  },
  Burnout: {
    module: "care",
    title: "Restorative Eye Palming & Yoga",
    reason:
      "Pronounced upper-eyelid heaviness (AU43 ptosis) and reduced eye aperture signal deep depletion—step away from screens to recover.",
    gameId: "origami",
    insight:
      "Your ocular biomarkers indicate deep fatigue and burnout, characterized by pronounced eyelid ptosis (AU43), narrowed eye aperture, and slowed blink recovery.",
    affect: { valence: 24, arousal: 18, dominance: 28 },
  },
};

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randn(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Extracts the 28-dimensional Clinical Affective Ocular Representation:
 * - [0..13]: 14 periocular FACS & iris biomarkers
 * - [14..15]: smileIntensity (AU12) & frownTension (AU15/AU23/AU9)
 * - [16..27]: 12 clinician-engineered affective synergy & differential cues
 */
export function biometricsToVector(bio: OcularBiometrics): Float64Array {
  const vec = new Float64Array(TOTAL_INPUT_DIM);
  for (let i = 0; i < OCULAR_FEATURE_KEYS.length; i++) {
    const key = OCULAR_FEATURE_KEYS[i];
    const val = Number(bio[key]);
    vec[i] = Number.isFinite(val) ? val : 0;
  }

  const earL = vec[0];
  const earR = vec[1];
  const blink = vec[2];
  const eyeWide = vec[3];
  const eyeSquint = vec[4];
  const browInnerUp = vec[5];
  const browDown = vec[6];
  const browOuterUp = vec[7];
  const cheekSquint = vec[8];
  const gazeStability = vec[9];
  const gazeDownward = vec[10];
  const gazeAversion = vec[11];
  const eyelidPtosis = vec[12];
  const browAsymmetry = vec[13];

  // Infer graceful defaults if caller supplies only the 14 core ocular features
  const smile =
    typeof bio.smileIntensity === "number" && Number.isFinite(bio.smileIntensity)
      ? bio.smileIntensity
      : Math.min(1, cheekSquint * 1.15);
  const frown =
    typeof bio.frownTension === "number" && Number.isFinite(bio.frownTension)
      ? bio.frownTension
      : Math.min(1, browDown * 0.55 + browInnerUp * 0.45);

  vec[14] = smile;
  vec[15] = frown;

  const avgEar = (earL + earR) * 0.5;
  vec[16] = avgEar;
  // Genuine Duchenne Happy synergy (AU6 + AU12 without brow furrow)
  vec[17] = (cheekSquint * 0.55 + smile * 0.45) * (1 - browDown) * (1 - frown * 0.7);
  // Ekman Sadness triad (AU1 inner brow + downward gaze + frown without wide-eye)
  vec[18] = (browInnerUp * 0.55 + gazeDownward * 0.25 + frown * 0.2) * (1 - eyeWide) * (1 - cheekSquint);
  // Anxious hypervigilance (AU5 wide + brow lift + saccadic instability + blink)
  vec[19] = (eyeWide * 0.5 + gazeAversion * 0.3 + browOuterUp * 0.2) * (1 - gazeStability * 0.65) * Math.min(1.4, blink / 22);
  // Corrugator Stress strain (AU4 + AU7 + asymmetry + frown without Duchenne joy)
  vec[20] = (browDown * 0.55 + eyeSquint * 0.25 + browAsymmetry * 0.2) * (1 - cheekSquint * 0.85) * (1 - eyelidPtosis * 0.6);
  // AU43 Burnout fatigue (true eyelid ptosis + narrowed aperture + slowed blink)
  vec[21] = eyelidPtosis * Math.max(0.05, 0.34 - avgEar) * Math.max(0.1, 1 - blink / 32) * (1 - smile);
  // Calm neutral equilibrium (high gaze stability + low activation across all negative/joy AUs)
  const totalTension =
    browDown + browInnerUp + eyeWide + cheekSquint + eyelidPtosis + frown + smile * 0.65;
  vec[22] = gazeStability * Math.exp(-totalTension * 1.6);
  // Masked smile detector (mouth smiles while eyes show AU1/AU4/AU43 without AU6)
  vec[23] = Math.max(0, smile - cheekSquint) * (browInnerUp + browDown + eyelidPtosis);
  // Veraguth's Omega Sign Index (medial inner-brow elevation relative to lateral brow)
  vec[24] = Math.min(2.5, browInnerUp / (browOuterUp + 0.08));
  // Duchenne Authenticity Ratio (orbicularis oculi AU6 engagement relative to zygomatic smile AU12)
  vec[25] = Math.min(1.5, cheekSquint / (smile + 0.12));
  // Palpebral Aperture Asymmetry (unilateral lid tension / ptosis differential)
  vec[26] = Math.min(1.0, Math.abs(earL - earR) * 5.0);
  // Sympathetic Arousal vs Parasympathetic Fatigue Contrast
  vec[27] = (eyeWide * 0.5 + Math.min(1, blink / 30) * 0.5) - (eyelidPtosis * 0.6 + gazeDownward * 0.4);

  return vec;
}

function computeScaler(vectors: Float64Array[]): {
  mean: Float64Array;
  std: Float64Array;
} {
  const dim = TOTAL_INPUT_DIM;
  const mean = new Float64Array(dim);
  const std = new Float64Array(dim);
  const n = Math.max(1, vectors.length);

  for (const v of vectors) {
    for (let j = 0; j < dim; j++) mean[j] += v[j];
  }
  for (let j = 0; j < dim; j++) mean[j] /= n;

  for (const v of vectors) {
    for (let j = 0; j < dim; j++) {
      const diff = v[j] - mean[j];
      std[j] += diff * diff;
    }
  }
  for (let j = 0; j < dim; j++) {
    std[j] = Math.sqrt(std[j] / n);
    if (std[j] < 1e-6) std[j] = 1;
  }
  return { mean, std };
}

function scaleVector(
  raw: Float64Array,
  mean: Float64Array,
  std: Float64Array
): Float64Array {
  const out = new Float64Array(raw.length);
  for (let j = 0; j < raw.length; j++) {
    out[j] = (raw[j] - mean[j]) / std[j];
  }
  return out;
}

function normalizeL2(v: Float64Array): Float64Array {
  let normSq = 0;
  for (let i = 0; i < v.length; i++) normSq += v[i] * v[i];
  const inv = 1 / Math.sqrt(normSq + 1e-12);
  const out = new Float64Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] * inv;
  return out;
}

function cosineDot(a: Float64Array, b: Float64Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

// Smooth SiLU (Swish): x * sigmoid(x) — outperforms ReLU on continuous biomechanical data
function silu(x: number): number {
  const clamped = x > 15 ? 15 : x < -15 ? -15 : x;
  return x / (1 + Math.exp(-clamped));
}

function siluDeriv(x: number): number {
  const clamped = x > 15 ? 15 : x < -15 ? -15 : x;
  const sig = 1 / (1 + Math.exp(-clamped));
  return sig * (1 + clamped * (1 - sig));
}

function softmaxArr(logits: Float64Array, out: Float64Array): void {
  const n = logits.length;
  if (n === 0) return;

  let maxVal = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = logits[i];
    if (Number.isFinite(v) && v > maxVal) maxVal = v;
  }

  if (!Number.isFinite(maxVal)) {
    out.fill(1 / n);
    return;
  }

  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = logits[i];
    const e = Number.isFinite(v) ? Math.exp(v - maxVal) : 0;
    out[i] = e;
    sum += e;
  }

  if (!Number.isFinite(sum) || sum <= 0) {
    out.fill(1 / n);
    return;
  }

  const inv = 1 / sum;
  for (let i = 0; i < n; i++) out[i] *= inv;
}

function initResMlpWeights(
  inDim: number,
  h1: number,
  h2: number,
  outDim: number,
  mean: Float64Array,
  std: Float64Array,
  seed: number
): ResMlpWeights {
  const rng = createRng(seed);
  const w1 = new Float64Array(h1 * inDim);
  const b1 = new Float64Array(h1);
  const w2 = new Float64Array(h2 * h1);
  const b2 = new Float64Array(h2);
  const wSkip = new Float64Array(h2 * inDim);
  const w3 = new Float64Array(outDim * h2);
  const b3 = new Float64Array(outDim);

  const s1 = Math.sqrt(2.0 / inDim);
  for (let i = 0; i < w1.length; i++) w1[i] = randn(rng) * s1;

  const s2 = Math.sqrt(2.0 / h1);
  for (let i = 0; i < w2.length; i++) w2[i] = randn(rng) * s2;

  const sSkip = Math.sqrt(0.5 / inDim);
  for (let i = 0; i < wSkip.length; i++) wSkip[i] = randn(rng) * sSkip;

  const s3 = Math.sqrt(1.0 / h2);
  for (let i = 0; i < w3.length; i++) w3[i] = randn(rng) * s3;

  return { inDim, h1, h2, outDim, w1, b1, w2, b2, wSkip, w3, b3, mean, std };
}

function forwardResMlpProbs(xScaled: Float64Array, w: ResMlpWeights): Float64Array {
  const { inDim, h1, h2, outDim, w1, b1, w2, b2, wSkip, w3, b3 } = w;
  const a1 = new Float64Array(h1);
  for (let i = 0; i < h1; i++) {
    let sum = b1[i];
    const row = i * inDim;
    for (let j = 0; j < inDim; j++) sum += w1[row + j] * xScaled[j];
    a1[i] = silu(sum);
  }

  const a2 = new Float64Array(h2);
  for (let i = 0; i < h2; i++) {
    let sum = b2[i];
    const row2 = i * h1;
    for (let j = 0; j < h1; j++) sum += w2[row2 + j] * a1[j];
    const rowSkip = i * inDim;
    for (let j = 0; j < inDim; j++) sum += wSkip[rowSkip + j] * xScaled[j];
    a2[i] = silu(sum);
  }

  const logits = new Float64Array(outDim);
  for (let k = 0; k < outDim; k++) {
    let sum = b3[k];
    const row = k * h2;
    for (let j = 0; j < h2; j++) sum += w3[row + j] * a2[j];
    logits[k] = sum;
  }

  const probs = new Float64Array(outDim);
  softmaxArr(logits, probs);
  return probs;
}

/**
 * Stratified deterministic train/val split (default 80% train, 20% held-out validation).
 * Guarantees unique IDs with zero overlap between train and validation splits,
 * and safely handles empty datasets, missing classes, and singleton classes.
 */
export function stratifiedOcularSplit(
  samples: OcularDatasetSample[],
  valRatio = 0.2
): { train: OcularDatasetSample[]; val: OcularDatasetSample[] } {
  const clampedRatio = Math.max(0.05, Math.min(0.5, valRatio));
  const byClass = new Map<EmotionLabel, OcularDatasetSample[]>();
  for (const label of MOOD_CLASSES) byClass.set(label, []);

  const seenIds = new Set<string>();
  for (const s of samples) {
    if (!s || typeof s.id !== "string" || seenIds.has(s.id)) continue;
    seenIds.add(s.id);
    byClass.get(s.emotion)?.push(s);
  }

  const train: OcularDatasetSample[] = [];
  const val: OcularDatasetSample[] = [];
  const rng = createRng(99173);

  for (const label of MOOD_CLASSES) {
    const group = [...(byClass.get(label) || [])];
    if (group.length === 0) continue;
    if (group.length === 1) {
      train.push(group[0]);
      continue;
    }
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    const valCount = Math.max(
      1,
      Math.min(group.length - 1, Math.round(group.length * clampedRatio))
    );
    val.push(...group.slice(0, valCount));
    train.push(...group.slice(valCount));
  }

  return { train, val };
}

/**
 * Participant-level deterministic split used when real labeled samples include
 * `participantId`. Ensures zero participant leakage between train and validation.
 */
export function participantLevelOcularSplit(
  samples: OcularDatasetSample[],
  valRatio = 0.2
): { train: OcularDatasetSample[]; val: OcularDatasetSample[]; participantCount: number } {
  const clampedRatio = Math.max(0.05, Math.min(0.5, valRatio));
  const byParticipant = new Map<string, OcularDatasetSample[]>();
  const seenIds = new Set<string>();

  for (const s of samples) {
    if (!s || typeof s.id !== "string" || seenIds.has(s.id) || !s.participantId) continue;
    seenIds.add(s.id);
    const list = byParticipant.get(s.participantId) || [];
    list.push(s);
    byParticipant.set(s.participantId, list);
  }

  const participants = Array.from(byParticipant.keys()).sort();
  const rng = createRng(99173);
  for (let i = participants.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [participants[i], participants[j]] = [participants[j], participants[i]];
  }

  if (participants.length < 2) {
    return {
      train: Array.from(byParticipant.values()).flat(),
      val: [],
      participantCount: participants.length,
    };
  }

  const valParticipantCount = Math.max(
    1,
    Math.min(participants.length - 1, Math.round(participants.length * clampedRatio))
  );
  const valParticipants = new Set(participants.slice(0, valParticipantCount));

  const train: OcularDatasetSample[] = [];
  const val: OcularDatasetSample[] = [];
  for (const [pid, items] of byParticipant.entries()) {
    if (valParticipants.has(pid)) val.push(...items);
    else train.push(...items);
  }

  return { train, val, participantCount: participants.length };
}

/**
 * Trains a Residual Skip-Connection Deep MLP with SiLU activations, AdamW decoupled
 * weight decay, cosine LR annealing, and label smoothing (zero inner-loop allocations).
 */
function fitResMlp(
  trainX: Float64Array[],
  trainY: number[],
  valX: Float64Array[],
  valY: number[],
  mean: Float64Array,
  std: Float64Array,
  config: OcularTrainingConfig,
  seed: number,
  trackHistory: boolean
): {
  weights: ResMlpWeights;
  lossHistory: Array<{ epoch: number; loss: number; valAcc: number }>;
} {
  const inDim = TOTAL_INPUT_DIM;
  const outDim = MOOD_CLASSES.length;
  const h1 = config.hiddenLayer1;
  const h2 = config.hiddenLayer2;

  const weights = initResMlpWeights(inDim, h1, h2, outDim, mean, std, seed);

  if (trainX.length === 0) {
    return { weights, lossHistory: [] };
  }

  const makeBuf = (len: number) => ({
    m: new Float64Array(len),
    v: new Float64Array(len),
  });
  const adam = {
    w1: makeBuf(weights.w1.length),
    b1: makeBuf(weights.b1.length),
    w2: makeBuf(weights.w2.length),
    b2: makeBuf(weights.b2.length),
    wSkip: makeBuf(weights.wSkip.length),
    w3: makeBuf(weights.w3.length),
    b3: makeBuf(weights.b3.length),
  };

  const gw1 = new Float64Array(weights.w1.length);
  const gb1 = new Float64Array(weights.b1.length);
  const gw2 = new Float64Array(weights.w2.length);
  const gb2 = new Float64Array(weights.b2.length);
  const gwSkip = new Float64Array(weights.wSkip.length);
  const gw3 = new Float64Array(weights.w3.length);
  const gb3 = new Float64Array(weights.b3.length);

  const z1 = new Float64Array(h1);
  const a1 = new Float64Array(h1);
  const z2 = new Float64Array(h2);
  const a2 = new Float64Array(h2);
  const logits = new Float64Array(outDim);
  const probs = new Float64Array(outDim);
  const dLogits = new Float64Array(outDim);
  const da2 = new Float64Array(h2);
  const dz2 = new Float64Array(h2);
  const da1 = new Float64Array(h1);
  const dz1 = new Float64Array(h1);

  const forwardInPlace = (x: Float64Array) => {
    const { w1, b1, w2, b2, wSkip, w3, b3 } = weights;
    for (let i = 0; i < h1; i++) {
      let sum = b1[i];
      const row = i * inDim;
      for (let j = 0; j < inDim; j++) sum += w1[row + j] * x[j];
      z1[i] = sum;
      a1[i] = silu(sum);
    }

    for (let i = 0; i < h2; i++) {
      let sum = b2[i];
      const row2 = i * h1;
      for (let j = 0; j < h1; j++) sum += w2[row2 + j] * a1[j];
      const rowSkip = i * inDim;
      for (let j = 0; j < inDim; j++) sum += wSkip[rowSkip + j] * x[j];
      z2[i] = sum;
      a2[i] = silu(sum);
    }

    for (let k = 0; k < outDim; k++) {
      let sum = b3[k];
      const row = k * h2;
      for (let j = 0; j < h2; j++) sum += w3[row + j] * a2[j];
      logits[k] = sum;
    }
    softmaxArr(logits, probs);
  };

  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;
  const labelSmooth = 0.03;
  const batchSize = 192;
  let step = 0;

  const order = Array.from({ length: trainX.length }, (_, i) => i);
  const rng = createRng(seed + 77);
  const lossHistory: Array<{ epoch: number; loss: number; valAcc: number }> = [];

  // AdamW decoupled weight decay + gradient clipping for numerical stability
  const applyAdamW = (
    param: Float64Array,
    grad: Float64Array,
    buf: { m: Float64Array; v: Float64Array },
    lr: number,
    weightDecay: number,
    bc1: number,
    bc2: number
  ) => {
    for (let i = 0; i < param.length; i++) {
      const rawG = grad[i];
      const g = rawG > 2.5 ? 2.5 : rawG < -2.5 ? -2.5 : rawG;
      buf.m[i] = beta1 * buf.m[i] + (1 - beta1) * g;
      buf.v[i] = beta2 * buf.v[i] + (1 - beta2) * g * g;
      const mHat = buf.m[i] / bc1;
      const vHat = buf.v[i] / bc2;
      if (weightDecay > 0) param[i] *= 1 - lr * weightDecay;
      param[i] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
    }
  };

  for (let epoch = 1; epoch <= config.epochs; epoch++) {
    const lr =
      config.learningRate *
      (0.1 + 0.9 * 0.5 * (1 + Math.cos((Math.PI * (epoch - 1)) / config.epochs)));

    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    let epochLoss = 0;

    for (let start = 0; start < order.length; start += batchSize) {
      const end = Math.min(order.length, start + batchSize);
      const invCount = 1 / (end - start);

      gw1.fill(0);
      gb1.fill(0);
      gw2.fill(0);
      gb2.fill(0);
      gwSkip.fill(0);
      gw3.fill(0);
      gb3.fill(0);

      for (let b = start; b < end; b++) {
        const idx = order[b];
        const x = trainX[idx];
        const y = trainY[idx];
        forwardInPlace(x);

        epochLoss += -Math.log(Math.max(1e-12, probs[y]));

        // Label-smoothed cross-entropy gradient
        const smoothOff = labelSmooth / outDim;
        const smoothOn = 1 - labelSmooth + smoothOff;
        for (let k = 0; k < outDim; k++) {
          dLogits[k] = probs[k] - (k === y ? smoothOn : smoothOff);
          gb3[k] += dLogits[k];
          const row = k * h2;
          for (let j = 0; j < h2; j++) gw3[row + j] += dLogits[k] * a2[j];
        }

        da2.fill(0);
        for (let k = 0; k < outDim; k++) {
          const dl = dLogits[k];
          const row = k * h2;
          for (let j = 0; j < h2; j++) da2[j] += dl * weights.w3[row + j];
        }

        for (let j = 0; j < h2; j++) {
          const dz = da2[j] * siluDeriv(z2[j]);
          dz2[j] = dz;
          gb2[j] += dz;
          const row2 = j * h1;
          for (let i = 0; i < h1; i++) gw2[row2 + i] += dz * a1[i];
          const rowSkip = j * inDim;
          for (let d = 0; d < inDim; d++) gwSkip[rowSkip + d] += dz * x[d];
        }

        da1.fill(0);
        for (let j = 0; j < h2; j++) {
          const dz = dz2[j];
          const row = j * h1;
          for (let i = 0; i < h1; i++) da1[i] += dz * weights.w2[row + i];
        }

        for (let i = 0; i < h1; i++) {
          const dz = da1[i] * siluDeriv(z1[i]);
          dz1[i] = dz;
          gb1[i] += dz;
          const row = i * inDim;
          for (let d = 0; d < inDim; d++) gw1[row + d] += dz * x[d];
        }
      }

      for (let i = 0; i < gw1.length; i++) gw1[i] *= invCount;
      for (let i = 0; i < gb1.length; i++) gb1[i] *= invCount;
      for (let i = 0; i < gw2.length; i++) gw2[i] *= invCount;
      for (let i = 0; i < gb2.length; i++) gb2[i] *= invCount;
      for (let i = 0; i < gwSkip.length; i++) gwSkip[i] *= invCount;
      for (let i = 0; i < gw3.length; i++) gw3[i] *= invCount;
      for (let i = 0; i < gb3.length; i++) gb3[i] *= invCount;

      step++;
      const bc1 = 1 - Math.pow(beta1, step);
      const bc2 = 1 - Math.pow(beta2, step);

      applyAdamW(weights.w1, gw1, adam.w1, lr, config.l2Lambda, bc1, bc2);
      applyAdamW(weights.b1, gb1, adam.b1, lr, 0, bc1, bc2);
      applyAdamW(weights.w2, gw2, adam.w2, lr, config.l2Lambda, bc1, bc2);
      applyAdamW(weights.b2, gb2, adam.b2, lr, 0, bc1, bc2);
      applyAdamW(weights.wSkip, gwSkip, adam.wSkip, lr, config.l2Lambda, bc1, bc2);
      applyAdamW(weights.w3, gw3, adam.w3, lr, config.l2Lambda, bc1, bc2);
      applyAdamW(weights.b3, gb3, adam.b3, lr, 0, bc1, bc2);
    }

    if (
      trackHistory &&
      (epoch === 1 || epoch % 3 === 0 || epoch === config.epochs)
    ) {
      let valCorrect = 0;
      for (let i = 0; i < valX.length; i++) {
        forwardInPlace(valX[i]);
        let best = 0;
        for (let k = 1; k < outDim; k++) {
          if (probs[k] > probs[best]) best = k;
        }
        if (best === valY[i]) valCorrect++;
      }
      lossHistory.push({
        epoch,
        loss: Number((epochLoss / Math.max(1, trainX.length)).toFixed(4)),
        valAcc: Number(((valCorrect / Math.max(1, valX.length)) * 100).toFixed(1)),
      });
    }
  }

  return { weights, lossHistory };
}

/**
 * Algorithm 2: Trains Diagonal-Mahalanobis RBF Prototype Clusters strictly on trainX.
 * Fits 4 sub-cluster prototypes per emotion (24 total) via deterministic k-means refinement.
 */
function fitRbfPrototypes(
  trainX: Float64Array[],
  trainY: number[]
): RbfPrototype[] {
  const prototypes: RbfPrototype[] = [];
  const dim = TOTAL_INPUT_DIM;
  const kPerClass = 4;

  for (let c = 0; c < MOOD_CLASSES.length; c++) {
    const classVecs: Float64Array[] = [];
    for (let i = 0; i < trainX.length; i++) {
      if (trainY[i] === c) classVecs.push(trainX[i]);
    }
    if (classVecs.length === 0) continue;

    // Initialize k deterministic centroids spread across class samples
    const centroids: Float64Array[] = [];
    for (let k = 0; k < kPerClass; k++) {
      const idx = Math.floor((k * classVecs.length) / kPerClass);
      centroids.push(new Float64Array(classVecs[idx]));
    }

    const assign = new Int32Array(classVecs.length);
    for (let iter = 0; iter < 6; iter++) {
      for (let i = 0; i < classVecs.length; i++) {
        let bestK = 0;
        let bestDist = Infinity;
        const v = classVecs[i];
        for (let k = 0; k < kPerClass; k++) {
          const cent = centroids[k];
          let d = 0;
          for (let j = 0; j < dim; j++) {
            const diff = v[j] - cent[j];
            d += diff * diff;
          }
          if (d < bestDist) {
            bestDist = d;
            bestK = k;
          }
        }
        assign[i] = bestK;
      }

      for (let k = 0; k < kPerClass; k++) {
        const sum = new Float64Array(dim);
        let cnt = 0;
        for (let i = 0; i < classVecs.length; i++) {
          if (assign[i] === k) {
            cnt++;
            for (let j = 0; j < dim; j++) sum[j] += classVecs[i][j];
          }
        }
        if (cnt > 0) {
          for (let j = 0; j < dim; j++) centroids[k][j] = sum[j] / cnt;
        }
      }
    }

    for (let k = 0; k < kPerClass; k++) {
      const variance = new Float64Array(dim);
      let cnt = 0;
      for (let i = 0; i < classVecs.length; i++) {
        if (assign[i] === k) {
          cnt++;
          for (let j = 0; j < dim; j++) {
            const diff = classVecs[i][j] - centroids[k][j];
            variance[j] += diff * diff;
          }
        }
      }
      const invVar = new Float64Array(dim);
      for (let j = 0; j < dim; j++) {
        const v = cnt > 1 ? variance[j] / cnt : 1.0;
        invVar[j] = 1 / Math.max(0.35, v + 0.35);
      }
      prototypes.push({ emotionIdx: c, centroid: centroids[k], invVar });
    }
  }

  return prototypes;
}

function predictRbfProbs(
  xScaled: Float64Array,
  prototypes: RbfPrototype[]
): Float64Array {
  const numClasses = MOOD_CLASSES.length;
  const probs = new Float64Array(numClasses);
  if (prototypes.length === 0) {
    probs.fill(1 / numClasses);
    return probs;
  }

  const classBest = new Float64Array(numClasses).fill(-Infinity);
  const dim = TOTAL_INPUT_DIM;

  for (const proto of prototypes) {
    let mDist = 0;
    for (let j = 0; j < dim; j++) {
      const diff = xScaled[j] - proto.centroid[j];
      mDist += diff * diff * proto.invVar[j];
    }
    const logLik = -0.14 * mDist;
    if (logLik > classBest[proto.emotionIdx]) {
      classBest[proto.emotionIdx] = logLik;
    }
  }

  softmaxArr(classBest, probs);
  return probs;
}

/**
 * Algorithm 3: Builds the Dense Affective Vector RAG Store from:
 * - Optional synthetic FACS reference profiles (used only in synthetic benchmark experiments)
 * - Up to 40 stratified training exemplars per emotion (strictly from train split — zero leakage)
 */
function buildAffectiveRagStore(
  trainX: Float64Array[],
  trainY: number[],
  mean: Float64Array,
  std: Float64Array,
  includeSyntheticReferenceDocs = true
): { ragIndex: RagVectorEntry[]; ragDocIndex: RagVectorEntry[] } {
  const ragDocIndex: RagVectorEntry[] = includeSyntheticReferenceDocs
    ? OCULAR_RAG_KNOWLEDGE_BASE.map((doc) => {
        const raw = biometricsToVector(doc.prototype);
        const scaled = scaleVector(raw, mean, std);
        return {
          emotionIdx: MOOD_CLASSES.indexOf(doc.emotion),
          normVec: normalizeL2(scaled),
          weight: 1.35,
          doc,
        };
      })
    : [];

  const ragIndex: RagVectorEntry[] = [...ragDocIndex];
  const perClassCap = 40;
  const counts = new Int32Array(MOOD_CLASSES.length);

  for (let i = 0; i < trainX.length; i++) {
    const c = trainY[i];
    if (c >= 0 && c < MOOD_CLASSES.length && counts[c] < perClassCap) {
      counts[c]++;
      ragIndex.push({
        emotionIdx: c,
        normVec: normalizeL2(trainX[i]),
        weight: 1.0,
      });
    }
  }

  return { ragIndex, ragDocIndex };
}

function predictVectorRagProbs(
  xScaled: Float64Array,
  ragIndex: RagVectorEntry[],
  topK = 9
): Float64Array {
  const numClasses = MOOD_CLASSES.length;
  const votes = new Float64Array(numClasses);
  if (ragIndex.length === 0 || topK <= 0) {
    votes.fill(1 / numClasses);
    return votes;
  }

  const qNorm = normalizeL2(xScaled);
  const kLimit = Math.min(topK, ragIndex.length);
  const topSims = new Float64Array(kLimit);
  const topEmotions = new Int32Array(kLimit);
  const topWeights = new Float64Array(kLimit);
  topSims.fill(-Infinity);

  for (let idx = 0; idx < ragIndex.length; idx++) {
    const entry = ragIndex[idx];
    const sim = cosineDot(qNorm, entry.normVec);
    if (!Number.isFinite(sim) || sim <= topSims[kLimit - 1]) continue;

    let pos = kLimit - 1;
    while (pos > 0 && sim > topSims[pos - 1]) {
      topSims[pos] = topSims[pos - 1];
      topEmotions[pos] = topEmotions[pos - 1];
      topWeights[pos] = topWeights[pos - 1];
      pos--;
    }
    topSims[pos] = sim;
    topEmotions[pos] = entry.emotionIdx;
    topWeights[pos] = entry.weight;
  }

  for (let i = 0; i < kLimit; i++) {
    if (!Number.isFinite(topSims[i])) break;
    const c = topEmotions[i];
    if (c >= 0 && c < numClasses) {
      votes[c] += topWeights[i] * Math.exp(topSims[i] * 6.5);
    }
  }

  let total = 0;
  for (let c = 0; c < numClasses; c++) total += votes[c];
  if (!Number.isFinite(total) || total <= 0) {
    votes.fill(1 / numClasses);
  } else {
    for (let c = 0; c < numClasses; c++) votes[c] /= total;
  }
  return votes;
}

/**
 * Retrieves the Top-3 closest Clinical FACS RAG Knowledge Base documents via dense
 * cosine similarity for explainability and Multimodal Gemini RAG grounding.
 */
export function retrieveAffectiveRagEvidence(
  model: TrainedOcularModel,
  biometrics: OcularBiometrics,
  topK = 3
): OcularRagMatch[] {
  const raw = biometricsToVector(biometrics);
  const scaled = scaleVector(raw, model.mean, model.std);
  const qNorm = normalizeL2(scaled);

  const scored = model.ragDocIndex
    .filter((e): e is RagVectorEntry & { doc: OcularRagDocument } => Boolean(e.doc))
    .map((entry) => {
      const cos = cosineDot(qNorm, entry.normVec);
      // Map cosine [-1, 1] cleanly to intuitive 0–99% similarity score
      const simPct = Math.max(12, Math.min(99, Math.round(((cos + 1) / 2) * 100)));
      return {
        id: entry.doc.id,
        emotion: entry.doc.emotion,
        title: entry.doc.title,
        source: entry.doc.source,
        facsPattern: entry.doc.facsPattern,
        clinicalSummary: entry.doc.clinicalSummary,
        similarity: simPct,
        rawCos: cos,
      };
    })
    .sort((a, b) => b.rawCos - a.rawCos)
    .slice(0, topK);

  return scored.map(({ rawCos: _ignore, ...rest }) => rest);
}

/**
 * Hybrid Stacked Meta-Fusion:
 * Combines Deep Residual MLP (55%) + Mahalanobis RBF Prototype (25%) + Dense Vector RAG (20%).
 */
function stackedPredictProbs(
  xScaled: Float64Array,
  resMlpEnsemble: ResMlpWeights[],
  rbfPrototypes: RbfPrototype[],
  ragIndex: RagVectorEntry[]
): Float64Array {
  const numClasses = MOOD_CLASSES.length;
  const mlpAvg = new Float64Array(numClasses);
  for (const w of resMlpEnsemble) {
    const p = forwardResMlpProbs(xScaled, w);
    for (let k = 0; k < numClasses; k++) mlpAvg[k] += p[k];
  }
  for (let k = 0; k < numClasses; k++) {
    mlpAvg[k] /= Math.max(1, resMlpEnsemble.length);
  }

  const rbfP = predictRbfProbs(xScaled, rbfPrototypes);
  const ragP = predictVectorRagProbs(xScaled, ragIndex, 9);

  const fused = new Float64Array(numClasses);
  let sum = 0;
  for (let k = 0; k < numClasses; k++) {
    fused[k] = 0.55 * mlpAvg[k] + 0.25 * rbfP[k] + 0.20 * ragP[k];
    sum += fused[k];
  }
  for (let k = 0; k < numClasses; k++) fused[k] /= sum || 1;
  return fused;
}

function argMax(arr: Float64Array): number {
  let best = 0;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > arr[best]) best = i;
  }
  return best;
}

/**
 * 5-fold stratified cross-validation of the Hybrid Stack across the supplied dataset.
 * Safely returns 0 when fewer than 5 samples are supplied.
 */
function run5FoldCrossValidation(
  samples: OcularDatasetSample[],
  config: OcularTrainingConfig,
  includeSyntheticReferenceDocs: boolean
): number {
  if (samples.length < 5) return 0;

  const folds: OcularDatasetSample[][] = [[], [], [], [], []];
  const byClass = new Map<EmotionLabel, OcularDatasetSample[]>();
  for (const label of MOOD_CLASSES) byClass.set(label, []);
  for (const s of samples) byClass.get(s.emotion)?.push(s);

  const rng = createRng(41021);
  for (const label of MOOD_CLASSES) {
    const group = [...(byClass.get(label) || [])];
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    group.forEach((item, idx) => {
      folds[idx % 5].push(item);
    });
  }

  let totalCorrect = 0;
  let totalEvaluated = 0;
  const cvConfig: OcularTrainingConfig = {
    ...config,
    epochs: Math.min(config.epochs, 10),
    learningRate: config.learningRate * 1.15,
  };

  for (let f = 0; f < 5; f++) {
    const valFold = folds[f];
    const trainFold = folds.flatMap((items, idx) => (idx === f ? [] : items));
    if (trainFold.length === 0 || valFold.length === 0) continue;

    const rawTrainX = trainFold.map((s) => biometricsToVector(s.features));
    const trainY = trainFold.map((s) => MOOD_CLASSES.indexOf(s.emotion));
    const rawValX = valFold.map((s) => biometricsToVector(s.features));
    const valY = valFold.map((s) => MOOD_CLASSES.indexOf(s.emotion));

    const { mean, std } = computeScaler(rawTrainX);
    const trainX = rawTrainX.map((v) => scaleVector(v, mean, std));
    const valX = rawValX.map((v) => scaleVector(v, mean, std));

    const foldMlp = fitResMlp(
      trainX,
      trainY,
      valX,
      valY,
      mean,
      std,
      cvConfig,
      500 + f * 31,
      false
    ).weights;
    const foldRbf = fitRbfPrototypes(trainX, trainY);
    const { ragIndex } = buildAffectiveRagStore(
      trainX,
      trainY,
      mean,
      std,
      includeSyntheticReferenceDocs
    );

    for (let i = 0; i < valX.length; i++) {
      const probs = stackedPredictProbs(valX[i], [foldMlp], foldRbf, ragIndex);
      if (argMax(probs) === valY[i]) totalCorrect++;
      totalEvaluated++;
    }
  }

  if (totalEvaluated === 0) return 0;
  return Number(((totalCorrect / totalEvaluated) * 100).toFixed(1));
}

function computeFeatureImportance(ensemble: ResMlpWeights[]): OcularFeatureImportance[] {
  const rawDim = OCULAR_FEATURE_KEYS.length;
  const scores = new Float64Array(rawDim);

  if (ensemble.length > 0) {
    for (const w of ensemble) {
      for (let d = 0; d < rawDim; d++) {
        let mag = 0;
        for (let i = 0; i < w.h1; i++) mag += Math.abs(w.w1[i * w.inDim + d]);
        for (let i = 0; i < w.h2; i++) mag += Math.abs(w.wSkip[i * w.inDim + d]);
        scores[d] += mag / ensemble.length;
      }
    }
  }

  let maxMag = 1e-6;
  for (let d = 0; d < rawDim; d++) {
    if (Number.isFinite(scores[d]) && scores[d] > maxMag) maxMag = scores[d];
  }

  return OCULAR_FEATURE_KEYS.map((key, idx) => ({
    key,
    label: OCULAR_FEATURE_META[key].label,
    auCode: OCULAR_FEATURE_META[key].auCode,
    importance: Math.round((scores[idx] / maxMag) * 100),
  })).sort((a, b) => b.importance - a.importance);
}

/**
 * Computes exact per-class precision, recall, F1, and macro-F1 directly from a
 * 6×6 confusion matrix [actual][predicted]. Safe when classes have 0 support.
 */
export function computeClassificationMetricsFromMatrix(confusionMatrix: number[][]): {
  classMetrics: ClassMetrics[];
  macroF1: number;
} {
  const numClasses = MOOD_CLASSES.length;
  const classMetrics: ClassMetrics[] = MOOD_CLASSES.map((emotion, idx) => {
    const row = confusionMatrix[idx] || [];
    const tp = row[idx] ?? 0;
    const support = row.reduce((a, b) => a + b, 0);
    let predTotal = 0;
    for (let r = 0; r < numClasses; r++) {
      predTotal += confusionMatrix[r]?.[idx] ?? 0;
    }
    const precision = predTotal > 0 ? tp / predTotal : 0;
    const recall = support > 0 ? tp / support : 0;
    const f1 =
      precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return {
      emotion,
      precision: Number((precision * 100).toFixed(1)),
      recall: Number((recall * 100).toFixed(1)),
      f1: Number((f1 * 100).toFixed(1)),
      support,
    };
  });

  const macroF1 = Number(
    (
      classMetrics.reduce((acc, m) => acc + m.f1, 0) / Math.max(1, classMetrics.length)
    ).toFixed(1)
  );

  return { classMetrics, macroF1 };
}

/* ============================================================================
 * PERSONAL CALIBRATION STORE (STRICTLY SEPARATED FROM SHARED/GLOBAL TRAINING)
 * - Requires explicit user consent AND explicit user confirmation.
 * - Rejects AI model predictions as automatic labels.
 * - Supports undo, per-record deletion, and full reset.
 * ============================================================================ */

export interface PersonalCalibrationWriteOptions {
  userConfirmed: boolean;
  consentGranted: boolean;
  labelSource?: "user_confirmed_correction" | "model_prediction";
}

export function hasPersonalCalibrationConsent(): boolean {
  try {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(PERSONAL_CALIBRATION_CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

export function setPersonalCalibrationConsent(granted: boolean): void {
  try {
    if (typeof window === "undefined") return;
    if (granted) {
      window.localStorage.setItem(PERSONAL_CALIBRATION_CONSENT_KEY, "granted");
    } else {
      window.localStorage.removeItem(PERSONAL_CALIBRATION_CONSENT_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPersonalCalibrationSamples(): OcularDatasetSample[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(PERSONAL_CALIBRATION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OcularDatasetSample =>
        Boolean(item) &&
        typeof item.id === "string" &&
        MOOD_CLASSES.includes(item.emotion) &&
        typeof item.features === "object" &&
        item.features !== null &&
        item.userConfirmed === true
    );
  } catch {
    return [];
  }
}

function persistPersonalCalibrationSamples(samples: OcularDatasetSample[]): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        PERSONAL_CALIBRATION_STORAGE_KEY,
        JSON.stringify(samples)
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Saves an explicitly user-confirmed correction to the user's local personal
 * calibration store. Strictly blocks unconsented writes and AI predictions.
 * Never triggers automatic retraining of any shared or global model.
 */
export function savePersonalCalibrationSample(
  features: OcularBiometrics,
  emotion: EmotionLabel,
  options: PersonalCalibrationWriteOptions
): OcularDatasetSample[] {
  if (options.labelSource === "model_prediction") {
    throw new Error(
      "AI predictions cannot automatically become calibration or training labels."
    );
  }
  if (!options.userConfirmed) {
    throw new Error(
      "Explicit user confirmation is required before storing a personal calibration record."
    );
  }
  if (!options.consentGranted) {
    throw new Error(
      "Explicit user consent is required before storing a personal calibration record."
    );
  }

  const now = Date.now();
  const existing = loadPersonalCalibrationSamples();
  const sample: OcularDatasetSample = {
    id: `personal-cal-${now}-${Math.random().toString(36).slice(2, 6)}`,
    emotion,
    source: "Personal-User-Calibration",
    userConfirmed: true,
    consentConfirmedAt: now,
    createdAt: now,
    features,
  };
  const updated = [sample, ...existing].slice(0, 200);
  persistPersonalCalibrationSamples(updated);
  return updated;
}

export function updatePersonalCalibrationSampleLabel(
  sampleId: string,
  emotion: EmotionLabel,
  options: PersonalCalibrationWriteOptions
): OcularDatasetSample[] {
  if (options.labelSource === "model_prediction") {
    throw new Error(
      "AI predictions cannot automatically overwrite personal calibration labels."
    );
  }
  if (!options.userConfirmed || !options.consentGranted) {
    throw new Error(
      "Explicit user confirmation and consent are required to update a calibration label."
    );
  }

  const existing = loadPersonalCalibrationSamples();
  let found = false;
  const updated = existing.map((item) => {
    if (item.id === sampleId) {
      found = true;
      return {
        ...item,
        emotion,
        userConfirmed: true,
        consentConfirmedAt: Date.now(),
      };
    }
    return item;
  });
  if (!found) return existing;
  persistPersonalCalibrationSamples(updated);
  return updated;
}

export function deletePersonalCalibrationSample(sampleId: string): OcularDatasetSample[] {
  const existing = loadPersonalCalibrationSamples();
  const updated = existing.filter((item) => item.id !== sampleId);
  persistPersonalCalibrationSamples(updated);
  return updated;
}

export function undoLastPersonalCalibrationSample(): OcularDatasetSample[] {
  const existing = loadPersonalCalibrationSamples();
  if (existing.length === 0) return [];
  const updated = existing.slice(1);
  persistPersonalCalibrationSamples(updated);
  return updated;
}

export function clearPersonalCalibrationSamples(): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(PERSONAL_CALIBRATION_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

/** @deprecated Use `loadPersonalCalibrationSamples()` instead. */
export function loadCustomOcularSamples(): OcularDatasetSample[] {
  return loadPersonalCalibrationSamples();
}

/** @deprecated Use `savePersonalCalibrationSample()` with explicit consent options instead. */
export function saveCustomOcularSample(
  features: OcularBiometrics,
  emotion: EmotionLabel,
  options: PersonalCalibrationWriteOptions = {
    userConfirmed: false,
    consentGranted: false,
  }
): OcularDatasetSample[] {
  return savePersonalCalibrationSample(features, emotion, options);
}

/** @deprecated Use `updatePersonalCalibrationSampleLabel()` with explicit consent options instead. */
export function updateCustomOcularSampleLabel(
  sampleId: string,
  emotion: EmotionLabel,
  options: PersonalCalibrationWriteOptions = {
    userConfirmed: false,
    consentGranted: false,
  }
): OcularDatasetSample[] {
  return updatePersonalCalibrationSampleLabel(sampleId, emotion, options);
}

/** @deprecated Use `clearPersonalCalibrationSamples()` instead. */
export function clearCustomOcularSamples(): void {
  clearPersonalCalibrationSamples();
}

/* ============================================================================
 * TRAINING ARCHITECTURE:
 * - Separate synthetic benchmark experiments from real labeled dataset training
 * - Mandatory provenance metadata on every training dataset
 * - Explicit validation-status verification before production inference
 * ============================================================================ */

export interface IndependentOcularTestSet {
  provenance: OcularDatasetProvenance;
  samples: OcularDatasetSample[];
  evaluatedAt?: string;
}

/**
 * Trains the Hybrid Ocular Stack on an explicitly supplied dataset bundle with
 * mandatory provenance metadata.
 *
 * - Never falls back to synthetic data when a real dataset is empty or incomplete.
 * - Handles empty datasets and missing classes safely without NaN or Infinity.
 * - Uses participant-level splits whenever participantId is available across records.
 * - Marks `validationStatus = "validated_real_world"` ONLY when trained on a real
 *   human dataset AND independently evaluated on a participant-disjoint test set.
 */
export function trainOcularModelOnLabeledDataset(
  rawBundle: OcularLabeledDatasetBundle,
  config: OcularTrainingConfig = DEFAULT_OCULAR_TRAINING_CONFIG,
  independentTest?: IndependentOcularTestSet
): TrainedOcularModel {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const bundle = loadExternalLabeledOcularDataset(rawBundle);
  const samples = bundle.samples;
  const isSynthetic = bundle.provenance.datasetType === "synthetic";
  const includeSyntheticRagDocs = isSynthetic;

  const allHaveParticipantIds =
    samples.length > 0 && samples.every((s) => Boolean(s.participantId));
  const uniqueParticipants = allHaveParticipantIds
    ? new Set(samples.map((s) => s.participantId as string))
    : new Set<string>();
  const useParticipantSplit = !isSynthetic && uniqueParticipants.size >= 2;

  let train: OcularDatasetSample[];
  let val: OcularDatasetSample[];
  let splitStrategy: string;
  let participantLevelSplit = false;

  if (samples.length === 0) {
    train = [];
    val = [];
    splitStrategy = "Empty dataset — no train/validation split performed";
  } else if (useParticipantSplit) {
    const split = participantLevelOcularSplit(samples, 0.2);
    train = split.train;
    val = split.val;
    participantLevelSplit = true;
    splitStrategy = `Participant-level deterministic 80/20 split across ${split.participantCount} unique participants (zero participant overlap)`;
  } else {
    const split = stratifiedOcularSplit(samples, 0.2);
    train = split.train;
    val = split.val;
    splitStrategy = isSynthetic
      ? "Stratified deterministic 80/20 split over synthetic records (no human participants)"
      : "Stratified deterministic 80/20 record-level split (participant IDs unavailable)";
  }

  const rawTrainX = train.map((s) => biometricsToVector(s.features));
  const trainY = train.map((s) => MOOD_CLASSES.indexOf(s.emotion));
  const rawValX = val.map((s) => biometricsToVector(s.features));
  const valY = val.map((s) => MOOD_CLASSES.indexOf(s.emotion));

  // Strictly train-only scaler — zero leakage into validation or RAG
  const { mean, std } = computeScaler(rawTrainX);
  const trainX = rawTrainX.map((v) => scaleVector(v, mean, std));
  const valX = rawValX.map((v) => scaleVector(v, mean, std));

  // Algorithm 1: 2-seed Deep Residual MLP Ensemble
  const m1 = fitResMlp(trainX, trainY, valX, valY, mean, std, config, 2026, true);
  const m2 = fitResMlp(trainX, trainY, valX, valY, mean, std, config, 7919, false);
  const resMlpEnsemble = [m1.weights, m2.weights];
  const lossHistory = [...m1.lossHistory];

  // Algorithm 2: Mahalanobis Gaussian RBF Prototypes
  const rbfPrototypes = fitRbfPrototypes(trainX, trainY);

  // Algorithm 3: Dense Affective Vector RAG Store
  const { ragIndex, ragDocIndex } = buildAffectiveRagStore(
    trainX,
    trainY,
    mean,
    std,
    includeSyntheticRagDocs
  );

  // Evaluate Train Accuracy (Stacked Fusion)
  let trainCorrect = 0;
  for (let i = 0; i < trainX.length; i++) {
    const probs = stackedPredictProbs(trainX[i], resMlpEnsemble, rbfPrototypes, ragIndex);
    if (argMax(probs) === trainY[i]) trainCorrect++;
  }

  // Evaluate Held-Out Validation Accuracy for EACH individual algorithm + Stacked Fusion
  const numClasses = MOOD_CLASSES.length;
  const confusionMatrix: number[][] = Array.from({ length: numClasses }, () =>
    Array(numClasses).fill(0)
  );
  let resMlpCorrect = 0;
  let rbfCorrect = 0;
  let ragCorrect = 0;
  let stackedCorrect = 0;

  for (let i = 0; i < valX.length; i++) {
    const actual = valY[i];
    const x = valX[i];

    const p1 = forwardResMlpProbs(x, resMlpEnsemble[0]);
    const p2 = forwardResMlpProbs(x, resMlpEnsemble[1]);
    const mlpAvg = new Float64Array(numClasses);
    for (let k = 0; k < numClasses; k++) mlpAvg[k] = 0.5 * (p1[k] + p2[k]);
    if (argMax(mlpAvg) === actual) resMlpCorrect++;

    const rbfP = predictRbfProbs(x, rbfPrototypes);
    if (argMax(rbfP) === actual) rbfCorrect++;

    const ragP = predictVectorRagProbs(x, ragIndex, 9);
    if (argMax(ragP) === actual) ragCorrect++;

    const fused = new Float64Array(numClasses);
    for (let k = 0; k < numClasses; k++) {
      fused[k] = 0.55 * mlpAvg[k] + 0.25 * rbfP[k] + 0.20 * ragP[k];
    }
    const predicted = argMax(fused);
    confusionMatrix[actual][predicted]++;
    if (predicted === actual) stackedCorrect++;
  }

  const hasVal = valX.length > 0;
  const finalValAcc = hasVal
    ? Number(((stackedCorrect / valX.length) * 100).toFixed(1))
    : 0;
  const algorithmBreakdown: OcularAlgorithmBreakdown = {
    resMlpAcc: hasVal ? Number(((resMlpCorrect / valX.length) * 100).toFixed(1)) : 0,
    rbfPrototypeAcc: hasVal ? Number(((rbfCorrect / valX.length) * 100).toFixed(1)) : 0,
    vectorRagAcc: hasVal ? Number(((ragCorrect / valX.length) * 100).toFixed(1)) : 0,
    stackedFusionAcc: finalValAcc,
  };

  if (lossHistory.length > 0) {
    lossHistory[lossHistory.length - 1] = {
      ...lossHistory[lossHistory.length - 1],
      valAcc: finalValAcc,
    };
  }

  const { classMetrics, macroF1 } = computeClassificationMetricsFromMatrix(confusionMatrix);
  const cv5Accuracy = run5FoldCrossValidation(samples, config, includeSyntheticRagDocs);

  // Optional independent test-set evaluation (never fabricated)
  let independentTestResults: OcularIndependentTestResults | null = null;
  if (
    independentTest &&
    independentTest.provenance.datasetType === "real_labeled" &&
    independentTest.provenance.isRealHumanImageDataset &&
    independentTest.samples.length > 0
  ) {
    const validatedTest = loadExternalLabeledOcularDataset({
      provenance: independentTest.provenance,
      samples: independentTest.samples,
    });
    if (validatedTest.samples.length > 0) {
      const trainParticipants = new Set(
        samples.map((s) => s.participantId).filter((id): id is string => Boolean(id))
      );
      const testParticipants = new Set(
        validatedTest.samples
          .map((s) => s.participantId)
          .filter((id): id is string => Boolean(id))
      );
      const participantDisjoint =
        trainParticipants.size > 0 &&
        testParticipants.size > 0 &&
        Array.from(testParticipants).every((pid) => !trainParticipants.has(pid));

      const testConfusion: number[][] = Array.from({ length: numClasses }, () =>
        Array(numClasses).fill(0)
      );
      let testCorrect = 0;
      for (const sample of validatedTest.samples) {
        const x = scaleVector(biometricsToVector(sample.features), mean, std);
        const actual = MOOD_CLASSES.indexOf(sample.emotion);
        const pred = argMax(stackedPredictProbs(x, resMlpEnsemble, rbfPrototypes, ragIndex));
        testConfusion[actual][pred]++;
        if (pred === actual) testCorrect++;
      }
      const { macroF1: testMacroF1 } = computeClassificationMetricsFromMatrix(testConfusion);
      independentTestResults = {
        datasetId: validatedTest.provenance.datasetId,
        datasetName: validatedTest.provenance.datasetName,
        sampleCount: validatedTest.samples.length,
        participantCount: testParticipants.size > 0 ? testParticipants.size : null,
        participantDisjoint,
        accuracy: Number(((testCorrect / validatedTest.samples.length) * 100).toFixed(1)),
        macroF1: testMacroF1,
        evaluatedAt: independentTest.evaluatedAt || new Date().toISOString(),
      };
    }
  }

  let validationStatus: OcularModelValidationStatus;
  if (isSynthetic) {
    validationStatus = "unvalidated_synthetic";
  } else if (
    bundle.provenance.datasetType === "real_labeled" &&
    bundle.provenance.isRealHumanImageDataset &&
    independentTestResults !== null &&
    independentTestResults.sampleCount > 0 &&
    independentTestResults.participantDisjoint
  ) {
    validationStatus = "validated_real_world";
  } else {
    validationStatus = "unvalidated_real";
  }

  const singleResParams =
    resMlpEnsemble[0].w1.length +
    resMlpEnsemble[0].b1.length +
    resMlpEnsemble[0].w2.length +
    resMlpEnsemble[0].b2.length +
    resMlpEnsemble[0].wSkip.length +
    resMlpEnsemble[0].w3.length +
    resMlpEnsemble[0].b3.length;
  const rbfParams = rbfPrototypes.length * TOTAL_INPUT_DIM * 2;
  const parameterCount = singleResParams * resMlpEnsemble.length + rbfParams;

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const trainedAt = Date.now();
  const presentClasses = new Set(samples.map((s) => s.emotion));
  const missingClasses = MOOD_CLASSES.filter((c) => !presentClasses.has(c));

  const limitations: string[] = [...bundle.provenance.limitations];
  if (!participantLevelSplit) {
    limitations.push(
      "Evaluation did not use participant-level splitting; real-world generalization across unseen people is not established."
    );
  }
  if (!independentTestResults) {
    limitations.push(REAL_WORLD_UNESTABLISHED_NOTICE);
  }
  if (samples.length === 0) {
    limitations.push(
      "Training dataset contained 0 valid samples; model weights remain untrained and output uniform relative scores."
    );
  } else if (missingClasses.length > 0) {
    limitations.push(
      `Training dataset omitted ${missingClasses.length} emotion class(es): ${missingClasses.join(", ")}.`
    );
  }

  const report: OcularTrainingReport = {
    modelVersion: OCULAR_MODEL_VERSION,
    trainedAt,
    evaluationDate: new Date(trainedAt).toISOString(),
    experimentType: isSynthetic ? "synthetic_benchmark" : "real_data_training",
    validationStatus,
    architecture: `Hybrid Stack: 2× ResMLP [${TOTAL_INPUT_DIM}→${config.hiddenLayer1}→${config.hiddenLayer2}→6] + ${rbfPrototypes.length} RBF + ${ragIndex.length}-Vec RAG`,
    datasetProvenance: bundle.provenance,
    trainingConfig: { ...config, useCustomCalibration: false },
    splitStrategy,
    participantLevelSplit,
    syntheticMetricsDisclaimer: isSynthetic ? SYNTHETIC_METRICS_DISCLAIMER : null,
    independentTestResults,
    realWorldEvaluationNotice:
      validationStatus === "validated_real_world" && independentTestResults
        ? `Independently evaluated on ${independentTestResults.sampleCount} participant-disjoint real samples (${independentTestResults.datasetName}).`
        : REAL_WORLD_UNESTABLISHED_NOTICE,
    limitations,
    trainCount: train.length,
    valCount: val.length,
    totalSamples: samples.length,
    customSamplesCount: 0,
    ragCorpusSize: ragIndex.length,
    parameterCount,
    epochsRun: trainX.length > 0 ? config.epochs : 0,
    trainingMs: Math.max(1, Math.round(t1 - t0)),
    trainAccuracy:
      train.length > 0 ? Number(((trainCorrect / train.length) * 100).toFixed(1)) : 0,
    valAccuracy: finalValAcc,
    cv5Accuracy,
    macroF1,
    algorithmBreakdown,
    lossHistory,
    classMetrics,
    confusionMatrix,
    featureImportance: computeFeatureImportance(resMlpEnsemble),
  };

  return {
    config: { ...config, useCustomCalibration: false },
    resMlpEnsemble,
    rbfPrototypes,
    ragIndex,
    ragDocIndex,
    mean,
    std,
    report,
  };
}

/**
 * Explicitly labeled development experiment trained ONLY on the
 * Synthetic Ocular Feature Benchmark (6,000 programmatically generated vectors).
 *
 * Never mixes personal calibration samples into the benchmark dataset and
 * always marks the resulting model as `unvalidated_synthetic`.
 */
export function trainSyntheticOcularExperiment(
  config: OcularTrainingConfig = DEFAULT_OCULAR_TRAINING_CONFIG
): TrainedOcularModel {
  const syntheticBundle = getSyntheticOcularBenchmarkBundle();
  return trainOcularModelOnLabeledDataset(syntheticBundle, {
    ...config,
    useCustomCalibration: false,
  });
}

/**
 * @deprecated Use `trainSyntheticOcularExperiment()` for synthetic benchmark runs
 * or `trainOcularModelOnLabeledDataset()` for real labeled datasets.
 */
export function trainOcularNeuralModel(
  config: OcularTrainingConfig = DEFAULT_OCULAR_TRAINING_CONFIG
): TrainedOcularModel {
  return trainSyntheticOcularExperiment(config);
}

/**
 * Verifies whether a trained ocular model satisfies all scientific provenance
 * and independent-evaluation requirements for validated production inference.
 */
export function isValidatedProductionOcularModel(
  model: TrainedOcularModel | null | undefined
): boolean {
  if (!model || !model.report) return false;
  const r = model.report;
  return (
    r.validationStatus === "validated_real_world" &&
    r.experimentType === "real_data_training" &&
    r.datasetProvenance.datasetType === "real_labeled" &&
    r.datasetProvenance.isRealHumanImageDataset === true &&
    r.independentTestResults !== null &&
    r.independentTestResults.sampleCount > 0 &&
    r.independentTestResults.participantDisjoint === true
  );
}

/**
 * Computes relative 6-class model scores (integers summing to 100) from the
 * Hybrid ResMLP + RBF + Vector RAG stack.
 *
 * IMPORTANT: These outputs are relative model scores summing to 100, NOT
 * calibrated real-world emotion probabilities or confirmed emotional states.
 */
export function predictOcularScores(
  model: TrainedOcularModel,
  biometrics: OcularBiometrics
): {
  primaryEmotion: EmotionLabel;
  scores: EmotionScore[];
} {
  const rawVec = biometricsToVector(biometrics);
  const xScaled = scaleVector(rawVec, model.mean, model.std);
  const probs = stackedPredictProbs(
    xScaled,
    model.resMlpEnsemble,
    model.rbfPrototypes,
    model.ragIndex
  );

  const safeProbs = Array.from(probs, (p) =>
    Number.isFinite(p) && p >= 0 ? p : 1 / MOOD_CLASSES.length
  );
  const probSum = safeProbs.reduce((acc, v) => acc + v, 0) || 1;
  const normalized = safeProbs.map((v) => v / probSum);

  const rawPct = MOOD_CLASSES.map((emotion, idx) => ({
    emotion,
    exact: normalized[idx] * 100,
    confidence: Math.floor(normalized[idx] * 100),
  }));
  const remainder = 100 - rawPct.reduce((s, r) => s + r.confidence, 0);
  const sortedFrac = [...rawPct].sort(
    (a, b) => b.exact - b.confidence - (a.exact - a.confidence)
  );
  for (let i = 0; i < remainder; i++) {
    sortedFrac[i % sortedFrac.length].confidence += 1;
  }

  const scores: EmotionScore[] = rawPct
    .map(({ emotion, confidence }) => ({ emotion, confidence }))
    .sort((a, b) => b.confidence - a.confidence);

  return {
    primaryEmotion: scores[0]?.emotion ?? "Calm",
    scores,
  };
}

export function extractOcularActionUnits(bio: OcularBiometrics): ActionUnitSignal[] {
  const units: ActionUnitSignal[] = [];

  if (bio.cheekSquint >= 0.22 || (bio.smileIntensity ?? 0) >= 0.35) {
    const score = Math.max(bio.cheekSquint, (bio.smileIntensity ?? 0) * 0.85);
    units.push({
      code: bio.cheekSquint >= 0.22 ? "AU6+AU12" : "AU12",
      name:
        bio.cheekSquint >= 0.22
          ? "Duchenne Cheek & Eye Crinkle"
          : "Smile (Low Eye Engagement)",
      intensity: score >= 0.5 ? "High" : "Moderate",
      cue: `Orbicularis oculi ${Math.round(bio.cheekSquint * 100)}% · Smile lift ${Math.round(
        (bio.smileIntensity ?? 0) * 100
      )}%`,
    });
  }
  if (bio.browDown >= 0.24) {
    units.push({
      code: "AU4",
      name: "Brow Lowerer",
      intensity: bio.browDown >= 0.48 ? "High" : "Moderate",
      cue: `Corrugator brow furrow active (${Math.round(bio.browDown * 100)}%)`,
    });
  }
  if (bio.eyeWide >= 0.22) {
    units.push({
      code: "AU5",
      name: "Upper Lid Raiser",
      intensity: bio.eyeWide >= 0.45 ? "High" : "Moderate",
      cue: `Widened sclera vigilance aperture (${Math.round(bio.eyeWide * 100)}%)`,
    });
  }
  if (bio.browInnerUp >= 0.24) {
    units.push({
      code: "AU1",
      name: "Inner Brow Raiser",
      intensity: bio.browInnerUp >= 0.48 ? "High" : "Moderate",
      cue: `Medial frontalis oblique lift (${Math.round(bio.browInnerUp * 100)}%)`,
    });
  }
  if (bio.eyelidPtosis >= 0.36) {
    units.push({
      code: "AU43",
      name: "Eyelid Droop / Ptosis",
      intensity: bio.eyelidPtosis >= 0.58 ? "High" : "Moderate",
      cue: `Heavy upper eyelid closure index (${Math.round(bio.eyelidPtosis * 100)}%)`,
    });
  }
  if (bio.eyeSquint >= 0.30 && units.length < 4) {
    units.push({
      code: "AU7",
      name: "Lid Tightener",
      intensity: bio.eyeSquint >= 0.50 ? "High" : "Moderate",
      cue: `Lower eyelid rim tension (${Math.round(bio.eyeSquint * 100)}%)`,
    });
  }

  if (units.length === 0) {
    units.push({
      code: "AU0",
      name: "Neutral Periocular Baseline",
      intensity: "Low",
      cue: `Balanced eye aperture (EAR ${((bio.earLeft + bio.earRight) / 2).toFixed(2)}) & steady gaze`,
    });
  }

  return units.slice(0, 4);
}

export interface ClinicalZoneFinding {
  region: "Upper Face & Glabella" | "Periocular & Eyelids" | "Gaze & Blink Dynamics" | "Lower Face & Mouth";
  observation: string;
  clinicalMeaning: string;
}

export interface ClinicalFacialOcularAssessment {
  duchenneAuthenticity: "genuine" | "masked_or_polite" | "neutral";
  sadnessMarkerCount: number;
  happinessMarkerCount: number;
  differentialPattern: "Happy (Duchenne)" | "Sad / Heavy Affect" | "Masked / Polite Smile" | "Stress / Corrugator Strain" | "Anxious Vigilance" | "Fatigue / Ptosis" | "Calm Equilibrium";
  findings: ClinicalZoneFinding[];
  doctorSummary: string;
  compactTelemetryLine: string;
}

/**
 * Clinician-style multi-zone facial & ocular semiology evaluator.
 * Mirrors how a physician systematically observes upper face (AU1/AU2/AU4),
 * periocular Duchenne crinkles vs. social smiling (AU6 vs. AU12), eyelid ptosis (AU43),
 * scleral exposure (AU5), gaze/blink dynamics, and lower-face tension (AU15/AU23).
 * Explicitly reports observable physical cues rather than medical diagnoses.
 */
export function analyzeClinicalFacialOcularCues(
  bio: OcularBiometrics
): ClinicalFacialOcularAssessment {
  const smile = bio.smileIntensity ?? Math.min(1, bio.cheekSquint * 1.15);
  const frown = bio.frownTension ?? Math.min(1, bio.browDown * 0.55 + bio.browInnerUp * 0.45);
  const avgEar = (bio.earLeft + bio.earRight) * 0.5;
  const omegaSign = bio.browInnerUp >= 0.28 && bio.browInnerUp > bio.browOuterUp + 0.08;
  const duchenneSmile = smile >= 0.34 && bio.cheekSquint >= 0.24 && bio.browDown < 0.28;
  const maskedSmile =
    smile >= 0.35 &&
    bio.cheekSquint < 0.18 &&
    (bio.browInnerUp >= 0.22 || bio.browDown >= 0.24 || bio.eyelidPtosis >= 0.32 || bio.gazeDownward >= 0.34);

  const duchenneAuthenticity: ClinicalFacialOcularAssessment["duchenneAuthenticity"] =
    duchenneSmile ? "genuine" : maskedSmile ? "masked_or_polite" : "neutral";

  const findings: ClinicalZoneFinding[] = [];
  let sadnessMarkerCount = 0;
  let happinessMarkerCount = 0;

  // 1. Upper Face & Glabella
  if (omegaSign) {
    sadnessMarkerCount++;
    findings.push({
      region: "Upper Face & Glabella",
      observation: `Oblique medial inner-brow lift (AU1 ${Math.round(bio.browInnerUp * 100)}%) exceeding lateral brow`,
      clinicalMeaning: "Classic Veraguth's/Omega-brow cue commonly observed during sadness or tender distress.",
    });
  } else if (bio.browDown >= 0.32) {
    findings.push({
      region: "Upper Face & Glabella",
      observation: `Corrugator brow furrowing (AU4 ${Math.round(bio.browDown * 100)}%)`,
      clinicalMeaning: "Signals acute brow/glabellar tension linked to cognitive strain or stress.",
    });
  } else {
    findings.push({
      region: "Upper Face & Glabella",
      observation: "Soft, un-furrowed glabella and balanced brow resting tone",
      clinicalMeaning: "Low upper-face muscular tension.",
    });
  }

  // 2. Periocular & Eyelids
  if (duchenneSmile) {
    happinessMarkerCount += 2;
    findings.push({
      region: "Periocular & Eyelids",
      observation: `Bilateral orbicularis oculi cheek-squint crinkling (AU6 ${Math.round(bio.cheekSquint * 100)}%) paired with smile`,
      clinicalMeaning: "Duchenne marker distinguishing authentic positive engagement from a polite social smile.",
    });
  } else if (maskedSmile) {
    sadnessMarkerCount++;
    findings.push({
      region: "Periocular & Eyelids",
      observation: `Lower-face smile (${Math.round(smile * 100)}%) without matching AU6 eye crinkle (${Math.round(bio.cheekSquint * 100)}%)`,
      clinicalMeaning: "Consistent with a polite or masked smile while upper-face tension/heaviness remains visible.",
    });
  } else if (bio.eyelidPtosis >= 0.38 || avgEar < 0.19) {
    findings.push({
      region: "Periocular & Eyelids",
      observation: `Upper-eyelid droop/ptosis (AU43 ${Math.round(bio.eyelidPtosis * 100)}%) with narrowed palpebral aperture (EAR ${avgEar.toFixed(2)})`,
      clinicalMeaning: "Observable ocular heaviness characteristic of fatigue, depletion, or burnout.",
    });
  } else if (bio.eyeWide >= 0.32) {
    findings.push({
      region: "Periocular & Eyelids",
      observation: `Upper-lid retraction / widened sclera (AU5 ${Math.round(bio.eyeWide * 100)}%)`,
      clinicalMeaning: "Heightened sympathetic vigilance or anxious alertness.",
    });
  } else {
    findings.push({
      region: "Periocular & Eyelids",
      observation: `Balanced palpebral aperture (EAR ${avgEar.toFixed(2)}) and relaxed orbicularis oculi`,
      clinicalMeaning: "Neutral resting eyelid posture.",
    });
  }

  // 3. Gaze & Blink Dynamics
  if (bio.gazeDownward >= 0.38) {
    sadnessMarkerCount++;
    findings.push({
      region: "Gaze & Blink Dynamics",
      observation: `Sustained downward iris orientation (${Math.round(bio.gazeDownward * 100)}%)`,
      clinicalMeaning: "Downward gaze drift frequently accompanies low mood, withdrawal, or emotional heaviness.",
    });
  } else if (bio.gazeStability < 0.55 || bio.blinkRatePerMin >= 23) {
    findings.push({
      region: "Gaze & Blink Dynamics",
      observation: `Rapid blink cadence (${Math.round(bio.blinkRatePerMin)}/min) or saccadic gaze shifts (${Math.round(bio.gazeStability * 100)}% stability)`,
      clinicalMeaning: "Reflects elevated cognitive load or nervous scanning.",
    });
  } else {
    findings.push({
      region: "Gaze & Blink Dynamics",
      observation: `Steady gaze fixation (${Math.round(bio.gazeStability * 100)}%) and balanced blink cadence (${Math.round(bio.blinkRatePerMin)}/min)`,
      clinicalMeaning: "Calm visual attention regulation.",
    });
  }

  // 4. Lower Face & Mouth
  if (frown >= 0.34) {
    sadnessMarkerCount++;
    findings.push({
      region: "Lower Face & Mouth",
      observation: `Downward lip-corner / perioral press tension (AU15/23 ${Math.round(frown * 100)}%)`,
      clinicalMeaning: "Consistent with suppressed distress, sadness, or jaw/mouth holding.",
    });
  } else if (smile >= 0.34) {
    happinessMarkerCount++;
    findings.push({
      region: "Lower Face & Mouth",
      observation: `Zygomatic lip-corner elevation (AU12 ${Math.round(smile * 100)}%)`,
      clinicalMeaning: "Upward smile activation.",
    });
  } else {
    findings.push({
      region: "Lower Face & Mouth",
      observation: "Unclenched jaw and relaxed neutral perioral posture",
      clinicalMeaning: "Low lower-face muscular strain.",
    });
  }

  let differentialPattern: ClinicalFacialOcularAssessment["differentialPattern"] = "Calm Equilibrium";
  let doctorSummary =
    "Facial and periocular cues show balanced eyelid aperture, steady gaze fixation, and low muscular tension across brow and mouth.";

  if (maskedSmile) {
    differentialPattern = "Masked / Polite Smile";
    doctorSummary =
      "A lower-face smile is present without matching Duchenne eye crinkles (AU6), while subtle upper-face or gaze heaviness remains—often seen when smiling politely through stress or low mood.";
  } else if (duchenneSmile) {
    differentialPattern = "Happy (Duchenne)";
    doctorSummary =
      "Both zygomatic smile lift (AU12) and orbicularis oculi eye crinkles (AU6) are engaged with relaxed brow lines, matching an authentic Duchenne expression of positive affect.";
  } else if (sadnessMarkerCount >= 2 || (omegaSign && bio.gazeDownward >= 0.32)) {
    differentialPattern = "Sad / Heavy Affect";
    doctorSummary =
      "Observable medial inner-brow lift (AU1 Omega sign), downward gaze inclination, and perioral heaviness align with low-valence sadness cues (observable signals only, not a diagnosis).";
  } else if (bio.eyelidPtosis >= 0.42 && avgEar < 0.21) {
    differentialPattern = "Fatigue / Ptosis";
    doctorSummary =
      "Upper-eyelid droop (AU43 ptosis), narrowed eye aperture, and downward gaze indicate noticeable physical/visual fatigue rather than acute agitation.";
  } else if (bio.eyeWide >= 0.34 || (bio.blinkRatePerMin >= 24 && bio.gazeStability < 0.58)) {
    differentialPattern = "Anxious Vigilance";
    doctorSummary =
      "Widened upper eyelids (AU5), elevated blink cadence, and reduced gaze stability reflect sympathetic hypervigilance or anxious tension.";
  } else if (bio.browDown >= 0.34 || (bio.eyeSquint >= 0.35 && frown >= 0.3)) {
    differentialPattern = "Stress / Corrugator Strain";
    doctorSummary =
      "Corrugator brow furrowing (AU4) paired with lower-lid tightening (AU7) and mouth tension reflects active mental strain or stress.";
  }

  const compactTelemetryLine = `Pattern=${differentialPattern} | Duchenne=${duchenneAuthenticity} | EAR=${avgEar.toFixed(2)} Blink=${Math.round(bio.blinkRatePerMin)}/m AU1=${Math.round(bio.browInnerUp * 100)}% AU4=${Math.round(bio.browDown * 100)}% AU5=${Math.round(bio.eyeWide * 100)}% AU6=${Math.round(bio.cheekSquint * 100)}% AU7=${Math.round(bio.eyeSquint * 100)}% AU12=${Math.round(smile * 100)}% AU15=${Math.round(frown * 100)}% AU43=${Math.round(bio.eyelidPtosis * 100)}% GazeStab=${Math.round(bio.gazeStability * 100)}% GazeDown=${Math.round(bio.gazeDownward * 100)}%`;

  return {
    duchenneAuthenticity,
    sadnessMarkerCount,
    happinessMarkerCount,
    differentialPattern,
    findings,
    doctorSummary,
    compactTelemetryLine,
  };
}

export function buildLocalOcularScanResult(
  model: TrainedOcularModel,
  biometrics: OcularBiometrics
): MoodScanResult {
  const { primaryEmotion, scores } = predictOcularScores(model, biometrics);
  const ragEvidence = retrieveAffectiveRagEvidence(model, biometrics, 3);
  const clinicalObs = analyzeClinicalFacialOcularCues(biometrics);
  const rec = OCULAR_RECOMMENDATIONS[primaryEmotion];
  const avgEar = (biometrics.earLeft + biometrics.earRight) / 2;
  const isValidated = isValidatedProductionOcularModel(model);

  let valence = 0;
  let arousal = 0;
  let dominance = 0;
  for (const s of scores) {
    const w = s.confidence / 100;
    const base = OCULAR_RECOMMENDATIONS[s.emotion].affect;
    valence += base.valence * w;
    arousal += base.arousal * w;
    dominance += base.dominance * w;
  }

  const detectedSignals: string[] = [
    `Clinical Semiology: ${clinicalObs.differentialPattern} (${clinicalObs.duchenneAuthenticity === "genuine" ? "Duchenne AU6+AU12 confirmed" : clinicalObs.duchenneAuthenticity === "masked_or_polite" ? "AU12 smile without AU6 eye crinkles" : "Resting periocular baseline"})`,
    `Eye Aspect Ratio (EAR): ${avgEar.toFixed(2)} · Blink rate: ${Math.round(biometrics.blinkRatePerMin)}/min · Gaze stability: ${Math.round(biometrics.gazeStability * 100)}%`,
    isValidated
      ? `Validated Ocular Model (${model.report.modelVersion})`
      : `Experimental synthetic benchmark model (${model.report.modelVersion} — real-world accuracy not yet established)`,
  ];

  if (ragEvidence[0]) {
    detectedSignals.push(
      `Nearest Reference Profile (${ragEvidence[0].similarity}% cosine similarity): ${ragEvidence[0].title}`
    );
  }

  return {
    primaryEmotion,
    scores,
    affect: {
      valence: Math.round(valence),
      arousal: Math.round(arousal),
      dominance: Math.round(dominance),
    },
    detectedSignals: detectedSignals.slice(0, 4),
    actionUnits: extractOcularActionUnits(biometrics),
    clinicalInsight: isValidated
      ? `${clinicalObs.doctorSummary} ${rec.insight}`
      : `Experimental ocular signal (highest relative model score: ${primaryEmotion}). ${clinicalObs.doctorSummary}`,
    recommendedModule: rec.module,
    recommendedTitle: rec.title,
    recommendedReason: rec.reason,
    recommendedGameId: rec.gameId,
    engineUsed: "Hybrid ResMLP + RBF + Vector RAG",
    modalityUsed: "eyes",
    ocularBiometrics: biometrics,
    ragEvidence,
    experimentalStatus: isValidated ? "validated_production" : "experimental_unvalidated",
    modelValidationNotice: isValidated
      ? undefined
      : EXPERIMENTAL_OCULAR_SCAN_NOTICE,
    scoreSemantics: "relative_model_score",
    timestamp: Date.now(),
  };
}

/* ============================================================================
 * PRODUCTION VS. EXPERIMENTAL MODEL REGISTRY
 * - Production inference ONLY accepts a verified `validated_real_world` model.
 * - Synthetic benchmark models can NEVER enter the production inference path.
 * ============================================================================ */

let validatedProductionOcularModel: TrainedOcularModel | null = null;
let experimentalSyntheticOcularModel: TrainedOcularModel | null = null;

/**
 * Registers a verified real-data ocular model for production inference.
 * Throws if the model is synthetic, unvalidated, or lacks independent
 * participant-disjoint evaluation.
 */
export function registerValidatedProductionOcularModel(model: TrainedOcularModel): void {
  if (!isValidatedProductionOcularModel(model)) {
    throw new Error(
      "Cannot register an unvalidated or synthetic ocular model as a production emotion classifier."
    );
  }
  validatedProductionOcularModel = model;
}

export function clearValidatedProductionOcularModel(): void {
  validatedProductionOcularModel = null;
}

/**
 * Returns the validated production ocular classifier, or `null` when no
 * independently validated real-world ocular model is available.
 */
export function getProductionOcularModel(): TrainedOcularModel | null {
  if (!isValidatedProductionOcularModel(validatedProductionOcularModel)) {
    return null;
  }
  return validatedProductionOcularModel;
}

/**
 * Returns the cached experimental synthetic-benchmark model strictly for
 * development experiments, Training Lab inspection, and clearly labeled
 * experimental feature previews. Never treated as a validated classifier.
 */
export function getExperimentalSyntheticOcularModel(): TrainedOcularModel {
  if (!experimentalSyntheticOcularModel) {
    experimentalSyntheticOcularModel = trainSyntheticOcularExperiment(
      DEFAULT_OCULAR_TRAINING_CONFIG
    );
  }
  return experimentalSyntheticOcularModel;
}

export function setExperimentalSyntheticOcularModel(model: TrainedOcularModel): void {
  experimentalSyntheticOcularModel = model;
}

/** @deprecated Use `getExperimentalSyntheticOcularModel()` or `getProductionOcularModel()`. */
export function getSingletonOcularModel(): TrainedOcularModel {
  return getExperimentalSyntheticOcularModel();
}

/** @deprecated Use `setExperimentalSyntheticOcularModel()`. */
export function setSingletonOcularModel(model: TrainedOcularModel): void {
  setExperimentalSyntheticOcularModel(model);
}
