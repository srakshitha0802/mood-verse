import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Mic,
  Trash2,
  CheckCircle2,
  CalendarDays,
  Compass,
  Wind,
} from "lucide-react";
import {
  EmotionLabel,
  MoodEntry,
  ModuleId,
  SentimentAnalysisResult,
} from "../types";
import {
  ALL_EMOTIONS,
  EMOTION_META,
  analyzeSentiment,
} from "../utils/sentimentAnalyzer";

interface MoodCheckInProps {
  moodHistory: MoodEntry[];
  onSaveMood: (entry: MoodEntry) => void;
  onDeleteMood: (id: string) => void;
  onNavigate: (module: ModuleId) => void;
}

const SAMPLE_PROMPTS = [
  "My exams are next week and I feel overwhelmed trying to memorize everything.",
  "I am completely exhausted and drained from back-to-back work deadlines.",
  "Feeling quite peaceful today after taking a slow morning walk.",
  "My mind is racing and I feel uneasy about tomorrow's presentation.",
  "Feeling a bit lonely this evening and could use someone warm to talk to.",
];

export const MoodCheckIn: React.FC<MoodCheckInProps> = ({
  moodHistory,
  onSaveMood,
  onDeleteMood,
  onNavigate,
}) => {
  const [selectedMood, setSelectedMood] = useState<EmotionLabel>("Calm");
  const [note, setNote] = useState("");
  const [analysis, setAnalysis] = useState<SentimentAnalysisResult | null>(() =>
    moodHistory.length > 0
      ? analyzeSentiment(moodHistory[0].note, moodHistory[0].selectedMood)
      : null
  );
  const [justSaved, setJustSaved] = useState(false);

  const handleAnalyzeAndSave = (e: React.FormEvent) => {
    e.preventDefault();
    const result = analyzeSentiment(note, selectedMood);
    setAnalysis(result);

    const now = Date.now();
    const newEntry: MoodEntry = {
      id: `mood-${now}`,
      timestamp: now,
      dateLabel: new Date(now).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      selectedMood,
      detectedEmotion: result.primaryEmotion,
      confidence: result.scores[0]?.confidence ?? 70,
      note: note.trim() || `Checked in feeling ${selectedMood.toLowerCase()}.`,
      scores: result.scores,
      recommendedModule: result.recommendedModule,
    };

    onSaveMood(newEntry);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 3200);
  };

  // Last 7 entries chronological for SVG line chart
  const chartEntries = useMemo(() => {
    return [...moodHistory].slice(0, 7).reverse();
  }, [moodHistory]);

  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return "Good morning";
    if (hr < 17) return "Good afternoon";
    return "Good evening";
  }, []);

  const svgPoints = useMemo(() => {
    if (chartEntries.length === 0) return [];
    const width = 560;
    const height = 160;
    const padX = 36;
    const padY = 24;
    const stepX =
      chartEntries.length > 1
        ? (width - padX * 2) / (chartEntries.length - 1)
        : 0;

    return chartEntries.map((entry, idx) => {
      const valence = EMOTION_META[entry.detectedEmotion]?.valence ?? 3;
      const x =
        chartEntries.length === 1 ? width / 2 : padX + idx * stepX;
      const y = height - padY - ((valence - 1) / 4) * (height - padY * 2);
      return { x, y, entry };
    });
  }, [chartEntries]);

  const linePath = useMemo(() => {
    if (svgPoints.length === 0) return "";
    return svgPoints
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(" ");
  }, [svgPoints]);

  const areaPath = useMemo(() => {
    if (svgPoints.length < 2) return "";
    const first = svgPoints[0];
    const last = svgPoints[svgPoints.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} 148 L ${first.x.toFixed(1)} 148 Z`;
  }, [linePath, svgPoints]);

  return (
    <div className="space-y-8">
      {/* Greeting & Quick Overview Row */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Daily Emotional Check-In · Synced Privately to Your Account
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            {greeting}. How does your mind feel right now?
          </h1>
          <p className="mt-2 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Select how you feel or write a few honest lines. Our built-in sentiment
            analyzer identifies emotional patterns and guides you toward the gentlest
            Moodverse practice for this moment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("voice")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="h-4 w-4" />
            Talk to Aura Live
          </button>
          <button
            type="button"
            onClick={() => onNavigate("breathing")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wind className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Quick Breath Pause
          </button>
        </div>
      </div>

      {/* Main Two-Column Check-In & Triage Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Check-In Form */}
        <form
          onSubmit={handleAnalyzeAndSave}
          className="glass-panel rounded-2xl p-6 lg:col-span-7 flex flex-col justify-between gap-6"
        >
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
                1. Choose the mood closest to how you feel
              </label>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {ALL_EMOTIONS.map((emotion) => {
                  const isActive = selectedMood === emotion;
                  const meta = EMOTION_META[emotion];
                  return (
                    <button
                      key={emotion}
                      type="button"
                      onClick={() => setSelectedMood(emotion)}
                      className={`group flex flex-col items-start rounded-xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                        isActive
                          ? "border-indigo-500 bg-indigo-50/90 dark:bg-indigo-500/20 shadow-xs"
                          : "border-slate-200/80 dark:border-slate-700/80 bg-white/65 dark:bg-slate-800/60 hover:border-indigo-200 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800"
                      }`}
                    >
                      <span
                        className={`text-sm font-semibold ${
                          isActive
                            ? "text-indigo-900 dark:text-indigo-200"
                            : "text-slate-800 dark:text-slate-100"
                        }`}
                      >
                        {emotion}
                      </span>
                      <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {meta.shortHint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="mood-reflection"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-100"
                >
                  2. How are you feeling right now?
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Analyzed locally in your browser
                </span>
              </div>
              <textarea
                id="mood-reflection"
                rows={4}
                maxLength={1500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Write freely — exam stress, work fatigue, a headache, a quiet moment, or anything on your mind..."
                className="mt-2.5 w-full resize-none rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-4 py-3 text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20"
              />
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Try a reflection:
                </span>
                {SAMPLE_PROMPTS.slice(0, 3).map((sample, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setNote(sample)}
                    className="text-left text-indigo-600 dark:text-indigo-300 underline decoration-indigo-200 dark:decoration-indigo-500/50 underline-offset-2 transition-colors hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer"
                  >
                    {i === 0 ? "Exam pressure" : i === 1 ? "Work burnout" : "Peaceful walk"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {justSaved ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Saved to your daily mood history
                </span>
              ) : (
                <span>Private &amp; synced to your Moodverse account</span>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analyze &amp; Log Check-In
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Right: AI Sentiment Triage Breakdown & Activity Recommendation */}
        <div className="glass-panel rounded-2xl p-6 lg:col-span-5 flex flex-col justify-between gap-6">
          {analysis ? (
            <>
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Sentiment Triage · 6-Class Emotion Confidence
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-3">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                      {analysis.primaryEmotion}
                    </h2>
                    <span className="font-mono text-lg font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                      {analysis.scores[0]?.confidence}% confidence
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {analysis.summary}
                  </p>
                </div>

                {/* Confidence Score Bars */}
                <div className="space-y-2.5 pt-1">
                  {analysis.scores.map((item) => {
                    const meta = EMOTION_META[item.emotion];
                    return (
                      <div key={item.emotion} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {item.emotion}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {item.confidence}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-700/80">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${meta.barClass}`}
                            style={{ width: `${Math.max(item.confidence, 2)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recommended Activity Footer */}
              <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-500/15 p-4 border border-indigo-100/90 dark:border-indigo-500/30 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  <Compass className="h-4 w-4 shrink-0" />
                  <span>Recommended Next Step</span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {analysis.recommendedTitle}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {analysis.recommendedReason}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate(analysis.recommendedModule)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start Now
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(analysis.secondaryModule)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-white dark:bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 transition-colors hover:bg-indigo-50 dark:hover:bg-indigo-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {analysis.secondaryTitle}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center">
              <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Your emotional snapshot will appear here
              </p>
              <p className="mt-1.5 max-w-xs text-sm text-slate-500 dark:text-slate-400">
                Share a quick check-in on the left to see confidence scores across six
                emotional states and get a personalized practice.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Daily Mood History Chart & Recent Check-In Timeline */}
      <div className="glass-panel rounded-2xl p-6 space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Daily Mood History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {moodHistory.length} saved check-ins · Emotional balance trend over your recent sessions
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Latest: {moodHistory[0]?.detectedEmotion ?? "None"}
            </span>
          </div>
        </div>

        {/* SVG Trend Chart */}
        {chartEntries.length > 0 ? (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 560 184"
              className="h-48 w-full min-w-[460px]"
              role="img"
              aria-label="Recent emotional balance trend chart"
            >
              <defs>
                <linearGradient id="moodAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal guide lines */}
              {[
                { label: "Bright", y: 24 },
                { label: "Steady", y: 66 },
                { label: "Tense", y: 108 },
                { label: "Low", y: 144 },
              ].map((g) => (
                <g key={g.label}>
                  <line
                    x1="36"
                    y1={g.y}
                    x2="528"
                    y2={g.y}
                    className="stroke-slate-300 dark:stroke-slate-700"
                    strokeOpacity="0.6"
                    strokeDasharray="3 4"
                  />
                  <text
                    x="4"
                    y={g.y + 4}
                    fontSize="10"
                    className="font-sans fill-slate-500 dark:fill-slate-400"
                  >
                    {g.label}
                  </text>
                </g>
              ))}

              {areaPath && <path d={areaPath} fill="url(#moodAreaGrad)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {svgPoints.map(({ x, y, entry }) => {
                const color = EMOTION_META[entry.detectedEmotion]?.color ?? "#6366f1";
                return (
                  <g key={entry.id}>
                    <circle
                      cx={x}
                      cy={y}
                      r="6"
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth="3"
                    />
                    <text
                      x={x}
                      y={y - 12}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      className="fill-slate-700 dark:fill-slate-200"
                    >
                      {entry.detectedEmotion}
                    </text>
                    <text
                      x={x}
                      y="174"
                      textAnchor="middle"
                      fontSize="10"
                      className="fill-slate-500 dark:fill-slate-400"
                    >
                      {entry.dateLabel.split(",")[0]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Log your first check-in above to begin tracking your daily emotional rhythm.
          </div>
        )}

        {/* Recent Log Table */}
        {moodHistory.length > 0 && (
          <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70 border-t border-slate-200/70 dark:border-slate-700/70">
            {moodHistory.slice(0, 6).map((item) => {
              const meta = EMOTION_META[item.detectedEmotion];
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold ${meta.textClass}`}>
                        {item.detectedEmotion}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.confidence}% match
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {item.dateLabel}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {item.note}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteMood(item.id)}
                    aria-label="Delete mood entry"
                    className="self-start sm:self-center rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
