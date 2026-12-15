import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import type { OcularBiometrics } from "../types";

const LOCAL_FACE_LANDMARKER_MODEL_URL =
  "/mediapipe/models/face_landmarker.task";
const REMOTE_FACE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// MediaPipe 478-landmark periocular indices
const LEFT_EYE_EAR_IDX = [33, 160, 158, 133, 153, 144] as const;
const RIGHT_EYE_EAR_IDX = [362, 385, 387, 263, 373, 380] as const;

const LEFT_EYE_CONTOUR = [
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246,
];
const RIGHT_EYE_CONTOUR = [
  362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384,
  398,
];
const LEFT_BROW_CONTOUR = [70, 63, 105, 66, 107];
const RIGHT_BROW_CONTOUR = [336, 296, 334, 293, 300];
const LEFT_IRIS_CENTER = 468;
const RIGHT_IRIS_CENTER = 473;

export interface OcularFrameDetection {
  faceDetected: boolean;
  faceCount: number;
  landmarks: NormalizedLandmark[];
  biometrics: OcularBiometrics;
  blendshapes?: Array<{ categoryName: string; score: number }>;
}

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function computeEyeAspectRatio(
  lm: NormalizedLandmark[],
  indices: readonly [number, number, number, number, number, number]
): number {
  const [p1, p2, p3, p4, p5, p6] = indices.map((i) => lm[i]);
  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) return 0.28;
  const v1 = dist2D(p2, p6);
  const v2 = dist2D(p3, p5);
  const h = dist2D(p1, p4);
  if (h < 1e-5) return 0.28;
  return Math.max(0.05, Math.min(0.48, (v1 + v2) / (2.0 * h)));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function getBlendshapeScore(
  categories: Array<{ categoryName: string; score: number }> | undefined,
  name: string
): number {
  if (!categories) return 0;
  const hit = categories.find((c) => c.categoryName === name);
  return hit ? clamp01(hit.score) : 0;
}

export interface NeutralBaselineProfile {
  earBase: number;
  browDownBase: number;
  browInnerBase: number;
  gazeDownBase: number;
  eyeSquintBase: number;
}

/**
 * Stateful temporal tracker for smoothing live ocular metrics, measuring
 * genuine blink cadence (blinks/min), saccadic gaze stability, eyelid ptosis,
 * periocular smile/frown anchors, and optional personal neutral baseline calibration.
 */
export class OcularTemporalTracker {
  private blinkTimestamps: number[] = [];
  private wasClosed = false;
  private closedFrames = 0;
  private totalFrames = 0;
  private gazeHistory: Array<{ x: number; y: number }> = [];
  private recentFrames: OcularBiometrics[] = [];
  private ema: OcularBiometrics | null = null;
  private startTime = Date.now();
  private lastRawAnchor: NeutralBaselineProfile | null = null;
  private neutralBaseline: NeutralBaselineProfile | null = null;

  reset(keepBaseline = false): void {
    this.blinkTimestamps = [];
    this.wasClosed = false;
    this.closedFrames = 0;
    this.totalFrames = 0;
    this.gazeHistory = [];
    this.recentFrames = [];
    this.ema = null;
    this.startTime = Date.now();
    this.lastRawAnchor = null;
    if (!keepBaseline) {
      this.neutralBaseline = null;
    }
  }

  /**
   * Captures the user's current relaxed neutral face as their personal baseline
   * so almond eyes, glasses, and laptop camera pitch never cause false detections.
   */
  captureNeutralBaseline(): boolean {
    if (!this.lastRawAnchor) return false;
    this.neutralBaseline = { ...this.lastRawAnchor };
    this.ema = null;
    this.recentFrames = [];
    this.closedFrames = 0;
    this.totalFrames = Math.min(this.totalFrames, 4);
    return true;
  }

  clearNeutralBaseline(): void {
    this.neutralBaseline = null;
    this.ema = null;
    this.recentFrames = [];
  }

