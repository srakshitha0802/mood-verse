import { beforeEach, describe, expect, it } from "vitest";
import {
  generateSyntheticOcularBenchmarkDataset,
  getSyntheticOcularBenchmarkBundle,
  getSyntheticOcularBenchmarkDataset,
  loadExternalLabeledOcularDataset,
  OCULAR_FEATURE_KEYS,
  OCULAR_RAG_KNOWLEDGE_BASE,
  SYNTHETIC_OCULAR_CLASS_COUNT,
  SYNTHETIC_OCULAR_DATASET_PROVENANCE,
  SYNTHETIC_OCULAR_GENERATION_SEED,
  SYNTHETIC_OCULAR_SAMPLES_PER_CLASS,
  SYNTHETIC_OCULAR_TOTAL_SAMPLES,
} from "../../src/utils/ocularDataset";
import {
  analyzeClinicalFacialOcularCues,
  biometricsToVector,
  buildLocalOcularScanResult,
  clearPersonalCalibrationSamples,
  clearValidatedProductionOcularModel,
  computeClassificationMetricsFromMatrix,
  DEFAULT_OCULAR_TRAINING_CONFIG,
  deletePersonalCalibrationSample,
  EXPERIMENTAL_OCULAR_SCAN_NOTICE,
  getProductionOcularModel,
  isValidatedProductionOcularModel,
  loadPersonalCalibrationSamples,
  OCULAR_BENCHMARK_PRESETS,
  participantLevelOcularSplit,
  predictOcularScores,
  REAL_WORLD_UNESTABLISHED_NOTICE,
  registerValidatedProductionOcularModel,
  retrieveAffectiveRagEvidence,
  savePersonalCalibrationSample,
  stratifiedOcularSplit,
  SYNTHETIC_METRICS_DISCLAIMER,
  trainOcularModelOnLabeledDataset,
  trainSyntheticOcularExperiment,
  undoLastPersonalCalibrationSample,
  updatePersonalCalibrationSampleLabel,
} from "../../src/utils/ocularNeuralEngine";
import { moodScanSchema } from "../../server/validation";
import type {
  EmotionLabel,
  OcularBiometrics,
  OcularDatasetProvenance,
  OcularDatasetSample,
  OcularLabeledDatasetBundle,
} from "../../src/types";

// Minimal in-memory localStorage shim for Node Vitest environment
const memoryStorage = new Map<string, string>();
const storageMock = {
  getItem: (k: string) => memoryStorage.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memoryStorage.set(k, String(v));
  },
  removeItem: (k: string) => {
    memoryStorage.delete(k);
  },
  clear: () => {
    memoryStorage.clear();
  },
};
if (typeof globalThis.localStorage === "undefined") {
  Object.defineProperty(globalThis, "localStorage", {
    value: storageMock,
    configurable: true,
  });
}
if (typeof globalThis.window === "undefined") {
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: storageMock },
    configurable: true,
  });
}

const ALL_EMOTIONS: EmotionLabel[] = [
  "Calm",
  "Happy",
  "Stressed",
  "Anxious",
  "Sad",
  "Burnout",
];

function expectAllFinite(arr: ArrayLike<number>, label: string): void {
  for (let i = 0; i < arr.length; i++) {
    expect(Number.isFinite(arr[i]), `${label}[${i}] should be finite`).toBe(true);
  }
}

function makeFixtureProvenance(
  overrides: Partial<OcularDatasetProvenance> = {}
): OcularDatasetProvenance {
  return {
    datasetId: "unit-test-fixture-dataset-v1",
    datasetName: "Unit Test Fixture Labeled Bundle",
    datasetType: "real_labeled",
    isRealHumanImageDataset: true,
    generationMethod: "Controlled unit-test fixture for software verification only.",
    sampleCount: 0,
    classCount: 6,
    featureDefinitions: SYNTHETIC_OCULAR_DATASET_PROVENANCE.featureDefinitions,
    generationSeed: null,
    labelGenerationMethod: "Fixture labels for unit testing.",
    intendedUse: "Unit test verification of real-data loader and training code paths.",
    limitations: ["Synthetic test fixture used only inside unit tests."],
    ...overrides,
  };
}

