import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Crosshair,
  Database,
  Eye,
  FileText,
  Gamepad2,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanFace,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  VideoOff,
} from "lucide-react";
import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import {
  EmotionLabel,
  GameId,
  ModelTrainingConfig,
  ModelTrainingReport,
  ModuleId,
  MoodComparisonSession,
  MoodDatasetSample,
  MoodEntry,
  MoodScanResult,
  OcularBiometrics,
  OcularDatasetSample,
  OcularTrainingConfig,
  VoiceProsodyMetrics,
} from "../types";
import { EMOTION_META } from "../utils/sentimentAnalyzer";
import { authorizedFetch } from "../utils/authFetch";
import {
  DATASET_CATALOG,
  FACS_ACTION_UNIT_TABLE,
  GOEMOTIONS_WELLNESS_CORPUS,
} from "../utils/moodDatasets";
import {
  addCustomTrainingSample,
  clearCustomTrainingSamples,
  DEFAULT_TRAINING_CONFIG,
  getActiveTrainingConfig,
  getCustomTrainingSamples,
  getTrainingReport,
  MOOD_CLASSES,
  runTrainedMoodInference,
  trainMoodModel,
} from "../utils/moodModelEngine";
import {
  buildLocalOcularScanResult,
  clearPersonalCalibrationSamples,
  DEFAULT_OCULAR_TRAINING_CONFIG,
  deletePersonalCalibrationSample,
  EXPERIMENTAL_OCULAR_SCAN_NOTICE,
  getExperimentalSyntheticOcularModel,
  getProductionOcularModel,
  hasPersonalCalibrationConsent,
  isValidatedProductionOcularModel,
  loadPersonalCalibrationSamples,
  OCULAR_BENCHMARK_PRESETS,
  predictOcularScores,
  retrieveAffectiveRagEvidence,
  savePersonalCalibrationSample,
  setExperimentalSyntheticOcularModel,
  setPersonalCalibrationConsent,
  trainSyntheticOcularExperiment,
  undoLastPersonalCalibrationSample,
  type TrainedOcularModel,
} from "../utils/ocularNeuralEngine";
import {
  cropEyeRegionBase64,
  drawOcularHudOverlay,
  getImageFaceLandmarker,
  getVideoFaceLandmarker,
  OcularTemporalTracker,
} from "../utils/eyeLandmarkTracker";
import { OcularTrainingLabSection } from "./OcularTrainingLabSection";
import { MoodComparisonReport } from "./MoodComparisonReport";
import {
  attachFollowUpToSession,
  clearActiveMoodSession,
  createBaselineSession,
  loadActiveMoodSession,
  saveActiveMoodSession,
  saveComparisonToHistory,
} from "../utils/moodComparisonEngine";
import {
  clearMongoOcularCalibrations,
  fetchMongoOcularCalibrations,
  saveMongoOcularCalibration,
  saveMongoOcularScan,
} from "../utils/mongoClient";
import { UnifiedAssessmentWorkflow } from "./UnifiedAssessmentWorkflow";
import { analyzeTextAssessment } from "../utils/textAssessmentEngine";
import type { WellnessAssessmentSession } from "../types";

interface MoodScannerProps {
  userId?: string;
  moodHistory: MoodEntry[];
  onSaveMood: (entry: MoodEntry) => void;
  onNavigate: (module: ModuleId) => void;
  onLaunchGame: (gameId: GameId) => void;
  onPersistAssessmentSession?: (session: WellnessAssessmentSession) => void;
}

type ScannerTab = "assessment" | "eyes" | "camera" | "text" | "lab";

const SAMPLE_REFLECTIONS: Array<{ label: string; text: string }> = [
  {
    label: "Exam overload",
    text: "My finals are in three days, my shoulders are clenched tight, and I feel completely overwhelmed by the workload.",
  },
  {
    label: "Racing 3am thoughts",
    text: "My heart is racing and I cannot stop overthinking everything that could go wrong in tomorrow's presentation.",
  },
  {
    label: "Deep burnout",
    text: "Even after sleeping nine hours my brain feels foggy, emotionally numb, and running on zero energy.",
  },
  {
    label: "Quiet evening calm",
    text: "Listening to soft rain with warm tea settled my thoughts and my breathing feels slow and grounded.",
  },
  {
    label: "Bright gratitude",
    text: "Really proud and thrilled today! Finishing my project and laughing with friends lifted my spirits completely.",
  },
];

const LOGO_SRC = "/moodverse-logo.png?v=2";

/**
 * Simple autocorrelation pitch estimator (Hz) for human speech band (80–340 Hz).
 */