  isBaselineCalibrated(): boolean {
    return this.neutralBaseline !== null;
  }

  /**
   * Returns a blink-rejected temporal median across the latest 9 tracked frames
   * for rock-solid live webcam emotion inference.
   */
  getTemporalConsensus(): OcularBiometrics | null {
    if (this.recentFrames.length === 0) return this.ema;
    if (this.recentFrames.length <= 2) {
      return this.recentFrames[this.recentFrames.length - 1];
    }

    const medianOf = (getter: (b: OcularBiometrics) => number, decimals = 3) => {
      const vals = this.recentFrames.map(getter).sort((a, b) => a - b);
      const mid = Math.floor(vals.length / 2);
      const med =
        vals.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
      return Number(med.toFixed(decimals));
    };

    const latest = this.recentFrames[this.recentFrames.length - 1];
    return {
      earLeft: medianOf((b) => b.earLeft),
      earRight: medianOf((b) => b.earRight),
      blinkRatePerMin: medianOf((b) => b.blinkRatePerMin, 1),
      eyeWide: medianOf((b) => b.eyeWide),
      eyeSquint: medianOf((b) => b.eyeSquint),
      browInnerUp: medianOf((b) => b.browInnerUp),
      browDown: medianOf((b) => b.browDown),
      browOuterUp: medianOf((b) => b.browOuterUp),
      cheekSquint: medianOf((b) => b.cheekSquint),
      gazeStability: medianOf((b) => b.gazeStability),
      gazeDownward: medianOf((b) => b.gazeDownward),
      gazeAversion: medianOf((b) => b.gazeAversion),
      eyelidPtosis: medianOf((b) => b.eyelidPtosis),
      browAsymmetry: medianOf((b) => b.browAsymmetry),
      smileIntensity: medianOf((b) => b.smileIntensity ?? 0),
      frownTension: medianOf((b) => b.frownTension ?? 0),
      baselineCalibrated: latest.baselineCalibrated,
      framesAnalyzed: latest.framesAnalyzed,
      trackingConfidence: latest.trackingConfidence,
    };
  }

