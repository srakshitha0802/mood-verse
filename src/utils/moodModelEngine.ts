import type {
  AffectiveCoordinates,
  ClassMetrics,
  EmotionLabel,
  EmotionScore,
  GameId,
  ModelTrainingConfig,
  ModelTrainingReport,
  ModuleId,
  MoodDatasetSample,
  MoodScanResult,
  VoiceProsodyMetrics,
} from "../types.ts";
import {
  DIRECT_EMOTION_ANCHORS,
  EMOTION_VAD_CENTROIDS,
  GOEMOTIONS_WELLNESS_CORPUS,
  NEGATED_REVERSAL_MAP,
  NRC_VAD_LEXICON,
  RAVDESS_PROSODY_CENTROIDS,
} from "./moodDatasets.ts";

export const MOOD_CLASSES: EmotionLabel[] = [
  "Calm",
  "Happy",
  "Stressed",
  "Anxious",
  "Sad",
  "Burnout",
];

const CUSTOM_DATASET_STORAGE_KEY = "mv_mood_custom_dataset_v1";

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "is", "are", "was", "were", "be",
  "been", "being", "to", "of", "in", "on", "at", "by", "for", "with", "from",
  "as", "that", "this", "these", "those", "it", "its", "i", "me", "my", "we",
  "our", "you", "your", "they", "them", "their", "he", "she", "him", "her",
  "am", "just", "about", "into", "through", "during", "before", "after",
  "above", "below", "up", "out", "off", "over", "under", "then",
  "once", "here", "there", "when", "where", "why", "how", "all", "any", "both",
  "each", "few", "more", "most", "other", "some", "such", "than", "too",
  "very", "will", "would", "could", "should", "have", "has", "had", "do",
  "does", "did", "like", "really", "feel", "feeling", "today", "right", "now",
]);

const NEGATION_TOKENS = new Set([
  "not", "never", "no", "dont", "don't", "cant", "can't", "wont", "won't",
  "cannot", "hardly", "barely", "without", "zero", "nothing", "neither", "nor",
]);

const INTENSIFIER_TOKENS = new Set([
  "very", "extremely", "deeply", "totally", "completely", "utterly", "so",
  "super", "incredibly", "overwhelmingly", "chronically", "terribly", "bone",
]);

export const DEFAULT_TRAINING_CONFIG: ModelTrainingConfig = {
  epochs: 80,
  learningRate: 0.18,
  l2Lambda: 0.0015,
  useNrcVad: true,
  useNaiveBayesBlend: true,
  useCustomSamples: true,
};

const MODULE_RECOMMENDATIONS: Record<
  EmotionLabel,
  {
    module: ModuleId;
    title: string;
    reason: string;
    gameId: GameId;
    insight: string;
  }
> = {
  Calm: {
    module: "care",
    title: "Capture This Grounded Moment",
    reason: "Anchoring calm periods in your journal strengthens long-term nervous system resilience.",
    gameId: "lumina",
    insight:
      "Your affective signals show steady valence and low physiological arousal. Preserving this quiet state with mindful reflection or gentle acoustic play will help lock in calm.",
  },
  Happy: {
    module: "games",
    title: "Play Starlight or Mochi Cafe",
    reason: "Savor positive momentum with lighthearted creative play or record a gratitude note.",
    gameId: "mochi",
    insight:
      "Elevated positive valence and bright engagement cues stand out strongly. Taking a brief moment to notice what contributed to this lift builds lasting emotional resources.",
  },
  Stressed: {
    module: "vr",
    title: "Enter an Immersive VR Sanctuary",
    reason: "A visual horizon shift lowers cognitive load and releases physical shoulder and jaw tension.",
    gameId: "meadow",
    insight:
      "High-arousal pressure and workload strain signals are dominant right now. Stepping out of task-switching for five minutes of somatic or visual decompression helps reset clarity.",
  },
  Anxious: {
    module: "breathing",
    title: "4-7-8 Nervous System Breathing",
    reason: "Extending your exhale signals vagal safety and slows racing anticipatory loops within 2 minutes.",
    gameId: "origami",
    insight:
      "Elevated nervous arousal paired with low perceived control cues detected. Grounding your breath and bringing attention back to the immediate physical room will help settle the spiral.",
  },
  Sad: {
    module: "aura",
    title: "Talk Warmly with Aura",
    reason: "Putting heavy or lonely feelings into words in a judgment-free space softens emotional weight.",
    gameId: "kintsugi",
    insight:
      "Lower valence and tender, quiet affective signals are present. You do not need to force brightness right now—gentle companionship and self-compassion are the most supportive next steps.",
  },
  Burnout: {
    module: "soundscapes",
    title: "Zero-Effort Ocean & Alpha Waves",
    reason: "Restorative soundscapes allow deep nervous system recovery without demanding focus or effort.",
    gameId: "kintsugi",
    insight:
      "Low arousal and depleted energy cues indicate nervous system exhaustion rather than a lack of willpower. Prioritize genuine cognitive rest and boundary-setting before pushing further.",
  },
};