describe("Phase 1 Ocular AI/ML Foundation — Scientific Integrity & Software Correctness", () => {
  beforeEach(() => {
    clearValidatedProductionOcularModel();
    clearPersonalCalibrationSamples();
  });

  // 1. Deterministic synthetic dataset generation
  it("generates the Synthetic Ocular Feature Benchmark deterministically across repeated runs", () => {
    const run1 = generateSyntheticOcularBenchmarkDataset(SYNTHETIC_OCULAR_GENERATION_SEED);
    const run2 = generateSyntheticOcularBenchmarkDataset(SYNTHETIC_OCULAR_GENERATION_SEED);

    expect(run1.length).toBe(SYNTHETIC_OCULAR_TOTAL_SAMPLES);
    expect(run1).toEqual(run2);
    expect(getSyntheticOcularBenchmarkDataset()).toEqual(run1);
  });

  // 2. Explicit synthetic provenance metadata (no fabricated external corpus claims)
  it("exposes complete synthetic dataset provenance metadata and disclaims real human corpora", () => {
    const bundle = getSyntheticOcularBenchmarkBundle();
    const p = bundle.provenance;

    expect(p).toEqual(SYNTHETIC_OCULAR_DATASET_PROVENANCE);
    expect(p.datasetType).toBe("synthetic");
    expect(p.isRealHumanImageDataset).toBe(false);
    expect(p.generationSeed).toBe(SYNTHETIC_OCULAR_GENERATION_SEED);
    expect(p.sampleCount).toBe(6000);
    expect(p.classCount).toBe(SYNTHETIC_OCULAR_CLASS_COUNT);
    expect(p.featureDefinitions.length).toBe(OCULAR_FEATURE_KEYS.length);
    expect(p.generationMethod.length).toBeGreaterThan(20);
    expect(p.labelGenerationMethod.length).toBeGreaterThan(20);
    expect(p.intendedUse.length).toBeGreaterThan(20);
    expect(p.limitations.length).toBeGreaterThanOrEqual(3);
    expect(p.limitations.join(" ")).toMatch(/not derived from|not.*downloaded/i);

    // Reference profiles must not claim to be downloaded records from external image datasets
    expect(OCULAR_RAG_KNOWLEDGE_BASE.length).toBe(24);
    for (const doc of OCULAR_RAG_KNOWLEDGE_BASE) {
      expect(doc.source).toMatch(/^Synthetic FACS Reference Profile/);
      expect(doc.source).not.toMatch(/DISFA|AffectNet|RAF-DB|CK\+|FER2013|MPIIGaze/i);
    }
  });

  // 3. Exact per-class sample counts
  it("produces balanced per-class counts (1,000 per class, 6,000 total) tagged as synthetic", () => {
    const dataset = getSyntheticOcularBenchmarkDataset();
    expect(dataset.length).toBe(6000);

    const counts: Record<string, number> = {};
    for (const sample of dataset) {
      counts[sample.emotion] = (counts[sample.emotion] || 0) + 1;
      expect(sample.source).toBe("Synthetic-Profile-Generator");
      expect(sample.id.startsWith("synthetic-ocular-")).toBe(true);
    }

    for (const emotion of ALL_EMOTIONS) {
      expect(counts[emotion]).toBe(SYNTHETIC_OCULAR_SAMPLES_PER_CLASS);
    }
  });

  // 4. Split integrity (zero overlap, no duplicates, participant-level disjointness)
  it("preserves strict split integrity with zero ID overlap and participant-disjoint splitting", () => {
    const dataset = getSyntheticOcularBenchmarkDataset();
    const { train, val } = stratifiedOcularSplit(dataset, 0.2);

    expect(train.length + val.length).toBe(dataset.length);
    expect(val.length).toBe(1200);

    const trainIds = new Set(train.map((s) => s.id));
    const valIds = new Set(val.map((s) => s.id));
    expect(trainIds.size).toBe(train.length);
    expect(valIds.size).toBe(val.length);
    for (const id of valIds) {
      expect(trainIds.has(id)).toBe(false);
    }

    // Participant-level split guarantees no participant appears in both train and val
    const baseBio = OCULAR_BENCHMARK_PRESETS[0].biometrics;
    const participantSamples: OcularDatasetSample[] = [];
    for (let p = 1; p <= 10; p++) {
      for (let k = 0; k < 3; k++) {
        participantSamples.push({
          id: `p${p}-s${k}`,
          emotion: ALL_EMOTIONS[(p + k) % ALL_EMOTIONS.length],
          source: "Real-Labeled-Dataset",
          participantId: `participant-${p}`,
          features: baseBio,
        });
      }
    }

    const pSplit = participantLevelOcularSplit(participantSamples, 0.2);
    expect(pSplit.participantCount).toBe(10);
    expect(pSplit.train.length + pSplit.val.length).toBe(participantSamples.length);

    const trainParticipants = new Set(pSplit.train.map((s) => s.participantId));
    const valParticipants = new Set(pSplit.val.map((s) => s.participantId));
    expect(trainParticipants.size).toBeGreaterThan(0);
    expect(valParticipants.size).toBeGreaterThan(0);
    for (const pid of valParticipants) {
      expect(trainParticipants.has(pid)).toBe(false);
    }
  });

  let syntheticModel: ReturnType<typeof trainSyntheticOcularExperiment> | null = null;

  // 5, 6, 7. Valid numerical outputs, zero NaN/Infinity, confusion matrix dimensions
  it(
    "trains the synthetic benchmark experiment cleanly with valid finite parameters, valid relative scores, and 6×6 confusion matrix",
    () => {
      syntheticModel = trainSyntheticOcularExperiment(DEFAULT_OCULAR_TRAINING_CONFIG);
      const { report } = syntheticModel;

      // Provenance & disclaimers
      expect(report.experimentType).toBe("synthetic_benchmark");
      expect(report.validationStatus).toBe("unvalidated_synthetic");
      expect(report.participantLevelSplit).toBe(false);
      expect(report.independentTestResults).toBeNull();
      expect(report.syntheticMetricsDisclaimer).toBe(SYNTHETIC_METRICS_DISCLAIMER);
      expect(report.realWorldEvaluationNotice).toBe(REAL_WORLD_UNESTABLISHED_NOTICE);
      expect(report.totalSamples).toBe(6000);
      expect(report.trainCount).toBe(4800);
      expect(report.valCount).toBe(1200);
      expect(report.customSamplesCount).toBe(0);
      expect(report.lossHistory.length).toBeGreaterThan(1);
      expect(report.featureImportance.length).toBe(OCULAR_FEATURE_KEYS.length);

      // Zero NaN / Infinity across all model parameters
      expectAllFinite(syntheticModel.mean, "mean");
      expectAllFinite(syntheticModel.std, "std");
      for (let m = 0; m < syntheticModel.resMlpEnsemble.length; m++) {
        const net = syntheticModel.resMlpEnsemble[m];
        expectAllFinite(net.w1, `net[${m}].w1`);
        expectAllFinite(net.b1, `net[${m}].b1`);
        expectAllFinite(net.w2, `net[${m}].w2`);
        expectAllFinite(net.b2, `net[${m}].b2`);
        expectAllFinite(net.wSkip, `net[${m}].wSkip`);
        expectAllFinite(net.w3, `net[${m}].w3`);
        expectAllFinite(net.b3, `net[${m}].b3`);
      }
      for (let p = 0; p < syntheticModel.rbfPrototypes.length; p++) {
        expectAllFinite(syntheticModel.rbfPrototypes[p].centroid, `rbf[${p}].centroid`);
        expectAllFinite(syntheticModel.rbfPrototypes[p].invVar, `rbf[${p}].invVar`);
      }

      // Zero NaN / Infinity across all numeric report metrics
      for (const metric of [
        report.trainAccuracy,
        report.valAccuracy,
        report.cv5Accuracy,
        report.macroF1,
        report.algorithmBreakdown.resMlpAcc,
        report.algorithmBreakdown.rbfPrototypeAcc,
        report.algorithmBreakdown.vectorRagAcc,
        report.algorithmBreakdown.stackedFusionAcc,
        report.trainingMs,
        report.parameterCount,
      ]) {
        expect(Number.isFinite(metric)).toBe(true);
      }
      for (const h of report.lossHistory) {
        expect(Number.isFinite(h.loss)).toBe(true);
        expect(Number.isFinite(h.valAcc)).toBe(true);
      }

      // Confusion matrix dimensions & row/cell totals
      expect(report.confusionMatrix.length).toBe(6);
      let cmTotal = 0;
      for (const row of report.confusionMatrix) {
        expect(row.length).toBe(6);
        for (const cell of row) {
          expect(Number.isInteger(cell)).toBe(true);
          expect(cell).toBeGreaterThanOrEqual(0);
          cmTotal += cell;
        }
      }
      expect(cmTotal).toBe(report.valCount);

      // Relative model scores sum to 100 and remain finite even under malformed/extreme inputs
      const presetPred = predictOcularScores(
        syntheticModel,
        OCULAR_BENCHMARK_PRESETS[0].biometrics
      );
      expect(presetPred.scores.length).toBe(6);
      expect(presetPred.scores.reduce((acc, s) => acc + s.confidence, 0)).toBe(100);
      for (const s of presetPred.scores) {
        expect(Number.isInteger(s.confidence)).toBe(true);
        expect(s.confidence).toBeGreaterThanOrEqual(0);
        expect(s.confidence).toBeLessThanOrEqual(100);
      }

      const extremeBio: OcularBiometrics = {
        earLeft: Number.NaN,
        earRight: Number.POSITIVE_INFINITY,
        blinkRatePerMin: Number.NEGATIVE_INFINITY,
        eyeWide: Number.NaN,
        eyeSquint: 0,
        browInnerUp: 0,
        browDown: 0,
        browOuterUp: 0,
        cheekSquint: 0,
        gazeStability: 0,
        gazeDownward: 0,
        gazeAversion: 0,
        eyelidPtosis: 0,
        browAsymmetry: 0,
        smileIntensity: Number.NaN,
        frownTension: Number.POSITIVE_INFINITY,
      };
      const extremePred = predictOcularScores(syntheticModel, extremeBio);
      expect(extremePred.scores.length).toBe(6);
      expect(extremePred.scores.reduce((acc, s) => acc + s.confidence, 0)).toBe(100);
      for (const s of extremePred.scores) {
        expect(Number.isFinite(s.confidence)).toBe(true);
      }

      // RAG evidence retrieval returns valid bounded cosine similarity values
      const ragMatches = retrieveAffectiveRagEvidence(
        syntheticModel,
        OCULAR_BENCHMARK_PRESETS[0].biometrics,
        3
      );
      expect(ragMatches.length).toBe(3);
      for (const match of ragMatches) {
        expect(Number.isFinite(match.similarity)).toBe(true);
        expect(match.similarity).toBeGreaterThanOrEqual(0);
        expect(match.similarity).toBeLessThanOrEqual(100);
      }
    },
    25000
  );

  // 8. Exact precision, recall, and F1 math verification
  it("computes exact precision, recall, F1, and macro-F1 from confusion matrices (including zero-support classes)", () => {
    const knownMatrix = [
      // Predicted: Calm, Happy, Stressed, Anxious, Sad, Burnout
      [8, 2, 0, 0, 0, 0], // Actual Calm: TP=8, support=10, predTotal=10 -> P=80.0, R=80.0, F1=80.0
      [2, 6, 2, 0, 0, 0], // Actual Happy: TP=6, support=10, predTotal=8 -> P=75.0, R=60.0, F1=66.7
      [0, 0, 4, 1, 0, 0], // Actual Stressed: TP=4, support=5, predTotal=6 -> P=66.7, R=80.0, F1=72.7
      [0, 0, 0, 0, 0, 0], // Actual Anxious: TP=0, support=0, predTotal=1 -> P=0.0, R=0.0, F1=0.0
      [0, 0, 0, 0, 5, 0], // Actual Sad: TP=5, support=5, predTotal=5 -> P=100.0, R=100.0, F1=100.0
      [0, 0, 0, 0, 0, 0], // Actual Burnout: TP=0, support=0, predTotal=0 -> P=0.0, R=0.0, F1=0.0
    ];

    const { classMetrics, macroF1 } = computeClassificationMetricsFromMatrix(knownMatrix);
    expect(classMetrics).toEqual([
      { emotion: "Calm", precision: 80.0, recall: 80.0, f1: 80.0, support: 10 },
      { emotion: "Happy", precision: 75.0, recall: 60.0, f1: 66.7, support: 10 },
      { emotion: "Stressed", precision: 66.7, recall: 80.0, f1: 72.7, support: 5 },
      { emotion: "Anxious", precision: 0.0, recall: 0.0, f1: 0.0, support: 0 },
      { emotion: "Sad", precision: 100.0, recall: 100.0, f1: 100.0, support: 5 },
      { emotion: "Burnout", precision: 0.0, recall: 0.0, f1: 0.0, support: 0 },
    ]);
    const expectedMacro = Number(((80.0 + 66.7 + 72.7 + 0.0 + 100.0 + 0.0) / 6).toFixed(1));
    expect(macroF1).toBe(expectedMacro);

    // Cross-check the trained synthetic model's own report metrics against its confusion matrix
    const model = syntheticModel ?? trainSyntheticOcularExperiment(DEFAULT_OCULAR_TRAINING_CONFIG);
    const recomputed = computeClassificationMetricsFromMatrix(model.report.confusionMatrix);
    expect(model.report.classMetrics).toEqual(recomputed.classMetrics);
    expect(model.report.macroF1).toBe(recomputed.macroF1);
  });

  // 9. Graceful handling of empty datasets and missing classes
  it("handles empty datasets and missing-class datasets gracefully without NaN, Infinity, or synthetic fallback", () => {
    const emptyBundle: OcularLabeledDatasetBundle = {
      provenance: makeFixtureProvenance({
        datasetId: "empty-dataset",
        datasetName: "Empty Fixture Dataset",
        sampleCount: 0,
      }),
      samples: [],
    };

    const emptyModel = trainOcularModelOnLabeledDataset(emptyBundle, {
      ...DEFAULT_OCULAR_TRAINING_CONFIG,
      epochs: 3,
    });
    expect(emptyModel.report.totalSamples).toBe(0);
    expect(emptyModel.report.trainCount).toBe(0);
    expect(emptyModel.report.valCount).toBe(0);
    expect(emptyModel.report.epochsRun).toBe(0);
    expect(emptyModel.report.validationStatus).toBe("unvalidated_real");
    expect(emptyModel.report.confusionMatrix.length).toBe(6);
    expect(
      emptyModel.report.confusionMatrix.flat().every((c) => c === 0)
    ).toBe(true);
    expect(Number.isFinite(emptyModel.report.valAccuracy)).toBe(true);
    expect(Number.isFinite(emptyModel.report.cv5Accuracy)).toBe(true);
    expect(Number.isFinite(emptyModel.report.macroF1)).toBe(true);

    const emptyPred = predictOcularScores(
      emptyModel,
      OCULAR_BENCHMARK_PRESETS[0].biometrics
    );
    expect(emptyPred.scores.length).toBe(6);
    expect(emptyPred.scores.reduce((acc, s) => acc + s.confidence, 0)).toBe(100);
    for (const s of emptyPred.scores) {
      expect(Number.isFinite(s.confidence)).toBe(true);
    }

    // Dataset with only 2 of 6 emotion classes present
    const partialSamples: OcularDatasetSample[] = [];
    for (let i = 0; i < 10; i++) {
      partialSamples.push({
        id: `partial-calm-${i}`,
        emotion: "Calm",
        source: "Real-Labeled-Dataset",
        participantId: `part-${i % 5}`,
        features: OCULAR_BENCHMARK_PRESETS[3].biometrics,
      });
      partialSamples.push({
        id: `partial-happy-${i}`,
        emotion: "Happy",
        source: "Real-Labeled-Dataset",
        participantId: `part-${(i % 5) + 5}`,
        features: OCULAR_BENCHMARK_PRESETS[0].biometrics,
      });
    }

    const partialBundle: OcularLabeledDatasetBundle = {
      provenance: makeFixtureProvenance({
        datasetId: "partial-2-class-dataset",
        datasetName: "Partial 2-Class Fixture",
        sampleCount: partialSamples.length,
        classCount: 2,
      }),
      samples: partialSamples,
    };

    const partialModel = trainOcularModelOnLabeledDataset(partialBundle, {
      ...DEFAULT_OCULAR_TRAINING_CONFIG,
      epochs: 4,
    });
    expect(partialModel.report.totalSamples).toBe(20);
    expect(partialModel.report.participantLevelSplit).toBe(true);
    expect(partialModel.report.validationStatus).toBe("unvalidated_real");
    expect(partialModel.report.limitations.join(" ")).toContain("omitted 4 emotion class");
    expect(Number.isFinite(partialModel.report.valAccuracy)).toBe(true);
    expect(Number.isFinite(partialModel.report.cv5Accuracy)).toBe(true);
    expect(Number.isFinite(partialModel.report.macroF1)).toBe(true);

    const cmSum = partialModel.report.confusionMatrix
      .flat()
      .reduce((acc, v) => acc + v, 0);
    expect(cmSum).toBe(partialModel.report.valCount);

    const partialPred = predictOcularScores(
      partialModel,
      OCULAR_BENCHMARK_PRESETS[0].biometrics
    );
    expect(partialPred.scores.reduce((acc, s) => acc + s.confidence, 0)).toBe(100);
    for (const s of partialPred.scores) {
      expect(Number.isFinite(s.confidence)).toBe(true);
    }
  });

  // 10 & 11. Production vs experimental separation & provenance enforcement
  it("prevents synthetic or unvalidated models from entering production inference and marks outputs experimental", () => {
    const model = syntheticModel ?? trainSyntheticOcularExperiment(DEFAULT_OCULAR_TRAINING_CONFIG);

    // Production model is unavailable by default when no independently validated real model exists
    expect(getProductionOcularModel()).toBeNull();
    expect(isValidatedProductionOcularModel(model)).toBe(false);

    // Attempting to register a synthetic model as a production classifier must throw
    expect(() => registerValidatedProductionOcularModel(model)).toThrow(
      /unvalidated or synthetic/i
    );
    expect(getProductionOcularModel()).toBeNull();

    // Real-data loader must reject synthetic bundles masquerading as real datasets
    expect(() =>
      loadExternalLabeledOcularDataset({
        provenance: makeFixtureProvenance({
          datasetType: "real_labeled",
          isRealHumanImageDataset: false,
        }),
        samples: [],
      })
    ).toThrow(/isRealHumanImageDataset: true/i);

    // Real-data training WITHOUT an independent participant-disjoint test set remains unvalidated
    const unvalidatedRealModel = trainOcularModelOnLabeledDataset(
      {
        provenance: makeFixtureProvenance({ sampleCount: 6 }),
        samples: ALL_EMOTIONS.map((emotion, idx) => ({
          id: `real-unval-${idx}`,
          emotion,
          source: "Real-Labeled-Dataset",
          participantId: `subj-${idx}`,
          features: OCULAR_BENCHMARK_PRESETS[idx % OCULAR_BENCHMARK_PRESETS.length].biometrics,
        })),
      },
      { ...DEFAULT_OCULAR_TRAINING_CONFIG, epochs: 2 }
    );
    expect(unvalidatedRealModel.report.validationStatus).toBe("unvalidated_real");
    expect(isValidatedProductionOcularModel(unvalidatedRealModel)).toBe(false);
    expect(() => registerValidatedProductionOcularModel(unvalidatedRealModel)).toThrow();

    // Local scan result built from a synthetic model is explicitly marked experimental & relative-score
    const scanResult = buildLocalOcularScanResult(
      model,
      OCULAR_BENCHMARK_PRESETS[0].biometrics
    );
    expect(scanResult.experimentalStatus).toBe("experimental_unvalidated");
    expect(scanResult.scoreSemantics).toBe("relative_model_score");
    expect(scanResult.modelValidationNotice).toBe(EXPERIMENTAL_OCULAR_SCAN_NOTICE);
    expect(scanResult.modalityUsed).toBe("eyes");
    expect(scanResult.actionUnits.length).toBeGreaterThan(0);
  });

  // 12. AI predictions cannot become training labels; personal calibration requires explicit consent & stays isolated
  it("blocks AI predictions from becoming labels and isolates consented personal calibrations from benchmark training", () => {
    const bio = OCULAR_BENCHMARK_PRESETS[0].biometrics;

    // AI prediction as labelSource MUST be rejected even if consent flags are true
    expect(() =>
      savePersonalCalibrationSample(bio, "Happy", {
        userConfirmed: true,
        consentGranted: true,
        labelSource: "model_prediction",
      })
    ).toThrow(/AI predictions cannot automatically/i);

    // Missing user confirmation MUST be rejected
    expect(() =>
      savePersonalCalibrationSample(bio, "Happy", {
        userConfirmed: false,
        consentGranted: true,
        labelSource: "user_confirmed_correction",
      })
    ).toThrow(/confirmation/i);

    // Missing consent MUST be rejected
    expect(() =>
      savePersonalCalibrationSample(bio, "Happy", {
        userConfirmed: true,
        consentGranted: false,
        labelSource: "user_confirmed_correction",
      })
    ).toThrow(/consent/i);

    expect(loadPersonalCalibrationSamples().length).toBe(0);

    // Explicitly user-confirmed & consented personal calibration succeeds
    const afterSave = savePersonalCalibrationSample(bio, "Calm", {
      userConfirmed: true,
      consentGranted: true,
      labelSource: "user_confirmed_correction",
    });
    expect(afterSave.length).toBe(1);
    expect(afterSave[0].source).toBe("Personal-User-Calibration");
    expect(afterSave[0].userConfirmed).toBe(true);

    // Updating label requires explicit consent/confirmation and rejects model_prediction
    expect(() =>
      updatePersonalCalibrationSampleLabel(afterSave[0].id, "Happy", {
        userConfirmed: true,
        consentGranted: true,
        labelSource: "model_prediction",
      })
    ).toThrow(/AI predictions/i);

    const afterUpdate = updatePersonalCalibrationSampleLabel(afterSave[0].id, "Happy", {
      userConfirmed: true,
      consentGranted: true,
      labelSource: "user_confirmed_correction",
    });
    expect(afterUpdate[0].emotion).toBe("Happy");

    // Personal calibration records NEVER mix into synthetic benchmark training
    const benchmarkRun = trainSyntheticOcularExperiment({
      ...DEFAULT_OCULAR_TRAINING_CONFIG,
      epochs: 2,
      useCustomCalibration: true,
    });
    expect(benchmarkRun.report.totalSamples).toBe(6000);
    expect(benchmarkRun.report.customSamplesCount).toBe(0);

    // Undo, delete, and clear controls work cleanly
    savePersonalCalibrationSample(bio, "Sad", {
      userConfirmed: true,
      consentGranted: true,
      labelSource: "user_confirmed_correction",
    });
    expect(loadPersonalCalibrationSamples().length).toBe(2);

    const afterUndo = undoLastPersonalCalibrationSample();
    expect(afterUndo.length).toBe(1);
    expect(afterUndo[0].id).toBe(afterSave[0].id);

    const afterDelete = deletePersonalCalibrationSample(afterSave[0].id);
    expect(afterDelete.length).toBe(0);
  });

  // Strict server payload validation preserved
  it("strictly validates ocularBiometrics and ragEvidence on /api/mood-scan and rejects malformed payloads", () => {
    const validPayload = {
      modality: "eyes",
      ocularBiometrics: {
        earLeft: 0.24,
        earRight: 0.24,
        blinkRatePerMin: 15,
        eyeWide: 0.06,
        eyeSquint: 0.34,
        browInnerUp: 0.09,
        browDown: 0.04,
        browOuterUp: 0.18,
        cheekSquint: 0.42,
        gazeStability: 0.84,
        gazeDownward: 0.11,
        gazeAversion: 0.08,
        eyelidPtosis: 0.05,
        browAsymmetry: 0.05,
        smileIntensity: 0.62,
        frownTension: 0.04,
        baselineCalibrated: true,
      },
      ragEvidence: [
        {
          id: "rag-happy-1",
          emotion: "Happy",
          title: "Genuine Duchenne Smile (AU6+AU12)",
          source: "Synthetic FACS Reference Profile · Canonical Duchenne",
          facsPattern: "AU6 Cheek Raiser + AU12 Lip Corner Puller",
          clinicalSummary:
            "Authentic positive affect engages orbicularis oculi eye crinkles alongside zygomatic smile lift.",
          similarity: 94,
        },
      ],
    };

    expect(moodScanSchema.safeParse(validPayload).success).toBe(true);

    // Reject out-of-range biometric value (> 1 for smileIntensity)
    const invalidBounds = {
      ...validPayload,
      ocularBiometrics: {
        ...validPayload.ocularBiometrics,
        smileIntensity: 5.2,
      },
    };
    expect(moodScanSchema.safeParse(invalidBounds).success).toBe(false);

    // Reject > 3 RAG evidence entries
    const tooManyRag = {
      ...validPayload,
      ragEvidence: [
        validPayload.ragEvidence[0],
        validPayload.ragEvidence[0],
        validPayload.ragEvidence[0],
        validPayload.ragEvidence[0],
      ],
    };
    expect(moodScanSchema.safeParse(tooManyRag).success).toBe(false);

    // Reject unexpected extra property (strict schema)
    const invalidExtraField = {
      ...validPayload,
      ocularBiometrics: {
        ...validPayload.ocularBiometrics,
        injectedField: "bad",
      },
    };
    expect(moodScanSchema.safeParse(invalidExtraField).success).toBe(false);
  });

  it("performs clinician-style 4-zone facial/ocular differential observation (Duchenne joy, masked smile, sadness, anxiety, fatigue) on 28D vectors", () => {
    const happyPreset = OCULAR_BENCHMARK_PRESETS.find((p) => p.emotion === "Happy")!.biometrics;
    const sadPreset = OCULAR_BENCHMARK_PRESETS.find((p) => p.emotion === "Sad")!.biometrics;
    const anxiousPreset = OCULAR_BENCHMARK_PRESETS.find((p) => p.emotion === "Anxious")!.biometrics;
    const burnoutPreset = OCULAR_BENCHMARK_PRESETS.find((p) => p.emotion === "Burnout")!.biometrics;

    expect(biometricsToVector(happyPreset).length).toBe(28);

    const happyObs = analyzeClinicalFacialOcularCues(happyPreset);
    expect(happyObs.duchenneAuthenticity).toBe("genuine");
    expect(happyObs.differentialPattern).toBe("Happy (Duchenne)");
    expect(happyObs.findings.length).toBe(4);

    const maskedSmileObs = analyzeClinicalFacialOcularCues({
      ...sadPreset,
      smileIntensity: 0.62,
      cheekSquint: 0.06,
      browInnerUp: 0.42,
      gazeDownward: 0.45,
    });
    expect(maskedSmileObs.duchenneAuthenticity).toBe("masked_or_polite");
    expect(maskedSmileObs.differentialPattern).toBe("Masked / Polite Smile");

    const sadObs = analyzeClinicalFacialOcularCues(sadPreset);
    expect(sadObs.differentialPattern).toBe("Sad / Heavy Affect");
    expect(sadObs.sadnessMarkerCount).toBeGreaterThanOrEqual(2);

    const anxiousObs = analyzeClinicalFacialOcularCues(anxiousPreset);
    expect(anxiousObs.differentialPattern).toBe("Anxious Vigilance");

    const fatigueObs = analyzeClinicalFacialOcularCues(burnoutPreset);
    expect(fatigueObs.differentialPattern).toBe("Fatigue / Ptosis");
  });
});
