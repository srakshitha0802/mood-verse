import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  RefreshCw,
  ScanFace,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  GameId,
  ModuleId,
  MoodComparisonSession,
} from "../types";
import {
  computeCalmnessScore,
  computeStressIndex,
  getModuleLabel,
} from "../utils/moodComparisonEngine";

interface MoodComparisonReportProps {
  session: MoodComparisonSession;
  onToggleChecklistItem: (itemId: string) => void;
  onLaunchChecklistItem: (
    itemId: string,
    targetModule: ModuleId,
    targetGameId?: GameId
  ) => void;
  onStartFollowUpScan: () => void;
  onStartNewSession: () => void;
}

export const MoodComparisonReport: React.FC<MoodComparisonReportProps> = ({
  session,
  onToggleChecklistItem,
  onLaunchChecklistItem,
  onStartFollowUpScan,
  onStartNewSession,
}) => {
  const { baselineScan, followUpScan, checklist, delta } = session;
  const completedCount = checklist.filter((i) => i.completed).length;
  const baselineStress = computeStressIndex(baselineScan);
  const baselineCalm = computeCalmnessScore(baselineScan);
  const progressPct =
    checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  const formatDelta = (value: number, suffix = " pts") =>
    `${value > 0 ? "+" : ""}${value}${suffix}`;

  return (
    <section
      aria-label="Mood Clinical Reports and Checklist"
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden"
    >
      {/* Top 2-Step Clinical Progress Strip */}
      <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {followUpScan
                ? "Report 2 · Before vs. After Comparison"
                : "Report 1 · Baseline Mood & Relief Checklist"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {followUpScan
                ? "Comparing your first scan against your post-activity scan"
                : "Complete 1 or more guided steps below, then run Scan 2 to measure relief"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium text-slate-600 dark:text-slate-300">
          <span className="text-emerald-600 dark:text-emerald-400">
            1. Baseline Recorded
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span
            className={
              followUpScan
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-indigo-600 dark:text-indigo-400"
            }
          >
            {followUpScan ? "2. Comparison Ready" : "2. Follow-Up Pending"}
          </span>
        </div>
      </div>

      {/* REPORT 2: BEFORE vs AFTER COMPARISON VIEW */}
      {followUpScan && delta ? (
        <div className="p-5 space-y-5">
          {/* Outcome Verdict Banner */}
          <div
            className={`rounded-xl p-4 border ${
              delta.outcome === "improved"
                ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60"
                : delta.outcome === "elevated_stress"
                ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60"
                : "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700"
            }`}
          >
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-2">
                  {delta.stressReductionPts >= 0 ? (
                    <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  )}
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    {delta.headline}
                  </h4>
                </div>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {delta.clinicalVerdict}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Activities Done
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">
                  {delta.completedCount}/{delta.totalCount}
                </div>
              </div>
            </div>
          </div>

          {/* Side-by-Side Scan 1 vs Scan 2 Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/40">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Scan 1 · Before
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-xl font-bold text-slate-900 dark:text-white">
                  {baselineScan.primaryEmotion}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {new Date(baselineScan.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Stress Index</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {delta.stressBefore}/100
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 rounded-full"
                    style={{ width: `${delta.stressBefore}%` }}
                  />
                </div>
                <div className="flex justify-between pt-1 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  <span>Positivity {baselineScan.affect.valence}%</span>
                  <span>Control {baselineScan.affect.dominance}%</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 p-4 bg-indigo-50/40 dark:bg-indigo-950/20">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Scan 2 · After Activities
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-xl font-bold text-slate-900 dark:text-white">
                  {followUpScan.primaryEmotion}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {new Date(followUpScan.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Stress Index</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {delta.stressAfter}/100
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${delta.stressAfter}%` }}
                  />
                </div>
                <div className="flex justify-between pt-1 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  <span>Positivity {followUpScan.affect.valence}%</span>
                  <span>Control {followUpScan.affect.dominance}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Measurable Shift Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Stress Change
              </div>
              <div
                className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                  delta.stressReductionPts > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : delta.stressReductionPts < 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-800 dark:text-slate-100"
                }`}
              >
                {delta.stressReductionPts > 0
                  ? `-${delta.stressReductionPts} pts`
                  : delta.stressReductionPts < 0
                  ? `+${Math.abs(delta.stressReductionPts)} pts`
                  : "0 pts"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Positivity Shift
              </div>
              <div
                className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                  delta.valenceDelta >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {formatDelta(delta.valenceDelta, "%")}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Calmness Shift
              </div>
              <div
                className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                  delta.calmnessDelta >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {formatDelta(delta.calmnessDelta, " pts")}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Sense of Control
              </div>
              <div
                className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                  delta.dominanceDelta >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {formatDelta(delta.dominanceDelta, "%")}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={onStartFollowUpScan}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ScanFace className="w-3.5 h-3.5" />
              Retake Scan 2
            </button>
            <button
              type="button"
              onClick={onStartNewSession}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Start Fresh 2-Scan Session
            </button>
          </div>
        </div>
      ) : (
        /* REPORT 1: BASELINE SNAPSHOT + INTERACTIVE RELIEF ACTION CHECKLIST */
        <div className="p-5 space-y-5">
          {/* Baseline Summary Bar */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Scan 1 Mood
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                {baselineScan.primaryEmotion}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Stress Index
              </div>
              <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {baselineStress}/100
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Calmness
              </div>
              <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {baselineCalm}/100
              </div>
            </div>
          </div>

          {/* Checklist Header + Progress */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Suggested Relief Checklist
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {completedCount}/{checklist.length} completed ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3">
              <div
                className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
              {checklist.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    item.completed
                      ? "bg-emerald-50/40 dark:bg-emerald-950/15"
                      : "bg-white dark:bg-slate-900"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleChecklistItem(item.id)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0"
                  >
                    {item.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium ${
                          item.completed
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.subtitle} · {item.durationMin} min
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onLaunchChecklistItem(
                        item.id,
                        item.targetModule,
                        item.targetGameId
                      )
                    }
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                  >
                    {getModuleLabel(item.targetModule, item.targetGameId)}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* CTA for Report 2 */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={onStartNewSession}
              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              Reset Baseline
            </button>
            <button
              type="button"
              onClick={onStartFollowUpScan}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
            >
              <ScanFace className="w-4 h-4" />
              Take Follow-Up Scan (Report 2)
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