export interface ExtractedFeatureVector {
  terms: Map<string, number>; // term -> weighted TF
  vad: AffectiveCoordinates; // 0..100
  vadHits: number;
  matchedTerms: string[];
}

/**
 * Negation-aware unigram + bigram + NRC-VAD feature extractor.
 */
export function extractTextFeatures(rawText: string): ExtractedFeatureVector {
  const clean = rawText
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s!?]/g, " ")
    .trim();

  const rawTokens = clean.split(/\s+/).filter(Boolean);
  const terms = new Map<string, number>();
  const matchedTerms: string[] = [];

  let vadV = 0;
  let vadA = 0;
  let vadD = 0;
  let vadWeightSum = 0;
  let vadHits = 0;

  let negationWindow = 0;
  let intensifierBoost = 1.0;

  const keptTokens: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i].replace(/[!?]+$/g, "");
    if (!tok) continue;

    if (NEGATION_TOKENS.has(tok)) {
      negationWindow = 3;
      terms.set(`neg_cue_${tok}`, (terms.get(`neg_cue_${tok}`) || 0) + 0.9);
      continue;
    }

    if (INTENSIFIER_TOKENS.has(tok)) {
      intensifierBoost = 1.35;
      continue;
    }

    const vad = NRC_VAD_LEXICON[tok];
    if (vad) {
      let [v, a, d] = vad;
      if (negationWindow > 0) {
        // Flip valence and reduce dominance when negated ("not happy", "not calm")
        v = 1 - v * 0.85;
        d = Math.max(0.15, d * 0.6);
      }
      vadV += v * intensifierBoost;
      vadA += a * intensifierBoost;
      vadD += d * intensifierBoost;
      vadWeightSum += intensifierBoost;
      vadHits += 1;
      matchedTerms.push(negationWindow > 0 ? `not ${tok}` : tok);
    }

    if (!STOP_WORDS.has(tok) && tok.length >= 2) {
      const featureKey = negationWindow > 0 ? `not_${tok}` : tok;
      terms.set(featureKey, (terms.get(featureKey) || 0) + intensifierBoost);
      keptTokens.push(featureKey);
    }

    if (negationWindow > 0) negationWindow -= 1;
    intensifierBoost = 1.0;
  }

  // Add consecutive bigrams for phrase sensitivity ("heart_racing", "burnt_out", "zero_energy")
  for (let i = 0; i < keptTokens.length - 1; i++) {
    const bigram = `${keptTokens[i]}_${keptTokens[i + 1]}`;
    terms.set(bigram, (terms.get(bigram) || 0) + 1.25);
  }

  // Punctuation prosody cues
  const exclamations = (rawText.match(/!/g) || []).length;
  if (exclamations >= 1) {
    terms.set("__punct_exclaim__", Math.min(2, exclamations * 0.7));
  }
  if (rawText.includes("?")) {
    terms.set("__punct_question__", 0.75);
  }

  const valence =
    vadWeightSum > 0 ? Math.round((vadV / vadWeightSum) * 100) : 52;
  const arousal =
    vadWeightSum > 0 ? Math.round((vadA / vadWeightSum) * 100) : 44;
  const dominance =
    vadWeightSum > 0 ? Math.round((vadD / vadWeightSum) * 100) : 54;

  return {
    terms,
    vad: {
      valence: Math.max(4, Math.min(96, valence)),
      arousal: Math.max(4, Math.min(96, arousal)),
      dominance: Math.max(4, Math.min(96, dominance)),
    },
    vadHits,
    matchedTerms: Array.from(new Set(matchedTerms)).slice(0, 6),
  };
}

interface SparseSample {
  indices: number[];
  values: number[];
  vad: AffectiveCoordinates;
  vadHits: number;
  anchorProbs: number[];
  anchorHits: number;
  labelIndex: number;
}

