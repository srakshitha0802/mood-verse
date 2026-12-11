import React, { useEffect, useState } from "react";
import {
  Sparkles,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  Circle,
  AlertCircle,
} from "lucide-react";
import { EmotionLabel, GameId, ModuleId } from "../types";
import { authorizedFetch } from "../utils/authFetch";

interface ResetStep {
  title: string;
  durationMin: number;
  reason: string;
  targetModule: ModuleId;
  recommendedGameId?: GameId;
}

interface ResetPlan {
  headline: string;
  focusAffirmation: string;
  steps: ResetStep[];
}

interface AiResetPlanCardProps {
  userId?: string;
  dateKey: string;
  mood: EmotionLabel;
  sleepHours: number;
  energyLevel: number;
  habitsCount: number;
  wellnessGoal: string;
  recentDistortion?: string;
  onNavigate: (module: ModuleId) => void;
  onLaunchGame: (gameId: GameId) => void;
}

const VALID_MODULES = new Set<ModuleId>([
  "breathing",
  "voice",
  "aura",
  "psychology",
  "vr",
  "games",
  "soundscapes",
  "care",
]);

const VALID_GAMES = new Set<GameId>([
  "meadow",
  "kintsugi",
  "origami",
  "turbo",
  "mochi",
  "lumina",
  "strawberry",
  "bubbles",
  "starlight",
]);

function getTimeOfDay(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  if (hour < 21) return "evening";
  return "late night";
}

export const AiResetPlanCard: React.FC<AiResetPlanCardProps> = ({
  userId = "guest",
  dateKey,
  mood,
  sleepHours,
  energyLevel,
  habitsCount,
  wellnessGoal,
  recentDistortion,
  onNavigate,
  onLaunchGame,
}) => {
  const cacheKey = `mv_ai_plan_${userId}_${dateKey}_${mood}`;
  const [plan, setPlan] = useState<ResetPlan | null>(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) return JSON.parse(raw) as ResetPlan;
    } catch {
      // ignore
    }
    return null;
  });
  const [completedIdx, setCompletedIdx] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        setPlan(JSON.parse(raw) as ResetPlan);
        setCompletedIdx([]);
      } else {
        setPlan(null);
      }
    } catch {
      setPlan(null);
    }
  }, [cacheKey]);

  const generatePlan = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await authorizedFetch("/api/aura/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mood,
          sleepHours,
          energyLevel,
          habitsCount,
          wellnessGoal,
          recentDistortion,
          timeOfDay: getTimeOfDay(),
        }),
      });
      const rawBody = await res.text();
      let data: Partial<ResetPlan> & { error?: string } = {};
      try {
        data = rawBody ? (JSON.parse(rawBody) as typeof data) : {};
      } catch {
        // Non-JSON response
      }
      if (!res.ok || !data.headline || !Array.isArray(data.steps)) {
        throw new Error(
          data.error || "Unable to craft your personal reset plan right now."
        );
      }

      const normalized: ResetPlan = {
        headline: String(data.headline),
        focusAffirmation: String(data.focusAffirmation || ""),
        steps: data.steps.slice(0, 3).map((s) => {
          const mod = VALID_MODULES.has(s.targetModule)
            ? s.targetModule
            : "breathing";
          const gameId =
            s.recommendedGameId && VALID_GAMES.has(s.recommendedGameId)
              ? s.recommendedGameId
              : undefined;
          return {
            title: String(s.title),
            durationMin: Math.max(1, Math.min(20, Number(s.durationMin) || 5)),
            reason: String(s.reason),
            targetModule: mod,
            recommendedGameId: gameId,
          };
        }),
      };

      setPlan(normalized);
      setCompletedIdx([]);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(normalized));
      } catch {
        // ignore storage quota errors
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not craft your reset plan right now."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleDone = (idx: number) => {
    setCompletedIdx((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const launchStep = (step: ResetStep) => {
    if (step.targetModule === "games" && step.recommendedGameId) {
      onLaunchGame(step.recommendedGameId);
      return;
    }
    onNavigate(step.targetModule);
  };

  return (
    <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              Adaptive Daily Protocol · Tailored to {mood} &amp; {sleepHours}h
              Sleep
            </span>
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {plan ? plan.headline : "Personalized 3-Step Reset Plan"}
          </h2>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void generatePlan()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading
            ? "Crafting Plan..."
            : plan
              ? "Refresh Plan"
              : "Generate My Plan"}
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!plan ? (
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Generate a tailored 3-step micro-plan based on today&apos;s mood (
          {mood}), sleep ({sleepHours}h), energy ({energyLevel}/5), and personal
          goal—with 1-tap launches into breathing, CBT, voice therapy, or a
          matched relief game.
        </p>
      ) : (
        <div className="space-y-3.5">
          {plan.focusAffirmation && (
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
              {plan.focusAffirmation}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {plan.steps.map((step, idx) => {
              const done = completedIdx.includes(idx);
              return (
                <div
                  key={`${step.title}-${idx}`}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                    done
                      ? "border-emerald-300/80 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30"
                      : "border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/70"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleDone(idx)}
                        className="inline-flex items-center gap-1.5 text-left text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Circle className="h-4 w-4 text-slate-300 dark:text-slate-600 shrink-0" />
                        )}
                        <span className={done ? "line-through opacity-75" : ""}>
                          {step.title}
                        </span>
                      </button>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {step.durationMin}m
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {step.reason}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => launchStep(step)}
                    className="inline-flex items-center justify-between gap-2 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/70 px-3 py-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-200 transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/80 cursor-pointer"
                  >
                    <span>Open Step</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
