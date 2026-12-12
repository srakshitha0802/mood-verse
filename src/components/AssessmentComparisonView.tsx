import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  ScanFace,
  RotateCcw,
  ClipboardCheck,
  Info,
} from "lucide-react";
import type { BeforeAfterComparisonReport } from "../types";

interface AssessmentComparisonViewProps {
  report: BeforeAfterComparisonReport;
  onStartNewAssessment: () => void;
}

export const AssessmentComparisonView: React.FC<AssessmentComparisonViewProps> = ({
  report,
  onStartNewAssessment,
}) => {
  const { selfReportedChange, visualSignalChange, activitySummary, overallInterpretation } =
    report;

  const ratingRows: Array<{
    label: string;
    initial: number;
    final: number;
    delta: number;
  }> = [
    {
      label: "Stress",
      initial: selfReportedChange.initialRatings.stress,
      final: selfReportedChange.finalRatings.stress,
      delta: selfReportedChange.ratingDeltas.stress,
    },
    {
      label: "Calmness",
      initial: selfReportedChange.initialRatings.calmness,
      final: selfReportedChange.finalRatings.calmness,
      delta: selfReportedChange.ratingDeltas.calmness,
    },
    {
      label: "Energy",
      initial: selfReportedChange.initialRatings.energy,
      final: selfReportedChange.finalRatings.energy,
      delta: selfReportedChange.ratingDeltas.energy,
    },
    {
      label: "Overall Mood",
      initial: selfReportedChange.initialRatings.overallMood,
      final: selfReportedChange.finalRatings.overallMood,
      delta: selfReportedChange.ratingDeltas.overallMood,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Before &amp; After Session Comparison
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Self-reported ratings, visual cues, and activity feedback are kept strictly separate.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartNewAssessment}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Start New Assessment
        </button>
      </div>

      {/* A. SELF-REPORTED CHANGE */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/70 p-4 sm:p-5 space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
          A. Self-Reported Change
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/60 p-3 space-y-1">
            <p className="font-semibold text-slate-700 dark:text-slate-200">Initial Emotions</p>
            <p className="text-slate-600 dark:text-slate-300">
              {selfReportedChange.initialEmotions.join(", ")}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/60 p-3 space-y-1">
            <p className="font-semibold text-slate-700 dark:text-slate-200">Final Emotions</p>
            <p className="text-slate-600 dark:text-slate-300">
              {selfReportedChange.finalEmotions.join(", ")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {ratingRows.map((row) => (
            <div
              key={row.label}
              className="rounded-xl border border-slate-200/70 dark:border-slate-800 p-3 space-y-1"
            >
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {row.label}
              </p>
              <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {row.initial}/10 → {row.final}/10
              </p>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {row.delta > 0 ? `+${row.delta}` : row.delta === 0 ? "No change" : `${row.delta}`}
              </p>
            </div>
          ))}
        </div>

        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
          {selfReportedChange.statements.map((stmt, i) => (
            <li key={i}>· {stmt}</li>
          ))}
        </ul>
      </section>

      {/* B. VISUAL SIGNAL CHANGE */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/70 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            B. Visual Signal Change (Full-Face &amp; Eye-Region Separate)
          </h4>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
              visualSignalChange.status === "comparable"
                ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200"
                : "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200"
            }`}
          >
            {visualSignalChange.status === "comparable"
              ? "Comparable Conditions"
              : visualSignalChange.status === "inconclusive"
                ? "Inconclusive"
                : "Not Used"}
          </span>
        </div>

        {visualSignalChange.inconclusiveReasons.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              {visualSignalChange.inconclusiveReasons.map((reason, i) => (
                <p key={i}>{reason}</p>
              ))}
            </div>
          </div>
        )}

        {(visualSignalChange.fullFaceComparison.length > 0 ||
          visualSignalChange.eyeRegionComparison.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <ScanFace className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Full-Face Observations</span>
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {visualSignalChange.fullFaceComparison.map((line, i) => (
                  <li key={i}>· {line}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Eye className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Eye-Region Observations</span>
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {visualSignalChange.eyeRegionComparison.map((line, i) => (
                  <li key={i}>· {line}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* C. ACTIVITY FEEDBACK */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/70 p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-1.5">
          <ClipboardCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            C. Activity Feedback
          </h4>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <span className="text-slate-500 dark:text-slate-400">Completed: </span>
            <strong className="font-mono text-slate-900 dark:text-white">
              {activitySummary.completed.length}
            </strong>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <span className="text-slate-500 dark:text-slate-400">Skipped: </span>
            <strong className="font-mono text-slate-900 dark:text-white">
              {activitySummary.skipped.length}
            </strong>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <span className="text-slate-500 dark:text-slate-400">Replaced: </span>
            <strong className="font-mono text-slate-900 dark:text-white">
              {activitySummary.replaced.length}
            </strong>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <span className="text-slate-500 dark:text-slate-400">Incomplete: </span>
            <strong className="font-mono text-slate-900 dark:text-white">
              {activitySummary.incomplete.length}
            </strong>
          </div>
        </div>

        {activitySummary.completed.length > 0 && (
          <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
            {activitySummary.completed.map((act) => (
              <li key={act.id} className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>
                  {act.title}
                  {act.helpfulness
                    ? ` — Helped: ${
                        act.helpfulness === "yes"
                          ? "Yes"
                          : act.helpfulness === "a_little"
                            ? "A little"
                            : "No"
                      }`
                    : " — No helpfulness rating recorded"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* D. OVERALL INTERPRETATION */}
      <section className="rounded-2xl border border-indigo-200/70 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/25 p-4 sm:p-5 space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-200">
          D. Overall Interpretation
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">What Changed</p>
            {overallInterpretation.changed.length > 0 ? (
              <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                {overallInterpretation.changed.map((item, i) => (
                  <li key={i}>· {item}</li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 dark:text-slate-400">
                No notable self-reported rating changes were recorded.
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">What Stayed Similar</p>
            {overallInterpretation.unchanged.length > 0 ? (
              <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                {overallInterpretation.unchanged.map((item, i) => (
                  <li key={i}>· {item}</li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 dark:text-slate-400">
                All four self-reported ratings shifted by at least 1 point.
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">What Remains Uncertain</p>
            <ul className="space-y-1 text-slate-700 dark:text-slate-300">
              {overallInterpretation.uncertain.map((item, i) => (
                <li key={i}>· {item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 p-3 text-[11px] text-slate-600 dark:text-slate-300">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
          <p>{overallInterpretation.nonCausalNotice}</p>
        </div>
      </section>
    </div>
  );
};
