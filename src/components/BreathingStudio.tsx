import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Volume2, VolumeX, CheckCircle2 } from "lucide-react";
import { playSoftChime } from "../utils/soundEngine";
import { loadNumber, saveNumber } from "../utils/storage";

type PatternId = "478" | "box" | "calm55";

interface BreathPhase {
  label: "Inhale" | "Hold" | "Exhale";
  seconds: number;
  scale: number;
  hint: string;
}

interface BreathPattern {
  id: PatternId;
  name: string;
  cadence: string;
  description: string;
  phases: BreathPhase[];
}

const PATTERNS: BreathPattern[] = [
  {
    id: "478",
    name: "4-7-8 Relaxing Breath",
    cadence: "4s in · 7s hold · 8s out",
    description:
      "Slows a racing heart and eases anxiety or pre-sleep restlessness with an extended exhale.",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.32, hint: "Breathe in quietly through your nose" },
      { label: "Hold", seconds: 7, scale: 1.32, hint: "Rest softly with full lungs" },
      { label: "Exhale", seconds: 8, scale: 0.78, hint: "Release slowly through gently parted lips" },
    ],
  },
  {
    id: "box",
    name: "Box Breathing",
    cadence: "4s in · 4s hold · 4s out · 4s hold",
    description:
      "Restores steady focus and composure during work deadlines, exams, or high pressure.",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.3, hint: "Draw a smooth, steady breath in" },
      { label: "Hold", seconds: 4, scale: 1.3, hint: "Pause gently at the top" },
      { label: "Exhale", seconds: 4, scale: 0.78, hint: "Empty your lungs evenly" },
      { label: "Hold", seconds: 4, scale: 0.78, hint: "Rest in stillness before the next breath" },
    ],
  },
  {
    id: "calm55",
    name: "Deep Calm Coherence",
    cadence: "5s in · 5s out",
    description:
      "Gentle, rhythmic breathing suitable for all ages—ideal for seniors, breaks, and daily grounding.",
    phases: [
      { label: "Inhale", seconds: 5, scale: 1.3, hint: "Expand your belly and ribs comfortably" },
      { label: "Exhale", seconds: 5, scale: 0.8, hint: "Let shoulders drop as you exhale" },
    ],
  },
];

const DURATION_OPTIONS = [60, 180, 300, 600];

