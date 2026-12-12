import React, { useState } from "react";
import { Check, AlertCircle } from "lucide-react";
import type {
  SelfReportEmotion,
  SelfReportRatings,
  UserSelfReport,
} from "../types";
import {
  DEFAULT_SELF_REPORT_RATINGS,
  SELF_REPORT_EMOTIONS,
  validateSelfReport,
} from "../utils/wellnessAssessmentEngine";

interface SelfReportFormProps {
  title?: string;
  subtitle?: string;
  initialEmotions?: SelfReportEmotion[];
  initialRatings?: SelfReportRatings;
  initialNote?: string;
  submitLabel: string;
  onSubmit: (selfReport: UserSelfReport) => void;
}

const RATING_FIELDS: Array<{
  key: keyof SelfReportRatings;
  label: string;
  lowLabel: string;
  highLabel: string;
}> = [
  { key: "stress", label: "Stress", lowLabel: "1 · Very low", highLabel: "10 · Very high" },
  { key: "calmness", label: "Calmness", lowLabel: "1 · Restless", highLabel: "10 · Deeply calm" },
  { key: "energy", label: "Energy", lowLabel: "1 · Depleted", highLabel: "10 · Energized" },
  { key: "overallMood", label: "Overall Mood", lowLabel: "1 · Very low", highLabel: "10 · Very bright" },
];

export const SelfReportForm: React.FC<SelfReportFormProps> = ({
  title = "How are you feeling right now?",
  subtitle = "Select all emotions that apply—mixed feelings are normal. Your own report always takes priority over AI estimates.",
  initialEmotions = [],
  initialRatings = DEFAULT_SELF_REPORT_RATINGS,
  initialNote = "",
  submitLabel,
  onSubmit,
}) => {
  const [selectedEmotions, setSelectedEmotions] = useState<SelfReportEmotion[]>(initialEmotions);
  const [otherText, setOtherText] = useState("");
  const [ratings, setRatings] = useState<SelfReportRatings>(initialRatings);
  const [note, setNote] = useState(initialNote);
  const [errors, setErrors] = useState<string[]>([]);

  const toggleEmotion = (emotion: SelfReportEmotion) => {
    setErrors([]);
    setSelectedEmotions((prev) =>
      prev.includes(emotion) ? prev.filter((e) => e !== emotion) : [...prev, emotion]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validateSelfReport({
      emotions: selectedEmotions,
      otherEmotionText: selectedEmotions.includes("Other") ? otherText : undefined,
      ratings,
      note,
    });
    if (!result.valid || !result.sanitized) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    onSubmit(result.sanitized);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-1">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{subtitle}</p>
      </div>

      {/* Multi-select emotion grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Select one or more emotions
          </span>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {selectedEmotions.length} selected
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {SELF_REPORT_EMOTIONS.map((emotion) => {
            const active = selectedEmotions.includes(emotion);
            return (
              <button
                key={emotion}
                type="button"
                aria-pressed={active}
                onClick={() => toggleEmotion(emotion)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-800 dark:text-indigo-200"
                    : "border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-600"
                }`}
              >
                <span>{emotion}</span>
                {active && <Check className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-300 shrink-0" />}
              </button>
            );
          })}
        </div>

        {selectedEmotions.includes("Other") && (
          <input
            type="text"
            maxLength={60}
            value={otherText}
            onChange={(e) => setOtherText(e.target.value)}
            placeholder="Optional: name your other feeling (e.g., hopeful, restless, numb)..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
          />
        )}
      </div>

      {/* 4 Consistent 1-10 ratings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
        {RATING_FIELDS.map((field) => (
          <div
            key={field.key}
            className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2"
          >
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor={`sr-${field.key}`}
                className="font-semibold text-slate-800 dark:text-slate-100"
              >
                {field.label}
              </label>
              <span className="font-mono font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                {ratings[field.key]} / 10
              </span>
            </div>
            <input
              id={`sr-${field.key}`}
              type="range"
              min={1}
              max={10}
              step={1}
              value={ratings[field.key]}
              onChange={(e) =>
                setRatings((prev) => ({
                  ...prev,
                  [field.key]: Number(e.target.value),
                }))
              }
              className="w-full accent-indigo-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{field.lowLabel}</span>
              <span>{field.highLabel}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Optional personal note */}
      <div className="space-y-1.5">
        <label
          htmlFor="self-report-note"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          Optional personal note
        </label>
        <textarea
          id="self-report-note"
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Anything you want to remember about this moment or context..."
          className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
        />
      </div>

      {errors.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <ul className="space-y-0.5">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="submit"
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer min-h-[42px]"
      >
        {submitLabel}
      </button>
    </form>
  );
};
