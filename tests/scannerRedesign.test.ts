import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import type {
  ActivityFeedbackRecord,
  EmotionalAssessmentSnapshot,
  OcularBiometrics,
  PixelQualityMetrics,
  WellnessAssessmentSession,
} from "../src/types";
import {
  EYE_REGION_NON_PROOF_DISCLAIMER,
  evaluateImageQualityFromPixels,
  evaluateScanQuality,
  runVisualAssessment,
} from "../src/utils/visualAssessmentEngine";
import {
  analyzeTextAssessment,
  applyUserTextCorrections,
} from "../src/utils/textAssessmentEngine";
import {
  appendActivityFeedbackRecord,
  buildAiUserComparison,
  buildBeforeAfterComparisonReport,
  clearAllLocalAssessmentData,
  createVisualAccuracyFeedback,
  generatePersonalizedRecommendations,
  loadActiveAssessmentSession,
  loadActivityFeedbackHistory,
  loadAssessmentSessions,
  markActivityStatus,
  NON_CAUSAL_COMPARISON_NOTICE,
  recordActivityHelpfulness,
  replaceRecommendedActivity,
  saveActiveAssessmentSession,
  upsertAssessmentSessionLocal,
  validateSelfReport,
} from "../src/utils/wellnessAssessmentEngine";
import {
  clearPersonalCalibrationSamples,
  clearValidatedProductionOcularModel,
  DEFAULT_OCULAR_TRAINING_CONFIG,
  loadPersonalCalibrationSamples,
  OCULAR_BENCHMARK_PRESETS,
  savePersonalCalibrationSample,
  trainSyntheticOcularExperiment,
} from "../src/utils/ocularNeuralEngine";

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
  get length() {
    return memoryStorage.size;
  },
  key: (index: number) => Array.from(memoryStorage.keys())[index] ?? null,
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