  ingest(
    result: FaceLandmarkerResult,
    nowMs = Date.now(),
    isStaticImage = false
  ): OcularFrameDetection | null {
    const faceCount = result.faceLandmarks?.length ?? 0;
    const lm = result.faceLandmarks?.[0];
    if (!lm || lm.length < 468) {
      return null;
    }

    this.totalFrames++;
    const cats = result.faceBlendshapes?.[0]?.categories;

    const earLeft = computeEyeAspectRatio(lm, LEFT_EYE_EAR_IDX);
    const earRight = computeEyeAspectRatio(lm, RIGHT_EYE_EAR_IDX);
    const avgEar = (earLeft + earRight) / 2;

    // Blendshape FACS readouts (periocular + key lower-face affective anchors)
    const eyeWide =
      (getBlendshapeScore(cats, "eyeWideLeft") +
        getBlendshapeScore(cats, "eyeWideRight")) /
      2;
    const rawEyeSquint =
      (getBlendshapeScore(cats, "eyeSquintLeft") +
        getBlendshapeScore(cats, "eyeSquintRight")) /
      2;
    const rawBrowInnerUp = getBlendshapeScore(cats, "browInnerUp");
    const browDownL = getBlendshapeScore(cats, "browDownLeft");
    const browDownR = getBlendshapeScore(cats, "browDownRight");
    const rawBrowDown = (browDownL + browDownR) / 2;
    const browOuterUpL = getBlendshapeScore(cats, "browOuterUpLeft");
    const browOuterUpR = getBlendshapeScore(cats, "browOuterUpRight");
    const browOuterUp = (browOuterUpL + browOuterUpR) / 2;
    const cheekSquint =
      (getBlendshapeScore(cats, "cheekSquintLeft") +
        getBlendshapeScore(cats, "cheekSquintRight")) /
      2;
    const eyeBlinkBlend =
      (getBlendshapeScore(cats, "eyeBlinkLeft") +
        getBlendshapeScore(cats, "eyeBlinkRight")) /
      2;

    // AU12 smile & AU15/AU23/AU9 frown/tension anchors from MediaPipe ARKit blendshapes
    const smileIntensity =
      (getBlendshapeScore(cats, "mouthSmileLeft") +
        getBlendshapeScore(cats, "mouthSmileRight")) /
      2;
    const mouthFrown =
      (getBlendshapeScore(cats, "mouthFrownLeft") +
        getBlendshapeScore(cats, "mouthFrownRight")) /
      2;
    const mouthPress =
      (getBlendshapeScore(cats, "mouthPressLeft") +
        getBlendshapeScore(cats, "mouthPressRight")) /
      2;
    const noseSneer =
      (getBlendshapeScore(cats, "noseSneerLeft") +
        getBlendshapeScore(cats, "noseSneerRight")) /
      2;
    const frownTension = clamp01(
      Math.max(mouthFrown, mouthPress * 0.85, noseSneer * 0.85)
    );

    const lookDownRaw =
      (getBlendshapeScore(cats, "eyeLookDownLeft") +
        getBlendshapeScore(cats, "eyeLookDownRight")) /
      2;
    const lookLateral = Math.max(
      (getBlendshapeScore(cats, "eyeLookInLeft") +
        getBlendshapeScore(cats, "eyeLookOutRight")) /
        2,
      (getBlendshapeScore(cats, "eyeLookOutLeft") +
        getBlendshapeScore(cats, "eyeLookInRight")) /
        2
    );

    // Save raw readings for optional 1-click neutral calibration
    this.lastRawAnchor = {
      earBase: avgEar,
      browDownBase: rawBrowDown,
      browInnerBase: rawBrowInnerUp,
      gazeDownBase: lookDownRaw,
      eyeSquintBase: rawEyeSquint,
    };

    // Apply personal neutral baseline offsets when calibrated
    const base = this.neutralBaseline;
    const browDown = base
      ? clamp01(rawBrowDown - base.browDownBase * 0.75)
      : rawBrowDown;
    const browInnerUp = base
      ? clamp01(rawBrowInnerUp - base.browInnerBase * 0.75)
      : rawBrowInnerUp;
    const eyeSquint = base
      ? clamp01(rawEyeSquint - base.eyeSquintBase * 0.65)
      : rawEyeSquint;

    // Blink hysteresis detector anchored to personal eye aperture; ignore smiling eye-crinkles
    const earReference = base ? Math.max(0.17, base.earBase - 0.03) : 0.21;
    const closedEarThresh = Math.min(0.175, earReference - 0.025);
    const openEarThresh = closedEarThresh + 0.03;
    const isGenuineSmiling = smileIntensity > 0.42 && cheekSquint > 0.22;

    if (!isStaticImage) {
      if (!isGenuineSmiling && (avgEar < closedEarThresh || eyeBlinkBlend > 0.58)) {
        this.closedFrames++;
        if (!this.wasClosed) {
          this.wasClosed = true;
        }
      } else if (avgEar > openEarThresh && eyeBlinkBlend < 0.35 && this.wasClosed) {
        this.wasClosed = false;
        this.blinkTimestamps.push(nowMs);
      }
    }

    // Keep rolling 15-second blink window (use calm prior for static images or warmup)
    const windowMs = 15000;
    this.blinkTimestamps = this.blinkTimestamps.filter((t) => nowMs - t <= windowMs);
    const elapsedSec = Math.max(5, Math.min(15, (nowMs - this.startTime) / 1000));
    const observedBlinksPerMin = isStaticImage
      ? 14.5
      : this.totalFrames >= 16
        ? Math.max(6, Math.min(42, (this.blinkTimestamps.length / elapsedSec) * 60))
        : 14.5;

    // Iris center normalized gaze offset (if 478 iris landmarks available)
    let irisX = 0.5;
    let irisY = 0.5;
    if (lm.length > RIGHT_IRIS_CENTER) {
      const lIris = lm[LEFT_IRIS_CENTER];
      const rIris = lm[RIGHT_IRIS_CENTER];
      const lSpan = Math.max(1e-4, lm[133].x - lm[33].x);
      const rSpan = Math.max(1e-4, lm[263].x - lm[362].x);
      const lNormX = (lIris.x - lm[33].x) / lSpan;
      const rNormX = (rIris.x - lm[362].x) / rSpan;
      irisX = (lNormX + rNormX) / 2;
      irisY = (lIris.y + rIris.y) / 2;
    }

    this.gazeHistory.push({ x: irisX, y: irisY });
    if (this.gazeHistory.length > 24) this.gazeHistory.shift();

    let gazeJitter = 0.04;
    if (!isStaticImage && this.gazeHistory.length >= 5) {
      let disp = 0;
      for (let i = 1; i < this.gazeHistory.length; i++) {
        const dx = this.gazeHistory[i].x - this.gazeHistory[i - 1].x;
        const dy = this.gazeHistory[i].y - this.gazeHistory[i - 1].y;
        disp += Math.sqrt(dx * dx + dy * dy);
      }
      gazeJitter = disp / (this.gazeHistory.length - 1);
    }

    const gazeStability = isStaticImage
      ? clamp01(0.84 - lookLateral * 0.35 - eyeWide * 0.14)
      : clamp01(1 - gazeJitter * 8.0 - lookLateral * 0.25);

    const gazeAversion = clamp01(
      lookLateral * 0.72 + Math.max(0, Math.abs(irisX - 0.5) - 0.05) * 1.35
    );

    // Subtract typical resting laptop camera pitch (~0.16) unless calibrated to user baseline
    const gazeDownOffset = base ? base.gazeDownBase : 0.16;
    const gazeDownward = clamp01((lookDownRaw - gazeDownOffset) * 1.15);

    // AU43 Eyelid Ptosis: suppress false droop when eye narrowing comes from smiling (AU6+AU12)
    const smileSuppression = Math.max(
      0,
      1 - Math.min(1, cheekSquint * 1.45 + smileIntensity * 0.95)
    );
    const perclos = isStaticImage
      ? 0
      : this.closedFrames / Math.max(1, this.totalFrames);
    const earDroop = clamp01((earReference - avgEar) / 0.11) * smileSuppression;
    const eyelidPtosis = clamp01(
      earDroop * 0.58 +
        eyeBlinkBlend * 0.28 * smileSuppression +
        perclos * 0.42 * smileSuppression
    );

    const browAsymmetry = clamp01(
      Math.abs(browDownL - browDownR) * 1.2 +
        Math.abs(browOuterUpL - browOuterUpR) * 1.0 +
        Math.abs(earLeft - earRight) * 2.5
    );

    const rawFrame: OcularBiometrics = {
      earLeft: Number(earLeft.toFixed(3)),
      earRight: Number(earRight.toFixed(3)),
      blinkRatePerMin: Number(observedBlinksPerMin.toFixed(1)),
      eyeWide: Number(eyeWide.toFixed(3)),
      eyeSquint: Number(eyeSquint.toFixed(3)),
      browInnerUp: Number(browInnerUp.toFixed(3)),
      browDown: Number(browDown.toFixed(3)),
      browOuterUp: Number(browOuterUp.toFixed(3)),
      cheekSquint: Number(cheekSquint.toFixed(3)),
      gazeStability: Number(gazeStability.toFixed(3)),
      gazeDownward: Number(gazeDownward.toFixed(3)),
      gazeAversion: Number(gazeAversion.toFixed(3)),
      eyelidPtosis: Number(eyelidPtosis.toFixed(3)),
      browAsymmetry: Number(browAsymmetry.toFixed(3)),
      smileIntensity: Number(smileIntensity.toFixed(3)),
      frownTension: Number(frownTension.toFixed(3)),
      baselineCalibrated: Boolean(base),
      framesAnalyzed: this.totalFrames,
      trackingConfidence: isStaticImage
        ? 92
        : Math.min(99, 76 + Math.min(23, this.totalFrames)),
    };

    // Smooth with EMA (alpha = 0.25) for stable live inference; bypass EMA on single static images
    if (!this.ema || isStaticImage) {
      this.ema = rawFrame;
    } else {
      const a = 0.25;
      const blend = (prev: number, next: number, decimals = 3) =>
        Number((prev * (1 - a) + next * a).toFixed(decimals));

      this.ema = {
        earLeft: blend(this.ema.earLeft, rawFrame.earLeft),
        earRight: blend(this.ema.earRight, rawFrame.earRight),
        blinkRatePerMin: blend(
          this.ema.blinkRatePerMin,
          rawFrame.blinkRatePerMin,
          1
        ),
        eyeWide: blend(this.ema.eyeWide, rawFrame.eyeWide),
        eyeSquint: blend(this.ema.eyeSquint, rawFrame.eyeSquint),
        browInnerUp: blend(this.ema.browInnerUp, rawFrame.browInnerUp),
        browDown: blend(this.ema.browDown, rawFrame.browDown),
        browOuterUp: blend(this.ema.browOuterUp, rawFrame.browOuterUp),
        cheekSquint: blend(this.ema.cheekSquint, rawFrame.cheekSquint),
        gazeStability: blend(this.ema.gazeStability, rawFrame.gazeStability),
        gazeDownward: blend(this.ema.gazeDownward, rawFrame.gazeDownward),
        gazeAversion: blend(this.ema.gazeAversion, rawFrame.gazeAversion),
        eyelidPtosis: blend(this.ema.eyelidPtosis, rawFrame.eyelidPtosis),
        browAsymmetry: blend(this.ema.browAsymmetry, rawFrame.browAsymmetry),
        smileIntensity: blend(
          this.ema.smileIntensity ?? 0,
          rawFrame.smileIntensity ?? 0
        ),
        frownTension: blend(
          this.ema.frownTension ?? 0,
          rawFrame.frownTension ?? 0
        ),
        baselineCalibrated: rawFrame.baselineCalibrated,
        framesAnalyzed: this.totalFrames,
        trackingConfidence: rawFrame.trackingConfidence,
      };
    }

    if (!isStaticImage && this.ema) {
      this.recentFrames.push(this.ema);
      if (this.recentFrames.length > 9) {
        this.recentFrames.shift();
      }
    }

    const consensus = isStaticImage
      ? this.ema
      : this.getTemporalConsensus() ?? this.ema;

    return {
      faceDetected: true,
      faceCount,
      landmarks: lm,
      biometrics: consensus,
      blendshapes: cats,
    };
  }
}

