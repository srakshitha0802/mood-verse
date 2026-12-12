import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  SkipForward,
  Sparkles,
  Clock,
} from "lucide-react";
import type {
  ActivityHelpfulness,
  GameId,
  ModuleId,
  RecommendedActivityItem,
} from "../types";

interface WellnessSessionPlanProps {
  activities: RecommendedActivityItem[];
  onLaunchActivity: (moduleId: ModuleId, gameId?: GameId) => void;
  onMarkCompleted: (activityId: string) => void;
  onSkipActivity: (activityId: string) => void;
  onReplaceActivity: (activityId: string) => void;
  onRecordHelpfulness: (activityId: string, helpfulness: ActivityHelpfulness) => void;
  onProceedToFinalAssessment: () => void;
}

const HELPFULNESS_OPTIONS: Array<{ value: ActivityHelpfulness; label: string }> = [
  { value: "yes", label: "Yes" },
  { value: "a_little", label: "A little" },
  { value: "no", label: "No" },
];

export const WellnessSessionPlan: React.FC<WellnessSessionPlanProps> = ({
  activities,
  onLaunchActivity,
  onMarkCompleted,
  onSkipActivity,
  onReplaceActivity,
  onRecordHelpfulness,
  onProceedToFinalAssessment,
}) => {
  const activeItems = activities.filter((a) => a.status !== "replaced");
  const replacedItems = activities.filter((a) => a.status === "replaced");
  const completedCount = activeItems.filter((a) => a.status === "completed").length;
  const skippedCount = activeItems.filter((a) => a.status === "skipped").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Your Personalized Wellness Plan
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
            Do these in any order, replace anything that does not fit right now, or skip freely.
            You can take your final check-in whenever you are ready.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
          <span>{completedCount} done</span>
          <span>·</span>
          <span>{skippedCount} skipped</span>
          {replacedItems.length > 0 && (
            <>
              <span>·</span>
              <span>{replacedItems.length} replaced</span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {activeItems.map((item) => {
          const isCompleted = item.status === "completed";
          const isSkipped = item.status === "skipped";

          return (
            <div
              key={item.id}
              className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                isCompleted
                  ? "border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20"
                  : isSkipped
                    ? "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-80"
                    : "border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/70"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h4>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      <Clock className="h-3 w-3" />
                      {item.durationMin} min
                    </span>
                    {isCompleted && (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Completed
                      </span>
                    )}
                    {isSkipped && (
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Skipped
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLaunchActivity(item.targetModule, item.targetGameId)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    Open
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => onMarkCompleted(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Done
                    </button>
                  )}
                  {!isCompleted && !isSkipped && (
                    <>
                      <button
                        type="button"
                        onClick={() => onReplaceActivity(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => onSkipActivity(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        Skip
                      </button>
                    </>
                  )}
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Why: </span>
                {item.reason}
              </p>

              {/* Lightweight post-activity helpfulness question */}
              {isCompleted && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 dark:border-emerald-800/50 pt-2.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Did this activity help?
                  </span>
                  <div className="flex items-center gap-1.5">
                    {HELPFULNESS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={item.helpfulness === opt.value}
                        onClick={() => onRecordHelpfulness(item.id, opt.value)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          item.helpfulness === opt.value
                            ? "border-indigo-500 bg-indigo-600 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-4">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-slate-900 dark:text-white">
            Ready for your Final Check-In?
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            You can take your final assessment anytime—even if some activities are skipped or
            incomplete. Completing an activity does not guarantee an emotional shift.
          </p>
        </div>
        <button
          type="button"
          onClick={onProceedToFinalAssessment}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
        >
          Take Final Assessment
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
