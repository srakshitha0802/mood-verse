import React, { useEffect, useState } from "react";
import {
  Headphones,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  X,
  Timer,
  CheckCircle2,
} from "lucide-react";
import {
  playSoftChime,
  soundscapeEngine,
  SoundLevels,
} from "../utils/soundEngine";

interface AmbientFocusModalProps {
  isOpen: boolean;
  onClose: () => void;
  timerSecondsLeft: number;
  timerDurationMin: number;
  timerRunning: boolean;
  timerCompletedMin: number | null;
  onSelectDuration: (min: number) => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onLogMindfulMinutes: (minutes: number) => Promise<void>;
  onDismissCompleted: () => void;
}

const SOUND_PRESETS: Array<{
  id: string;
  label: string;
  detail: string;
  levels: SoundLevels;
}> = [
  {
    id: "rain",
    label: "Quiet Rain",
    detail: "Soft rainfall & warm haze",
    levels: { rain: 0.72, ocean: 0.15, alpha: 0.12, chimes: 0.08 },
  },
  {
    id: "ocean",
    label: "Rolling Tide",
    detail: "Slow 9s ocean swell",
    levels: { rain: 0.1, ocean: 0.8, alpha: 0.15, chimes: 0.05 },
  },
  {
    id: "focus",
    label: "Deep Focus",
    detail: "Alpha hum & gentle rain",
    levels: { rain: 0.35, ocean: 0.2, alpha: 0.72, chimes: 0.0 },
  },
  {
    id: "twilight",
    label: "Twilight Chimes",
    detail: "Night chimes & soft surf",
    levels: { rain: 0.2, ocean: 0.4, alpha: 0.3, chimes: 0.65 },
  },
];

const TIMER_PRESETS = [5, 10, 15, 25];

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const AmbientFocusModal: React.FC<AmbientFocusModalProps> = ({
  isOpen,
  onClose,
  timerSecondsLeft,
  timerDurationMin,
  timerRunning,
  timerCompletedMin,
  onSelectDuration,
  onToggleTimer,
  onResetTimer,
  onLogMindfulMinutes,
  onDismissCompleted,
}) => {
  const [audioRunning, setAudioRunning] = useState(soundscapeEngine.isRunning());
  const [masterVol, setMasterVol] = useState(soundscapeEngine.getMasterVolume());
  const [activePreset, setActivePreset] = useState<string>("rain");
  const [loggingMin, setLoggingMin] = useState(false);

  useEffect(() => {
    const sync = () => {
      setAudioRunning(soundscapeEngine.isRunning());
      setMasterVol(soundscapeEngine.getMasterVolume());
    };
    return soundscapeEngine.subscribe(sync);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleAudio = async () => {
    if (soundscapeEngine.isRunning()) {
      soundscapeEngine.stop();
    } else {
      await soundscapeEngine.start();
    }
  };

  const applySoundPreset = async (preset: (typeof SOUND_PRESETS)[number]) => {
    setActivePreset(preset.id);
    soundscapeEngine.applyPreset(preset.levels);
    if (!soundscapeEngine.isRunning()) {
      await soundscapeEngine.start();
    }
  };

  const handleLogMinutes = async () => {
    if (!timerCompletedMin || loggingMin) return;
    setLoggingMin(true);
    try {
      await onLogMindfulMinutes(timerCompletedMin);
      playSoftChime(587.33, 0.7, 0.12);
      onDismissCompleted();
    } finally {
      setLoggingMin(false);
    }
  };

  const progressPct =
    timerDurationMin > 0
      ? Math.max(
          0,
          Math.min(
            100,
            ((timerDurationMin * 60 - timerSecondsLeft) /
              (timerDurationMin * 60)) *
              100
          )
        )
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ambient Audio and Mindful Focus Timer"
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
              Persistent Background Studio
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Ambient Audio &amp; Focus Timer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close studio"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section 1: Persistent Background Soundscape */}
        <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <Headphones className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>Continuous Background Audio</span>
            </div>
            <button
              type="button"
              onClick={() => void toggleAudio()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                audioRunning
                  ? "bg-indigo-600 text-white hover:bg-indigo-700"
                  : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              {audioRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause Audio
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Play Audio
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {SOUND_PRESETS.map((preset) => {
              const selected = activePreset === preset.id && audioRunning;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => void applySoundPreset(preset)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? "border-indigo-500 bg-indigo-600 text-white"
                      : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-600"
                  }`}
                >
                  <p className="text-xs font-semibold">{preset.label}</p>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      selected
                        ? "text-indigo-100"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {preset.detail}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <Volume2 className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={masterVol}
              onChange={(e) =>
                soundscapeEngine.setMasterVolume(parseFloat(e.target.value))
              }
              aria-label="Master ambient volume"
              className="calm-slider flex-1"
            />
            <span className="w-9 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              {Math.round(masterVol * 100)}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Audio stays active as you switch between Journal, Insights, CBT Lab,
            and Daily Check-Ins.
          </p>
        </div>

        {/* Section 2: Mindful Focus / Rest Timer */}
        <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <Timer className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>Mindful Focus Timer</span>
            </div>
            <div className="flex items-center gap-1">
              {TIMER_PRESETS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => onSelectDuration(min)}
                  className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    timerDurationMin === min
                      ? "bg-indigo-600 text-white"
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-700"
                  }`}
                >
                  {min}m
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <span className="font-mono text-3xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">
              {formatClock(timerSecondsLeft)}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onResetTimer}
                aria-label="Reset timer"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleTimer}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer min-h-[40px]"
              >
                {timerRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Start Session
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {timerCompletedMin !== null && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Completed {timerCompletedMin}m mindful session
              </span>
              <button
                type="button"
                disabled={loggingMin}
                onClick={() => void handleLogMinutes()}
                className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {loggingMin ? "Logging..." : `+${timerCompletedMin}m to Today`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