let cachedVideoLandmarker: FaceLandmarker | null = null;
let cachedImageLandmarker: FaceLandmarker | null = null;
let videoLandmarkerPromise: Promise<FaceLandmarker> | null = null;
let imageLandmarkerPromise: Promise<FaceLandmarker> | null = null;

/**
 * MediaPipe's Emscripten WASM build writes normal startup messages like
 * "INFO: Created TensorFlow Lite XNNPACK delegate for CPU." to stderr,
 * which browsers print via console.error. Reroute only those benign INFO lines
 * to console.debug during initialization so real errors are never masked.
 */
async function withFilteredMediaPipeInfo<T>(fn: () => Promise<T>): Promise<T> {
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    const first = typeof args[0] === "string" ? args[0] : "";
    if (
      /^INFO:\s*Created TensorFlow Lite|^I\d{4}\s|^W\d{4}\s.*gl_context|Graph successfully started/i.test(
        first.trim()
      )
    ) {
      console.debug(...args);
      return;
    }
    origConsoleError.apply(console, args);
  };
  try {
    return await fn();
  } finally {
    console.error = origConsoleError;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(msg)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function createFaceLandmarker(
  runningMode: "VIDEO" | "IMAGE"
): Promise<FaceLandmarker> {
  const vision = await withTimeout(
    FilesetResolver.forVisionTasks("/mediapipe/wasm"),
    15_000,
    "MediaPipe WASM initialization timed out."
  );
  const attempts: Array<{ url: string; delegate: "GPU" | "CPU" }> = [
    { url: LOCAL_FACE_LANDMARKER_MODEL_URL, delegate: "GPU" },
    { url: LOCAL_FACE_LANDMARKER_MODEL_URL, delegate: "CPU" },
    { url: REMOTE_FACE_LANDMARKER_MODEL_URL, delegate: "GPU" },
    { url: REMOTE_FACE_LANDMARKER_MODEL_URL, delegate: "CPU" },
  ];

  let lastError: unknown = null;
  return withFilteredMediaPipeInfo(async () => {
    for (const attempt of attempts) {
      try {
        return await withTimeout(
          FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: attempt.url,
              delegate: attempt.delegate,
            },
            outputFaceBlendshapes: true,
            runningMode,
            numFaces: 3,
            minFaceDetectionConfidence: 0.35,
            minFacePresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
          }),
          15_000,
          "FaceLandmarker model load timed out."
        );
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error("MediaPipe FaceLandmarker failed to initialize.");
  });
}

