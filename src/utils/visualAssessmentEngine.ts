/**
 * Phase 2: Visual Assessment Engine
 *
 * Performs pre-analysis scan-quality verification (blur, lighting, resolution,
 * missing face, multiple faces, obscured eyes) and separates:
 *  1. Full-face observable analysis (landmarks, facial movement/expressions)
 *  2. Eye-region observable analysis (eye landmarks, eye-region movement &
 *     characteristics, explicit non-proof disclaimer)
 *
 * Preserves all Phase 1 safeguards:
 *  - Never substitutes experimental synthetic predictions for validated results.
 *  - Never fabricates results when no model is available.
 *  - Never treats eye characteristics as proof of internal emotional states.
 *  - Runs locally on-device with zero external image transmission.
 */

import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import type {
  EyeRegionObservation,
  FullFaceObservation,
  OcularBiometrics,
  PixelQualityMetrics,
  ScanQualityIssue,
  ScanQualityReport,
  VisualAssessmentOutput,
} from "../types";
import {
  analyzeClinicalFacialOcularCues,
  EXPERIMENTAL_OCULAR_SCAN_NOTICE,
  getProductionOcularModel,
  isValidatedProductionOcularModel,
  predictOcularScores,
  type TrainedOcularModel,
} from "./ocularNeuralEngine";

export const EYE_REGION_NON_PROOF_DISCLAIMER =
  "Eye-region characteristics (lid opening, blink cadence, gaze stability, or squint) are observable visual cues only and do not independently establish or prove internal emotional states.";

export const VISUAL_QUALITY_THRESHOLDS = {
  minWidth: 160,
  minHeight: 120,
  minBrightness: 42,
  maxBrightness: 222,
  minContrast: 16,
  minBlurVariance: 32,
  limitedBlurVariance: 65,
  minFaceCoverage: 0.035,
  maxHeadYawRatio: 0.42,
} as const;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function getBlend(
  blendshapes: Array<{ categoryName: string; score: number }> | undefined,
  name: string
): number {
  if (!blendshapes) return 0;
  const hit = blendshapes.find((c) => c.categoryName === name);
  return hit ? clamp01(hit.score) : 0;
}

/**
 * Computes deterministic pixel-level brightness, contrast, and Laplacian-variance
 * sharpness directly from RGBA pixel data (works in browser canvas and Node tests).
 */
export function evaluateImageQualityFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): PixelQualityMetrics {
  const safeW = Math.max(0, Math.floor(width));
  const safeH = Math.max(0, Math.floor(height));
  if (safeW < 4 || safeH < 4 || rgba.length < safeW * safeH * 4) {
    return {
      width: safeW,
      height: safeH,
      brightnessMean: 0,
      contrastScore: 0,
      blurScore: 0,
      lightingCondition: "dark",
    };
  }

  // Downsample to at most 160px on the longest side for fast, deterministic O(n) evaluation
  const maxDim = 160;
  const step = Math.max(1, Math.floor(Math.max(safeW, safeH) / maxDim));
  const gw = Math.max(3, Math.floor(safeW / step));
  const gh = Math.max(3, Math.floor(safeH / step));
  const gray = new Float32Array(gw * gh);

  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let y = 0; y < gh; y++) {
    const sy = y * step;
    for (let x = 0; x < gw; x++) {
      const sx = x * step;
      const idx = (sy * safeW + sx) * 4;
      const r = rgba[idx] ?? 0;
      const g = rgba[idx + 1] ?? 0;
      const b = rgba[idx + 2] ?? 0;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[y * gw + x] = lum;
      sum += lum;
      sumSq += lum * lum;
      count++;
    }
  }

  const brightnessMean = count > 0 ? sum / count : 0;
  const variance = count > 0 ? Math.max(0, sumSq / count - brightnessMean * brightnessMean) : 0;
  const contrastScore = Math.sqrt(variance);

  // Discrete 4-neighbor Laplacian variance for sharpness/blur detection
  let lapSum = 0;
  let lapSumSq = 0;
  let lapCount = 0;
  for (let y = 1; y < gh - 1; y++) {
    const row = y * gw;
    for (let x = 1; x < gw - 1; x++) {
      const center = gray[row + x];
      const lap =
        gray[row + x - 1] +
        gray[row + x + 1] +
        gray[row - gw + x] +
        gray[row + gw + x] -
        4 * center;
      lapSum += lap;
      lapSumSq += lap * lap;
      lapCount++;
    }
  }

  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const blurScore =
    lapCount > 0 ? Math.max(0, lapSumSq / lapCount - lapMean * lapMean) : 0;

  const lightingCondition: PixelQualityMetrics["lightingCondition"] =
    brightnessMean < VISUAL_QUALITY_THRESHOLDS.minBrightness
      ? "dark"
      : brightnessMean > VISUAL_QUALITY_THRESHOLDS.maxBrightness
        ? "bright"
        : "normal";

  return {
    width: safeW,
    height: safeH,
    brightnessMean: Number(brightnessMean.toFixed(1)),
    contrastScore: Number(contrastScore.toFixed(1)),
    blurScore: Number(blurScore.toFixed(1)),
    lightingCondition,
  };
}

