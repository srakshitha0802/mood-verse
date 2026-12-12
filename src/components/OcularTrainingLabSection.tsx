import React, { useMemo } from "react";
import {
  AlertTriangle,
  Database,
  Eye,
  FlaskConical,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { OcularTrainingConfig, OcularTrainingReport } from "../types";
import { MOOD_CLASSES } from "../utils/moodModelEngine";
import { SYNTHETIC_OCULAR_PROFILE_CATALOG } from "../utils/ocularDataset";
import { DEFAULT_OCULAR_TRAINING_CONFIG } from "../utils/ocularNeuralEngine";

interface OcularTrainingLabSectionProps {
  report: OcularTrainingReport;
  config: OcularTrainingConfig;
  customCount: number;
  isTraining: boolean;
  onChangeConfig: React.Dispatch<React.SetStateAction<OcularTrainingConfig>>;
  onRetrain: (nextConfig?: OcularTrainingConfig) => void;
  onClearCalibration: () => void;
}

export const OcularTrainingLabSection: React.FC<OcularTrainingLabSectionProps> = ({
  report,
  config,
  customCount,
  isTraining,
  onChangeConfig,
  onRetrain,
  onClearCalibration,
}) => {
  const isSynthetic = report.experimentType === "synthetic_benchmark";
  const validationLabel =
    report.validationStatus === "validated_real_world"
      ? "Validated (Real-World Independent Test)"
      : report.validationStatus === "unvalidated_real"
        ? "Unvalidated (Real Data — No Independent Test)"
        : "Unvalidated (Synthetic Feature Benchmark)";

  const curve = useMemo(() => {
    const hist = report.lossHistory;
    if (hist.length === 0) return { lossPts: "", accPts: "" };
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

    return { lossPts, accPts };
  }, [report.lossHistory]);

  return (
    <section aria-labelledby="ocular-mlp-lab-heading" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <Eye className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
          <h2
            id="ocular-mlp-lab-heading"
            className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white"
          >
            {isSynthetic
              ? "Synthetic Ocular Feature Benchmark (Development Experiment)"
              : "Ocular Model Training & Evaluation Report"}
          </h2>
        </div>
        <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {report.modelVersion} · {report.architecture}
        </p>
      </div>

      {/* Prominent Scientific Honesty & Validation Status Banner */}
      <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/35 p-4 space-y-2">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-amber-950 dark:text-amber-100">
              {report.syntheticMetricsDisclaimer || validationLabel}
            </p>
            <p className="text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
              {report.realWorldEvaluationNotice} The metrics below are computed on{" "}
              <strong className="font-semibold">{report.datasetProvenance.datasetName}</strong>{" "}
              (type: <code className="font-mono">{report.datasetProvenance.datasetType}</code>)
              for controlled pipeline testing and algorithm development — not as a validated
              production emotion classifier.
            </p>
          </div>
        </div>
      </div>

      {/* Structured Provenance, Split Strategy & Independent Evaluation Card */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Training Report Provenance &amp; Validation Metadata
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Evaluated: {new Date(report.evaluationDate).toLocaleString()}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 p-3 space-y-0.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Experiment Type</p>
            <p className="font-semibold text-slate-900 dark:text-white">
              {isSynthetic ? "Synthetic Benchmark" : "Real-Data Training"}
            </p>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Model: {report.modelVersion}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 p-3 space-y-0.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Validation Status</p>
            <p className="font-semibold text-amber-800 dark:text-amber-300">
              {validationLabel}
            </p>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Real Human Images:{" "}
              {report.datasetProvenance.isRealHumanImageDataset ? "Yes" : "No"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 p-3 space-y-0.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Split Strategy</p>
            <p className="font-semibold text-slate-900 dark:text-white">
              Participant-Level: {report.participantLevelSplit ? "Yes" : "No"}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {report.splitStrategy}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 p-3 space-y-0.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Independent Test Results
            </p>
            {report.independentTestResults ? (
              <>
                <p className="font-semibold font-mono text-emerald-700 dark:text-emerald-300">
                  {report.independentTestResults.accuracy}% Acc ·{" "}
                  {report.independentTestResults.macroF1}% F1
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {report.independentTestResults.sampleCount} samples · Disjoint:{" "}
                  {report.independentTestResults.participantDisjoint ? "Yes" : "No"}
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  Not Yet Evaluated
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  No independent real-world test set has been run.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs border-t border-slate-200/70 dark:border-slate-800 pt-3">
          <div className="space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              Dataset Provenance &amp; Generation Method
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {report.datasetProvenance.generationMethod}
            </p>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Seed: {report.datasetProvenance.generationSeed ?? "N/A"} · Samples:{" "}
              {report.datasetProvenance.sampleCount.toLocaleString()} · Classes:{" "}
              {report.datasetProvenance.classCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              Labeling: {report.datasetProvenance.labelGenerationMethod}
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Known Limitations
            </p>
            <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              {report.limitations.map((lim, i) => (
                <li key={i}>· {lim}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Top Ocular Benchmark KPI Strip (Clearly Labeled Synthetic When Synthetic) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          {
            label: isSynthetic ? "Synthetic Val Fit" : "Held-Out Val Accuracy",
            value: `${report.valAccuracy}%`,
            sub: `Train ${report.trainAccuracy}% (${isSynthetic ? "synthetic" : "split"})`,
          },
          {
            label: isSynthetic ? "Synthetic 5-Fold CV" : "5-Fold CV Accuracy",
            value: `${report.cv5Accuracy}%`,
            sub: isSynthetic ? "Programmatic clusters" : "Stratified out-of-fold",
          },
          {
            label: isSynthetic ? "Synthetic Macro-F1" : "Macro F1-Score",
            value: `${report.macroF1}%`,
            sub: "6-class matrix average",
          },
          {
            label: isSynthetic ? "Synthetic Records" : "Labeled Records",
            value: report.totalSamples.toLocaleString(),
            sub: `${report.ragCorpusSize} reference vectors`,
          },
          {
            label: "Model Parameters",
            value: report.parameterCount.toLocaleString(),
            sub: `Ran in ${report.trainingMs}ms`,
          },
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

      {/* Multi-Algorithm Breakdown */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isSynthetic
              ? `Synthetic Validation Breakdown (${report.valCount} Disjoint Synthetic Records)`
              : `Held-Out Validation Breakdown (${report.valCount} Disjoint Samples)`}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Fusion weights: 55% ResMLP · 25% Mahalanobis RBF · 20% Cosine Vector RAG
          </p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              name: "Deep Residual MLP (2× SiLU)",
              acc: report.algorithmBreakdown.resMlpAcc,
              detail: "Skip-connected AdamW ensemble",
            },
            {
              name: "Mahalanobis Gaussian RBF",
              acc: report.algorithmBreakdown.rbfPrototypeAcc,
              detail: "K-means sub-cluster prototypes",
            },
            {
              name: "Cosine Vector RAG",
              acc: report.algorithmBreakdown.vectorRagAcc,
              detail: `Cosine k-NN over ${report.ragCorpusSize} vectors`,
            },
            {
              name: "Stacked Hybrid Fusion",
              acc: report.algorithmBreakdown.stackedFusionAcc,
              detail: "Relative model-score fusion (synthetic)",
              highlight: true,
            },
          ].map((alg) => (
            <div
              key={alg.name}
              className={`rounded-xl border px-3.5 py-3 space-y-1 ${
                alg.highlight
                  ? "border-cyan-500/40 bg-cyan-50/70 dark:bg-cyan-950/35"
                  : "border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50"
              }`}
            >
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {alg.name}
              </p>
              <p
                className={`font-mono text-lg font-bold tabular-nums ${
                  alg.highlight
                    ? "text-cyan-700 dark:text-cyan-300"
                    : "text-slate-900 dark:text-white"
                }`}
              >
                {alg.acc}%
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{alg.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Hyperparameters + Convergence Curve */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Synthetic Benchmark Experiment Controls
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Runs a deterministic offline experiment over{" "}
              {report.totalSamples.toLocaleString()} programmatically generated synthetic feature
              vectors (seed{" "}
              <code className="font-mono">
                {report.datasetProvenance.generationSeed ?? "N/A"}
              </code>
              ) with strict train-only Z-score normalization. Personal calibration records are kept
              strictly separate and are never mixed into benchmark training.
            </p>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Residual MLP Hidden Widths (H1 → H2)
                  </span>
                  <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
                    {config.hiddenLayer1} → {config.hiddenLayer2}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { h1: 32, h2: 16 },
                    { h1: 36, h2: 18 },
                    { h1: 48, h2: 24 },
                  ].map((pair) => (
                    <button
                      key={`${pair.h1}-${pair.h2}`}
                      type="button"
                      onClick={() =>
                        onChangeConfig((c) => ({
                          ...c,
                          hiddenLayer1: pair.h1,
                          hiddenLayer2: pair.h2,
                        }))
                      }
                      className={`rounded-lg py-2 text-xs font-mono font-semibold cursor-pointer min-h-[40px] ${
                        config.hiddenLayer1 === pair.h1
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {pair.h1}→{pair.h2}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Training Epochs (AdamW + Cosine Annealing)
                  </span>
                  <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
                    {config.epochs} ep
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[14, 18, 28].map((ep) => (
                    <button
                      key={ep}
                      type="button"
                      onClick={() => onChangeConfig((c) => ({ ...c, epochs: ep }))}
                      className={`rounded-lg py-2 text-xs font-mono font-semibold cursor-pointer min-h-[40px] ${
                        config.epochs === ep
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {ep} ep
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 flex items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <p className="font-medium text-slate-700 dark:text-slate-200">
                    Personal Calibration Store: {customCount} record
                    {customCount === 1 ? "" : "s"}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Stored locally with explicit consent; isolated from global/synthetic training.
                  </p>
                </div>
                {customCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearCalibration}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear All
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
            <button
              type="button"
              disabled={isTraining}
              onClick={() => onRetrain()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isTraining ? "animate-spin" : ""}`} />
              {isTraining
                ? "Running Synthetic Experiment..."
                : "Re-Run Synthetic Benchmark Experiment"}
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeConfig(DEFAULT_OCULAR_TRAINING_CONFIG);
                onRetrain(DEFAULT_OCULAR_TRAINING_CONFIG);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[44px]"
            >
              Defaults
            </button>
          </div>
        </div>

        {/* Epoch Convergence Curve + Per-Class Precision/Recall/F1 */}
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isSynthetic
                  ? "Synthetic Benchmark Convergence Curve"
                  : "Validation Convergence Curve"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {report.trainCount} train / {report.valCount} held-out validation · 5-Fold CV{" "}
                {report.cv5Accuracy}% ({isSynthetic ? "synthetic benchmark only" : "split"})
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="font-medium text-cyan-600 dark:text-cyan-400">
                — Val Fit (%)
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
              aria-label="Training loss and synthetic validation convergence curve"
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
              {curve.accPts && (
                <path
                  d={curve.accPts}
                  fill="none"
                  stroke="#0891b2"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {curve.lossPts && (
                <path
                  d={curve.lossPts}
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

          <div className="overflow-x-auto border-t border-slate-200/70 dark:border-slate-700/70 pt-3">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200/60 dark:border-slate-800">
                  <th className="py-1.5 font-semibold">Class</th>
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
                    <td className="py-1.5 text-right font-mono tabular-nums font-semibold text-cyan-700 dark:text-cyan-300">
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

      {/* 6x6 Ocular Confusion Matrix + Biomarker Feature Importance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isSynthetic
                ? "Synthetic Held-Out Confusion Matrix"
                : "Held-Out Confusion Matrix"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rows = Assigned {isSynthetic ? "synthetic profile" : "labeled"} class · Columns =
              Highest relative-score class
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
                  <tr
                    key={rowLabel}
                    className="border-t border-slate-100 dark:border-slate-800"
                  >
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
                                ? "bg-cyan-600 text-white font-bold"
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

        {/* Learned Ocular Biomarker Sensitivity */}
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Layer-1 Feature Weight Magnitude
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Relative input weight sensitivity across the 14 periocular features in the current
              {isSynthetic ? " synthetic benchmark" : ""} run
            </p>
          </div>
          <div className="space-y-2 pt-1">
            {report.featureImportance.slice(0, 8).map((feat) => (
              <div key={feat.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-700 dark:text-slate-200 truncate">
                    <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                      {feat.auCode}
                    </span>{" "}
                    · {feat.label}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {feat.importance}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-cyan-600"
                    style={{ width: `${Math.max(10, feat.importance)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Synthetic Profile Families Catalog (Honest Documentation — Zero Fake External Corpora) */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Synthetic Ocular Feature Benchmark Profiles (6 Synthetic Families · 6,000 Generated
              Vectors)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
            Programmatically generated · Not real human datasets
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {SYNTHETIC_OCULAR_PROFILE_CATALOG.map((ds) => (
            <div
              key={ds.id}
              className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 p-3.5 space-y-1"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  {ds.name}
                </p>
                <span className="font-mono text-[11px] tabular-nums text-cyan-700 dark:text-cyan-300">
                  ~{ds.samples} vectors
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {ds.profileFamily} · {ds.markers}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {ds.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