interface TrainedMoodModel {
  config: ModelTrainingConfig;
  vocab: Map<string, number>;
  invVocab: string[];
  idf: Float64Array;
  // Softmax neural weights: [numClasses][vocabSize + 3 VAD features]
  weights: Float64Array[];
  biases: Float64Array;
  // Complement / Multinomial Naive Bayes log likelihoods
  nbLogPriors: Float64Array;
  nbLogLikelihoods: Float64Array[];
  nbDefaultLogProb: Float64Array;
  report: ModelTrainingReport;
}

function softmax(logits: number[], temperature = 1.0): number[] {
  const scaled = logits.map((x) => x / temperature);
  const maxVal = Math.max(...scaled);
  const exps = scaled.map((x) => Math.exp(x - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

/**
 * Load user-added custom fine-tuning samples from localStorage.
 */
export function getCustomTrainingSamples(): MoodDatasetSample[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DATASET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MoodDatasetSample =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as MoodDatasetSample).text === "string" &&
          MOOD_CLASSES.includes((item as MoodDatasetSample).emotion)
      )
      .slice(0, 200);
  } catch {
    return [];
  }
}

export function addCustomTrainingSample(
  text: string,
  emotion: EmotionLabel
): MoodDatasetSample[] {
  const clean = text.trim().slice(0, 500);
  if (!clean) return getCustomTrainingSamples();
  const existing = getCustomTrainingSamples();
  const newSample: MoodDatasetSample = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: clean,
    emotion,
    dataset: "Custom-User",
  };
  const next: MoodDatasetSample[] = [newSample, ...existing].slice(0, 200);
  try {
    localStorage.setItem(CUSTOM_DATASET_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage limits
  }
  return next;
}

