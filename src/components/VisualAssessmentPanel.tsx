import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Upload,
  AlertTriangle,
  RefreshCw,
  MessageSquareText,
  Eye,
  ScanFace,
  ShieldCheck,
  CheckCircle2,
  VideoOff,
} from "lucide-react";
import type { VisualAssessmentOutput } from "../types";
import {
  getImageFaceLandmarker,
  getVideoFaceLandmarker,
  OcularTemporalTracker,
} from "../utils/eyeLandmarkTracker";
import {
  extractPixelMetricsFromElement,
  runVisualAssessment,
} from "../utils/visualAssessmentEngine";
import type { TrainedOcularModel } from "../utils/ocularNeuralEngine";

interface VisualAssessmentPanelProps {
  stageLabel: string;
  result: VisualAssessmentOutput | null;
  experimentalOcularModel: TrainedOcularModel | null;
  onResult: (output: VisualAssessmentOutput | null) => void;
  onSwitchToTextFallback: () => void;
}

const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const VisualAssessmentPanel: React.FC<VisualAssessmentPanelProps> = ({
  stageLabel,
  result,
  experimentalOcularModel,
  onResult,
  onSwitchToTextFallback,
}) => {
  const [mode, setMode] = useState<"live_camera" | "image_upload">("live_camera");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [liveFramesSampled, setLiveFramesSampled] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const trackerRef = useRef<OcularTemporalTracker>(new OcularTemporalTracker());
  const rafRef = useRef<number | null>(null);
  const latestFaceCountRef = useRef<number>(0);
  const latestLandmarksRef = useRef<
    import("@mediapipe/tasks-vision").NormalizedLandmark[] | null
  >(null);
  const latestBlendshapesRef = useRef<
    Array<{ categoryName: string; score: number }> | undefined
  >(undefined);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Reliably bind active MediaStream whenever <video> mounts without fragile timeouts
  useEffect(() => {
    if (!cameraActive || !streamRef.current) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    const ensurePlay = () => {
      void video.play().catch(() => {
        // Autoplay/play can reject transiently before metadata settles
      });
    };
    ensurePlay();
    video.addEventListener("loadedmetadata", ensurePlay);
    return () => {
      video.removeEventListener("loadedmetadata", ensurePlay);
    };
  }, [cameraActive]);

  const startLiveCamera = async () => {
    setCameraError(null);
    setCameraLoading(true);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    trackerRef.current.reset(false);
    latestFaceCountRef.current = 0;
    latestLandmarksRef.current = null;
    latestBlendshapesRef.current = undefined;
    setLiveFramesSampled(0);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          typeof window !== "undefined" && !window.isSecureContext
            ? "Live camera requires HTTPS (or localhost). Open Moodverse over HTTPS, upload a photo, or use Text Assessment."
            : "Camera access is not supported in this browser. You can upload a photo or use the Text Assessment."
        );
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

      if (!stream) {
        throw lastError instanceof Error
          ? lastError
          : new Error("Could not access the device camera.");
      }

      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopCamera();
          setCameraError("Camera feed ended unexpectedly. Tap Start Live Camera to reconnect.");
        };
      }
      setCameraActive(true);

      // Warm singleton MediaPipe video landmarker non-destructively (camera stays open even if WASM falls back)
      try {
        const landmarker = await getVideoFaceLandmarker();
        if (!streamRef.current) return;
        let lastTs = -1;
        const tick = () => {
          const v = videoRef.current;
          if (!v || !streamRef.current) return;
          if (v.readyState >= 2 && v.videoWidth > 0) {
            const now = performance.now();
            if (now - lastTs >= 120) {
              lastTs = now;
              try {
                const res = landmarker.detectForVideo(v, now);
                const count = res.faceLandmarks?.length ?? 0;
                latestFaceCountRef.current = count;
                if (count === 1) {
                  const det = trackerRef.current.ingest(res, Date.now(), false);
                  if (det) {
                    latestLandmarksRef.current = det.landmarks;
                    latestBlendshapesRef.current = det.blendshapes;
                    setLiveFramesSampled(det.biometrics.framesAnalyzed ?? 1);
                  }
                } else {
                  latestLandmarksRef.current = res.faceLandmarks?.[0] ?? null;
                  latestBlendshapesRef.current = res.faceBlendshapes?.[0]?.categories;
                }
              } catch {
                // ignore transient frame errors
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        setCameraError(
          "Live camera preview is active, but the on-device landmark model could not load. You can still capture a frame or upload a photo."
        );
      }
    } catch (err) {
      stopCamera();
      const errName = err instanceof DOMException ? err.name : "";
      const msg =
        err instanceof Error
          ? err.message
          : "Camera permission was denied or no camera was found.";
      if (errName === "NotAllowedError" || errName === "SecurityError" || /denied|notallowed|permission/i.test(msg)) {
        setCameraError(
          "Camera permission was denied. Allow camera access in your browser, upload a single-person photo, or use the Text Assessment."
        );
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setCameraError(
          "No camera hardware was detected on this device. Upload a photo or use the Text Assessment."
        );
      } else if (errName === "NotReadableError" || errName === "TrackStartError") {
        setCameraError(
          "Your camera is currently in use by another app or tab. Close it and try again, or upload a photo."
        );
      } else {
        setCameraError(msg);
      }
    } finally {
      setCameraLoading(false);
    }
  };

  const captureFromLiveCamera = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      setCameraError("Camera feed is not ready yet. Please wait a moment and try again.");
      return;
    }
    setAnalyzing(true);
    setCameraError(null);
    try {
      const pixelMetrics = extractPixelMetricsFromElement(video);
      let faceCount = latestFaceCountRef.current;
      let landmarks = latestLandmarksRef.current;
      let blendshapes = latestBlendshapesRef.current;
      let biometrics = trackerRef.current.getTemporalConsensus();

      if (!biometrics || faceCount === 0) {
        try {
          const landmarker = await getVideoFaceLandmarker();
          const res = landmarker.detectForVideo(video, performance.now());
          faceCount = res.faceLandmarks?.length ?? 0;
          if (faceCount === 1) {
            const det = trackerRef.current.ingest(res, Date.now(), false);
            if (det) {
              biometrics = det.biometrics;
              landmarks = det.landmarks;
              blendshapes = det.blendshapes;
            }
          }
        } catch {
          // Handled below as unavailable model / no face
        }
      }

      const assessment = runVisualAssessment({
        captureSource: "live_camera",
        pixelMetrics,
        faceCount,
        landmarks,
        biometrics,
        blendshapes,
        experimentalOcularModel,
      });
      onResult(assessment);
      stopCamera();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    stopCamera();

    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      const unsuitable = runVisualAssessment({
        captureSource: "image_upload",
        pixelMetrics: {
          width: 0,
          height: 0,
          brightnessMean: 0,
          contrastScore: 0,
          blurScore: 0,
          lightingCondition: "dark",
        },
        faceCount: 0,
        landmarks: null,
        biometrics: null,
        uploadUnsupportedReason:
          "Unsupported file format. Please upload a clear JPEG, PNG, or WebP photo of a single face.",
      });
      onResult(unsuitable);
      e.target.value = "";
      return;
    }

    if (file.size > 12 * 1024 * 1024) {
      const unsuitable = runVisualAssessment({
        captureSource: "image_upload",
        pixelMetrics: {
          width: 0,
          height: 0,
          brightnessMean: 0,
          contrastScore: 0,
          blurScore: 0,
          lightingCondition: "dark",
        },
        faceCount: 0,
        landmarks: null,
        biometrics: null,
        uploadUnsupportedReason:
          "Image file is larger than 12 MB. Please choose a smaller photo.",
      });
      onResult(unsuitable);
      e.target.value = "";
      return;
    }

    setAnalyzing(true);
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not decode the uploaded image file."));
        el.src = url;
      });

      const pixelMetrics = extractPixelMetricsFromElement(img);
      const uploadTracker = new OcularTemporalTracker();
      let faceCount = 0;
      let landmarks: import("@mediapipe/tasks-vision").NormalizedLandmark[] | null = null;
      let blendshapes: Array<{ categoryName: string; score: number }> | undefined;
      let biometrics = null;
      let uploadUnsupportedReason: string | undefined;

      try {
        const landmarker = await getImageFaceLandmarker();
        const res = landmarker.detect(img);
        faceCount = res.faceLandmarks?.length ?? 0;
        if (faceCount === 1) {
          const det = uploadTracker.ingest(res, Date.now(), true);
          if (det) {
            biometrics = det.biometrics;
            landmarks = det.landmarks;
            blendshapes = det.blendshapes;
          }
        }
      } catch {
        uploadUnsupportedReason =
          "On-device facial landmark model could not initialize in this browser. No visual results were fabricated—you can retry or use the Text Assessment.";
      }

      const assessment = runVisualAssessment({
        captureSource: "image_upload",
        pixelMetrics,
        faceCount,
        landmarks,
        biometrics,
        blendshapes,
        experimentalOcularModel,
        uploadUnsupportedReason,
      });
      onResult(assessment);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Uploaded image could not be processed.";
      onResult(
        runVisualAssessment({
          captureSource: "image_upload",
          pixelMetrics: {
            width: 0,
            height: 0,
            brightnessMean: 0,
            contrastScore: 0,
            blurScore: 0,
            lightingCondition: "dark",
          },
          faceCount: 0,
          landmarks: null,
          biometrics: null,
          uploadUnsupportedReason: msg,
        })
      );
    } finally {
      setAnalyzing(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-4">
      {/* Capture mode selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {stageLabel} · Visual Assessment
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live camera is recommended for more consistent lighting and before-and-after comparisons.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900/70 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("live_camera");
              setCameraError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "live_camera"
                ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Live Camera (Recommended)
          </button>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setMode("image_upload");
              setCameraError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "image_upload"
                ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Photo
          </button>
        </div>
      </div>

      {/* On-device privacy explanation */}
      <div className="flex items-start gap-2 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 px-3 py-2 text-[11px] text-emerald-900 dark:text-emerald-200">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
        <p>
          <strong>On-device visual processing:</strong> Camera frames and uploaded images are
          analyzed locally in your browser using MediaPipe. Raw photos are never sent to external
          APIs during visual assessment and are not saved to your history.
        </p>
      </div>

      {/* Live camera OR Upload capture area */}
      {mode === "live_camera" ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-950/90 overflow-hidden">
          {cameraActive ? (
            <div className="relative">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-72 object-cover -scale-x-100"
              />
              <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/75 px-3 py-2 text-xs text-white backdrop-blur-sm">
                <span className="font-mono text-[11px]">
                  {liveFramesSampled > 0
                    ? `Tracking steady · ${liveFramesSampled} frames sampled`
                    : "Center a single face in even lighting"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void captureFromLiveCamera()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {analyzing ? "Checking Quality..." : "Capture & Analyze"}
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/25 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
                  >
                    <VideoOff className="h-3.5 w-3.5" />
                    Stop
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-8 text-center">
              <Camera className="h-8 w-8 text-indigo-300" />
              <div className="space-y-1 max-w-sm">
                <p className="text-sm font-semibold text-white">
                  Start Live Camera Scan
                </p>
                <p className="text-xs text-slate-300">
                  We check lighting, sharpness, single-face framing, and eye visibility before
                  running separate full-face and eye-region analysis.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={cameraLoading}
                  onClick={() => void startLiveCamera()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {cameraLoading ? "Opening Camera..." : "Enable Camera"}
                </button>
                <button
                  type="button"
                  onClick={onSwitchToTextFallback}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Use Text Assessment Instead
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-6 text-center space-y-3">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Uploaded preview for local quality check"
              className="mx-auto max-h-48 rounded-xl object-contain border border-slate-200 dark:border-slate-700"
            />
          )}
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Upload a single-person, front-facing photo (JPEG, PNG, or WebP)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Photo is checked locally for blur, lighting, multiple faces, and obscured eyes.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={analyzing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              {analyzing ? "Checking Photo Quality..." : "Choose Photo"}
            </button>
            <button
              type="button"
              onClick={onSwitchToTextFallback}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Switch to Text Assessment
            </button>
          </div>
        </div>
      )}

      {cameraError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-2"
        >
          <p className="font-semibold">{cameraError}</p>
          <button
            type="button"
            onClick={onSwitchToTextFallback}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            Describe Feelings with Text Scanner
          </button>
        </div>
      )}

      {/* Visual Scan Results: Quality Gate + Separate Full-Face & Eye-Region Cards */}
      {result && (
        <div className="space-y-3">
          {/* Scan Quality Summary */}
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              result.quality.status === "unreliable"
                ? "border-rose-200 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30"
                : result.quality.status === "limited"
                  ? "border-amber-200 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/30"
                  : "border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                {result.quality.usable ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                )}
                <span>
                  Scan Quality:{" "}
                  {result.quality.status === "good"
                    ? "Good"
                    : result.quality.status === "limited"
                      ? "Usable with Limitations"
                      : "Unreliable — Analysis Paused"}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                {result.source === "live_camera" ? "Live Camera" : "Image Upload"} ·{" "}
                {result.quality.faceCount} face(s) · {result.quality.pixelMetrics.lightingCondition}{" "}
                lighting · {result.latencyMs}ms
              </span>
            </div>

            {result.quality.issues.length > 0 && (
              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                {result.quality.issues.map((issue, idx) => (
                  <li key={`${issue.code}-${idx}`}>· {issue.message}</li>
                ))}
              </ul>
            )}

            {!result.quality.usable && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onResult(null);
                    if (mode === "live_camera") {
                      void startLiveCamera();
                    } else {
                      fileInputRef.current?.click();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Rescan
                </button>
                <button
                  type="button"
                  onClick={onSwitchToTextFallback}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Use Text Scanner Alternative
                </button>
              </div>
            )}
          </div>

          {/* Strictly Separated Full-Face and Eye-Region Observations */}
          {result.quality.usable && result.fullFace && result.eyeRegion && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Full-Face Analysis Card */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <ScanFace className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Full-Face Analysis (Separate)</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {result.fullFace.landmarkCount} landmarks
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  {result.fullFace.expressionSummary}
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <div>Smile cue: {Math.round(result.fullFace.observableFeatures.smileActivity * 100)}%</div>
                  <div>Brow furrow: {Math.round(result.fullFace.observableFeatures.browFurrow * 100)}%</div>
                  <div>Inner brow: {Math.round(result.fullFace.observableFeatures.innerBrowRaise * 100)}%</div>
                  <div>Mouth tension: {Math.round(result.fullFace.observableFeatures.mouthTension * 100)}%</div>
                </div>
                <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {result.fullFace.observableCues.map((cue, i) => (
                    <li key={i}>· {cue}</li>
                  ))}
                </ul>
              </div>

              {/* Eye-Region Analysis Card */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Eye className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                    <span>Eye-Region Analysis (Separate)</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Quality: {result.eyeRegion.eyeRegionQuality}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <div>
                    EAR L/R: {result.eyeRegion.observableCharacteristics.earLeft.toFixed(2)} /{" "}
                    {result.eyeRegion.observableCharacteristics.earRight.toFixed(2)}
                  </div>
                  <div>
                    Blink rate:{" "}
                    {result.eyeRegion.observableCharacteristics.blinkRatePerMin !== null
                      ? `${result.eyeRegion.observableCharacteristics.blinkRatePerMin.toFixed(0)}/min`
                      : "N/A (static)"}
                  </div>
                  <div>
                    Lid widen: {Math.round(result.eyeRegion.observableCharacteristics.lidWidening * 100)}%
                  </div>
                  <div>
                    Lid squint: {Math.round(result.eyeRegion.observableCharacteristics.lidTightening * 100)}%
                  </div>
                </div>
                <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {result.eyeRegion.observableCues.map((cue, i) => (
                    <li key={i}>· {cue}</li>
                  ))}
                </ul>
                <p className="rounded-lg bg-slate-100/80 dark:bg-slate-800/70 px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  {result.eyeRegion.nonProofDisclaimer}
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Model status ({result.eyeRegion.modelEstimate.availability.replace("_", " ")}):{" "}
                  {result.eyeRegion.modelEstimate.notice}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