export const BreathingStudio: React.FC = () => {
  const [patternId, setPatternId] = useState<PatternId>("478");
  const [sessionLength, setSessionLength] = useState<number>(180);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [phaseElapsed, setPhaseElapsed] = useState(0);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [completedCount, setCompletedCount] = useState(() =>
    loadNumber("BREATH_SESSIONS", 0)
  );
  const [sessionFinished, setSessionFinished] = useState(false);

  const pattern = useMemo(
    () => PATTERNS.find((p) => p.id === patternId) ?? PATTERNS[0],
    [patternId]
  );

  const chimeEnabledRef = useRef(chimeEnabled);
  useEffect(() => {
    chimeEnabledRef.current = chimeEnabled;
  }, [chimeEnabled]);

  const phaseRef = useRef({ idx: 0, phaseSec: 0, totalSec: 0 });

  const resetSession = (newPattern?: PatternId, newDuration?: number) => {
    setIsRunning(false);
    setElapsedSec(0);
    setPhaseIdx(0);
    setPhaseElapsed(0);
    setSessionFinished(false);
    phaseRef.current = { idx: 0, phaseSec: 0, totalSec: 0 };
    if (newPattern) setPatternId(newPattern);
    if (newDuration) setSessionLength(newDuration);
  };

  useEffect(() => {
    if (!isRunning) return;

    const timer = window.setInterval(() => {
      const currentPhase = pattern.phases[phaseRef.current.idx];
      phaseRef.current.totalSec += 1;
      phaseRef.current.phaseSec += 1;

      if (phaseRef.current.totalSec >= sessionLength) {
        setElapsedSec(sessionLength);
        setIsRunning(false);
        setSessionFinished(true);
        if (chimeEnabledRef.current) {
          playSoftChime(523.25, 1.4, 0.16);
        }
        setCompletedCount((prev) => {
          const next = prev + 1;
          saveNumber("BREATH_SESSIONS", next);
          return next;
        });
        return;
      }

      if (phaseRef.current.phaseSec >= currentPhase.seconds) {
        const nextIdx = (phaseRef.current.idx + 1) % pattern.phases.length;
        phaseRef.current.idx = nextIdx;
        phaseRef.current.phaseSec = 0;
        setPhaseIdx(nextIdx);
        setPhaseElapsed(0);
        if (chimeEnabledRef.current) {
          const nextLabel = pattern.phases[nextIdx].label;
          const freq =
            nextLabel === "Inhale" ? 440 : nextLabel === "Hold" ? 523.25 : 349.23;
          playSoftChime(freq, 0.75, 0.09);
        }
      } else {
        setPhaseElapsed(phaseRef.current.phaseSec);
      }

      setElapsedSec(phaseRef.current.totalSec);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning, pattern, sessionLength]);

  const activePhase = pattern.phases[phaseIdx] ?? pattern.phases[0];
  const secondsLeftInPhase = Math.max(1, activePhase.seconds - phaseElapsed);
  const remainingTotal = Math.max(0, sessionLength - elapsedSec);

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const circleScale = isRunning ? activePhase.scale : 0.92;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Guided Breathing &amp; Meditation Timer · {completedCount} Completed Sessions
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Breathing Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Follow the expanding rhythm to slow your heart rate and anchor your attention.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setChimeEnabled((c) => !c)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          {chimeEnabled ? (
            <>
              <Volume2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Soft Phase Chimes On
            </>
          ) : (
            <>
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
              Chimes Muted
            </>
          )}
        </button>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Breathing Orb Stage */}
        <div className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-7 flex flex-col items-center justify-between gap-6">
          <div className="flex w-full items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {pattern.name} · {pattern.cadence}
            </span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
              {formatClock(remainingTotal)} remaining
            </span>
          </div>

          {/* Animated Expanding / Contracting Circle */}
          <div className="relative flex h-72 w-72 items-center justify-center my-2">
            {/* Outer ambient halo */}
            <div
              className="absolute h-56 w-56 rounded-full bg-gradient-to-tr from-indigo-300/40 via-blue-200/35 to-violet-300/40 dark:from-indigo-500/30 dark:via-blue-500/20 dark:to-violet-500/30 blur-md"
              style={{
                transform: `scale(${circleScale * 1.08})`,
                transition: `transform ${activePhase.seconds}s cubic-bezier(0.4, 0, 0.2, 1)`,
              }}
            />
            {/* Mid translucent ring */}
            <div
              className="absolute h-48 w-48 rounded-full border border-indigo-300/60 dark:border-indigo-400/35 bg-indigo-100/45 dark:bg-indigo-500/15"
              style={{
                transform: `scale(${circleScale})`,
                transition: `transform ${activePhase.seconds}s cubic-bezier(0.4, 0, 0.2, 1)`,
              }}
            />
            {/* Core breathing circle */}
            <div
              className="relative flex h-40 w-40 flex-col items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 text-white shadow-lg"
              style={{
                transform: `scale(${circleScale * 0.92})`,
                transition: `transform ${activePhase.seconds}s cubic-bezier(0.4, 0, 0.2, 1)`,
              }}
            >
              <span className="text-xl font-bold tracking-tight">
                {sessionFinished
                  ? "Complete"
                  : isRunning
                    ? activePhase.label
                    : "Ready"}
              </span>
              <span className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {sessionFinished ? "0:00" : isRunning ? `${secondsLeftInPhase}s` : `${activePhase.seconds}s`}
              </span>
            </div>
          </div>

          <div className="text-center space-y-1">
            {sessionFinished ? (
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Session complete. Take a quiet moment before returning to your day.
              </p>
            ) : (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {isRunning ? activePhase.hint : "Press Start when you are comfortably seated."}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (sessionFinished) {
                  resetSession();
                  setIsRunning(true);
                  return;
                }
                if (!isRunning && chimeEnabled) {
                  playSoftChime(440, 0.7, 0.09);
                }
                setIsRunning((r) => !r);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Pause className="h-4 w-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  {elapsedSec > 0 && !sessionFinished ? "Resume" : "Start Breathing"}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => resetSession()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>

          {/* Session Progress Bar */}
          <div className="w-full space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-700"
                style={{
                  width: `${Math.min(100, (elapsedSec / sessionLength) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Right: Technique Picker & Session Duration */}
        <div className="glass-panel rounded-2xl p-6 lg:col-span-5 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Choose Breathing Pattern
            </h2>
            <div className="space-y-3">
              {PATTERNS.map((item) => {
                const active = item.id === patternId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => resetSession(item.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-all cursor-pointer ${
                      active
                        ? "border-indigo-500 bg-indigo-50/85 dark:bg-indigo-500/20"
                        : "border-slate-200/80 dark:border-slate-700/80 bg-white/65 dark:bg-slate-800/60 hover:border-indigo-200 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          active
                            ? "text-indigo-900 dark:text-indigo-200"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {item.name}
                      </span>
                      <span className="font-mono text-xs text-indigo-700 dark:text-indigo-300 whitespace-nowrap shrink-0">
                        {item.cadence.split("·")[0].trim()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      {item.cadence}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200/70 dark:border-slate-700/70 pt-5 space-y-3">
            <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
              Meditation Session Length
            </span>
            <div className="grid grid-cols-4 gap-2">
              {DURATION_OPTIONS.map((sec) => {
                const active = sessionLength === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => resetSession(undefined, sec)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/75 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                    }`}
                  >
                    {sec / 60} min
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