export async function getVideoFaceLandmarker(): Promise<FaceLandmarker> {
  if (cachedVideoLandmarker) return cachedVideoLandmarker;
  if (!videoLandmarkerPromise) {
    videoLandmarkerPromise = createFaceLandmarker("VIDEO")
      .then((lm) => {
        cachedVideoLandmarker = lm;
        return lm;
      })
      .finally(() => {
        videoLandmarkerPromise = null;
      });
  }
  return videoLandmarkerPromise;
}

export async function getImageFaceLandmarker(): Promise<FaceLandmarker> {
  if (cachedImageLandmarker) return cachedImageLandmarker;
  if (!imageLandmarkerPromise) {
    imageLandmarkerPromise = createFaceLandmarker("IMAGE")
      .then((lm) => {
        cachedImageLandmarker = lm;
        return lm;
      })
      .finally(() => {
        imageLandmarkerPromise = null;
      });
  }
  return imageLandmarkerPromise;
}

/**
 * Draws the live periocular neural HUD (iris reticles, eye contours, brow tension arcs)
 * onto an overlay canvas matching the video/image dimensions.
 */
export function drawOcularHudOverlay(
  canvas: HTMLCanvasElement,
  landmarks: NormalizedLandmark[],
  biometrics: OcularBiometrics,
  mirrored = true
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const px = (pt: NormalizedLandmark) => (mirrored ? (1 - pt.x) * w : pt.x * w);
  const py = (pt: NormalizedLandmark) => pt.y * h;

  const drawContour = (
    indices: number[],
    stroke: string,
    lineWidth: number,
    closePath = true
  ) => {
    ctx.beginPath();
    indices.forEach((idx, i) => {
      const pt = landmarks[idx];
      if (!pt) return;
      if (i === 0) ctx.moveTo(px(pt), py(pt));
      else ctx.lineTo(px(pt), py(pt));
    });
    if (closePath) ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };

  // Eye contour meshes
  drawContour(LEFT_EYE_CONTOUR, "rgba(56, 189, 248, 0.92)", 1.75, true);
  drawContour(RIGHT_EYE_CONTOUR, "rgba(56, 189, 248, 0.92)", 1.75, true);

  // Brow tension curves (shift amber/rose when AU4 corrugator furrow is elevated)
  const browStroke =
    biometrics.browDown > 0.42
      ? "rgba(244, 63, 94, 0.9)"
      : biometrics.cheekSquint > 0.42
        ? "rgba(52, 211, 153, 0.9)"
        : "rgba(129, 140, 248, 0.85)";
  drawContour(LEFT_BROW_CONTOUR, browStroke, 2, false);
  drawContour(RIGHT_BROW_CONTOUR, browStroke, 2, false);

  // Iris tracking reticles + center crosshair
  if (landmarks.length > RIGHT_IRIS_CENTER) {
    for (const irisIdx of [LEFT_IRIS_CENTER, RIGHT_IRIS_CENTER]) {
      const center = landmarks[irisIdx];
      const edge = landmarks[irisIdx + 1];
      if (!center || !edge) continue;

      const cx = px(center);
      const cy = py(center);
      const ex = px(edge);
      const ey = py(edge);
      const r = Math.max(5, Math.min(22, Math.hypot(ex - cx, ey - cy)));

      // Outer iris lock ring
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(34, 211, 238, 0.95)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Inner pupil core
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.fill();
    }
  }

  // Periocular focus bracket box spanning both eyes & eyebrows
  const periocularPts = [
    ...LEFT_EYE_CONTOUR,
    ...RIGHT_EYE_CONTOUR,
    ...LEFT_BROW_CONTOUR,
    ...RIGHT_BROW_CONTOUR,
  ]
    .map((idx) => landmarks[idx])
    .filter(Boolean);

  if (periocularPts.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of periocularPts) {
      const x = px(pt);
      const y = py(pt);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const padX = (maxX - minX) * 0.16;
    const padY = (maxY - minY) * 0.35;
    const bx = Math.max(8, minX - padX);
    const by = Math.max(8, minY - padY);
    const bw = Math.min(w - bx - 8, maxX - minX + padX * 2);
    const bh = Math.min(h - by - 8, maxY - minY + padY * 2);

    const corner = 12;
    ctx.strokeStyle = "rgba(165, 180, 252, 0.88)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(bx, by + corner);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + corner, by);
    // Top-right
    ctx.moveTo(bx + bw - corner, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw, by + corner);
    // Bottom-right
    ctx.moveTo(bx + bw, by + bh - corner);
    ctx.lineTo(bx + bw, by + bh);
    ctx.lineTo(bx + bw - corner, by + bh);
    // Bottom-left
    ctx.moveTo(bx + corner, by + bh);
    ctx.lineTo(bx, by + bh);
    ctx.lineTo(bx, by + bh - corner);
    ctx.stroke();
  }
}