/**
 * Extracts pixel quality metrics from a browser <video>, <img>, or <canvas> element.
 */
export function extractPixelMetricsFromElement(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): PixelQualityMetrics {
  const width =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const height =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  if (width <= 0 || height <= 0 || typeof document === "undefined") {
    return {
      width: Math.max(0, width),
      height: Math.max(0, height),
      brightnessMean: 0,
      contrastScore: 0,
      blurScore: 0,
      lightingCondition: "dark",
    };
  }

  // Evaluate on a bounded canvas while preserving original dimensions for resolution checks
  const scale = Math.min(1, 320 / Math.max(width, height));
  const cw = Math.max(16, Math.round(width * scale));
  const ch = Math.max(16, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      width,
      height,
      brightnessMean: 120,
      contrastScore: 40,
      blurScore: 100,
      lightingCondition: "normal",
    };
  }
  ctx.drawImage(source, 0, 0, cw, ch);
  const imgData = ctx.getImageData(0, 0, cw, ch);
  const sampled = evaluateImageQualityFromPixels(imgData.data, cw, ch);
  return {
    ...sampled,
    width,
    height,
  };
}

export function computeFaceCoverageFromLandmarks(
  landmarks: NormalizedLandmark[] | null | undefined
): number {
  if (!landmarks || landmarks.length < 10) return 0;
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (let i = 0; i < landmarks.length; i++) {
    const pt = landmarks[i];
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const w = Math.max(0, maxX - minX);
  const h = Math.max(0, maxY - minY);
  return Number(clamp01(w * h).toFixed(4));
}

function estimateEyeVisibility(
  landmarks: NormalizedLandmark[] | null | undefined,
  biometrics: OcularBiometrics | null | undefined
): { eyesVisible: boolean; reason?: string } {
  if (!landmarks || landmarks.length < 468) {
    return { eyesVisible: false, reason: "Eye landmarks could not be located." };
  }

  const keyIndices = [33, 133, 159, 145, 362, 263, 386, 374];
  for (const idx of keyIndices) {
    const pt = landmarks[idx];
    if (
      !pt ||
      !Number.isFinite(pt.x) ||
      !Number.isFinite(pt.y) ||
      pt.x < 0.01 ||
      pt.x > 0.99 ||
      pt.y < 0.01 ||
      pt.y > 0.99
    ) {
      return {
        eyesVisible: false,
        reason: "One or both eyes are near the frame edge or partially cut off.",
      };
    }
  }

  // Check severe head turn via eye-width ratio asymmetry (left eye width vs right eye width)
  const leftW = Math.hypot(
    landmarks[133].x - landmarks[33].x,
    landmarks[133].y - landmarks[33].y
  );
  const rightW = Math.hypot(
    landmarks[263].x - landmarks[362].x,
    landmarks[263].y - landmarks[362].y
  );
  const minW = Math.min(leftW, rightW);
  const maxW = Math.max(leftW, rightW);
  if (maxW < 0.012) {
    return {
      eyesVisible: false,
      reason: "The eye region is too small in the frame for reliable landmark tracking.",
    };
  }
  if (minW / maxW < VISUAL_QUALITY_THRESHOLDS.maxHeadYawRatio) {
    return {
      eyesVisible: false,
      reason: "Head is turned too far sideways, obscuring one eye region.",
    };
  }

  // Detect closed/obscured eyes if both EAR values are collapsed extremely low
  if (biometrics && biometrics.earLeft < 0.085 && biometrics.earRight < 0.085) {
    return {
      eyesVisible: false,
      reason: "Eyes appear fully closed or covered (e.g., glare, hair, or sunglasses).",
    };
  }

  return { eyesVisible: true };
}

export interface ScanQualityInput {
  captureSource: "live_camera" | "image_upload";
  pixelMetrics: PixelQualityMetrics;
  faceCount: number;
  landmarks?: NormalizedLandmark[] | null;
  biometrics?: OcularBiometrics | null;
  faceCoverageOverride?: number;
  eyesVisibleOverride?: boolean;
  uploadUnsupportedReason?: string;
}

/**
 * Evaluates scan suitability BEFORE running facial or eye-region analysis.
 */
export function evaluateScanQuality(input: ScanQualityInput): ScanQualityReport {
  const issues: ScanQualityIssue[] = [];
  const recommendations: string[] = [];
  const { pixelMetrics, faceCount, captureSource } = input;

  if (input.uploadUnsupportedReason) {
    issues.push({
      code: "unsuitable_upload",
      severity: "blocking",
      message: input.uploadUnsupportedReason,
    });
  }

  if (
    pixelMetrics.width < VISUAL_QUALITY_THRESHOLDS.minWidth ||
    pixelMetrics.height < VISUAL_QUALITY_THRESHOLDS.minHeight
  ) {
    issues.push({
      code: "low_resolution",
      severity: "blocking",
      message: `Image resolution (${pixelMetrics.width}×${pixelMetrics.height}px) is too low for reliable facial landmarking.`,
    });
    recommendations.push("Use a clearer photo or live camera at least 320×240px.");
  }

  if (pixelMetrics.lightingCondition === "dark") {
    issues.push({
      code: "poor_lighting",
      severity: pixelMetrics.brightnessMean < 26 ? "blocking" : "warning",
      message: `Lighting is too dim (brightness ${pixelMetrics.brightnessMean}/255), which reduces landmark reliability.`,
    });
    recommendations.push("Move toward even, front-facing light and avoid backlighting.");
  } else if (pixelMetrics.lightingCondition === "bright") {
    issues.push({
      code: "overexposed",
      severity: pixelMetrics.brightnessMean > 242 ? "blocking" : "warning",
      message: `Image is overexposed (brightness ${pixelMetrics.brightnessMean}/255), washing out facial detail.`,
    });
    recommendations.push("Reduce harsh direct light or glare on your face.");
  }

  if (
    pixelMetrics.width >= VISUAL_QUALITY_THRESHOLDS.minWidth &&
    pixelMetrics.height >= VISUAL_QUALITY_THRESHOLDS.minHeight
  ) {
    if (
      pixelMetrics.blurScore < VISUAL_QUALITY_THRESHOLDS.minBlurVariance &&
      pixelMetrics.contrastScore < 55
    ) {
      issues.push({
        code: "blurry",
        severity: "blocking",
        message: `Image appears too blurry or out of focus (sharpness score ${pixelMetrics.blurScore}).`,
      });
      recommendations.push("Hold steady, clean the camera lens, or upload a sharper image.");
    } else if (pixelMetrics.blurScore < VISUAL_QUALITY_THRESHOLDS.limitedBlurVariance) {
      issues.push({
        code: "blurry",
        severity: "warning",
        message: `Image sharpness is slightly soft (sharpness score ${pixelMetrics.blurScore}); visual cues may be less reliable.`,
      });
    }
  }

  if (faceCount === 0) {
    issues.push({
      code: "no_face",
      severity: "blocking",
      message: "No face was detected in the frame.",
    });
    recommendations.push(
      "Center your face in front of the camera or choose a clear single-person photo."
    );
  } else if (faceCount > 1) {
    issues.push({
      code: "multiple_faces",
      severity: "blocking",
      message: `${faceCount} faces were detected. Visual assessment requires a single person in the frame.`,
    });
    recommendations.push(
      "Please provide a single-person photo or ensure only your face is visible in the camera."
    );
  }

  const faceCoverageRatio =
    typeof input.faceCoverageOverride === "number"
      ? input.faceCoverageOverride
      : computeFaceCoverageFromLandmarks(input.landmarks);

  if (faceCount === 1 && faceCoverageRatio > 0 && faceCoverageRatio < VISUAL_QUALITY_THRESHOLDS.minFaceCoverage) {
    issues.push({
      code: "face_too_small",
      severity: "blocking",
      message: "Your face appears too far from the camera for accurate landmark analysis.",
    });
    recommendations.push("Move closer so your face fills more of the frame.");
  }

  const eyeCheck =
    typeof input.eyesVisibleOverride === "boolean"
      ? {
          eyesVisible: input.eyesVisibleOverride,
          reason: input.eyesVisibleOverride
            ? undefined
            : "Eyes appear obscured, closed, or out of frame.",
        }
      : faceCount === 1
        ? estimateEyeVisibility(input.landmarks, input.biometrics)
        : { eyesVisible: false };

  if (faceCount === 1 && !eyeCheck.eyesVisible) {
    issues.push({
      code: "eyes_obscured",
      severity: "warning",
      message:
        eyeCheck.reason ??
        "Eye region is partially obscured; eye-region analysis cannot be completed reliably.",
    });
    recommendations.push(
      "Look toward the camera with both eyes unobstructed, or use the text scanner instead."
    );
  }

  const hasBlocking = issues.some((i) => i.severity === "blocking");
  const hasWarning = issues.some((i) => i.severity === "warning");
  const usable = !hasBlocking;
  const status: ScanQualityReport["status"] = hasBlocking
    ? "unreliable"
    : hasWarning
      ? "limited"
      : "good";

  if (!usable) {
    recommendations.push(
      "You can rescan after adjusting capture conditions, or switch to the Text Assessment."
    );
  }

  return {
    usable,
    status,
    captureSource,
    faceCount,
    faceCoverageRatio,
    eyesVisible: faceCount === 1 ? eyeCheck.eyesVisible : false,
    pixelMetrics,
    issues,
    recommendations: Array.from(new Set(recommendations)),
  };
}

/**
 * Extracts strictly FULL-FACE observable features and expression cues
 * (kept separate from eye-region analysis).
 */
export function extractFullFaceObservation(params: {
  landmarks: NormalizedLandmark[] | null;
  biometrics: OcularBiometrics;
  blendshapes?: Array<{ categoryName: string; score: number }>;
  quality: ScanQualityReport;
}): FullFaceObservation {
  const { landmarks, biometrics, blendshapes, quality } = params;
  const smileActivity = clamp01(
    biometrics.smileIntensity ??
      (getBlend(blendshapes, "mouthSmileLeft") + getBlend(blendshapes, "mouthSmileRight")) / 2
  );
  const browFurrow = clamp01(biometrics.browDown);
  const innerBrowRaise = clamp01(biometrics.browInnerUp);
  const mouthTension = clamp01(
    biometrics.frownTension ??
      Math.max(
        (getBlend(blendshapes, "mouthFrownLeft") + getBlend(blendshapes, "mouthFrownRight")) / 2,
        (getBlend(blendshapes, "mouthPressLeft") + getBlend(blendshapes, "mouthPressRight")) / 2
      )
  );
  const jawOpenness = clamp01(getBlend(blendshapes, "jawOpen"));
  const facialSymmetry = clamp01(1 - biometrics.browAsymmetry * 0.75);

  const clinical = analyzeClinicalFacialOcularCues(biometrics);

  const observableCues: string[] = [];
  if (clinical.duchenneAuthenticity === "genuine") {
    observableCues.push(
      "Visible upward lip-corner smile paired with outer-eye cheek crinkles (Duchenne AU6+AU12 cue)."
    );
  } else if (clinical.duchenneAuthenticity === "masked_or_polite") {
    observableCues.push(
      "Visible lower-face smile without matching eye-corner crinkles (possible polite/masked smile alongside upper-face tension)."
    );
  } else if (smileActivity >= 0.35) {
    observableCues.push("Visible upward lip-corner movement (smile expression cue).");
  }
  if (browFurrow >= 0.32) {
    observableCues.push("Visible brow lowering / furrowing between eyebrows (AU4).");
  }
  if (innerBrowRaise >= 0.3) {
    observableCues.push("Visible medial inner-brow elevation (AU1).");
  }
  if (mouthTension >= 0.3) {
    observableCues.push("Visible mouth press or downward lip-corner tension (AU15/23).");
  }
  if (jawOpenness >= 0.32) {
    observableCues.push("Noticeable jaw/mouth opening.");
  }
  if (observableCues.length === 0) {
    observableCues.push("Relatively neutral or relaxed observable facial posture.");
  }

  let expressionSummary = clinical.doctorSummary;
  if (smileActivity >= 0.38 && browFurrow < 0.3 && clinical.duchenneAuthenticity !== "masked_or_polite") {
    expressionSummary = "Observable upward smile activity with low brow tension.";
  } else if (browFurrow >= 0.35 || mouthTension >= 0.35) {
    expressionSummary = "Observable facial tension around the brow or mouth region.";
  } else if (innerBrowRaise >= 0.32 && smileActivity < 0.2) {
    expressionSummary = "Observable inner-brow lift without strong smile activity.";
  }

  const limitations: string[] = [
    "Facial expression cues reflect visible muscle movement, not confirmed internal feelings.",
  ];
  if (quality.captureSource === "image_upload") {
    limitations.push(
      "Static image uploads capture a single instant and cannot measure movement over time."
    );
  }
  if (quality.status === "limited") {
    limitations.push("Scan quality warnings were detected, increasing interpretation uncertainty.");
  }

  return {
    faceVisible: quality.faceCount === 1,
    landmarkCount: landmarks?.length ?? 0,
    faceCoverageRatio: quality.faceCoverageRatio,
    observableFeatures: {
      smileActivity: Number(smileActivity.toFixed(3)),
      browFurrow: Number(browFurrow.toFixed(3)),
      innerBrowRaise: Number(innerBrowRaise.toFixed(3)),
      mouthTension: Number(mouthTension.toFixed(3)),
      jawOpenness: Number(jawOpenness.toFixed(3)),
      facialSymmetry: Number(facialSymmetry.toFixed(3)),
    },
    observableCues,
    expressionSummary,
    limitations,
  };
}

/**
 * Extracts strictly EYE-REGION observable characteristics, kept separate from
 * full-face analysis and strictly obeying Phase 1 production-vs-experimental rules.
 */
export function extractEyeRegionObservation(params: {
  biometrics: OcularBiometrics;
  quality: ScanQualityReport;
  experimentalModel?: TrainedOcularModel | null;
}): EyeRegionObservation {
  const { biometrics, quality, experimentalModel } = params;
  const isStaticCapture = quality.captureSource === "image_upload";
  const eyeRegionQuality: EyeRegionObservation["eyeRegionQuality"] = !quality.eyesVisible
    ? "obscured"
    : quality.status === "good"
      ? "good"
      : "limited";

  const observableCues: string[] = [];
  if (!quality.eyesVisible) {
    observableCues.push(
      "Eye landmarks were partially obscured or closed; eye-region cues are incomplete."
    );
  } else {
    if (biometrics.eyeWide >= 0.32) {
      observableCues.push("Visible upper-eyelid widening.");
    }
    if (biometrics.eyeSquint >= 0.32) {
      observableCues.push("Visible eyelid tightening / squinting.");
    }
    if (biometrics.cheekSquint >= 0.3) {
      observableCues.push("Visible cheek-raise crinkling around outer eye corners.");
    }
    if (biometrics.eyelidPtosis >= 0.35) {
      observableCues.push("Lowered upper-eyelid opening relative to typical resting height.");
    }
    if (!isStaticCapture) {
      if (biometrics.blinkRatePerMin >= 22) {
        observableCues.push(
          `Elevated blink cadence observed (${biometrics.blinkRatePerMin.toFixed(0)} blinks/min).`
        );
      } else if (biometrics.blinkRatePerMin <= 10) {
        observableCues.push(
          `Lower blink cadence observed (${biometrics.blinkRatePerMin.toFixed(0)} blinks/min).`
        );
      }
      if (biometrics.gazeStability < 0.65) {
        observableCues.push("More frequent gaze shifts observed during live capture.");
      }
    } else {
      observableCues.push(
        "Static upload: temporal eye metrics (blink cadence and gaze stability over time) are not available."
      );
    }
    if (observableCues.length === 0) {
      observableCues.push("Typical resting eyelid opening and steady observable eye posture.");
    }
  }

  // Strictly enforce Phase 1 production vs experimental separation.
  // Never silently substitute an experimental synthetic model as validated production.
  const productionModel = getProductionOcularModel();
  let modelEstimate: EyeRegionObservation["modelEstimate"];

  if (!quality.eyesVisible) {
    modelEstimate = {
      availability: "unavailable",
      modelLabel: "Skipped (eye region obscured)",
      topRelativeLabel: null,
      relativeScores: null,
      notice:
        "Eye-region model scoring was skipped because the eyes were not clearly visible.",
    };
  } else if (productionModel && isValidatedProductionOcularModel(productionModel)) {
    const pred = predictOcularScores(productionModel, biometrics);
    modelEstimate = {
      availability: "validated_production",
      modelLabel: productionModel.report.datasetProvenance.datasetName,
      topRelativeLabel: pred.primaryEmotion,
      relativeScores: pred.scores,
      notice:
        "Validated model relative scores — informational only and secondary to your own self-report.",
    };
  } else if (experimentalModel) {
    const pred = predictOcularScores(experimentalModel, biometrics);
    modelEstimate = {
      availability: "experimental_only",
      modelLabel: "Experimental Synthetic Ocular Benchmark (Not Validated on Real Human Data)",
      topRelativeLabel: pred.primaryEmotion,
      relativeScores: pred.scores,
      notice: EXPERIMENTAL_OCULAR_SCAN_NOTICE,
    };
  } else {
    modelEstimate = {
      availability: "unavailable",
      modelLabel: "No validated ocular emotion classifier available",
      topRelativeLabel: null,
      relativeScores: null,
      notice:
        "No validated eye-region emotion model is currently loaded. Observable eye features are shown without fabricating an emotion classification.",
    };
  }

  return {
    eyesVisible: quality.eyesVisible,
    eyeRegionQuality,
    isStaticCapture,
    observableCharacteristics: {
      earLeft: biometrics.earLeft,
      earRight: biometrics.earRight,
      blinkRatePerMin: isStaticCapture ? null : biometrics.blinkRatePerMin,
      lidWidening: biometrics.eyeWide,
      lidTightening: biometrics.eyeSquint,
      cheekRaise: biometrics.cheekSquint,
      lidDroop: biometrics.eyelidPtosis,
      gazeStability: isStaticCapture ? null : biometrics.gazeStability,
      gazeDownward: biometrics.gazeDownward,
      gazeAversion: biometrics.gazeAversion,
    },
    observableCues,
    nonProofDisclaimer: EYE_REGION_NON_PROOF_DISCLAIMER,
    modelEstimate,
  };
}

export interface RunVisualAssessmentParams {
  captureSource: "live_camera" | "image_upload";
  pixelMetrics: PixelQualityMetrics;
  faceCount: number;
  landmarks: NormalizedLandmark[] | null;
  biometrics: OcularBiometrics | null;
  blendshapes?: Array<{ categoryName: string; score: number }>;
  experimentalOcularModel?: TrainedOcularModel | null;
  faceCoverageOverride?: number;
  eyesVisibleOverride?: boolean;
  uploadUnsupportedReason?: string;
}

/**
 * Runs complete on-device Phase 2 Visual Assessment:
 * quality gate -> separate full-face observation -> separate eye-region observation.
 */
export function runVisualAssessment(
  params: RunVisualAssessmentParams
): VisualAssessmentOutput {
  const start = typeof performance !== "undefined" ? performance.now() : Date.now();
  const quality = evaluateScanQuality({
    captureSource: params.captureSource,
    pixelMetrics: params.pixelMetrics,
    faceCount: params.faceCount,
    landmarks: params.landmarks,
    biometrics: params.biometrics,
    faceCoverageOverride: params.faceCoverageOverride,
    eyesVisibleOverride: params.eyesVisibleOverride,
    uploadUnsupportedReason: params.uploadUnsupportedReason,
  });

  const uncertaintyNotes: string[] = [];

  if (!quality.usable || !params.biometrics) {
    const end = typeof performance !== "undefined" ? performance.now() : Date.now();
    uncertaintyNotes.push(
      ...quality.issues.map((issue) => issue.message)
    );
    if (!params.biometrics && quality.usable) {
      uncertaintyNotes.push(
        "Facial landmark extraction did not return usable measurements; no visual predictions were fabricated."
      );
    }
    return {
      source: params.captureSource,
      capturedAt: Date.now(),
      latencyMs: Math.max(0, Math.round(end - start)),
      quality: {
        ...quality,
        usable: false,
        status: "unreliable",
      },
      fullFace: null,
      eyeRegion: null,
      modelAvailability: "unavailable",
      uncertaintyNotes: Array.from(new Set(uncertaintyNotes)),
    };
  }

  const fullFace = extractFullFaceObservation({
    landmarks: params.landmarks,
    biometrics: params.biometrics,
    blendshapes: params.blendshapes,
    quality,
  });

  const eyeRegion = extractEyeRegionObservation({
    biometrics: params.biometrics,
    quality,
    experimentalModel: params.experimentalOcularModel,
  });

  if (quality.status === "limited") {
    uncertaintyNotes.push(
      ...quality.issues.filter((i) => i.severity === "warning").map((i) => i.message)
    );
  }
  if (params.captureSource === "image_upload") {
    uncertaintyNotes.push(
      "Uploaded image represents a single moment; live camera generally offers more consistent lighting and temporal cues for before-and-after comparisons."
    );
  }
  if (eyeRegion.modelEstimate.availability !== "validated_production") {
    uncertaintyNotes.push(
      "Visual emotion models are not clinically validated on real-world human benchmarks; treat visual observations as secondary cues alongside your own self-report."
    );
  }

  const end = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    source: params.captureSource,
    capturedAt: Date.now(),
    latencyMs: Math.max(0, Math.round(end - start)),
    quality,
    fullFace,
    eyeRegion,
    modelAvailability: eyeRegion.modelEstimate.availability,
    uncertaintyNotes: Array.from(new Set(uncertaintyNotes)),
  };
}
