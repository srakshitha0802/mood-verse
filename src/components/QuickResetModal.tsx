import React, { useEffect, useState } from "react";
import { Wind, X, Volume2, VolumeX, RotateCcw } from "lucide-react";
import { playSoftChime } from "../utils/soundEngine";

interface QuickResetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TOTAL_SEC = 60;
const PHASES = [
  { label: "Inhale gently", seconds: 4, scale: 1.18, tone: 440 },
  { label: "Hold softly", seconds: 4, scale: 1.18, tone: 523.25 },
  { label: "Exhale slowly", seconds: 6, scale: 0.84, tone: 392 },
];

export const QuickResetModal: React.FC<QuickResetModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [remaining, setRemaining] = useState(TOTAL_SEC);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [phaseTick, setPhaseTick] = useState(0);
  const [chimeOn, setChimeOn] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    setRemaining(TOTAL_SEC);
    setPhaseIdx(0);
    setPhaseTick(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || remaining <= 0) return;
    const id = window.setInterval(() => {
      setRemaining((r) => Math.max(0, r - 1));
      setPhaseTick((t) => {
        const currentPhase = PHASES[phaseIdx];
        if (t + 1 >= currentPhase.seconds) {
          const nextIdx = (phaseIdx + 1) % PHASES.length;
          setPhaseIdx(nextIdx);
          if (chimeOn) {
            playSoftChime(PHASES[nextIdx].tone, 0.75, 0.09);
          }
          return 0;
        }
        return t + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, remaining, phaseIdx, chimeOn]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const phase = PHASES[phaseIdx];
  const done = remaining === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="60-Second Calm Reset"
    >
      <div
        className="w-full max-w-md rounded-3xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 shadow-2xl text-center space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <Wind className="h-4 w-4" />
            <span>60-Second Nervous System Reset</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setChimeOn((c) => !c)}
              aria-label={chimeOn ? "Mute breath chimes" : "Enable breath chimes"}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              {chimeOn ? (
                <Volume2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick reset"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Animated Breathing Orb */}
        <div className="relative flex h-52 items-center justify-center">
          <div
            className="flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500/25 via-violet-500/20 to-sky-400/25 border border-indigo-400/40 dark:border-indigo-400/30 transition-transform duration-[1800ms] ease-in-out"
            style={{
              transform: `scale(${done ? 1 : phase.scale})`,
            }}
          >
            <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
              <span className="font-mono text-2xl font-bold tabular-nums">
                {done ? "Done" : `${remaining}s`}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {done ? "Your breath is steadier now." : phase.label}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {done
              ? "Return right where you left off, or repeat another calm minute."
              : `4s inhale · 4s hold · 6s exhale (${phase.seconds - phaseTick}s left in phase)`}
          </p>
        </div>

        <div className="flex items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setRemaining(TOTAL_SEC);
              setPhaseIdx(0);
              setPhaseTick(0);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restart
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            Back to App
          </button>
        </div>
      </div>
    </div>
  );
};