/**
 * Extracts a crisp, zoomed-in JPEG crop of the periocular eye & eyebrow band
 * so Gemini multimodal ocular vision can inspect micro-expressions in high detail.
 */
export function cropEyeRegionBase64(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  landmarks: NormalizedLandmark[]
): string | null {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLCanvasElement
        ? source.width
        : source.naturalWidth;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLCanvasElement
        ? source.height
        : source.naturalHeight;
  if (!srcW || !srcH || landmarks.length < 468) return null;

  const pts = [
    ...LEFT_EYE_CONTOUR,
    ...RIGHT_EYE_CONTOUR,
    ...LEFT_BROW_CONTOUR,
    ...RIGHT_BROW_CONTOUR,
  ]
    .map((i) => landmarks[i])
    .filter(Boolean);

  if (pts.length === 0) return null;

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const boxW = maxX - minX;
  const boxH = maxY - minY;
  const sx = Math.max(0, Math.floor((minX - boxW * 0.22) * srcW));
  const sy = Math.max(0, Math.floor((minY - boxH * 0.55) * srcH));
  const sw = Math.min(srcW - sx, Math.ceil(boxW * 1.44 * srcW));
  const sh = Math.min(srcH - sy, Math.ceil(boxH * 2.1 * srcH));
  if (sw < 32 || sh < 16) return null;

  const targetW = Math.min(640, Math.max(320, sw));
  const targetH = Math.max(120, Math.round((sh / sw) * targetW));
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetW, targetH);
  return canvas.toDataURL("image/jpeg", 0.88);
}