export function clearCustomTrainingSamples(): void {
  try {
    localStorage.removeItem(CUSTOM_DATASET_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Deterministic stratified 80/20 split so validation accuracy is reproducible and honest.
 */
function stratifiedSplit(samples: MoodDatasetSample[]): {
  train: MoodDatasetSample[];
  val: MoodDatasetSample[];
} {
  const train: MoodDatasetSample[] = [];
  const val: MoodDatasetSample[] = [];
  const buckets: Record<EmotionLabel, MoodDatasetSample[]> = {
    Calm: [],
    Happy: [],
    Stressed: [],
    Anxious: [],
    Sad: [],
    Burnout: [],
  };

  for (const s of samples) {
    buckets[s.emotion].push(s);
  }

  for (const emotion of MOOD_CLASSES) {
    const group = buckets[emotion];
    group.forEach((sample, idx) => {
      // Every 5th sample goes to held-out validation (20%)
      if (idx % 5 === 4 && sample.dataset !== "Custom-User") {
        val.push(sample);
      } else {
        train.push(sample);
      }
    });
  }

  return { train, val };
}

function buildSparseSample(
  text: string,
  labelIndex: number,
  vocab: Map<string, number>,
  idf: Float64Array
): SparseSample {
  const feat = extractTextFeatures(text);
  const indices: number[] = [];
  const values: number[] = [];
  let normSq = 0;

  feat.terms.forEach((tf, term) => {
    const idx = vocab.get(term);
    if (idx !== undefined) {
      const val = (1 + Math.log(tf)) * idf[idx];
      indices.push(idx);
      values.push(val);
      normSq += val * val;
    }
  });

  // L2-normalize TF-IDF vector
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < values.length; i++) {
    values[i] /= norm;
  }

  const anchor = predictFromDirectAnchors(feat);

  return {
    indices,
    values,
    vad: feat.vad,
    vadHits: feat.vadHits,
    anchorProbs: anchor.probs,
    anchorHits: anchor.hits,
    labelIndex,
  };
}

/**
 * Computes NRC-VAD Gaussian proximity probabilities across the 6 emotion centroids.
 */
export function predictFromVad(vad: AffectiveCoordinates): number[] {
  const v = vad.valence / 100;
  const a = vad.arousal / 100;
  const d = vad.dominance / 100;

  const logits = MOOD_CLASSES.map((emotion) => {
    const [cv, ca, cd] = EMOTION_VAD_CENTROIDS[emotion];
    const distSq =
      1.35 * (v - cv) * (v - cv) +
      1.15 * (a - ca) * (a - ca) +
      0.85 * (d - cd) * (d - cd);
    return -distSq * 6.5;
  });

  return softmax(logits, 1.0);
}

const ANCHOR_TOKEN_TO_CLASS = new Map<string, number>();
MOOD_CLASSES.forEach((emotion, idx) => {
  for (const token of DIRECT_EMOTION_ANCHORS[emotion]) {
    ANCHOR_TOKEN_TO_CLASS.set(token, idx);
  }
});

/**
 * High-precision lexical + negation-reversal anchor head.
 * Ensures short everyday check-ins ("sad", "stressed", "not happy", "not anxious anymore")
 * and clinical phrases classify cleanly without getting drowned by neutral stop tokens.
 */
export function predictFromDirectAnchors(feat: ExtractedFeatureVector): {
  probs: number[];
  hits: number;
} {
  const numClasses = MOOD_CLASSES.length;
  const logits = new Array<number>(numClasses).fill(0);
  let hits = 0;

  feat.terms.forEach((weight, term) => {
    const negatedTarget = NEGATED_REVERSAL_MAP[term];
    if (negatedTarget) {
      const targetIdx = MOOD_CLASSES.indexOf(negatedTarget);
      if (targetIdx >= 0) {
        logits[targetIdx] += 2.6 * weight;
        hits += 1;
      }
      // Suppress the negated root emotion if present
      const root = term.replace(/^not_/, "");
      const rootIdx = ANCHOR_TOKEN_TO_CLASS.get(root);
      if (rootIdx !== undefined && rootIdx !== targetIdx) {
        logits[rootIdx] -= 1.8 * weight;
      }
      return;
    }

    const clsIdx = ANCHOR_TOKEN_TO_CLASS.get(term);
    if (clsIdx !== undefined) {
      const isBigram = term.includes("_");
      logits[clsIdx] += (isBigram ? 2.4 : 1.75) * weight;
      hits += 1;
    }
  });

  if (hits === 0) {
    return { probs: new Array<number>(numClasses).fill(1 / numClasses), hits: 0 };
  }
  return { probs: softmax(logits, 0.85), hits };
}

/**
 * Computes RAVDESS-inspired vocal prosody probabilities from real Web Audio API metrics.
 */
export function predictFromProsody(prosody: VoiceProsodyMetrics): number[] {
  const logits = MOOD_CLASSES.map((emotion) => {
    const c = RAVDESS_PROSODY_CENTROIDS[emotion];
    const dPitch = (prosody.pitchHz - c.pitchHz) / 62;
    const dEnergy = (prosody.energyRms - c.energyRms) / 24;
    const dCadence = (prosody.cadenceZcr - c.cadenceZcr) / 24;
    const dBright = (prosody.brightnessHz - c.brightnessHz) / 680;
    const distSq =
      dPitch * dPitch * 0.88 +
      dEnergy * dEnergy * 1.2 +
      dCadence * dCadence * 1.12 +
      dBright * dBright * 0.82;
    return -distSq * 0.62;
  });

  return softmax(logits, 1.0);
}

let cachedModel: TrainedMoodModel | null = null;

/**
 * Trains the full dual-head ensemble (L2 Softmax Classifier + Multinomial NB + NRC-VAD)
 * on the curated multi-dataset corpus + optional custom user samples, and evaluates
 * real held-out validation metrics & confusion matrix.
 */
export function trainMoodModel(
  partialConfig?: Partial<ModelTrainingConfig>
): ModelTrainingReport {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const config: ModelTrainingConfig = {
    ...DEFAULT_TRAINING_CONFIG,
    ...partialConfig,
  };

  const customSamples = config.useCustomSamples ? getCustomTrainingSamples() : [];
  // Up-weight custom user samples slightly (2x) so user feedback adapts immediately
  const allSamples: MoodDatasetSample[] = [
    ...GOEMOTIONS_WELLNESS_CORPUS,
    ...customSamples,
    ...customSamples,
  ];

  const { train, val } = stratifiedSplit(allSamples);
  const numClasses = MOOD_CLASSES.length;

  // 1. Build vocabulary and document frequencies strictly from the training split (no leakage!)
  const docFreq = new Map<string, number>();
  const trainExtracted = train.map((s) => {
    const feat = extractTextFeatures(s.text);
    const seen = new Set<string>();
    feat.terms.forEach((_tf, term) => {
      if (!seen.has(term)) {
        seen.add(term);
        docFreq.set(term, (docFreq.get(term) || 0) + 1);
      }
    });
    return { sample: s, feat };
  });

  const vocab = new Map<string, number>();
  const invVocab: string[] = [];
  docFreq.forEach((df, term) => {
    // Include single-occurrence domain tokens and multi-occurrence bigrams
    if (df >= 1) {
      vocab.set(term, invVocab.length);
      invVocab.push(term);
    }
  });

  const vocabSize = invVocab.length;
  const idf = new Float64Array(vocabSize);
  const N = train.length;
  for (let i = 0; i < vocabSize; i++) {
    const df = docFreq.get(invVocab[i]) || 1;
    idf[i] = Math.log((N + 1) / (df + 1)) + 1.0;
  }

  // 2. Vectorize train & validation splits
  const trainVectors = train.map((s) =>
    buildSparseSample(s.text, MOOD_CLASSES.indexOf(s.emotion), vocab, idf)
  );
  const valVectors = val.map((s) =>
    buildSparseSample(s.text, MOOD_CLASSES.indexOf(s.emotion), vocab, idf)
  );

  // 3. Train Head 2: Laplace-Smoothed Multinomial Naive Bayes
  const classDocCounts = new Float64Array(numClasses);
  const classTermSums = Array.from({ length: numClasses }, () => new Float64Array(vocabSize));
  const classTotalWeight = new Float64Array(numClasses);

  for (const vec of trainVectors) {
    classDocCounts[vec.labelIndex] += 1;
    for (let k = 0; k < vec.indices.length; k++) {
      const idx = vec.indices[k];
      const w = vec.values[k];
      classTermSums[vec.labelIndex][idx] += w;
      classTotalWeight[vec.labelIndex] += w;
    }
  }

  const alpha = 0.65;
  const nbLogPriors = new Float64Array(numClasses);
  const nbLogLikelihoods = Array.from(
    { length: numClasses },
    () => new Float64Array(vocabSize)
  );
  const nbDefaultLogProb = new Float64Array(numClasses);

  for (let c = 0; c < numClasses; c++) {
    nbLogPriors[c] = Math.log((classDocCounts[c] + 1) / (trainVectors.length + numClasses));
    const denom = classTotalWeight[c] + alpha * vocabSize;
    nbDefaultLogProb[c] = Math.log(alpha / denom);
    for (let j = 0; j < vocabSize; j++) {
      nbLogLikelihoods[c][j] = Math.log((classTermSums[c][j] + alpha) / denom);
    }
  }

  // 4. Train Head 1: L2-Regularized Multinomial Softmax Classifier (SGD + Momentum + Cosine LR)
  const featureDim = vocabSize + 3; // TF-IDF + 3 continuous NRC-VAD features
  const weights = Array.from({ length: numClasses }, () => new Float64Array(featureDim));
  const velocities = Array.from({ length: numClasses }, () => new Float64Array(featureDim));
  const biases = new Float64Array(numClasses);

  const forwardSoftmax = (sample: SparseSample): number[] => {
    const logits = new Array<number>(numClasses);
    const vNorm = (sample.vad.valence - 50) / 50;
    const aNorm = (sample.vad.arousal - 50) / 50;
    const dNorm = (sample.vad.dominance - 50) / 50;

    for (let c = 0; c < numClasses; c++) {
      const wc = weights[c];
      let z = biases[c];
      for (let k = 0; k < sample.indices.length; k++) {
        z += wc[sample.indices[k]] * sample.values[k];
      }
      if (config.useNrcVad && sample.vadHits > 0) {
        z += wc[vocabSize] * vNorm + wc[vocabSize + 1] * aNorm + wc[vocabSize + 2] * dNorm;
      }
      logits[c] = z;
    }
    return softmax(logits, 1.0);
  };

  const evaluateSplit = (
    samplesList: SparseSample[],
    useEnsemble: boolean
  ): { accuracy: number; confusion: number[][] } => {
    const confusion = Array.from({ length: numClasses }, () =>
      new Array<number>(numClasses).fill(0)
    );
    let correct = 0;

    for (const s of samplesList) {
      const pSoft = forwardSoftmax(s);
      let finalProbs = pSoft;

      if (useEnsemble) {
        // Compute NB probs
        const nbLogits = new Array<number>(numClasses);
        for (let c = 0; c < numClasses; c++) {
          let lp = nbLogPriors[c];
          for (let k = 0; k < s.indices.length; k++) {
            lp += nbLogLikelihoods[c][s.indices[k]] * s.values[k] * 2.2;
          }
          nbLogits[c] = lp;
        }
        const pNb = softmax(nbLogits, 1.0);
        const pVad = predictFromVad(s.vad);

        finalProbs = MOOD_CLASSES.map((_em, c) => {
          const wSoft = 0.46;
          const wNb = config.useNaiveBayesBlend ? 0.2 : 0;
          const wVad = config.useNrcVad && s.vadHits > 0 ? 0.16 : 0;
          const wAnchor = s.anchorHits > 0 ? 0.28 : 0;
          const sumW = wSoft + wNb + wVad + wAnchor;
          return (
            wSoft * pSoft[c] +
            wNb * pNb[c] +
            wVad * pVad[c] +
            wAnchor * s.anchorProbs[c]
          ) / sumW;
        });
      }

      let bestC = 0;
      for (let c = 1; c < numClasses; c++) {
        if (finalProbs[c] > finalProbs[bestC]) bestC = c;
      }
      confusion[s.labelIndex][bestC] += 1;
      if (bestC === s.labelIndex) correct += 1;
    }

    return {
      accuracy: samplesList.length > 0 ? (correct / samplesList.length) * 100 : 0,
      confusion,
    };
  };

  const epochs = Math.max(15, Math.min(160, Math.round(config.epochs)));
  const baseLr = Math.max(0.02, Math.min(0.5, config.learningRate));
  const momentum = 0.72;
  const lossHistory: Array<{ epoch: number; loss: number; valAcc: number }> = [];
  const logEvery = Math.max(1, Math.floor(epochs / 14));

  // Deterministic pseudo-shuffle indices per epoch
  const order = trainVectors.map((_, i) => i);

  for (let epoch = 1; epoch <= epochs; epoch++) {
    // Cosine annealing learning rate
    const lr =
      baseLr * (0.15 + 0.85 * 0.5 * (1 + Math.cos((Math.PI * (epoch - 1)) / epochs)));

    // Deterministic Fisher-Yates shuffle seeded by epoch
    let seed = epoch * 2654435761;
    for (let i = order.length - 1; i > 0; i--) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }

    let epochLoss = 0;

    for (let idxPos = 0; idxPos < order.length; idxPos++) {
      const s = trainVectors[order[idxPos]];
      const probs = forwardSoftmax(s);
      epochLoss += -Math.log(Math.max(1e-7, probs[s.labelIndex]));

      const vNorm = (s.vad.valence - 50) / 50;
      const aNorm = (s.vad.arousal - 50) / 50;
      const dNorm = (s.vad.dominance - 50) / 50;

      for (let c = 0; c < numClasses; c++) {
        const err = probs[c] - (c === s.labelIndex ? 1 : 0);
        biases[c] -= lr * err * 0.35;

        const wc = weights[c];
        const vc = velocities[c];

        for (let k = 0; k < s.indices.length; k++) {
          const fIdx = s.indices[k];
          const grad = err * s.values[k] + config.l2Lambda * wc[fIdx];
          vc[fIdx] = momentum * vc[fIdx] - lr * grad;
          wc[fIdx] += vc[fIdx];
        }

        if (config.useNrcVad && s.vadHits > 0) {
          const vadVals = [vNorm, aNorm, dNorm];
          for (let d = 0; d < 3; d++) {
            const fIdx = vocabSize + d;
            const grad = err * vadVals[d] * 0.55 + config.l2Lambda * wc[fIdx];
            vc[fIdx] = momentum * vc[fIdx] - lr * grad;
            wc[fIdx] += vc[fIdx];
          }
        }
      }
    }

    if (epoch === 1 || epoch % logEvery === 0 || epoch === epochs) {
      const avgLoss = epochLoss / Math.max(1, trainVectors.length);
      const valEval = evaluateSplit(valVectors, true);
      lossHistory.push({
        epoch,
        loss: Number(avgLoss.toFixed(3)),
        valAcc: Number(valEval.accuracy.toFixed(1)),
      });
    }
  }

  // 5. Final evaluation on train & held-out validation splits
  const trainEval = evaluateSplit(trainVectors, true);
  const valEval = evaluateSplit(valVectors, true);

  const classMetrics: ClassMetrics[] = MOOD_CLASSES.map((emotion, c) => {
    const tp = valEval.confusion[c][c];
    let rowSum = 0;
    let colSum = 0;
    for (let k = 0; k < numClasses; k++) {
      rowSum += valEval.confusion[c][k];
      colSum += valEval.confusion[k][c];
    }
    const precision = colSum > 0 ? (tp / colSum) * 100 : 0;
    const recall = rowSum > 0 ? (tp / rowSum) * 100 : 0;
    const f1 =
      precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return {
      emotion,
      precision: Number(precision.toFixed(1)),
      recall: Number(recall.toFixed(1)),
      f1: Number(f1.toFixed(1)),
      support: rowSum,
    };
  });

  const macroF1 =
    classMetrics.reduce((acc, m) => acc + m.f1, 0) / Math.max(1, classMetrics.length);

  // Extract top learned feature weights per emotion for explainability
  const topFeatures = {} as Record<EmotionLabel, Array<{ term: string; weight: number }>>;
  for (let c = 0; c < numClasses; c++) {
    const pairs: Array<{ term: string; weight: number }> = [];
    const wc = weights[c];
    for (let j = 0; j < vocabSize; j++) {
      const term = invVocab[j];
      if (term.startsWith("__") || term.startsWith("neg_cue_")) continue;
      if (wc[j] > 0.15) {
        pairs.push({
          term: term.replace(/_/g, " "),
          weight: Number(wc[j].toFixed(2)),
        });
      }
    }
    pairs.sort((a, b) => b.weight - a.weight);
    topFeatures[MOOD_CLASSES[c]] = pairs.slice(0, 6);
  }

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const report: ModelTrainingReport = {
    trainedAt: Date.now(),
    trainCount: train.length,
    valCount: val.length,
    totalSamples: GOEMOTIONS_WELLNESS_CORPUS.length + customSamples.length,
    customSamplesCount: customSamples.length,
    vocabSize,
    parameterCount: numClasses * (featureDim + 1 + vocabSize),
    epochsRun: epochs,
    trainingMs: Math.max(1, Math.round(t1 - t0)),
    trainAccuracy: Number(trainEval.accuracy.toFixed(1)),
    valAccuracy: Number(valEval.accuracy.toFixed(1)),
    macroF1: Number(macroF1.toFixed(1)),
    lossHistory,
    classMetrics,
    confusionMatrix: valEval.confusion,
    topFeatures,
  };

  cachedModel = {
    config,
    vocab,
    invVocab,
    idf,
    weights,
    biases,
    nbLogPriors,
    nbLogLikelihoods,
    nbDefaultLogProb,
    report,
  };

  return report;
}

export function ensureTrainedMoodModel(): TrainedMoodModel {
  if (!cachedModel) {
    trainMoodModel(DEFAULT_TRAINING_CONFIG);
  }
  return cachedModel!;
}

export function getTrainingReport(): ModelTrainingReport {
  return ensureTrainedMoodModel().report;
}

export function getActiveTrainingConfig(): ModelTrainingConfig {
  return ensureTrainedMoodModel().config;
}

/**
 * Runs real multi-modal ensemble inference using the trained Softmax + Naive Bayes + NRC-VAD + optional RAVDESS prosody model.
 */
export function runTrainedMoodInference(params: {
  text?: string;
  selectedPrior?: EmotionLabel;
  prosody?: VoiceProsodyMetrics;
  modality?: "camera" | "voice" | "text";
}): MoodScanResult {
  const model = ensureTrainedMoodModel();
  const text = (params.text || "").trim();
  const numClasses = MOOD_CLASSES.length;
  const feat = extractTextFeatures(text);

  // Build TF-IDF vector using trained vocabulary
  const indices: number[] = [];
  const values: number[] = [];
  let normSq = 0;

  feat.terms.forEach((tf, term) => {
    const idx = model.vocab.get(term);
    if (idx !== undefined) {
      const val = (1 + Math.log(tf)) * model.idf[idx];
      indices.push(idx);
      values.push(val);
      normSq += val * val;
    }
  });
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < values.length; i++) values[i] /= norm;

  const hasTextFeatures = indices.length > 0;
  const vNorm = (feat.vad.valence - 50) / 50;
  const aNorm = (feat.vad.arousal - 50) / 50;
  const dNorm = (feat.vad.dominance - 50) / 50;

  // Head 1: Softmax Neural Logits
  const softLogits = new Array<number>(numClasses).fill(0);
  for (let c = 0; c < numClasses; c++) {
    const wc = model.weights[c];
    let z = model.biases[c];
    for (let k = 0; k < indices.length; k++) {
      z += wc[indices[k]] * values[k];
    }
    if (model.config.useNrcVad && feat.vadHits > 0) {
      z +=
        wc[model.invVocab.length] * vNorm +
        wc[model.invVocab.length + 1] * aNorm +
        wc[model.invVocab.length + 2] * dNorm;
    }
    softLogits[c] = z;
  }
  const pSoft = softmax(softLogits, 0.92);

  // Head 2: Multinomial NB Log-Posteriors
  const nbLogits = new Array<number>(numClasses).fill(0);
  for (let c = 0; c < numClasses; c++) {
    let lp = model.nbLogPriors[c];
    for (let k = 0; k < indices.length; k++) {
      lp += model.nbLogLikelihoods[c][indices[k]] * values[k] * 2.2;
    }
    nbLogits[c] = lp;
  }
  const pNb = softmax(nbLogits, 1.0);

  // Head 3: NRC-VAD Affective Centroid Proximity
  const pVad = predictFromVad(feat.vad);

  // Head 4: Negation-Aware Lexical Anchor Classifier
  const anchorResult = predictFromDirectAnchors(feat);

  // Head 5: Optional RAVDESS Voice Prosody
  const pProsody = params.prosody ? predictFromProsody(params.prosody) : null;

  // Blend probabilities based on available modalities
  const blended = MOOD_CLASSES.map((emotion, c) => {
    let sum = 0;
    let totalW = 0;

    if (hasTextFeatures) {
      sum += pSoft[c] * 0.46;
      totalW += 0.46;
      if (model.config.useNaiveBayesBlend) {
        sum += pNb[c] * 0.2;
        totalW += 0.2;
      }
    }

    if (anchorResult.hits > 0) {
      const anchorWeight = indices.length <= 2 ? 0.48 : 0.32;
      sum += anchorResult.probs[c] * anchorWeight;
      totalW += anchorWeight;
    }

    if (model.config.useNrcVad && feat.vadHits > 0) {
      sum += pVad[c] * 0.18;
      totalW += 0.18;
    }

    if (pProsody) {
      const prosodyWeight = hasTextFeatures || anchorResult.hits > 0 ? 0.3 : 0.92;
      sum += pProsody[c] * prosodyWeight;
      totalW += prosodyWeight;
    }

    if (params.selectedPrior) {
      const priorProb = emotion === params.selectedPrior ? 0.72 : 0.056;
      const priorWeight = hasTextFeatures || pProsody ? 0.28 : 1.0;
      sum += priorProb * priorWeight;
      totalW += priorWeight;
    }

    if (totalW === 0) {
      return emotion === "Calm" ? 0.35 : 0.13;
    }
    return sum / totalW;
  });

  // Normalize to clean integer percentages summing to 100
  const probSum = blended.reduce((a, b) => a + b, 0) || 1;
  const scores: EmotionScore[] = MOOD_CLASSES.map((emotion, idx) => ({
    emotion,
    confidence: Math.max(1, Math.round((blended[idx] / probSum) * 100)),
  }));
  scores.sort((a, b) => b.confidence - a.confidence);
  const drift = 100 - scores.reduce((a, s) => a + s.confidence, 0);
  scores[0].confidence += drift;

  const primaryEmotion = scores[0].emotion;

  // Refine affective coordinates if only prosody or prior was given
  let affect: AffectiveCoordinates = feat.vad;
  if (feat.vadHits === 0) {
    const [cv, ca, cd] = EMOTION_VAD_CENTROIDS[primaryEmotion];
    affect = {
      valence: Math.round(cv * 100),
      arousal: Math.round(
        params.prosody
          ? (ca * 100 * 0.5 + params.prosody.energyRms * 0.5)
          : ca * 100
      ),
      dominance: Math.round(cd * 100),
    };
  }

  // Build explainable signals list
  const detectedSignals: string[] = [];
  if (feat.matchedTerms.length > 0) {
    detectedSignals.push(
      `Affective cues: ${feat.matchedTerms.slice(0, 4).join(", ")}`
    );
  }
  if (params.prosody) {
    detectedSignals.push(
      `Vocal pitch ${Math.round(params.prosody.pitchHz)} Hz · Energy ${Math.round(
        params.prosody.energyRms
      )}% · Cadence ${Math.round(params.prosody.cadenceZcr)}%`
    );
  }
  detectedSignals.push(
    `Circumplex coordinates: Valence ${affect.valence}% · Arousal ${affect.arousal}% · Agency ${affect.dominance}%`
  );
  if (model.report.customSamplesCount > 0 && model.config.useCustomSamples) {
    detectedSignals.push(
      `Personalized with ${model.report.customSamplesCount} custom fine-tuning sample${
        model.report.customSamplesCount === 1 ? "" : "s"
      }`
    );
  }

  const rec = MODULE_RECOMMENDATIONS[primaryEmotion];

  return {
    primaryEmotion,
    scores,
    affect,
    detectedSignals,
    actionUnits: [],
    clinicalInsight: rec.insight,
    recommendedModule: rec.module,
    recommendedTitle: rec.title,
    recommendedReason: rec.reason,
    recommendedGameId: rec.gameId,
    engineUsed: "Local Trained ML Ensemble",
    modalityUsed: params.modality || "text",
    timestamp: Date.now(),
  };
}