function makeHealthyLandmarks(): NormalizedLandmark[] {
  const lm: NormalizedLandmark[] = Array.from({ length: 478 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  // Bounding box covering ~20% of frame
  lm[0] = { x: 0.25, y: 0.2, z: 0, visibility: 1 };
  lm[1] = { x: 0.75, y: 0.8, z: 0, visibility: 1 };
  // Left eye corners & vertical lids
  lm[33] = { x: 0.36, y: 0.42, z: 0, visibility: 1 };
  lm[133] = { x: 0.45, y: 0.42, z: 0, visibility: 1 };
  lm[159] = { x: 0.405, y: 0.405, z: 0, visibility: 1 };
  lm[145] = { x: 0.405, y: 0.435, z: 0, visibility: 1 };
  // Right eye corners & vertical lids
  lm[362] = { x: 0.55, y: 0.42, z: 0, visibility: 1 };
  lm[263] = { x: 0.64, y: 0.42, z: 0, visibility: 1 };
  lm[386] = { x: 0.595, y: 0.405, z: 0, visibility: 1 };
  lm[374] = { x: 0.595, y: 0.435, z: 0, visibility: 1 };
  return lm;
}

const GOOD_PIXEL_METRICS: PixelQualityMetrics = {
  width: 640,
  height: 480,
  brightnessMean: 128,
  contrastScore: 44,
  blurScore: 145,
  lightingCondition: "normal",
};

const SAMPLE_BIOMETRICS: OcularBiometrics = {
  ...OCULAR_BENCHMARK_PRESETS[0].biometrics,
  smileIntensity: 0.58,
  frownTension: 0.08,
  browDown: 0.1,
  browInnerUp: 0.12,
};

function makeUniformRgba(w: number, h: number, value: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = value;
    buf[i + 1] = value;
    buf[i + 2] = value;
    buf[i + 3] = 255;
  }
  return buf;
}

function makeSharpCheckerRgba(w: number, h: number, low = 55, high = 205): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const v = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0 ? high : low;
      buf[idx] = v;
      buf[idx + 1] = v;
      buf[idx + 2] = v;
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

describe("Moodverse Phases 2–6 Complete Scanner Redesign", () => {
  beforeEach(() => {
    memoryStorage.clear();
    clearValidatedProductionOcularModel();
    clearPersonalCalibrationSamples();
  });

  // 1 & 2. Live camera & upload paths + strict Full-Face vs Eye-Region separation
  it("supports both live camera and image upload while strictly separating full-face and eye-region analysis", () => {
    const landmarks = makeHealthyLandmarks();

    const liveOut = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: GOOD_PIXEL_METRICS,
      faceCount: 1,
      landmarks,
      biometrics: SAMPLE_BIOMETRICS,
    });

    expect(liveOut.source).toBe("live_camera");
    expect(liveOut.quality.usable).toBe(true);
    expect(liveOut.fullFace).not.toBeNull();
    expect(liveOut.eyeRegion).not.toBeNull();
    expect(liveOut.fullFace!.observableFeatures.smileActivity).toBeGreaterThan(0.5);
    expect(liveOut.eyeRegion!.isStaticCapture).toBe(false);
    expect(liveOut.eyeRegion!.observableCharacteristics.blinkRatePerMin).not.toBeNull();
    expect(liveOut.eyeRegion!.nonProofDisclaimer).toBe(EYE_REGION_NON_PROOF_DISCLAIMER);

    const uploadOut = runVisualAssessment({
      captureSource: "image_upload",
      pixelMetrics: GOOD_PIXEL_METRICS,
      faceCount: 1,
      landmarks,
      biometrics: SAMPLE_BIOMETRICS,
    });

    expect(uploadOut.source).toBe("image_upload");
    expect(uploadOut.quality.usable).toBe(true);
    expect(uploadOut.eyeRegion!.isStaticCapture).toBe(true);
    // Static uploads do not fabricate temporal blink cadence or gaze stability
    expect(uploadOut.eyeRegion!.observableCharacteristics.blinkRatePerMin).toBeNull();
    expect(uploadOut.eyeRegion!.observableCharacteristics.gazeStability).toBeNull();
    expect(uploadOut.eyeRegion!.nonProofDisclaimer).toBe(EYE_REGION_NON_PROOF_DISCLAIMER);
  });

  // 3. Scan-quality failure handling (blur, lighting, missing face, obscured eyes, multiple faces, unsuitable upload)
  it("detects blurry images, poor/overexposed lighting, missing faces, multiple faces, obscured eyes, and unsuitable uploads", () => {
    // Pixel-level checks
    const blurryPixels = evaluateImageQualityFromPixels(makeUniformRgba(320, 240, 120), 320, 240);
    expect(blurryPixels.blurScore).toBe(0);
    const blurryQuality = evaluateScanQuality({
      captureSource: "image_upload",
      pixelMetrics: blurryPixels,
      faceCount: 1,
      landmarks: makeHealthyLandmarks(),
      biometrics: SAMPLE_BIOMETRICS,
    });
    expect(blurryQuality.usable).toBe(false);
    expect(blurryQuality.issues.some((i) => i.code === "blurry")).toBe(true);

    const darkPixels = evaluateImageQualityFromPixels(makeUniformRgba(320, 240, 12), 320, 240);
    expect(darkPixels.lightingCondition).toBe("dark");
    const darkQuality = evaluateScanQuality({
      captureSource: "live_camera",
      pixelMetrics: darkPixels,
      faceCount: 1,
      landmarks: makeHealthyLandmarks(),
      biometrics: SAMPLE_BIOMETRICS,
    });
    expect(darkQuality.issues.some((i) => i.code === "poor_lighting")).toBe(true);

    const brightPixels = evaluateImageQualityFromPixels(makeUniformRgba(320, 240, 250), 320, 240);
    expect(brightPixels.lightingCondition).toBe("bright");
    const brightQuality = evaluateScanQuality({
      captureSource: "live_camera",
      pixelMetrics: brightPixels,
      faceCount: 1,
      landmarks: makeHealthyLandmarks(),
      biometrics: SAMPLE_BIOMETRICS,
    });
    expect(brightQuality.issues.some((i) => i.code === "overexposed")).toBe(true);

    const sharpPixels = evaluateImageQualityFromPixels(makeSharpCheckerRgba(320, 240), 320, 240);
    expect(sharpPixels.blurScore).toBeGreaterThan(50);

    // Missing face
    const noFace = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: GOOD_PIXEL_METRICS,
      faceCount: 0,
      landmarks: null,
      biometrics: null,
    });
    expect(noFace.quality.usable).toBe(false);
    expect(noFace.quality.issues.some((i) => i.code === "no_face")).toBe(true);
    expect(noFace.fullFace).toBeNull();
    expect(noFace.eyeRegion).toBeNull();

    // Multiple faces -> safely rejected and asks for single-person image
    const multiFace = runVisualAssessment({
      captureSource: "image_upload",
      pixelMetrics: GOOD_PIXEL_METRICS,
      faceCount: 3,
      landmarks: makeHealthyLandmarks(),
      biometrics: SAMPLE_BIOMETRICS,
    });
    expect(multiFace.quality.usable).toBe(false);
    expect(multiFace.quality.issues.some((i) => i.code === "multiple_faces")).toBe(true);
    expect(multiFace.quality.recommendations.join(" ")).toMatch(/single-person/i);
    expect(multiFace.fullFace).toBeNull();

    // Obscured eyes -> flagged warning and eye-region model scoring skipped
    const obscuredEyes = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: GOOD_PIXEL_METRICS,
      faceCount: 1,
      landmarks: makeHealthyLandmarks(),
      biometrics: { ...SAMPLE_BIOMETRICS, earLeft: 0.05, earRight: 0.05 },
    });
    expect(obscuredEyes.quality.eyesVisible).toBe(false);
    expect(obscuredEyes.quality.issues.some((i) => i.code === "eyes_obscured")).toBe(true);
    expect(obscuredEyes.eyeRegion?.eyeRegionQuality).toBe("obscured");
    expect(obscuredEyes.eyeRegion?.modelEstimate.availability).toBe("unavailable");

    // Unsuitable upload format
    const badUpload = runVisualAssessment({
      captureSource: "image_upload",
      pixelMetrics: { width: 0, height: 0, brightnessMean: 0, contrastScore: 0, blurScore: 0, lightingCondition: "dark" },
      faceCount: 0,
      landmarks: null,
      biometrics: null,
      uploadUnsupportedReason: "Unsupported file format.",
    });
    expect(badUpload.quality.usable).toBe(false);
    expect(badUpload.quality.issues.some((i) => i.code === "unsuitable_upload")).toBe(true);
  });

  // 4, 5 & 6. Text scanner fallback, explicit source labeling, mixed emotions, negation & user corrections
  it("recognizes mixed simultaneous emotions, handles negations, labels source as text_analysis, and supports user corrections", () => {
    const promptExample =
      "I'm happy that I passed my exam, but I'm exhausted and worried about my future.";
    const mixed = analyzeTextAssessment(promptExample);

    expect(mixed.source).toBe("text_analysis");
    expect(mixed.isMixedState).toBe(true);
    const emotions = mixed.detectedEmotions.map((d) => d.emotion);
    expect(emotions).toContain("Happy");
    expect(emotions).toContain("Anxious");
    expect(emotions.some((e) => e === "Overwhelmed" || e === "Stressed")).toBe(true);
    expect(mixed.contextTopics).toContain("academics / exams");
    expect(mixed.contextTopics).toContain("future / uncertainty");

    // Negation handling
    const negatedStress = analyzeTextAssessment("I am not stressed anymore and feeling calm.");
    const negEmotions = negatedStress.detectedEmotions.map((d) => d.emotion);
    expect(negEmotions).not.toContain("Stressed");
    expect(negEmotions).toContain("Peaceful");
    expect(negatedStress.negationsHandled.length).toBeGreaterThan(0);

    const negatedHappy = analyzeTextAssessment("I'm not happy about how today went.");
    expect(negatedHappy.detectedEmotions.map((d) => d.emotion)).not.toContain("Happy");

    // Honest uncertainty on ambiguous/minimal text
    const ambiguous = analyzeTextAssessment("hmm");
    expect(ambiguous.uncertaintyLevel).toBe("high");
    expect(ambiguous.uncertaintyReason).toBeTruthy();

    // User corrections stored explicitly
    const corrected = applyUserTextCorrections(mixed, ["Happy", "Overwhelmed"]);
    expect(corrected.userCorrections).toEqual(["Happy", "Overwhelmed"]);
  });

  // 7. Self-report validation (multiple selections, 1-10 rating bounds)
  it("validates multiple emotion selections and enforces strict 1-10 rating bounds", () => {
    const missingEmotion = validateSelfReport({
      emotions: [],
      ratings: { stress: 6, calmness: 4, energy: 5, overallMood: 5 },
    });
    expect(missingEmotion.valid).toBe(false);

    const outOfBounds = validateSelfReport({
      emotions: ["Stressed"],
      ratings: { stress: 12, calmness: 0, energy: 5, overallMood: 5 },
    });
    expect(outOfBounds.valid).toBe(false);

    const validMulti = validateSelfReport({
      emotions: ["Happy", "Overwhelmed", "Anxious"],
      ratings: { stress: 7, calmness: 4, energy: 3, overallMood: 6 },
      note: "Passed my exam but feeling drained.",
    });
    expect(validMulti.valid).toBe(true);
    expect(validMulti.sanitized?.emotions).toEqual(["Happy", "Overwhelmed", "Anxious"]);
    expect(validMulti.sanitized?.ratings.stress).toBe(7);
  });

  // 8 & 9. AI disagreement never overwrites user self-report + visual feedback stored separately
  it("never overwrites user self-report when AI differs and stores visual accuracy feedback separately", () => {
    const expModel = trainSyntheticOcularExperiment({
      ...DEFAULT_OCULAR_TRAINING_CONFIG,
      epochs: 3,
    });
    const visual = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: GOOD_PIXEL_METRICS,
      faceCount: 1,
      landmarks: makeHealthyLandmarks(),
      biometrics: { ...SAMPLE_BIOMETRICS, smileIntensity: 0.72 },
      experimentalOcularModel: expModel,
    });

    const userReport = validateSelfReport({
      emotions: ["Stressed", "Sad"],
      ratings: { stress: 8, calmness: 3, energy: 3, overallMood: 4 },
    }).sanitized!;

    const comparison = buildAiUserComparison({
      selfReport: userReport,
      visualAssessment: visual,
      textAssessment: null,
    });

    expect(comparison.alignment).toBe("differs");
    expect(userReport.emotions).toEqual(["Stressed", "Sad"]);
    expect(comparison.userReportedSummary).toContain("Stressed, Sad");
    expect(comparison.conflictsAndUncertainty.length).toBeGreaterThan(0);

    // Visual accuracy feedback stored separately from training data
    const fb = createVisualAccuracyFeedback("partly", "I smiled out of habit even though stressed.");
    expect(fb.accuracy).toBe("partly");
    expect(fb.storedSeparatelyFromTraining).toBe(true);
    expect(loadPersonalCalibrationSamples().length).toBe(0);
  });

  // 10, 11, 12 & 13. Multi-factor recommendations, replacement, arbitrary completion order, incomplete sessions
  it("generates flexible multi-factor recommendations, supports replacement, arbitrary completion order, and skipped/incomplete sessions", () => {
    const lowEnergyReport = validateSelfReport({
      emotions: ["Overwhelmed", "Anxious"],
      ratings: { stress: 8, calmness: 2, energy: 2, overallMood: 4 },
    }).sanitized!;

    const highEnergyComplexReport = validateSelfReport({
      emotions: ["Happy", "Stressed", "Anxious"],
      ratings: { stress: 8, calmness: 4, energy: 7, overallMood: 6 },
    }).sanitized!;

    const priorFeedback: ActivityFeedbackRecord[] = [
      {
        id: "fb-1",
        catalogId: "music-soundscapes",
        category: "music",
        title: "Calming Soundscapes",
        helpfulness: "yes",
        emotionsAtTime: ["Overwhelmed"],
        recordedAt: Date.now() - 1000,
      },
      {
        id: "fb-2",
        catalogId: "vr-sanctuary",
        category: "vr",
        title: "VR Sanctuary Experience",
        helpfulness: "no",
        emotionsAtTime: ["Overwhelmed"],
        recordedAt: Date.now() - 2000,
      },
    ];

    const lowEnergyPlan = generatePersonalizedRecommendations({
      selfReport: lowEnergyReport,
      feedbackHistory: priorFeedback,
    });
    const complexPlan = generatePersonalizedRecommendations({
      selfReport: highEnergyComplexReport,
      feedbackHistory: priorFeedback,
    });

    // Flexible count (not rigid)
    expect(lowEnergyPlan.length).toBe(2);
    expect(complexPlan.length).toBe(4);
    expect(lowEnergyPlan.every((a) => a.reason.length > 10)).toBe(true);
    // Previously helpful activity prioritized over disliked one
    expect(lowEnergyPlan.some((a) => a.catalogId === "music-soundscapes")).toBe(true);

    // Complete items in arbitrary order (e.g., last item first)
    const lastId = complexPlan[complexPlan.length - 1].id;
    let updated = markActivityStatus(complexPlan, lastId, "completed");
    expect(updated.find((a) => a.id === lastId)?.status).toBe("completed");
    expect(updated[0].status).toBe("pending");

    // Record post-activity helpfulness
    updated = recordActivityHelpfulness(updated, lastId, "a_little");
    expect(updated.find((a) => a.id === lastId)?.helpfulness).toBe("a_little");

    // Replace disliked activity with a relevant alternative
    const firstId = updated[0].id;
    const { updatedActivities, replacement } = replaceRecommendedActivity(updated, firstId, {
      selfReport: highEnergyComplexReport,
      feedbackHistory: priorFeedback,
    });
    expect(replacement).not.toBeNull();
    expect(updatedActivities.find((a) => a.id === firstId)?.status).toBe("replaced");
    expect(updatedActivities.some((a) => a.id === replacement!.id && a.status === "pending")).toBe(
      true
    );

    // Skip another item and leave remaining incomplete — still allowed to finish
    const secondId = updatedActivities.find((a) => a.status === "pending")!.id;
    const finalActivities = markActivityStatus(updatedActivities, secondId, "skipped");
    expect(finalActivities.filter((a) => a.status === "skipped").length).toBe(1);
    expect(finalActivities.filter((a) => a.status === "pending").length).toBeGreaterThanOrEqual(1);
  });

  // 14, 15 & 16. Final assessment parity, separated Before/After comparison, & inconclusive lighting handling
  it("builds separated Before/After reports with non-causal language and marks visual comparison inconclusive when lighting differs", () => {
    const landmarks = makeHealthyLandmarks();
    const initialVis = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: { ...GOOD_PIXEL_METRICS, brightnessMean: 110, lightingCondition: "normal" },
      faceCount: 1,
      landmarks,
      biometrics: { ...SAMPLE_BIOMETRICS, browDown: 0.45, smileIntensity: 0.1 },
    });
    const finalVisSameLighting = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: { ...GOOD_PIXEL_METRICS, brightnessMean: 118, lightingCondition: "normal" },
      faceCount: 1,
      landmarks,
      biometrics: { ...SAMPLE_BIOMETRICS, browDown: 0.15, smileIntensity: 0.42 },
    });
    const finalVisDifferentLighting = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: { ...GOOD_PIXEL_METRICS, brightnessMean: 185, lightingCondition: "normal" },
      faceCount: 1,
      landmarks,
      biometrics: { ...SAMPLE_BIOMETRICS, browDown: 0.15, smileIntensity: 0.42 },
    });

    const initialSelfReport = validateSelfReport({
      emotions: ["Stressed", "Anxious"],
      ratings: { stress: 8, calmness: 3, energy: 4, overallMood: 5 },
    }).sanitized!;
    const finalSelfReport = validateSelfReport({
      emotions: ["Peaceful"],
      ratings: { stress: 5, calmness: 7, energy: 5, overallMood: 5 },
    }).sanitized!;

    const initialSnap: EmotionalAssessmentSnapshot = {
      stage: "initial",
      createdAt: Date.now() - 600000,
      inputMode: "live_camera",
      selfReport: initialSelfReport,
      visualAssessment: initialVis,
      textAssessment: null,
      aiComparison: buildAiUserComparison({
        selfReport: initialSelfReport,
        visualAssessment: initialVis,
        textAssessment: null,
      }),
    };

    const activities = generatePersonalizedRecommendations({ selfReport: initialSelfReport });
    const withOneDone = recordActivityHelpfulness(
      markActivityStatus(activities, activities[0].id, "completed"),
      activities[0].id,
      "yes"
    );

    // Case A: Comparable lighting
    const finalSnapComparable: EmotionalAssessmentSnapshot = {
      stage: "final",
      createdAt: Date.now(),
      inputMode: "live_camera",
      selfReport: finalSelfReport,
      visualAssessment: finalVisSameLighting,
      textAssessment: null,
      aiComparison: buildAiUserComparison({
        selfReport: finalSelfReport,
        visualAssessment: finalVisSameLighting,
        textAssessment: null,
      }),
    };

    const comparableReport = buildBeforeAfterComparisonReport(
      initialSnap,
      finalSnapComparable,
      withOneDone
    );
    expect(comparableReport.selfReportedChange.ratingDeltas.stress).toBe(-3);
    expect(comparableReport.selfReportedChange.statements.join(" ")).toContain(
      "Your self-reported stress decreased from 8/10 to 5/10."
    );
    expect(comparableReport.visualSignalChange.status).toBe("comparable");
    expect(comparableReport.visualSignalChange.fullFaceComparison.length).toBeGreaterThan(0);
    expect(comparableReport.visualSignalChange.eyeRegionComparison.length).toBeGreaterThan(0);
    expect(comparableReport.activitySummary.completed.length).toBe(1);
    expect(comparableReport.activitySummary.incomplete.length).toBeGreaterThan(0);
    expect(comparableReport.overallInterpretation.nonCausalNotice).toBe(
      NON_CAUSAL_COMPARISON_NOTICE
    );
    expect(comparableReport.overallInterpretation.unchanged.join(" ")).toContain(
      "remained similar"
    );

    // Case B: Different lighting -> visual comparison inconclusive, self-report still valid
    const finalSnapInconclusive: EmotionalAssessmentSnapshot = {
      ...finalSnapComparable,
      visualAssessment: finalVisDifferentLighting,
    };
    const inconclusiveReport = buildBeforeAfterComparisonReport(
      initialSnap,
      finalSnapInconclusive,
      withOneDone
    );
    expect(inconclusiveReport.visualSignalChange.status).toBe("inconclusive");
    expect(inconclusiveReport.visualSignalChange.inconclusiveReasons.join(" ")).toMatch(
      /lighting conditions differed/i
    );
    // Valid self-reported comparison is preserved
    expect(inconclusiveReport.selfReportedChange.ratingDeltas.stress).toBe(-3);
    expect(inconclusiveReport.selfReportedChange.ratingDeltas.calmness).toBe(4);
  });

  // 17. Privacy, deletion, no raw image storage, and Firestore rules authorization verification
  it("deletes local assessment and calibration data cleanly, avoids storing raw images, and enforces owner-only Firestore rules", () => {
    const uid = "test-user-privacy-1";
    const sr = validateSelfReport({
      emotions: ["Neutral"],
      ratings: { stress: 4, calmness: 6, energy: 6, overallMood: 6 },
    }).sanitized!;

    const session: WellnessAssessmentSession = {
      id: "assess-privacy-1",
      userId: uid,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      initialAssessment: {
        stage: "initial",
        createdAt: Date.now(),
        inputMode: "self_report_only",
        selfReport: sr,
        visualAssessment: null,
        textAssessment: null,
        aiComparison: buildAiUserComparison({
          selfReport: sr,
          visualAssessment: null,
          textAssessment: null,
        }),
      },
      activities: generatePersonalizedRecommendations({ selfReport: sr }),
    };

    upsertAssessmentSessionLocal(uid, session);
    saveActiveAssessmentSession(uid, session);
    appendActivityFeedbackRecord(uid, {
      id: "fb-priv-1",
      catalogId: "breathing-478",
      category: "breathing",
      title: "Guided Breathing Exercise",
      helpfulness: "yes",
      emotionsAtTime: ["Neutral"],
      recordedAt: Date.now(),
    });
    savePersonalCalibrationSample(SAMPLE_BIOMETRICS, "Calm", {
      userConfirmed: true,
      consentGranted: true,
      labelSource: "user_confirmed_correction",
    });

    // Verify stored JSON contains no base64 image data
    const serialized = JSON.stringify(loadAssessmentSessions(uid));
    expect(serialized).not.toMatch(/data:image\//i);
    expect(loadAssessmentSessions(uid).length).toBe(1);
    expect(loadPersonalCalibrationSamples().length).toBe(1);

    // Clear all local assessment & calibration records
    clearAllLocalAssessmentData(uid);
    clearPersonalCalibrationSamples();
    expect(loadAssessmentSessions(uid).length).toBe(0);
    expect(loadActiveAssessmentSession(uid)).toBeNull();
    expect(loadActivityFeedbackHistory(uid).length).toBe(0);
    expect(loadPersonalCalibrationSamples().length).toBe(0);

    // Verify Firestore rules include owner-only assessmentSessions validation & terminal state locking
    const rulesText = fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8");
    expect(rulesText).toContain("match /assessmentSessions/{sessionId}");
    expect(rulesText).toContain("isValidAssessmentSession(incoming(), userId)");
    expect(rulesText).toContain("existing().status == 'in_progress'");
    expect(rulesText).toContain("allow list: if isOwner(userId) && resource.data.userId == request.auth.uid;");
  });

  // 18. Missing models & unavailable APIs degrade honestly without fabricating results
  it("handles missing production/experimental models honestly without fabricating emotion predictions", () => {
    clearValidatedProductionOcularModel();
    const out = runVisualAssessment({
      captureSource: "live_camera",
      pixelMetrics: GOOD_PIXEL_METRICS,
      faceCount: 1,
      landmarks: makeHealthyLandmarks(),
      biometrics: SAMPLE_BIOMETRICS,
      experimentalOcularModel: null,
    });

    expect(out.quality.usable).toBe(true);
    expect(out.modelAvailability).toBe("unavailable");
    expect(out.eyeRegion?.modelEstimate.availability).toBe("unavailable");
    expect(out.eyeRegion?.modelEstimate.topRelativeLabel).toBeNull();
    expect(out.eyeRegion?.modelEstimate.relativeScores).toBeNull();
    expect(out.eyeRegion?.modelEstimate.notice).toMatch(/without fabricating/i);
  });
});