function estimatePitchHz(buffer: Float32Array, sampleRate: number): number {
  let rms = 0;
  for (let i = 0; i < buffer.length; i++) {
    rms += buffer[i] * buffer[i];
  }
  rms = Math.sqrt(rms / buffer.length);
  if (rms < 0.015) return 0;

  const minLag = Math.floor(sampleRate / 340);
  const maxLag = Math.min(buffer.length - 1, Math.floor(sampleRate / 80));
  let bestLag = 0;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    const limit = buffer.length - lag;
    for (let i = 0; i < limit; i += 2) {
      corr += buffer[i] * buffer[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  return bestLag > 0 ? sampleRate / bestLag : 0;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const MoodScanner: React.FC<MoodScannerProps> = ({
  userId,
  moodHistory,
  onSaveMood,
  onNavigate,
  onLaunchGame,
  onPersistAssessmentSession,
}) => {
  const [activeTab, setActiveTab] = useState<ScannerTab>("assessment");

  // Trained Text ML model state & report
  const [report, setReport] = useState<ModelTrainingReport>(() => getTrainingReport());
  const [trainConfig, setTrainConfig] = useState<ModelTrainingConfig>(() =>
    getActiveTrainingConfig()
  );
  const [customSamples, setCustomSamples] = useState<MoodDatasetSample[]>(() =>
    getCustomTrainingSamples()
  );
  const [isTraining, setIsTraining] = useState(false);

  // Ocular model state: checks validated production registry first; falls back to
  // clearly labeled experimental synthetic benchmark model when unvalidated.
  const [ocularModel, setOcularModel] = useState<TrainedOcularModel>(
    () => getProductionOcularModel() ?? getExperimentalSyntheticOcularModel()
  );
  const isOcularModelValidated = isValidatedProductionOcularModel(ocularModel);
  const [ocularConfig, setOcularConfig] = useState<OcularTrainingConfig>(
    DEFAULT_OCULAR_TRAINING_CONFIG
  );
  const [customOcularSamples, setCustomOcularSamples] = useState<OcularDatasetSample[]>(
    () => loadPersonalCalibrationSamples()
  );
  const [calibrationConsent, setCalibrationConsent] = useState<boolean>(() =>
    hasPersonalCalibrationConsent()
  );
  const [isTrainingOcular, setIsTrainingOcular] = useState(false);

  // Shared reflection / context note
  const [reflectionText, setReflectionText] = useState("");

  // Camera & real-time Eye/Iris tracking state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocularTrackerRef = useRef<OcularTemporalTracker>(new OcularTemporalTracker());
  const lastLandmarksRef = useRef<NormalizedLandmark[] | null>(null);
  const eyeRafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [eyeCropPreview, setEyeCropPreview] = useState<string | null>(null);
  const [capturedMime, setCapturedMime] = useState<string>("image/jpeg");
  const [liveOcular, setLiveOcular] = useState<OcularBiometrics | null>(null);
  const [baselineCalibrated, setBaselineCalibrated] = useState(false);
  const [eyeTrackingStatus, setEyeTrackingStatus] = useState<
    "idle" | "loading" | "tracking" | "no_face" | "fallback"
  >("idle");
  const [eyeTrackerNotice, setEyeTrackerNotice] = useState<string | null>(null);

  // Voice prosody capture state
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const prosodyAccumulatorRef = useRef<{
    pitches: number[];
    energies: number[];
    zcrs: number[];
    centroids: number[];
    startedAt: number;
  }>({ pitches: [], energies: [], zcrs: [], centroids: [], startedAt: 0 });

  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [voiceProsody, setVoiceProsody] = useState<VoiceProsodyMetrics | null>(null);

  // Scan execution & results
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<MoodScanResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // Two-Report Before/After Clinical Comparison Session
  const [comparisonSession, setComparisonSession] =
    useState<MoodComparisonSession | null>(() => loadActiveMoodSession(userId));
  const [scanPhase, setScanPhase] = useState<"baseline" | "followup">(() => {
    const active = loadActiveMoodSession(userId);
    return active && !active.followUpScan ? "followup" : "baseline";
  });

  // Sync active comparison session if signed-in user changes
  useEffect(() => {
    const active = loadActiveMoodSession(userId);
    setComparisonSession(active);
    setScanPhase(active && !active.followUpScan ? "followup" : "baseline");
  }, [userId]);

  // Training Lab UI state
  const [newSampleText, setNewSampleText] = useState("");
  const [newSampleEmotion, setNewSampleEmotion] = useState<EmotionLabel>("Calm");
  const [selectedFeatureClass, setSelectedFeatureClass] = useState<EmotionLabel>("Calm");
  const [datasetFilter, setDatasetFilter] = useState<EmotionLabel | "All">("All");

  // Explicit user consent toggle for optional personal calibration storage
  const handleToggleCalibrationConsent = useCallback((granted: boolean) => {
    setPersonalCalibrationConsent(granted);
    setCalibrationConsent(granted);
    if (!granted) {
      setFeedbackNotice(
        "Personal calibration consent disabled. No new calibration records will be stored."
      );
    } else {
      setFeedbackNotice(null);
    }
  }, []);

  // Save ONLY an explicitly user-confirmed correction into the isolated personal
  // calibration store. Never triggered by AI predictions and never retrains any
  // shared or global model.
  const handleSavePersonalCalibration = useCallback(
    (biometrics: OcularBiometrics, trueEmotion: EmotionLabel) => {
      if (!calibrationConsent) {
        setFeedbackNotice(
          "Please check the consent box first to store a personal calibration record."
        );
        return;
      }
      try {
        const updatedSamples = savePersonalCalibrationSample(biometrics, trueEmotion, {
          userConfirmed: true,
          consentGranted: true,
          labelSource: "user_confirmed_correction",
        });
        setCustomOcularSamples(updatedSamples);
        const newest = updatedSamples[0];
        if (newest) {
          void saveMongoOcularCalibration(newest.id, trueEmotion, biometrics).catch(
            () => {}
          );
        }
        setFeedbackNotice(
          `Saved your confirmed "${trueEmotion}" record to your private personal calibration store (${updatedSamples.length} total). Global/benchmark model weights were not altered.`
        );
      } catch (err) {
        setFeedbackNotice(
          err instanceof Error
            ? err.message
            : "Could not save personal calibration record."
        );
      }
    },
    [calibrationConsent]
  );

  const handleUndoPersonalCalibration = useCallback(() => {
    const updated = undoLastPersonalCalibrationSample();
    setCustomOcularSamples(updated);
    setFeedbackNotice("Removed the most recent personal calibration record.");
  }, []);

  const handleDeletePersonalCalibration = useCallback((sampleId: string) => {
    const updated = deletePersonalCalibrationSample(sampleId);
    setCustomOcularSamples(updated);
    setFeedbackNotice("Deleted the selected personal calibration record.");
  }, []);

  // Extract 478-landmark ocular biometrics from any captured image data URL (Camera or Eye tab)
  const extractBiometricsFromDataUrl = useCallback(
    async (dataUrl: string): Promise<{ biometrics: OcularBiometrics; eyeCrop: string | null } | null> => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = async () => {
          try {
            const maxW = 512;
            const scale = Math.min(1, maxW / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const landmarker = await getImageFaceLandmarker();
            const result = landmarker.detect(canvas);
            const tracker = new OcularTemporalTracker();
            const det = tracker.ingest(result, Date.now(), true);
            if (det && det.faceDetected) {
              const crop = cropEyeRegionBase64(canvas, det.landmarks);
              resolve({ biometrics: det.biometrics, eyeCrop: crop });
            } else {
              resolve(null);
            }
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = dataUrl;
      });
    },
    []
  );

  // Record a completed scan into Report 1 (Baseline + Checklist) or Report 2 (Before vs After)
  const recordScanIntoComparison = useCallback(
    (result: MoodScanResult) => {
      setComparisonSession((prev) => {
        if (scanPhase === "followup" && prev) {
          const completed = attachFollowUpToSession(prev, result);
          saveActiveMoodSession(userId, completed);
          saveComparisonToHistory(userId, completed);
          return completed;
        }
        const baseline = createBaselineSession(result);
        saveActiveMoodSession(userId, baseline);
        setScanPhase("followup");
        return baseline;
      });
    },
    [scanPhase, userId]
  );

  const handleToggleChecklistItem = useCallback(
    (itemId: string) => {
      setComparisonSession((prev) => {
        if (!prev) return prev;
        const next: MoodComparisonSession = {
          ...prev,
          updatedAt: Date.now(),
          checklist: prev.checklist.map((item) =>
            item.id === itemId ? { ...item, completed: !item.completed } : item
          ),
        };
        saveActiveMoodSession(userId, next);
        return next;
      });
    },
    [userId]
  );

  const handleLaunchChecklistItem = useCallback(
    (itemId: string, targetModule: ModuleId, targetGameId?: GameId) => {
      setComparisonSession((prev) => {
        if (!prev) return prev;
        const next: MoodComparisonSession = {
          ...prev,
          updatedAt: Date.now(),
          checklist: prev.checklist.map((item) =>
            item.id === itemId ? { ...item, completed: true } : item
          ),
        };
        saveActiveMoodSession(userId, next);
        return next;
      });
      if (targetModule === "games" && targetGameId) {
        onLaunchGame(targetGameId);
      } else {
        onNavigate(targetModule);
      }
    },
    [userId, onLaunchGame, onNavigate]
  );

  const handleStartFollowUpScan = useCallback(() => {
    setScanPhase("followup");
    setScanResult(null);
    setCapturedPreview(null);
    setEyeCropPreview(null);
    setScanError(null);
    setFeedbackNotice(null);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleStartNewSession = useCallback(() => {
    clearActiveMoodSession(userId);
    setComparisonSession(null);
    setScanPhase("baseline");
    setScanResult(null);
    setCapturedPreview(null);
    setEyeCropPreview(null);
    setScanError(null);
    setFeedbackNotice(null);
  }, [userId]);

  // Stop active camera stream & eye tracking loop safely
  const stopCamera = useCallback(() => {
    if (eyeRafRef.current !== null) {
      cancelAnimationFrame(eyeRafRef.current);
      eyeRafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (hudCanvasRef.current) {
      const ctx = hudCanvasRef.current.getContext("2d");
      ctx?.clearRect(0, 0, hudCanvasRef.current.width, hudCanvasRef.current.height);
    }
    setCameraActive(false);
    setBaselineCalibrated(false);
    setEyeTrackingStatus("idle");
  }, []);

  // Stop voice recording safely
  const stopVoiceCapture = useCallback((computeResult: boolean) => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    speechRecRef.current = null;

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    setIsRecordingVoice(false);

    if (computeResult) {
      const acc = prosodyAccumulatorRef.current;
      const durationSec = Math.max(
        1,
        Math.round((Date.now() - acc.startedAt) / 1000)
      );
      const validPitches = acc.pitches.filter((p) => p >= 80 && p <= 340);
      const avg = (arr: number[], fb: number) =>
        arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : fb;

      const computed: VoiceProsodyMetrics = {
        pitchHz: Math.round(avg(validPitches, 165)),
        energyRms: Math.min(98, Math.max(8, Math.round(avg(acc.energies, 34)))),
        cadenceZcr: Math.min(98, Math.max(8, Math.round(avg(acc.zcrs, 32)))),
        brightnessHz: Math.round(avg(acc.centroids, 1250)),
        durationSec,
      };
      setVoiceProsody(computed);
    }
  }, []);

  // Clean up hardware streams on unmount or tab switch
  useEffect(() => {
    return () => {
      stopCamera();
      stopVoiceCapture(false);
    };
  }, [stopCamera, stopVoiceCapture]);

  // Hydrate personal eye calibration records stored in MongoDB for user inspection/deletion.
  // Never automatically mixes personal records into or retrains any shared/benchmark model.
  useEffect(() => {
    let active = true;
    void fetchMongoOcularCalibrations()
      .then((cloudSamples) => {
        if (!active || cloudSamples.length === 0) return;
        setCustomOcularSamples((local) => {
          const seen = new Set(local.map((s) => s.id));
          const merged = [...local];
          for (const item of cloudSamples) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged.length === local.length ? local : merged;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab !== "camera" && activeTab !== "eyes") stopCamera();
    if (isRecordingVoice) stopVoiceCapture(false);
  }, [activeTab, stopCamera, stopVoiceCapture, isRecordingVoice]);

  // Real-time MediaPipe 478-landmark iris & periocular FACS tracker loop on Eye Scan tab
  useEffect(() => {
    if (activeTab !== "eyes" || !cameraActive) {
      if (eyeRafRef.current !== null) {
        cancelAnimationFrame(eyeRafRef.current);
        eyeRafRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let lastInferMs = 0;
    let lastVideoTime = -1;
    ocularTrackerRef.current.reset();
    lastLandmarksRef.current = null;
    setEyeTrackingStatus("loading");

    const startTrackingLoop = async () => {
      try {
        const landmarker = await getVideoFaceLandmarker();
        if (cancelled) return;

        const tick = (nowMs: number) => {
          if (cancelled) return;
          const video = videoRef.current;
          const hud = hudCanvasRef.current;

          if (
            video &&
            video.readyState >= 2 &&
            video.videoWidth > 0 &&
            nowMs - lastInferMs >= 75 &&
            video.currentTime !== lastVideoTime
          ) {
            lastInferMs = nowMs;
            lastVideoTime = video.currentTime;

            if (hud && (hud.width !== video.videoWidth || hud.height !== video.videoHeight)) {
              hud.width = video.videoWidth;
              hud.height = video.videoHeight;
            }

            try {
              const result = landmarker.detectForVideo(video, nowMs);
              const detection = ocularTrackerRef.current.ingest(result, Date.now());
              if (detection && detection.faceDetected) {
                lastLandmarksRef.current = detection.landmarks;
                setLiveOcular(detection.biometrics);
                setEyeTrackingStatus("tracking");
                if (hud) {
                  drawOcularHudOverlay(
                    hud,
                    detection.landmarks,
                    detection.biometrics,
                    mirrorCamera
                  );
                }
              } else {
                setEyeTrackingStatus("no_face");
                if (hud) {
                  const ctx = hud.getContext("2d");
                  ctx?.clearRect(0, 0, hud.width, hud.height);
                }
              }
            } catch {
              // Ignore single transient frame error
            }
          }

          eyeRafRef.current = requestAnimationFrame(tick);
        };

        eyeRafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        if (!cancelled) {
          setEyeTrackingStatus("fallback");
          setEyeTrackerNotice(
            err instanceof Error
              ? `On-device 478-landmark tracker fell back to Gemini Vision (${err.message.slice(0, 90)}). You can still lock a frame and run Vision + RAG Fusion.`
              : "On-device landmark tracker switched to Gemini Vision mode. Click Run Vision + RAG Fusion after capturing."
          );
        }
      }
    };

    setEyeTrackerNotice(null);
    void startTrackingLoop();

    return () => {
      cancelled = true;
      if (eyeRafRef.current !== null) {
        cancelAnimationFrame(eyeRafRef.current);
        eyeRafRef.current = null;
      }
    };
  }, [activeTab, cameraActive, mirrorCamera]);

  useEffect(() => {
    if (!cameraActive || !streamRef.current) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    const ensurePlay = () => {
      void video.play().catch(() => {});
    };
    ensurePlay();
    video.addEventListener("loadedmetadata", ensurePlay);
    return () => {
      video.removeEventListener("loadedmetadata", ensurePlay);
    };
  }, [cameraActive, activeTab]);

  // Start webcam preview with resilient fallback constraints for desktop, mobile, and iframe hosts
  const handleStartCamera = async () => {
    setCameraError(null);
    setScanError(null);
    setCapturedPreview(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Live camera access requires a secure browser context (HTTPS) with camera support. You can still upload an eye/face photo, use the Text Scan tab, or try the synthetic feature presets below."
      );
      return;
    }

    const attemptConstraints: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      },
      { video: { facingMode: "user" }, audio: false },
      { video: true, audio: false },
    ];

    let stream: MediaStream | null = null;
    let lastError: unknown = null;

    for (const constraints of attemptConstraints) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastError = err;
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          break;
        }
      }
    }

    if (stream) {
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          stopCamera();
          setCameraError("Camera disconnected unexpectedly. Tap Start Live Eye Tracker to reconnect.");
        };
      }
      setCameraActive(true);
      return;
    }

    const errName = lastError instanceof DOMException ? lastError.name : "";
    if (errName === "NotAllowedError" || errName === "SecurityError") {
      setCameraError(
        "Camera permission is blocked by your browser or preview frame. Click the camera/lock icon in your browser address bar to allow Camera access (or reload after granting permission), or upload an eye/face photo below."
      );
    } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
      setCameraError(
        "No webcam hardware was detected on this device. You can upload an eye/face photo or try the Ocular Benchmark presets below."
      );
    } else if (errName === "NotReadableError" || errName === "TrackStartError") {
      setCameraError(
        "Your camera appears to be in use by another app or tab. Close the other app and click Start Live Eye Tracker again, or upload a photo below."
      );
    } else {
      setCameraError(
        "Could not start live camera right now. You can retry, upload an eye/face photo, or test the Ocular Benchmark presets below."
      );
    }
  };

  // Capture JPEG snapshot from live camera
  const captureFrameFromVideo = (): string | null => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null;
    const maxW = 512;
    const scale = Math.min(1, maxW / video.videoWidth);
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    if (mirrorCamera) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.72);
  };

  // Handle photo file upload, downscale cleanly to 512px canvas, and extract ocular landmarks.
  // Never automatically labels or retrains any model from predictions.
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    setScanError(null);
    setEyeTrackerNotice(null);
    setEyeCropPreview(null);
    stopCamera();

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const maxW = 512;
        const scale = Math.min(1, maxW / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.74);
        setCapturedPreview(dataUrl);
        setCapturedMime("image/jpeg");

        if (activeTab === "eyes" || activeTab === "camera") {
          setEyeTrackingStatus("loading");
          try {
            const landmarker = await getImageFaceLandmarker();
            const result = landmarker.detect(canvas);
            const tracker = new OcularTemporalTracker();
            const det = tracker.ingest(result, Date.now(), true);
            if (det && det.faceDetected) {
              lastLandmarksRef.current = det.landmarks;
              setLiveOcular(det.biometrics);
              const crop = cropEyeRegionBase64(canvas, det.landmarks);
              if (crop) setEyeCropPreview(crop);
              setEyeTrackingStatus("tracking");
              const scanOut = buildLocalOcularScanResult(ocularModel, det.biometrics);
              setScanResult(scanOut);
              recordScanIntoComparison(scanOut);
            } else {
              setLiveOcular(null);
              setEyeTrackingStatus("no_face");
              if (activeTab === "eyes") {
                setEyeTrackerNotice(
                  "No frontal eye landmarks detected. Click 'Run Vision + RAG Fusion' below to analyze this photo directly with Gemini Vision."
                );
              }
            }
          } catch (err) {
            setLiveOcular(null);
            setEyeTrackingStatus("fallback");
            if (activeTab === "eyes") {
              setEyeTrackerNotice(
                err instanceof Error
                  ? `On-device landmark engine unavailable (${err.message.slice(0, 80)}). Click 'Run Vision + RAG Fusion' to analyze with Gemini Vision.`
                  : "Click 'Run Vision + RAG Fusion' below to analyze this photo with Gemini Vision."
              );
            }
          }
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Start real Web Audio vocal prosody capture
  const handleStartVoiceCapture = async () => {
    setVoiceError(null);
    setScanError(null);
    setVoiceProsody(null);
    setVoiceTranscript("");
    setVoiceSeconds(0);

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError("Microphone access is not supported in this browser.");
      return;
    }

    try {
      let stream: MediaStream | null = null;
      let micErr: unknown = null;
      for (const constraints of [
        { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } },
        { audio: true },
      ]) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          micErr = err;
          const name = err instanceof DOMException ? err.name : "";
          if (name === "NotAllowedError" || name === "SecurityError") break;
        }
      }
      if (!stream) throw micErr;
      micStreamRef.current = stream;

      const AudioCtxCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = new AudioCtxCtor();
      await audioCtx.resume().catch(() => {});
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      const timeData = new Float32Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);

      prosodyAccumulatorRef.current = {
        pitches: [],
        energies: [],
        zcrs: [],
        centroids: [],
        startedAt: Date.now(),
      };

      // Optional browser speech recognition for simultaneous verbal transcript
      const win = window as Window & {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = "en-US";
          rec.onresult = (ev) => {
            const parts: string[] = [];
            for (let i = 0; i < ev.results.length; i++) {
              parts.push(ev.results[i][0].transcript);
            }
            setVoiceTranscript(parts.join(" ").trim());
          };
          rec.onerror = () => {};
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // SpeechRecognition optional
        }
      }

      setIsRecordingVoice(true);

      let frameCounter = 0;
      const drawLoop = () => {
        analyser.getFloatTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);
        frameCounter += 1;

        // Sample acoustic metrics every 6 frames (~10 Hz)
        if (frameCounter % 6 === 0) {
          let sumSq = 0;
          let zeroCrossings = 0;
          for (let i = 0; i < timeData.length; i++) {
            sumSq += timeData[i] * timeData[i];
            if (i > 0 && (timeData[i - 1] >= 0) !== (timeData[i] >= 0)) {
              zeroCrossings += 1;
            }
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const energyPct = Math.min(100, rms * 340);
          const zcrPct = Math.min(100, (zeroCrossings / timeData.length) * 480);

          // Spectral centroid (Hz)
          let weightedFreq = 0;
          let magSum = 0;
          const binHz = audioCtx.sampleRate / analyser.fftSize;
          for (let i = 1; i < freqData.length; i++) {
            const mag = freqData[i];
            weightedFreq += i * binHz * mag;
            magSum += mag;
          }
          const centroid = magSum > 0 ? weightedFreq / magSum : 1000;
          const pitch = estimatePitchHz(timeData, audioCtx.sampleRate);

          if (energyPct > 6) {
            prosodyAccumulatorRef.current.energies.push(energyPct);
            prosodyAccumulatorRef.current.zcrs.push(zcrPct);
            prosodyAccumulatorRef.current.centroids.push(centroid);
            if (pitch > 0) prosodyAccumulatorRef.current.pitches.push(pitch);
          }
        }

        // Draw smooth real-time oscilloscope waveform
        const canvas = waveCanvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            const { width, height } = canvas;
            ctx.clearRect(0, 0, width, height);
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = "#6366f1";
            ctx.beginPath();
            const sliceWidth = width / timeData.length;
            let x = 0;
            for (let i = 0; i < timeData.length; i += 4) {
              const v = timeData[i];
              const y = height / 2 + v * (height * 0.42);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
              x += sliceWidth * 4;
            }
            ctx.stroke();
          }
        }

        animFrameRef.current = requestAnimationFrame(drawLoop);
      };
      animFrameRef.current = requestAnimationFrame(drawLoop);

      // Elapsed timer with 8s auto-stop cap
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSeconds((prev) => {
          const next = prev + 1;
          if (next >= 8) {
            stopVoiceCapture(true);
          }
          return next;
        });
      }, 1000);
    } catch {
      setVoiceError("Microphone permission was denied. Check browser settings and try again.");
    }
  };

  // Run Local Trained ML / Deep Ocular MLP immediately on-device
  const handleRunLocalScan = (modality: "eyes" | "camera" | "voice" | "text") => {
    setScanError(null);
    setFeedbackNotice(null);

    if (modality === "eyes") {
      const consensusOcular = ocularTrackerRef.current.getTemporalConsensus() || liveOcular;
      if (!consensusOcular) {
        setScanError(
          capturedPreview
            ? "On-device eye landmarks were not locked on this photo. Click 'Run Vision + RAG Fusion' instead to analyze the uploaded image with Gemini Vision."
            : "Start the Eye Camera or upload a clear face photo first so the neural tracker can extract your 14 eye biomarkers."
        );
        return;
      }
      setLiveOcular(consensusOcular);
      const finalLocal = buildLocalOcularScanResult(ocularModel, consensusOcular);
      setScanResult(finalLocal);
      recordScanIntoComparison(finalLocal);
      setSavedNotice(false);
      return;
    }

    const combinedText =
      modality === "voice"
        ? [voiceTranscript, reflectionText].filter(Boolean).join(" ").trim()
        : reflectionText.trim();

    if (!combinedText && !voiceProsody) {
      setScanError("Enter a short reflection or record a voice sample to scan locally.");
      return;
    }

    const result = runTrainedMoodInference({
      text: combinedText,
      prosody: modality === "voice" ? voiceProsody ?? undefined : undefined,
      modality,
    });
    setScanResult(result);
    recordScanIntoComparison(result);
    setSavedNotice(false);
  };

  // Run Full Multimodal AI + Deep Neural Fusion via /api/mood-scan
  const handleRunDeepScan = async (modality: "eyes" | "camera" | "voice" | "text") => {
    setScanError(null);
    setFeedbackNotice(null);

    let imageDataUrl = capturedPreview;
    let eyeCropUrl = eyeCropPreview;
    const stableOcular =
      modality === "eyes"
        ? ocularTrackerRef.current.getTemporalConsensus() || liveOcular
        : null;

    if ((modality === "camera" || modality === "eyes") && !imageDataUrl && cameraActive) {
      if (modality === "eyes" && videoRef.current && lastLandmarksRef.current) {
        const freshCrop = cropEyeRegionBase64(videoRef.current, lastLandmarksRef.current);
        if (freshCrop) {
          eyeCropUrl = freshCrop;
          setEyeCropPreview(freshCrop);
        }
      }
      if (stableOcular) {
        setLiveOcular(stableOcular);
      }
      imageDataUrl = captureFrameFromVideo();
      if (imageDataUrl) {
        setCapturedPreview(imageDataUrl);
        setCapturedMime("image/jpeg");
        stopCamera();
      }
    }

    const combinedText =
      modality === "voice"
        ? [voiceTranscript, reflectionText].filter(Boolean).join(" ").trim()
        : reflectionText.trim();

    if (modality === "eyes" && !imageDataUrl && !stableOcular) {
      setScanError(
        "Start the Eye Camera or upload a photo first so Moodverse can analyze your eyes."
      );
      return;
    }
    if (modality === "camera" && !imageDataUrl && !combinedText) {
      setScanError("Start the camera or upload a photo first to run a facial mood scan.");
      return;
    }
    if (modality === "voice" && !voiceProsody && !combinedText) {
      setScanError("Record a short voice clip or enter what you said to analyze vocal mood.");
      return;
    }
    if (modality === "text" && !combinedText) {
      setScanError("Write a few lines about how you feel to run the deep mood scan.");
      return;
    }

    setIsScanning(true);
    try {
      // Compute local trained neural prior + Affective Vector RAG references first
      const localPrior =
        modality === "eyes" && stableOcular
          ? buildLocalOcularScanResult(ocularModel, stableOcular)
          : runTrainedMoodInference({
              text: combinedText,
              prosody: modality === "voice" ? voiceProsody ?? undefined : undefined,
              modality: modality === "eyes" ? "camera" : modality,
            });
      const ragMatches =
        modality === "eyes" && stableOcular
          ? retrieveAffectiveRagEvidence(ocularModel, stableOcular, 3)
          : [];

      const res = await authorizedFetch("/api/mood-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modality,
          text: combinedText,
          imageBase64:
            modality === "camera" || modality === "eyes"
              ? imageDataUrl ?? undefined
              : undefined,
          eyeCropBase64:
            modality === "eyes" && !(imageDataUrl && (stableOcular?.trackingConfidence ?? 0) >= 65)
              ? eyeCropUrl ?? undefined
              : undefined,
          imageMimeType:
            modality === "camera" || modality === "eyes" ? capturedMime : undefined,
          prosody: modality === "voice" ? voiceProsody ?? undefined : undefined,
          ocularBiometrics: modality === "eyes" ? stableOcular ?? undefined : undefined,
          ragEvidence: ragMatches.length > 0 ? ragMatches : undefined,
          localScores: localPrior.scores,
        }),
      });

      const data = (await res.json()) as Partial<MoodScanResult> & { error?: string };
      if (!res.ok) {
        throw new Error(
          data.error || "Multimodal Mood Scanner could not reach the server."
        );
      }

      let extractedOcular = stableOcular || liveOcular;
      if ((modality === "camera" || modality === "eyes") && imageDataUrl && !extractedOcular) {
        const parsedImg = await extractBiometricsFromDataUrl(imageDataUrl);
        if (parsedImg) {
          extractedOcular = parsedImg.biometrics;
          setLiveOcular(parsedImg.biometrics);
          if (parsedImg.eyeCrop && !eyeCropUrl) {
            eyeCropUrl = parsedImg.eyeCrop;
            setEyeCropPreview(parsedImg.eyeCrop);
          }
        }
      }

      const verifiedEmotion = data.primaryEmotion || localPrior.primaryEmotion;

      const finalScan: MoodScanResult = {
        primaryEmotion: verifiedEmotion,
        scores:
          Array.isArray(data.scores) && data.scores.length > 0
            ? data.scores
            : localPrior.scores,
        affect: data.affect || localPrior.affect,
        detectedSignals:
          Array.isArray(data.detectedSignals) && data.detectedSignals.length > 0
            ? data.detectedSignals
            : localPrior.detectedSignals,
        actionUnits:
          Array.isArray(data.actionUnits) && data.actionUnits.length > 0
            ? data.actionUnits
            : localPrior.actionUnits,
        clinicalInsight: data.clinicalInsight || localPrior.clinicalInsight,
        recommendedModule: data.recommendedModule || localPrior.recommendedModule,
        recommendedTitle: data.recommendedTitle || localPrior.recommendedTitle,
        recommendedReason: data.recommendedReason || localPrior.recommendedReason,
        recommendedGameId: data.recommendedGameId || localPrior.recommendedGameId,
        ...(Array.isArray(data.recommendedChecklist) && data.recommendedChecklist.length > 0
          ? { recommendedChecklist: data.recommendedChecklist }
          : {}),
        engineUsed:
          modality === "eyes"
            ? "Hybrid ResMLP + Vector RAG + Gemini Vision"
            : "Multimodal AI + Trained ML",
        modalityUsed: modality,
        ocularBiometrics: extractedOcular ?? undefined,
        ragEvidence:
          Array.isArray(data.ragEvidence) && data.ragEvidence.length > 0
            ? data.ragEvidence
            : localPrior.ragEvidence,
        experimentalStatus:
          modality === "eyes" && !isOcularModelValidated
            ? "experimental_unvalidated"
            : undefined,
        modelValidationNotice:
          modality === "eyes" && !isOcularModelValidated
            ? EXPERIMENTAL_OCULAR_SCAN_NOTICE
            : undefined,
        scoreSemantics: "relative_model_score",
        timestamp: Date.now(),
      };

      setScanResult(finalScan);
      recordScanIntoComparison(finalScan);
      setSavedNotice(false);
    } catch (err: unknown) {
      setScanError(
        err instanceof Error
          ? err.message
          : "Unable to complete multimodal scan. You can retry or run the Local Trained Model."
      );
    } finally {
      setIsScanning(false);
    }
  };

  // Save scan to Firestore / user mood history
  const handleSaveScanToHistory = () => {
    if (!scanResult) return;
    const now = Date.now();
    const noteText = [
      `[${scanResult.modalityUsed.toUpperCase()} Scan]`,
      reflectionText.trim() || voiceTranscript.trim() || scanResult.clinicalInsight,
    ]
      .join(" ")
      .slice(0, 1500);

    const entry: MoodEntry = {
      id: `mood-${now}`,
      timestamp: now,
      dateLabel: new Date(now).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      selectedMood: scanResult.primaryEmotion,
      detectedEmotion: scanResult.primaryEmotion,
      confidence: scanResult.scores[0]?.confidence ?? 75,
      note: noteText,
      scores: scanResult.scores,
      recommendedModule: scanResult.recommendedModule,
    };

    onSaveMood(entry);
    void saveMongoOcularScan(scanResult).catch(() => {});
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3200);
  };

  // Explicit user correction handler:
  // - For eyes/camera: requires explicit consent and saves ONLY to isolated personal calibration
  // - For text/voice: preserves manual text corpus fine-tuning
  const handleTeachModel = (trueEmotion: EmotionLabel) => {
    const ocularSource = scanResult?.ocularBiometrics || liveOcular;
    if (
      (activeTab === "eyes" ||
        activeTab === "camera" ||
        scanResult?.modalityUsed === "eyes" ||
        scanResult?.modalityUsed === "camera") &&
      ocularSource
    ) {
      handleSavePersonalCalibration(ocularSource, trueEmotion);
      return;
    }

    const sampleText =
      reflectionText.trim() ||
      voiceTranscript.trim() ||
      scanResult?.detectedSignals[0] ||
      "";
    if (sampleText.length < 4) {
      setFeedbackNotice("Add a brief reflection note first so the model can learn from your wording.");
      return;
    }
    const nextSamples = addCustomTrainingSample(sampleText, trueEmotion);
    setCustomSamples(nextSamples);
    const updatedReport = trainMoodModel({ ...trainConfig, useCustomSamples: true });
    setReport(updatedReport);

    // Re-evaluate locally with updated weights
    const refreshed = runTrainedMoodInference({
      text: sampleText,
      prosody: voiceProsody ?? undefined,
      modality:
        scanResult?.modalityUsed && scanResult.modalityUsed !== "eyes"
          ? scanResult.modalityUsed
          : "text",
    });
    setScanResult((prev) =>
      prev
        ? {
            ...refreshed,
            actionUnits: prev.actionUnits,
            engineUsed: "Local Trained ML Ensemble",
          }
        : refreshed
    );
    setFeedbackNotice(
      `Model fine-tuned with your "${trueEmotion}" sample (${updatedReport.valAccuracy}% held-out accuracy in ${updatedReport.trainingMs}ms).`
    );
  };

  // Live instant preview while typing in Text Scan tab
  const liveTextPreview = useMemo(() => {
    if (activeTab !== "text" || reflectionText.trim().length < 5) return null;
    return runTrainedMoodInference({ text: reflectionText, modality: "text" });
  }, [activeTab, reflectionText, report.trainedAt]);

  // Live instant Deep Ocular MLP preview while eyes are tracked
  const liveOcularPreview = useMemo(() => {
    if (activeTab !== "eyes" || !liveOcular) return null;
    return buildLocalOcularScanResult(ocularModel, liveOcular);
  }, [activeTab, liveOcular, ocularModel]);

  const liveOcularHeadline = useMemo(() => {
    if (!liveOcular) return null;
    return predictOcularScores(ocularModel, liveOcular);
  }, [liveOcular, ocularModel]);

  // Manual full Text model retrain inside Training Lab
  const handleRetrainModel = (nextConfig?: ModelTrainingConfig) => {
    const cfg = nextConfig || trainConfig;
    setIsTraining(true);
    window.setTimeout(() => {
      const nextReport = trainMoodModel(cfg);
      setReport(nextReport);
      setIsTraining(false);
    }, 60);
  };

  // Manual synthetic ocular benchmark experiment run inside Training Lab
  // Strictly isolated from personal calibration records and never promoted to production
  const handleRetrainOcularModel = (nextConfig?: OcularTrainingConfig) => {
    const cfg = nextConfig || ocularConfig;
    setIsTrainingOcular(true);
    window.setTimeout(() => {
      const trained = trainSyntheticOcularExperiment(cfg);
      setOcularModel(trained);
      setExperimentalSyntheticOcularModel(trained);
      setIsTrainingOcular(false);
    }, 60);
  };

  const handleClearOcularCalibration = () => {
    clearPersonalCalibrationSamples();
    void clearMongoOcularCalibrations().catch(() => {});
    setCustomOcularSamples([]);
    setFeedbackNotice("Cleared all personal calibration records.");
  };

  const handleAddDatasetSample = (e: React.FormEvent) => {
    e.preventDefault();
    if (newSampleText.trim().length < 4) return;
    const next = addCustomTrainingSample(newSampleText, newSampleEmotion);
    setCustomSamples(next);
    setNewSampleText("");
    const updated = trainMoodModel({ ...trainConfig, useCustomSamples: true });
    setReport(updated);
  };

  const handleResetCustomDataset = () => {
    clearCustomTrainingSamples();
    setCustomSamples([]);
    const updated = trainMoodModel(trainConfig);
    setReport(updated);
  };

  // Loss curve SVG polyline points
  const lossCurve = useMemo(() => {
    const hist = report.lossHistory;
    if (hist.length === 0) return { lossPts: "", accPts: "", maxLoss: 2 };
    const w = 440;
    const h = 136;
    const padX = 28;
    const padY = 16;
    const maxLoss = Math.max(1.8, ...hist.map((p) => p.loss));
    const stepX = hist.length > 1 ? (w - padX * 2) / (hist.length - 1) : 0;

    const lossPts = hist
      .map((pt, i) => {
        const x = padX + i * stepX;
        const y = h - padY - (pt.loss / maxLoss) * (h - padY * 2);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

    const accPts = hist
      .map((pt, i) => {
        const x = padX + i * stepX;
        const y = h - padY - (pt.valAcc / 100) * (h - padY * 2);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

    return { lossPts, accPts, maxLoss };
  }, [report.lossHistory]);

  const displayedResult = scanResult || liveOcularPreview || liveTextPreview;

  const filteredCorpus = useMemo(() => {
    const merged = [...customSamples, ...GOEMOTIONS_WELLNESS_CORPUS];
    if (datasetFilter === "All") return merged.slice(0, 18);
    return merged.filter((s) => s.emotion === datasetFilter).slice(0, 18);
  }, [customSamples, datasetFilter]);

  return (
    <div className="space-y-6">
      {/* Header Row with Moodverse Brand Emblem & Clean Mode Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-4 max-w-2xl">
          <div className="hidden sm:flex h-16 w-16 shrink-0 items-center justify-center rounded-full overflow-hidden bg-white p-0.5 ring-2 ring-indigo-200/75 dark:ring-indigo-400/30 shadow-sm">
            <img
              src={LOGO_SRC}
              alt="Moodverse logo"
              width={64}
              height={64}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
              {isOcularModelValidated
                ? `Validated Ocular Model · ${ocularModel.report.modelVersion}`
                : "Experimental Ocular Feature Extraction · Text Scan & Self-Check-In Available"}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Mood Scanner
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Complete visual or text assessment with separate full-face and eye-region analysis, build a personalized wellness plan, and compare before vs. after.
            </p>
          </div>
        </div>

        {/* Segmented Modality Switcher (Voice emotion scanning intentionally postponed; Voice Companion remains in Voice tab) */}
        <div
          role="tablist"
          aria-label="Mood Scanner modes"
          className="grid grid-cols-2 sm:flex items-center gap-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 p-1 shrink-0"
        >
          {(
            [
              { id: "assessment", label: "Assessment Flow", icon: ScanFace },
              { id: "text", label: "Text Scan", icon: FileText },
              { id: "eyes", label: "Ocular Lab", icon: Eye },
              { id: "lab", label: "Training Lab", icon: Cpu },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setScanError(null);
                  setFeedbackNotice(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                  active
                    ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active 2-Report Session Phase Bar (for legacy Ocular Lab / Text Scan) */}
      {activeTab !== "lab" && activeTab !== "assessment" && comparisonSession && !comparisonSession.followUpScan && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700 dark:text-slate-200">
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              Scan 2 Ready
            </span>
            <span className="mx-2 text-slate-400">·</span>
            Baseline recorded as{" "}
            <strong className="font-semibold">
              {comparisonSession.baselineScan.primaryEmotion}
            </strong>{" "}
            ({comparisonSession.checklist.filter((c) => c.completed).length}/
            {comparisonSession.checklist.length} checklist steps done). Your next scan will
            generate your Before vs. After report.
          </div>
          <button
            type="button"
            onClick={handleStartNewSession}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            Start Over
          </button>
        </div>
      )}

      {/* ===================== UNIFIED ASSESSMENT WORKFLOW (PHASES 2-6) ===================== */}
      {activeTab === "assessment" ? (
        <UnifiedAssessmentWorkflow
          userId={userId}
          experimentalOcularModel={ocularModel}
          onNavigate={onNavigate}
          onLaunchGame={onLaunchGame}
          onSaveMood={onSaveMood}
          onPersistSession={onPersistAssessmentSession}
        />
      ) : activeTab !== "lab" ? (
        <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
          {/* Left 7 Cols: Active Capture Stage */}
          <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between gap-5">
            {(activeTab === "eyes" || activeTab === "camera") && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {activeTab === "eyes"
                        ? "Periocular Feature Extraction & Experimental Scanner"
                        : "Facial Expression & Micro-Cue Scanner"}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeTab === "eyes"
                        ? "MediaPipe 478-landmark & 52 ARKit blendshape extraction · Experimental synthetic-benchmark scoring (not real-world validated)"
                        : "FACS Action Unit detection · Frames are analyzed privately and never stored"}
                    </p>
                  </div>
                  {cameraActive && (
                    <button
                      type="button"
                      onClick={() => setMirrorCamera((m) => !m)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[36px]"
                    >
                      {mirrorCamera ? "Mirrored" : "Unmirrored"}
                    </button>
                  )}
                </div>

                {activeTab === "eyes" && !isOcularModelValidated && (
                  <div className="rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/35 px-3.5 py-3 text-xs text-amber-950 dark:text-amber-100 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                      <p className="leading-relaxed">
                        <strong className="font-semibold">Experimental ocular mode:</strong>{" "}
                        On-device 478-landmark eye feature extraction is active, but no
                        independently validated real-world ocular emotion classifier is currently
                        loaded. Scores shown here are exploratory relative model scores from a
                        synthetic feature benchmark. For grounded check-ins, use Text Scan or
                        Self-Reported Mood Check-In.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-6">
                      <button
                        type="button"
                        onClick={() => setActiveTab("text")}
                        className="rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-amber-900/40 cursor-pointer"
                      >
                        Switch to Text Scan
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate("checkin")}
                        className="rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-amber-900/40 cursor-pointer"
                      >
                        Open Self-Reported Check-In
                      </button>
                    </div>
                  </div>
                )}

                {/* Camera / Live Ocular HUD / Captured Photo Viewport */}
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-950 flex items-center justify-center">
                  {cameraActive ? (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`h-full w-full object-cover ${
                          mirrorCamera ? "-scale-x-100" : ""
                        }`}
                      />
                      {activeTab === "eyes" ? (
                        <>
                          <canvas
                            ref={hudCanvasRef}
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                            aria-hidden="true"
                          />
                          {/* Clean top HUD status strip */}
                          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="rounded-md bg-slate-950/75 px-2.5 py-1 text-cyan-300 backdrop-blur-xs">
                              {eyeTrackingStatus === "tracking"
                                ? "IRIS & FACS LOCKED"
                                : eyeTrackingStatus === "loading"
                                  ? "INITIALIZING NEURAL EYE TRACKER..."
                                  : eyeTrackingStatus === "no_face"
                                    ? "CENTER YOUR EYES IN FRAME"
                                    : "GEMINI OCULAR VISION READY"}
                            </span>
                            {liveOcularHeadline && eyeTrackingStatus === "tracking" && (
                              <span className="rounded-md bg-slate-950/80 px-2.5 py-1 text-white backdrop-blur-xs tabular-nums">
                                {isOcularModelValidated ? "MODEL SCORE:" : "EXPERIMENTAL SCORE:"}{" "}
                                {liveOcularHeadline.primaryEmotion.toUpperCase()}{" "}
                                {liveOcularHeadline.scores[0]?.confidence}/100
                              </span>
                            )}
                          </div>
                        </>
                      ) : (
                        <svg
                          viewBox="0 0 400 300"
                          className="pointer-events-none absolute inset-0 h-full w-full"
                          aria-hidden="true"
                        >
                          <ellipse
                            cx="200"
                            cy="145"
                            rx="82"
                            ry="104"
                            fill="none"
                            stroke="rgba(255,255,255,0.65)"
                            strokeWidth="1.5"
                            strokeDasharray="6 6"
                          />
                          <path
                            d="M 110 48 L 110 34 L 126 34 M 290 48 L 290 34 L 274 34 M 110 242 L 110 256 L 126 256 M 290 242 L 290 256 L 274 256"
                            fill="none"
                            stroke="rgba(165,180,252,0.9)"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                    </>
                  ) : capturedPreview ? (
                    <img
                      src={capturedPreview}
                      alt={
                        activeTab === "eyes"
                          ? "Captured ocular analysis frame"
                          : "Captured expression snapshot"
                      }
                      width={640}
                      height={480}
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center px-6 text-center space-y-3">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
                        {activeTab === "eyes" ? (
                          <Eye className="h-7 w-7" />
                        ) : (
                          <ScanFace className="h-7 w-7" />
                        )}
                      </div>
                      <div className="space-y-1 max-w-sm">
                        <p className="text-sm font-semibold text-white">
                          {activeTab === "eyes"
                            ? "Start live periocular feature extraction (Experimental)"
                            : "Ready for a quick expression check"}
                        </p>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {activeTab === "eyes"
                            ? "Extracts 478 eye, iris, and brow landmarks in real time to measure eye aspect ratio, blink rate, brow tension, and gaze stability. Emotion scores are experimental until validated on real human data."
                            : "Turn on your front camera or upload a photo. Moodverse reads subtle FACS brow, eye, and mouth cues alongside your optional reflection."}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live 14-Biomarker Ocular Readout Strip (Eye Scan mode) */}
                {activeTab === "eyes" && liveOcular && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/75 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        Live Ocular &amp; FACS Biomarkers (24-Dim Neural + RAG Input)
                        {liveOcular.baselineCalibrated ? " · Baseline Calibrated" : ""}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-cyan-700 dark:text-cyan-300">
                        EAR {((liveOcular.earLeft + liveOcular.earRight) / 2).toFixed(2)} ·{" "}
                        {Math.round(liveOcular.blinkRatePerMin)} blinks/min · Gaze{" "}
                        {Math.round(liveOcular.gazeStability * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      {[
                        {
                          label: "AU6 Duchenne",
                          val: Math.round(liveOcular.cheekSquint * 100),
                          tone: "text-emerald-700 dark:text-emerald-300",
                        },
                        {
                          label: "AU12 Smile",
                          val: Math.round((liveOcular.smileIntensity ?? 0) * 100),
                          tone: "text-teal-700 dark:text-teal-300",
                        },
                        {
                          label: "AU4 Furrow",
                          val: Math.round(liveOcular.browDown * 100),
                          tone: "text-amber-700 dark:text-amber-300",
                        },
                        {
                          label: "AU5 Wide-Eye",
                          val: Math.round(liveOcular.eyeWide * 100),
                          tone: "text-rose-700 dark:text-rose-300",
                        },
                        {
                          label: "AU1 Inner Brow",
                          val: Math.round(liveOcular.browInnerUp * 100),
                          tone: "text-indigo-700 dark:text-indigo-300",
                        },
                        {
                          label: "AU43 Ptosis",
                          val: Math.round(liveOcular.eyelidPtosis * 100),
                          tone: "text-slate-700 dark:text-slate-300",
                        },
                        {
                          label: "AU15/23 Tension",
                          val: Math.round((liveOcular.frownTension ?? 0) * 100),
                          tone: "text-orange-700 dark:text-orange-300",
                        },
                        {
                          label: "Downward Gaze",
                          val: Math.round(liveOcular.gazeDownward * 100),
                          tone: "text-sky-700 dark:text-sky-300",
                        },
                      ].map((m) => (
                        <div
                          key={m.label}
                          className="flex items-center justify-between rounded-lg bg-slate-50/90 dark:bg-slate-800/80 px-2.5 py-1.5"
                        >
                          <span className="text-slate-500 dark:text-slate-400 truncate">
                            {m.label}
                          </span>
                          <span className={`font-mono font-semibold tabular-nums ${m.tone}`}>
                            {m.val}%
                          </span>
                        </div>
                      ))}
                    </div>

                    {eyeCropPreview && (
                      <div className="flex items-center gap-3 border-t border-slate-200/70 dark:border-slate-800 pt-2.5">
                        <img
                          src={eyeCropPreview}
                          alt="Extracted periocular macro eye band"
                          width={160}
                          height={56}
                          className="h-12 w-36 rounded-lg object-cover border border-cyan-500/40 shrink-0"
                        />
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                          Macro periocular eye band extracted automatically for high-detail
                          micro-expression fusion.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {cameraError && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span>{cameraError}</span>
                  </div>
                )}

                {activeTab === "eyes" && eyeTrackerNotice && (
                  <div className="flex items-start gap-2 rounded-xl border border-cyan-200 dark:border-cyan-800/70 bg-cyan-50/80 dark:bg-cyan-950/40 px-3.5 py-2.5 text-xs text-cyan-900 dark:text-cyan-200">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-cyan-600 dark:text-cyan-400" />
                    <span>{eyeTrackerNotice}</span>
                  </div>
                )}

                {/* Camera / Eye Scan Action Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEyeCropPreview(null);
                        setLiveOcular(null);
                        setScanResult(null);
                        void handleStartCamera();
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-4 py-2.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer min-h-[44px]"
                    >
                      {activeTab === "eyes" ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <Camera className="h-4 w-4" />
                      )}
                      {activeTab === "eyes"
                        ? capturedPreview
                          ? "Restart Live Eye Tracker"
                          : "Start Live Eye Tracker"
                        : capturedPreview
                          ? "Retake with Camera"
                          : "Start Camera"}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          let lockedBiometrics: OcularBiometrics | null = null;
                          if (
                            activeTab === "eyes" &&
                            videoRef.current &&
                            lastLandmarksRef.current
                          ) {
                            const crop = cropEyeRegionBase64(
                              videoRef.current,
                              lastLandmarksRef.current
                            );
                            if (crop) setEyeCropPreview(crop);
                            const consensus = ocularTrackerRef.current.getTemporalConsensus();
                            if (consensus) {
                              setLiveOcular(consensus);
                              lockedBiometrics = consensus;
                            }
                          }
                          const frame = captureFrameFromVideo();
                          if (frame) {
                            setCapturedPreview(frame);
                            setCapturedMime("image/jpeg");
                            stopCamera();
                            if (!lockedBiometrics) {
                              const parsed = await extractBiometricsFromDataUrl(frame);
                              if (parsed) {
                                lockedBiometrics = parsed.biometrics;
                                setLiveOcular(parsed.biometrics);
                                if (parsed.eyeCrop) setEyeCropPreview(parsed.eyeCrop);
                              }
                            }
                            if (lockedBiometrics) {
                              const scanOut = buildLocalOcularScanResult(
                                ocularModel,
                                lockedBiometrics
                              );
                              setScanResult(scanOut);
                              recordScanIntoComparison(scanOut);
                            }
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-4 py-2.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 cursor-pointer min-h-[44px]"
                      >
                        <Camera className="h-4 w-4" />
                        {activeTab === "eyes" ? "Lock Eye Frame" : "Capture Snapshot"}
                      </button>
                      {activeTab === "eyes" && eyeTrackingStatus === "tracking" && (
                        <button
                          type="button"
                          onClick={() => {
                            if (baselineCalibrated) {
                              ocularTrackerRef.current.clearNeutralBaseline();
                              setBaselineCalibrated(false);
                            } else if (ocularTrackerRef.current.captureNeutralBaseline()) {
                              setBaselineCalibrated(true);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer min-h-[44px] ${
                            baselineCalibrated
                              ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200"
                              : "border-cyan-200 dark:border-cyan-800 bg-cyan-50/70 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 hover:border-cyan-400"
                          }`}
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                          {baselineCalibrated ? "Baseline Locked · Reset" : "Calibrate Neutral Face"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[44px]"
                      >
                        <VideoOff className="h-4 w-4" />
                        Stop
                      </button>
                    </>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-500 cursor-pointer min-h-[44px]"
                  >
                    <Upload className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    {activeTab === "eyes" ? "Upload Eye/Face Photo" : "Upload Photo"}
                  </button>

                  {(capturedPreview || liveOcular) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCapturedPreview(null);
                        setEyeCropPreview(null);
                        setLiveOcular(null);
                        setScanResult(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer min-h-[44px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  )}
                </div>

                {/* Quick Ocular Benchmark Profiles (works even without a webcam) */}
                {activeTab === "eyes" && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Synthetic feature presets:
                    </span>
                    {OCULAR_BENCHMARK_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          stopCamera();
                          setCameraError(null);
                          setScanError(null);
                          setLiveOcular(preset.biometrics);
                          setScanResult(
                            buildLocalOcularScanResult(ocularModel, preset.biometrics)
                          );
                        }}
                        className="text-cyan-700 dark:text-cyan-300 underline decoration-cyan-300/60 dark:decoration-cyan-500/40 underline-offset-2 hover:text-cyan-900 dark:hover:text-cyan-200 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Optional Multimodal Context Note */}
                <div>
                  <label
                    htmlFor="camera-context-note"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    Optional context note (improves multimodal fusion accuracy)
                  </label>
                  <input
                    id="camera-context-note"
                    type="text"
                    maxLength={400}
                    value={reflectionText}
                    onChange={(e) => setReflectionText(e.target.value)}
                    placeholder="e.g., Smiling through meetings today, but my eyes feel exhausted..."
                    className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20 min-h-[44px]"
                  />
                </div>
              </div>
            )}

            {/* Voice emotion scanning is intentionally postponed in Phases 2–6;
                the Wellness Voice Companion agent remains fully active in the Voice tab. */}

            {activeTab === "text" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Deep Linguistic &amp; Circumplex Scanner
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Instant local inference via trained Softmax + Naive Bayes + NRC-VAD weights, plus optional AI synthesis
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="scanner-text-input" className="sr-only">
                    How are you feeling right now?
                  </label>
                  <textarea
                    id="scanner-text-input"
                    rows={6}
                    maxLength={1500}
                    value={reflectionText}
                    onChange={(e) => {
                      setReflectionText(e.target.value);
                      setScanResult(null);
                    }}
                    placeholder="Describe your mood, energy, thoughts, or physical tension in your own words. Negations like 'not feeling great' and somatic cues are automatically modeled..."
                    className="w-full resize-none rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-4 py-3 text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20"
                  />
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Test scenarios:
                    </span>
                    {SAMPLE_REFLECTIONS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setReflectionText(item.text);
                          setScanResult(null);
                        }}
                        className="text-indigo-600 dark:text-indigo-300 underline decoration-indigo-200 dark:decoration-indigo-500/40 underline-offset-2 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {/* Phase 3 Multi-Emotion & Mixed-State Text Assessment Preview */}
                  {reflectionText.trim().length > 0 && (() => {
                    const mixed = analyzeTextAssessment(reflectionText);
                    return (
                      <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-indigo-900 dark:text-indigo-200">
                            Text-Based Multi-Emotion Reading {mixed.isMixedState ? "· Mixed State" : ""}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            Source: Text Analysis · Uncertainty: {mixed.uncertaintyLevel}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          {mixed.summary}
                        </p>
                        {mixed.detectedEmotions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {mixed.detectedEmotions.map((em) => (
                              <span
                                key={em.emotion}
                                className="rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200"
                              >
                                {em.emotion} ({em.intensity})
                              </span>
                            ))}
                          </div>
                        )}
                        {mixed.negationsHandled.length > 0 && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            Negations respected: {mixed.negationsHandled.join(", ")}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Scan Error Banner */}
            {scanError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{scanError}</span>
              </div>
            )}

            {/* Primary Scan Submit Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 dark:border-slate-700/70 pt-4">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {activeTab === "eyes"
                  ? isOcularModelValidated
                    ? `Validated Ocular Model · ${ocularModel.report.modelVersion}`
                    : "Experimental synthetic ocular benchmark (real-world accuracy unestablished)"
                  : `Trained on ${report.vocabSize} n-gram features · ${report.epochsRun} epochs`}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeTab !== "camera" && (
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => handleRunLocalScan(activeTab)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-500 disabled:opacity-50 cursor-pointer min-h-[44px]"
                  >
                    <Cpu className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    {activeTab === "eyes"
                      ? "Experimental Local Ocular Score"
                      : "Local Trained ML"}
                  </button>
                )}

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void handleRunDeepScan(activeTab)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-all hover:bg-indigo-700 disabled:opacity-60 cursor-pointer whitespace-nowrap min-h-[44px]"
                >
                  {isScanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing Mood...
                    </>
                  ) : (
                    <>
                      {activeTab === "eyes" ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <ScanFace className="h-4 w-4" />
                      )}
                      {activeTab === "eyes"
                        ? "Run Vision + RAG Fusion"
                        : activeTab === "camera"
                          ? "Scan Expression & Mood"
                          : "Run Full Mood Scan"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Affective Analysis Output, Circumplex Map & Fine-Tuning */}
          <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-5">
            {displayedResult ? (
              <>
                <div className="space-y-4">
                  {/* Primary Outcome */}
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {displayedResult.engineUsed} · {displayedResult.modalityUsed.toUpperCase()}
                      {displayedResult.experimentalStatus === "experimental_unvalidated"
                        ? " · EXPERIMENTAL"
                        : ""}
                    </p>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        {displayedResult.primaryEmotion}
                      </h2>
                      <span className="font-mono text-sm sm:text-base font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                        Relative score: {displayedResult.scores[0]?.confidence}/100
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Relative model scores summing to 100 — exploratory signals, not calibrated
                      probabilities or a confirmed emotional state.
                    </p>
                    {displayedResult.modelValidationNotice && (
                      <div className="mt-2 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/35 px-2.5 py-2 text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                        {displayedResult.modelValidationNotice}
                      </div>
                    )}
                    <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {displayedResult.clinicalInsight}
                    </p>
                  </div>

                  {/* Russell Circumplex 2D Valence-Arousal Plot */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Russell Affective Circumplex
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                        V:{displayedResult.affect.valence} · A:{displayedResult.affect.arousal} · D:{displayedResult.affect.dominance}
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 280 148"
                      className="h-36 w-full"
                      role="img"
                      aria-label="Valence and Arousal affective circumplex chart"
                    >
                      <rect
                        x="28"
                        y="12"
                        width="224"
                        height="116"
                        rx="10"
                        className="fill-slate-50 dark:fill-slate-950/80 stroke-slate-200 dark:stroke-slate-800"
                      />
                      {/* Crosshair axes */}
                      <line
                        x1="140"
                        y1="12"
                        x2="140"
                        y2="128"
                        className="stroke-slate-300 dark:stroke-slate-700"
                        strokeDasharray="3 3"
                      />
                      <line
                        x1="28"
                        y1="70"
                        x2="252"
                        y2="70"
                        className="stroke-slate-300 dark:stroke-slate-700"
                        strokeDasharray="3 3"
                      />
                      {/* Quadrant labels */}
                      <text x="36" y="26" fontSize="9" className="fill-slate-400">
                        Tense / Anxious
                      </text>
                      <text x="244" y="26" textAnchor="end" fontSize="9" className="fill-slate-400">
                        Happy / Energized
                      </text>
                      <text x="36" y="121" fontSize="9" className="fill-slate-400">
                        Sad / Burnout
                      </text>
                      <text x="244" y="121" textAnchor="end" fontSize="9" className="fill-slate-400">
                        Calm / Grounded
                      </text>

                      {/* Plotted User Affective Point */}
                      {(() => {
                        const px = 28 + (displayedResult.affect.valence / 100) * 224;
                        const py = 128 - (displayedResult.affect.arousal / 100) * 116;
                        const dotColor =
                          EMOTION_META[displayedResult.primaryEmotion]?.color || "#6366f1";
                        return (
                          <g>
                            <circle cx={px} cy={py} r="14" fill={dotColor} fillOpacity="0.18" />
                            <circle
                              cx={px}
                              cy={py}
                              r="6"
                              fill={dotColor}
                              stroke="#ffffff"
                              strokeWidth="2"
                            />
                          </g>
                        );
                      })()}
                      <text x="140" y="143" textAnchor="middle" fontSize="9" className="fill-slate-500">
                        Low Valence ← → High Valence (Y-Axis: Arousal)
                      </text>
                    </svg>
                  </div>

                  {/* 6-Class Relative Model Score Bars (Summing to 100) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Relative Model Scores
                      </span>
                      <span className="font-mono">Sum = 100 (non-probabilistic)</span>
                    </div>
                    {displayedResult.scores.map((item) => {
                      const meta = EMOTION_META[item.emotion];
                      return (
                        <div key={item.emotion} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {item.emotion}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {item.confidence} / 100
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                              style={{ width: `${Math.max(item.confidence, 2)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Observed FACS Action Units (when camera scan detected them) */}
                  {displayedResult.actionUnits.length > 0 && (
                    <div className="border-t border-slate-200/70 dark:border-slate-700/70 pt-3 space-y-1.5">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Detected Facial Action Units (FACS)
                      </p>
                      <div className="space-y-1">
                        {displayedResult.actionUnits.map((au, i) => (
                          <p
                            key={`${au.code}-${i}`}
                            className="text-xs text-slate-600 dark:text-slate-300 leading-snug"
                          >
                            <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                              {au.code}
                            </span>{" "}
                            · {au.name} ({au.intensity}) — {au.cue}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Retrieved Affective Vector RAG Evidence */}
                  {displayedResult.ragEvidence && displayedResult.ragEvidence.length > 0 && (
                    <div className="border-t border-slate-200/70 dark:border-slate-700/70 pt-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          Retrieved Affective RAG Evidence
                        </p>
                        <span className="font-mono text-[11px] tabular-nums text-cyan-700 dark:text-cyan-300">
                          Top-{displayedResult.ragEvidence.length} Cosine Matches
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {displayedResult.ragEvidence.map((match) => (
                          <div
                            key={match.id}
                            className="rounded-lg border border-slate-200/70 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/60 px-2.5 py-2 space-y-0.5"
                          >
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {match.title}
                              </span>
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-cyan-700 dark:text-cyan-300 shrink-0">
                                {match.similarity}% · {match.emotion}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {match.source} · {match.facsPattern}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Observed Signals */}
                  {displayedResult.detectedSignals.length > 0 && (
                    <div className="border-t border-slate-200/70 dark:border-slate-700/70 pt-3 space-y-1">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Key Signals
                      </p>
                      <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {displayedResult.detectedSignals.map((sig, idx) => (
                          <li key={idx}>· {sig}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Action Footer: Save, Recommended Practice, & Teach Model */}
                <div className="space-y-3 border-t border-slate-200/70 dark:border-slate-700/70 pt-4">
                  <div className="rounded-xl bg-indigo-50/85 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/30 p-3.5 space-y-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                        Recommended Next Step
                      </p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {displayedResult.recommendedTitle}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {displayedResult.recommendedReason}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(displayedResult.recommendedModule)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                      >
                        Start Practice
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      {displayedResult.recommendedGameId && (
                        <button
                          type="button"
                          onClick={() => onLaunchGame(displayedResult.recommendedGameId!)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 cursor-pointer"
                        >
                          <Gamepad2 className="h-3.5 w-3.5" />
                          Play Relief Game
                        </button>
                      )}
                      {scanResult && (
                        <button
                          type="button"
                          onClick={handleSaveScanToHistory}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-400 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          {savedNotice ? "Saved" : "Save Scan"}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Explicit User Correction / Consented Personal Calibration */}
                  {activeTab === "eyes" ||
                  activeTab === "camera" ||
                  displayedResult.modalityUsed === "eyes" ||
                  displayedResult.modalityUsed === "camera" ? (
                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/60 p-3 space-y-2.5">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          Optional Personal Calibration (User-Confirmed Only)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          If you opt in below, tapping your actual mood saves only numeric eye/brow
                          feature ratios and your chosen label to a private local store. Raw photos
                          are not stored, AI predictions are never saved automatically, and personal
                          records are kept strictly separate from global model training.
                        </p>
                      </div>

                      <label className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={calibrationConsent}
                          onChange={(e) => handleToggleCalibrationConsent(e.target.checked)}
                          className="mt-0.5 h-3.5 w-3.5 rounded accent-indigo-600 shrink-0"
                        />
                        <span>
                          I consent to saving my manually confirmed mood label and numeric ocular
                          feature ratios to my personal calibration store.
                        </span>
                      </label>

                      <div className="flex flex-wrap gap-1.5">
                        {MOOD_CLASSES.map((em) => (
                          <button
                            key={em}
                            type="button"
                            disabled={!calibrationConsent}
                            onClick={() => handleTeachModel(em)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                          >
                            Confirm {em}
                          </button>
                        ))}
                      </div>

                      {customOcularSamples.length > 0 && (
                        <div className="border-t border-slate-200/70 dark:border-slate-800 pt-2 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              Saved personal records: {customOcularSamples.length}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={handleUndoPersonalCalibration}
                                className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                Undo last
                              </button>
                              <button
                                type="button"
                                onClick={handleClearOcularCalibration}
                                className="font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                Delete all
                              </button>
                            </div>
                          </div>
                          <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                            {customOcularSamples.slice(0, 5).map((rec) => (
                              <div
                                key={rec.id}
                                className="flex items-center justify-between gap-2 rounded-md bg-white/80 dark:bg-slate-900/80 px-2 py-1 text-[11px]"
                              >
                                <span className="text-slate-700 dark:text-slate-200 truncate">
                                  {rec.emotion} · EAR{" "}
                                  {(
                                    (rec.features.earLeft + rec.features.earRight) /
                                    2
                                  ).toFixed(2)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePersonalCalibration(rec.id)}
                                  className="text-rose-600 dark:text-rose-400 hover:underline shrink-0 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {feedbackNotice && (
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          {feedbackNotice}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Not quite right? Tap your true mood to refine your local text model:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {MOOD_CLASSES.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleTeachModel(em)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                      {feedbackNotice && (
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          {feedbackNotice}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center space-y-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300">
                  <ScanFace className="h-6 w-6" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Ready to analyze your mood
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Capture a snapshot, record a 6-second voice tone clip, or type a brief
                    reflection to map your Valence, Arousal, and 6-class emotional profile.
                  </p>
                </div>
                <div className="pt-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {moodHistory.length} scans &amp; check-ins logged · {report.parameterCount.toLocaleString()} trained weights active
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Two-Report Before/After Comparison & Interactive Relief Checklist */}
        {comparisonSession && (
          <MoodComparisonReport
            session={comparisonSession}
            onToggleChecklistItem={handleToggleChecklistItem}
            onLaunchChecklistItem={handleLaunchChecklistItem}
            onStartFollowUpScan={handleStartFollowUpScan}
            onStartNewSession={handleStartNewSession}
          />
        )}
        </div>
      ) : (
        /* ===================== MODEL & DATASETS TRAINING LAB ===================== */
        <div className="space-y-8">
          <OcularTrainingLabSection
            report={ocularModel.report}
            config={ocularConfig}
            customCount={customOcularSamples.length}
            isTraining={isTrainingOcular}
            onChangeConfig={setOcularConfig}
            onRetrain={handleRetrainOcularModel}
            onClearCalibration={handleClearOcularCalibration}
          />

          <div className="border-t border-slate-200/80 dark:border-slate-800 pt-6 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Text &amp; Vocal Affective Ensemble Lab
                </h2>
              </div>
              <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                GoEmotions + NRC-VAD + RAVDESS · {report.valAccuracy}% Val Accuracy
              </p>
            </div>

          {/* Top KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: "Held-Out Accuracy", value: `${report.valAccuracy}%`, sub: `Train ${report.trainAccuracy}%` },
              { label: "Macro F1-Score", value: `${report.macroF1}%`, sub: "6-class balanced" },
              { label: "Labeled Corpus", value: `${report.totalSamples}`, sub: `${report.customSamplesCount} custom` },
              { label: "N-Gram Vocabulary", value: `${report.vocabSize}`, sub: "Unigrams + bigrams" },
              { label: "Trained Parameters", value: report.parameterCount.toLocaleString(), sub: `Trained in ${report.trainingMs}ms` },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="glass-panel rounded-2xl px-4 py-3.5 space-y-0.5"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {kpi.sub}
                </p>
              </div>
            ))}
          </div>

          {/* Training Controls + Loss/Accuracy Curve */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            {/* Hyperparameters & Retrain Panel */}
            <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Live Model Training Pipeline
                  </h2>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Trains an L2-regularized Multinomial Softmax classifier (SGD with momentum &amp;
                  cosine learning-rate annealing) blended with Complement Naive Bayes and NRC-VAD
                  affective coordinates directly in your browser.
                </p>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Training Epochs
                      </span>
                      <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                        {trainConfig.epochs}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[40, 80, 120].map((ep) => (
                        <button
                          key={ep}
                          type="button"
                          onClick={() => setTrainConfig((c) => ({ ...c, epochs: ep }))}
                          className={`rounded-lg py-2 text-xs font-mono font-semibold cursor-pointer ${
                            trainConfig.epochs === ep
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {ep} ep
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Learning Rate (Cosine Decay)
                      </span>
                      <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                        {trainConfig.learningRate}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[0.1, 0.18, 0.28].map((lr) => (
                        <button
                          key={lr}
                          type="button"
                          onClick={() => setTrainConfig((c) => ({ ...c, learningRate: lr }))}
                          className={`rounded-lg py-2 text-xs font-mono font-semibold cursor-pointer ${
                            trainConfig.learningRate === lr
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {lr}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <span>NRC-VAD 3D Affective Feature Head</span>
                      <input
                        type="checkbox"
                        checked={trainConfig.useNrcVad}
                        onChange={(e) =>
                          setTrainConfig((c) => ({ ...c, useNrcVad: e.target.checked }))
                        }
                        className="h-4 w-4 rounded accent-indigo-600"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <span>Multinomial Naive Bayes Ensemble Head</span>
                      <input
                        type="checkbox"
                        checked={trainConfig.useNaiveBayesBlend}
                        onChange={(e) =>
                          setTrainConfig((c) => ({
                            ...c,
                            useNaiveBayesBlend: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-indigo-600"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <span>Include User Fine-Tuning Samples ({customSamples.length})</span>
                      <input
                        type="checkbox"
                        checked={trainConfig.useCustomSamples}
                        onChange={(e) =>
                          setTrainConfig((c) => ({
                            ...c,
                            useCustomSamples: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-indigo-600"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                <button
                  type="button"
                  disabled={isTraining}
                  onClick={() => handleRetrainModel()}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer min-h-[44px]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isTraining ? "animate-spin" : ""}`} />
                  {isTraining ? "Training Weights..." : "Retrain Full Model"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrainConfig(DEFAULT_TRAINING_CONFIG);
                    handleRetrainModel(DEFAULT_TRAINING_CONFIG);
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[44px]"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Real Epoch Convergence Curve */}
            <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Training Loss &amp; Held-Out Validation Curve
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    80/20 stratified split · {report.trainCount} train / {report.valCount} held-out validation samples
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-medium text-indigo-600 dark:text-indigo-400">
                    — Validation Acc (%)
                  </span>
                  <span className="font-medium text-rose-600 dark:text-rose-400">
                    — Cross-Entropy Loss
                  </span>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 440 154"
                  className="h-44 w-full min-w-[360px]"
                  role="img"
                  aria-label="Training cross-entropy loss and validation accuracy curve"
                >
                  {[20, 56, 92, 120].map((y) => (
                    <line
                      key={y}
                      x1="28"
                      y1={y}
                      x2="412"
                      y2={y}
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeDasharray="3 4"
                    />
                  ))}
                  {lossCurve.accPts && (
                    <path
                      d={lossCurve.accPts}
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {lossCurve.lossPts && (
                    <path
                      d={lossCurve.lossPts}
                      fill="none"
                      stroke="#e11d48"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <text x="28" y="148" fontSize="10" className="fill-slate-400 font-mono">
                    Epoch 1
                  </text>
                  <text
                    x="412"
                    y="148"
                    textAnchor="end"
                    fontSize="10"
                    className="fill-slate-400 font-mono"
                  >
                    Epoch {report.epochsRun}
                  </text>
                </svg>
              </div>

              {/* Per-Class Precision / Recall / F1 Table */}
              <div className="overflow-x-auto border-t border-slate-200/70 dark:border-slate-700/70 pt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200/60 dark:border-slate-800">
                      <th className="py-1.5 font-semibold">Emotion Class</th>
                      <th className="py-1.5 font-semibold text-right">Precision</th>
                      <th className="py-1.5 font-semibold text-right">Recall</th>
                      <th className="py-1.5 font-semibold text-right">F1-Score</th>
                      <th className="py-1.5 font-semibold text-right">Val Support</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {report.classMetrics.map((m) => (
                      <tr key={m.emotion}>
                        <td className="py-1.5 font-semibold text-slate-800 dark:text-slate-100">
                          {m.emotion}
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {m.precision}%
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {m.recall}%
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-300">
                          {m.f1}%
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {m.support}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 6x6 Validation Confusion Matrix + Top Learned Feature Weights */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Held-Out Validation Confusion Matrix
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Rows = Actual emotion · Columns = Model prediction
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-center text-[11px] font-mono tabular-nums">
                  <thead>
                    <tr className="text-slate-500 dark:text-slate-400">
                      <th className="py-1.5 text-left font-sans font-semibold">Actual \ Pred</th>
                      {MOOD_CLASSES.map((c) => (
                        <th key={c} className="py-1.5 px-1 font-sans font-semibold">
                          {c.slice(0, 4)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MOOD_CLASSES.map((rowLabel, rIdx) => (
                      <tr key={rowLabel} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="py-1.5 text-left font-sans font-semibold text-slate-700 dark:text-slate-200">
                          {rowLabel}
                        </td>
                        {MOOD_CLASSES.map((colLabel, cIdx) => {
                          const count = report.confusionMatrix[rIdx]?.[cIdx] ?? 0;
                          const isDiag = rIdx === cIdx;
                          return (
                            <td key={colLabel} className="p-1">
                              <span
                                className={`inline-flex h-7 w-9 items-center justify-center rounded-md ${
                                  isDiag && count > 0
                                    ? "bg-indigo-600 text-white font-bold"
                                    : count > 0
                                      ? "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-semibold"
                                      : "text-slate-400 dark:text-slate-600"
                                }`}
                              >
                                {count}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Learned N-Gram Feature Weights Explorer */}
            <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Top Learned Feature Weights
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Highest-impact tokens learned by the Softmax classifier
                  </p>
                </div>
                <select
                  aria-label="Inspect learned features by emotion"
                  value={selectedFeatureClass}
                  onChange={(e) =>
                    setSelectedFeatureClass(e.target.value as EmotionLabel)
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {MOOD_CLASSES.map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 pt-1">
                {(report.topFeatures[selectedFeatureClass] || []).map((feat) => {
                  const maxW = report.topFeatures[selectedFeatureClass]?.[0]?.weight || 1;
                  const pct = Math.max(12, Math.round((feat.weight / maxW) * 100));
                  return (
                    <div key={feat.term} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-slate-700 dark:text-slate-200">
                          {feat.term}
                        </span>
                        <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                          +{feat.weight.toFixed(2)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Curated Multi-Dataset Packs & Custom Fine-Tuning Builder */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Active Dataset Catalog */}
            <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Integrated Affective Datasets
                </h3>
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {DATASET_CATALOG.map((ds) => (
                  <div key={ds.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ds.name}
                      </p>
                      <span className="font-mono text-xs tabular-nums text-indigo-700 dark:text-indigo-300">
                        {ds.entries} records · {ds.modality}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {ds.framework}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {ds.description}
                    </p>
                  </div>
                ))}
              </div>

              {/* FACS Reference Strip */}
              <div className="border-t border-slate-200/70 dark:border-slate-800 pt-3">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  FACS Micro-Expression Reference Codes
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FACS_ACTION_UNIT_TABLE.slice(0, 6).map((au) => (
                    <div
                      key={au.code}
                      className="text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                        {au.code}
                      </span>{" "}
                      · {au.name} ({au.associatedEmotions.join(" / ")})
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Add Custom Fine-Tuning Example & Corpus Preview */}
            <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Teach Your Personal Dataset
                </h3>
                {customSamples.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetCustomDataset}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear custom ({customSamples.length})
                  </button>
                )}
              </div>

              <form onSubmit={handleAddDatasetSample} className="space-y-3">
                <textarea
                  rows={3}
                  maxLength={400}
                  value={newSampleText}
                  onChange={(e) => setNewSampleText(e.target.value)}
                  placeholder="Add a phrase you personally use when experiencing a mood, e.g. 'My jaw feels locked after back-to-back lectures'..."
                  className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Emotion label for custom training sample"
                    value={newSampleEmotion}
                    onChange={(e) => setNewSampleEmotion(e.target.value as EmotionLabel)}
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px]"
                  >
                    {MOOD_CLASSES.map((em) => (
                      <option key={em} value={em}>
                        Label: {em}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer min-h-[40px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add &amp; Train
                  </button>
                </div>
              </form>

              {/* Dataset Sample Browser */}
              <div className="border-t border-slate-200/70 dark:border-slate-800 pt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Training Corpus Preview
                  </p>
                  <select
                    aria-label="Filter training corpus"
                    value={datasetFilter}
                    onChange={(e) =>
                      setDatasetFilter(e.target.value as EmotionLabel | "All")
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    <option value="All">All classes</option>
                    {MOOD_CLASSES.map((em) => (
                      <option key={em} value={em}>
                        {em}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
                  {filteredCorpus.map((sample) => (
                    <div key={sample.id} className="py-2 text-xs space-y-0.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className={`font-semibold ${EMOTION_META[sample.emotion].textClass}`}>
                          {sample.emotion}
                        </span>
                        <span>{sample.dataset}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 leading-snug">
                        {sample.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}
    </div>
  );
};
