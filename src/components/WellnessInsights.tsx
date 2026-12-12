import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Brain,
  Download,
  FileText,
  Gamepad2,
  Moon,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  CbtReframe,
  DailyUpdate,
  EmotionLabel,
  GameId,
  JournalEntry,
  ModuleId,
  MoodEntry,
  UserProfile,
  VoiceSessionNote,
  WellnessAssessmentSession,
} from "../types";
import { EMOTION_META } from "../utils/sentimentAnalyzer";
import { getMoodRecommendedGames } from "../utils/gameCatalog";
import type {
  RecoveryNormalizationSummary,
  StreakSnapshot,
} from "../utils/rewardsEngine";

interface WellnessInsightsProps {
  profile: UserProfile | null;
  dailyUpdates: DailyUpdate[];
  moodHistory: MoodEntry[];
  journalEntries: JournalEntry[];
  cbtReframes: CbtReframe[];
  voiceSessions: VoiceSessionNote[];
  assessmentSessions?: WellnessAssessmentSession[];
  onDeleteAssessmentSession?: (sessionId: string) => void;
  latestMood: EmotionLabel;
  streak?: StreakSnapshot;
  recovery?: RecoveryNormalizationSummary;
  onNavigate: (module: ModuleId) => void;
  onLaunchGame: (gameId: GameId) => void;
}

const MOOD_VALENCE: Record<EmotionLabel, number> = {
  Happy: 5,
  Calm: 4,
  Stressed: 2.5,
  Anxious: 2,
  Burnout: 1.8,
  Sad: 1.5,
};

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const WellnessInsights: React.FC<WellnessInsightsProps> = ({
  profile,
  dailyUpdates,
  moodHistory,
  journalEntries,
  cbtReframes,
  voiceSessions,
  assessmentSessions = [],
  onDeleteAssessmentSession,
  latestMood,
  streak,
  recovery,
  onNavigate,
  onLaunchGame,
}) => {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Build 14-day series chronologically (oldest -> today)
  const series14 = useMemo(() => {
    const byKey = new Map(dailyUpdates.map((u) => [u.dateKey, u]));
    const rows: Array<{
      key: string;
      label: string;
      shortDate: string;
      record: DailyUpdate | null;
    }> = [];
    for (let i = 13; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(dt.getDate()).padStart(2, "0")}`;
      rows.push({
        key,
        label: dt.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
        shortDate: String(dt.getDate()),
        record: byKey.get(key) ?? null,
      });
    }
    return rows;
  }, [dailyUpdates]);

  // Composite Wellness Rhythm Score (0-100)
  const rhythmStats = useMemo(() => {
    const recent = dailyUpdates.slice(0, 7);
    if (recent.length === 0) {
      return {
        score: null as number | null,
        avgSleep: null as number | null,
        avgEnergy: null as number | null,
        totalMindful: 0,
        consistencyPct: 0,
      };
    }
    const avgSleep =
      recent.reduce((sum, u) => sum + u.sleepHours, 0) / recent.length;
    const avgEnergy =
      recent.reduce((sum, u) => sum + u.energyLevel, 0) / recent.length;
    const avgHydration =
      recent.reduce((sum, u) => sum + Math.min(8, u.hydrationCups), 0) /
      recent.length;
    const avgMindful =
      recent.reduce((sum, u) => sum + Math.min(30, u.mindfulMinutes), 0) /
      recent.length;
    const totalMindful = recent.reduce((sum, u) => sum + u.mindfulMinutes, 0);

    const sleepScore = Math.max(0, 1 - Math.abs(avgSleep - 8) / 4) * 30;
    const energyScore = (avgEnergy / 5) * 25;
    const hydrationScore = (avgHydration / 8) * 15;
    const mindfulScore = (avgMindful / 30) * 15;
    const consistencyScore = (Math.min(7, recent.length) / 7) * 15;

    return {
      score: Math.round(
        sleepScore +
          energyScore +
          hydrationScore +
          mindfulScore +
          consistencyScore
      ),
      avgSleep,
      avgEnergy,
      totalMindful,
      consistencyPct: Math.round((Math.min(7, recent.length) / 7) * 100),
    };
  }, [dailyUpdates]);

  // Emotion frequency distribution across daily updates + mood triage
  const emotionBreakdown = useMemo(() => {
    const counts = new Map<EmotionLabel, number>();
    dailyUpdates.forEach((u) => {
      counts.set(u.mood, (counts.get(u.mood) ?? 0) + 1);
    });
    moodHistory.forEach((m) => {
      counts.set(m.detectedEmotion, (counts.get(m.detectedEmotion) ?? 0) + 1);
    });
    const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
    const ordered = Array.from(counts.entries())
      .map(([emotion, count]) => ({
        emotion,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
    return { total, ordered };
  }, [dailyUpdates, moodHistory]);

  // Sleep-to-energy correlation & CBT distress delta
  const patternInsights = useMemo(() => {
    const restedDays = dailyUpdates.filter((u) => u.sleepHours >= 7);
    const shortSleepDays = dailyUpdates.filter((u) => u.sleepHours < 7);

    const restedEnergy =
      restedDays.length > 0
        ? restedDays.reduce((s, u) => s + u.energyLevel, 0) / restedDays.length
        : null;
    const shortEnergy =
      shortSleepDays.length > 0
        ? shortSleepDays.reduce((s, u) => s + u.energyLevel, 0) /
          shortSleepDays.length
        : null;

    const avgDistressDrop =
      cbtReframes.length > 0
        ? cbtReframes.reduce(
            (s, r) => s + (r.distressBefore - r.distressAfter),
            0
          ) / cbtReframes.length
        : null;

    const distortionCounts = new Map<string, number>();
    cbtReframes.forEach((r) => {
      if (r.distortion) {
        distortionCounts.set(
          r.distortion,
          (distortionCounts.get(r.distortion) ?? 0) + 1
        );
      }
    });
    const topDistortion =
      Array.from(distortionCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
      null;

    const habitCounts = new Map<string, number>();
    dailyUpdates.forEach((u) => {
      u.habits.forEach((h) => {
        habitCounts.set(h, (habitCounts.get(h) ?? 0) + 1);
      });
    });
    const topHabit =
      Array.from(habitCounts.entries()).sort((a, b) => b[1] - a[1])[0] ?? null;

    return {
      restedEnergy,
      shortEnergy,
      restedCount: restedDays.length,
      shortCount: shortSleepDays.length,
      avgDistressDrop,
      topDistortion,
      topHabit,
    };
  }, [dailyUpdates, cbtReframes]);

  // SVG Chart coordinate helpers
  const chartGeom = useMemo(() => {
    const W = 680;
    const H = 220;
    const padL = 36;
    const padR = 20;
    const padT = 18;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const points = series14.map((item, idx) => {
      const x = padL + (idx / 13) * innerW;
      const sleepY = item.record
        ? padT + innerH - (Math.min(12, item.record.sleepHours) / 12) * innerH
        : null;
      const energyY = item.record
        ? padT + innerH - ((item.record.energyLevel - 1) / 4) * innerH
        : null;
      const valenceY = item.record
        ? padT +
          innerH -
          ((MOOD_VALENCE[item.record.mood] - 1) / 4) * innerH
        : null;
      return { ...item, idx, x, sleepY, energyY, valenceY };
    });

    const sleepPath = points
      .filter((p) => p.sleepY !== null)
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.sleepY!.toFixed(1)}`)
      .join(" ");

    const energyPath = points
      .filter((p) => p.energyY !== null)
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.energyY!.toFixed(1)}`)
      .join(" ");

    return { W, H, padL, padR, padT, padB, innerW, innerH, points, sleepPath, energyPath };
  }, [series14]);

  const activePoint =
    selectedDayIdx !== null
      ? chartGeom.points[selectedDayIdx]
      : [...chartGeom.points].reverse().find((p) => p.record) ??
        chartGeom.points[chartGeom.points.length - 1];

  const recommendedGames = useMemo(
    () => getMoodRecommendedGames(latestMood),
    [latestMood]
  );

  const handleExportJson = () => {
    const dateStamp = new Date().toISOString().split("T")[0];
    const payload = {
      exportedAt: new Date().toISOString(),
      member: profile?.displayName ?? "Moodverse Member",
      wellnessGoal: profile?.wellnessGoal ?? "",
      summary: {
        rhythmScore: rhythmStats.score,
        dailyLogsCount: dailyUpdates.length,
        moodTriageCount: moodHistory.length,
        journalEntriesCount: journalEntries.length,
        cbtReframesCount: cbtReframes.length,
        voiceSessionsCount: voiceSessions.length,
      },
      dailyUpdates,
      moodHistory,
      journalEntries,
      cbtReframes,
      voiceSessions,
    };
    triggerDownload(
      `moodverse-wellness-backup-${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      "application/json"
    );
    setExportNotice("Private JSON backup downloaded.");
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  const handleExportSummary = () => {
    const dateStamp = new Date().toISOString().split("T")[0];
    const lines = [
      `MOODVERSE PERSONAL WELLNESS SUMMARY (${dateStamp})`,
      `Member: ${profile?.displayName ?? "Moodverse Member"}`,
      `Current Goal: ${profile?.wellnessGoal || "Not set"}`,
      `Latest Mood: ${latestMood}`,
      "",
      "7-DAY OVERVIEW",
      `- Wellness Rhythm Score: ${rhythmStats.score !== null ? `${rhythmStats.score}/100` : "Not enough logs yet"}`,
      `- Avg Sleep: ${rhythmStats.avgSleep !== null ? `${rhythmStats.avgSleep.toFixed(1)} hrs` : "N/A"}`,
      `- Avg Energy: ${rhythmStats.avgEnergy !== null ? `${rhythmStats.avgEnergy.toFixed(1)}/5` : "N/A"}`,
      `- Mindful Minutes (7d): ${rhythmStats.totalMindful} mins`,
      "",
      "RECENT DAILY UPDATES (UP TO 10)",
      ...(dailyUpdates.length > 0
        ? dailyUpdates.slice(0, 10).map(
            (u) =>
              `- ${u.dateKey} | Mood: ${u.mood} | Sleep: ${u.sleepHours}h | Energy: ${u.energyLevel}/5 | Hydration: ${u.hydrationCups} cups${
                u.intention ? ` | Intention: ${u.intention}` : ""
              }`
          )
        : ["- No daily updates logged yet."]),
      "",
      "CBT THOUGHT REFRAMES (UP TO 5)",
      ...(cbtReframes.length > 0
        ? cbtReframes.slice(0, 5).map(
            (r) =>
              `- Pattern: ${r.distortion} | Distress: ${r.distressBefore}/10 -> ${r.distressAfter}/10 | Reframe: ${r.balancedThought}`
          )
        : ["- No CBT reframes logged yet."]),
    ];

    triggerDownload(
      `moodverse-wellness-summary-${dateStamp}.txt`,
      lines.join("\n"),
      "text/plain;charset=utf-8"
    );
    setExportNotice("Personal wellness summary downloaded.");
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Personal Analytics · Sleep, Energy &amp; Emotional Patterns
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Wellness Insights
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Visualize 14-day sleep and energy rhythms, track CBT distress
            reduction, and export private wellness summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportSummary}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/85 dark:bg-slate-800/80 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            Wellness Summary (.txt)
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Backup (.json)
          </button>
        </div>
      </div>

      {exportNotice && (
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {exportNotice}
        </p>
      )}

      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            7-Day Rhythm Score
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
              {rhythmStats.score !== null ? rhythmStats.score : "—"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span>
            <Activity className="ml-auto h-4 w-4 text-indigo-500 dark:text-indigo-400" />
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Weekly Consistency
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {rhythmStats.consistencyPct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {Math.min(7, dailyUpdates.length)}/7 days
            </span>
            <TrendingUp className="ml-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            CBT Distress Shift
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {patternInsights.avgDistressDrop !== null
                ? `-${patternInsights.avgDistressDrop.toFixed(1)}`
                : "—"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {cbtReframes.length} reframes
            </span>
            <TrendingDown className="ml-auto h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sanctuary Activity
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {dailyUpdates.length +
                moodHistory.length +
                journalEntries.length +
                voiceSessions.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">records</span>
            <Sparkles className="ml-auto h-4 w-4 text-violet-500 dark:text-violet-400" />
          </div>
        </div>
      </div>

      {/* Interactivity & Becoming-Normal Recovery Link Strip */}
      {streak && recovery && (
        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              Reward-Driven Recovery Analysis · {recovery.stage}
            </p>
            <p className="text-xs text-slate-700 dark:text-slate-200 font-mono tabular-nums">
              Interaction {recovery.interactionScore}/100 · Becoming Normal{" "}
              {recovery.normalizationIndex}/100 · {streak.currentStreak}-day streak ({streak.totalPoints} pts)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("rewards")}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            View Recovery &amp; Rewards
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Split: 14-Day Interactive SVG Chart + Emotion Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* 14-Day Dual-Metric Trend Chart */}
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                14-Day Sleep &amp; Energy Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap or hover any day column to inspect sleep hours, energy, and
                logged mood.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                Sleep (hrs)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Energy (1–5)
              </span>
            </div>
          </div>

          {dailyUpdates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/50 px-6 py-12 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Log your first Daily Update to unlock 14-day trend curves
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                As you log sleep, energy, hydration, and moods each day, your
                personal correlation curves appear automatically here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("daily")}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                Open Daily Updates
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartGeom.W} ${chartGeom.H}`}
                  className="w-full min-w-[520px] h-auto select-none"
                  role="img"
                  aria-label="14-day sleep hours and energy level trend chart"
                >
                  {/* Horizontal gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = chartGeom.padT + chartGeom.innerH * (1 - t);
                    const hrsLabel = `${Math.round(t * 12)}h`;
                    return (
                      <g key={t}>
                        <line
                          x1={chartGeom.padL}
                          y1={y}
                          x2={chartGeom.W - chartGeom.padR}
                          y2={y}
                          className="stroke-slate-200 dark:stroke-slate-700/80"
                          strokeDasharray="3 4"
                        />
                        <text
                          x={chartGeom.padL - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                        >
                          {hrsLabel}
                        </text>
                      </g>
                    );
                  })}

                  {/* Sleep line */}
                  {chartGeom.sleepPath && (
                    <path
                      d={chartGeom.sleepPath}
                      fill="none"
                      stroke="#6366f1"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Energy line */}
                  {chartGeom.energyPath && (
                    <path
                      d={chartGeom.energyPath}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="5 4"
                    />
                  )}

                  {/* Interactive day columns & data dots */}
                  {chartGeom.points.map((pt) => {
                    const isSelected = activePoint?.idx === pt.idx;
                    return (
                      <g
                        key={pt.key}
                        onMouseEnter={() => setSelectedDayIdx(pt.idx)}
                        onClick={() => setSelectedDayIdx(pt.idx)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={pt.x - 18}
                          y={chartGeom.padT}
                          width={36}
                          height={chartGeom.innerH + 22}
                          fill={
                            isSelected
                              ? "rgba(99, 102, 241, 0.12)"
                              : "transparent"
                          }
                          rx={6}
                        />
                        {pt.sleepY !== null && (
                          <circle
                            cx={pt.x}
                            cy={pt.sleepY}
                            r={isSelected ? 5.5 : 4}
                            fill="#6366f1"
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                        )}
                        {pt.energyY !== null && (
                          <circle
                            cx={pt.x}
                            cy={pt.energyY}
                            r={isSelected ? 5.5 : 4}
                            fill="#f59e0b"
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                        )}
                        <text
                          x={pt.x}
                          y={chartGeom.H - 10}
                          textAnchor="middle"
                          className={`text-[10px] font-mono ${
                            isSelected
                              ? "fill-indigo-700 dark:fill-indigo-300 font-bold"
                              : "fill-slate-500 dark:fill-slate-400"
                          }`}
                        >
                          {pt.shortDate}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Active day readout bar */}
              {activePoint && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-800/70 px-4 py-2.5 text-xs">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                    {activePoint.label} ({activePoint.key})
                  </span>
                  {activePoint.record ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                      <span
                        className={`font-sans font-semibold ${
                          EMOTION_META[activePoint.record.mood].textClass
                        }`}
                      >
                        {activePoint.record.mood}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activePoint.record.sleepHours}h sleep</span>
                      <span aria-hidden="true">·</span>
                      <span>Energy {activePoint.record.energyLevel}/5</span>
                      <span aria-hidden="true">·</span>
                      <span>{activePoint.record.mindfulMinutes}m mindful</span>
                    </div>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      No daily update logged on this date
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Emotion Distribution */}
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-4 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Emotional Landscape
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combined across {emotionBreakdown.total} daily updates &amp; mood
              triages.
            </p>
          </div>

          {emotionBreakdown.ordered.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Complete a Mood Triage or Daily Update to see your emotion
              distribution.
            </p>
          ) : (
            <div className="space-y-3">
              {emotionBreakdown.ordered.map((item) => {
                const meta = EMOTION_META[item.emotion];
                return (
                  <div key={item.emotion} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-semibold ${meta.textClass}`}>
                        {item.emotion}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {item.count} · {item.pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
                      <div
                        className={`h-full rounded-full ${meta.barClass}`}
                        style={{ width: `${Math.max(4, item.pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Split: Personal Pattern Takeaways + Mood-Matched Game Recommendations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Pattern Takeaways */}
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Observed Personal Patterns
          </h2>

          <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
            <div className="flex items-start gap-3 pb-3.5">
              <Moon className="mt-0.5 h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Sleep &amp; Daytime Energy Link
                </p>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {patternInsights.restedEnergy !== null &&
                  patternInsights.shortEnergy !== null
                    ? `On nights with 7+ hours of sleep (${patternInsights.restedCount} logs), your average energy is ${patternInsights.restedEnergy.toFixed(1)}/5 compared to ${patternInsights.shortEnergy.toFixed(1)}/5 on shorter nights.`
                    : "Log both restful (7+ hrs) and shorter nights to uncover your personal sleep-energy correlation."}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3.5">
              <Brain className="mt-0.5 h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Cognitive Reframing Impact
                </p>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {patternInsights.avgDistressDrop !== null
                    ? `Your CBT reframes reduce distress by an average of ${patternInsights.avgDistressDrop.toFixed(1)} points per session${
                        patternInsights.topDistortion
                          ? `. Most common pattern noticed: ${patternInsights.topDistortion}.`
                          : "."
                      }`
                    : "Try the CBT Thought Reframer in Psychology Lab to measure how reframing shifts emotional intensity."}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-3.5">
              <Sparkles className="mt-0.5 h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Strongest Daily Anchor
                </p>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {patternInsights.topHabit
                    ? `Your most consistent supportive habit is "${patternInsights.topHabit[0]}" (${patternInsights.topHabit[1]} logged days).`
                    : "Check off daily habits in Daily Updates to see which routines anchor your week best."}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Mood-Matched Relief Games */}
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Matched for Your Current Mood: {latestMood}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Jump straight into a sensory or 3D studio game suited to how you
                feel right now.
              </p>
            </div>
            <Gamepad2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>

          <div className="space-y-2.5">
            {recommendedGames.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => onLaunchGame(game.id)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/70 px-4 py-3 text-left transition-colors hover:border-indigo-300 dark:hover:border-indigo-500/70 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {game.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                    {game.formatNote} · {game.subtitle}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Phase 7: Personal Assessment & Before/After Progress History */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Emotional Assessment &amp; Before/After History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tracks your self-reported ratings, visual scan quality availability, activity
              completion, and helpfulness feedback over time. Normal day-to-day fluctuations are
              expected and are not a clinical diagnosis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("scanner")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            New Assessment
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {assessmentSessions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
            No unified assessment sessions recorded yet. Start an Assessment Flow in Mood Scanner
            to log initial and final self-reports, activity feedback, and visual quality notes.
          </div>
        ) : (
          <div className="space-y-3">
            {assessmentSessions.slice(0, 12).map((session) => {
              const init = session.initialAssessment;
              const fin = session.finalAssessment;
              const completed = session.activities.filter((a) => a.status === "completed");
              const skipped = session.activities.filter((a) => a.status === "skipped");
              const replaced = session.activities.filter((a) => a.status === "replaced");
              const helpedYes = session.activities.filter((a) => a.helpfulness === "yes").length;
              const helpedLittle = session.activities.filter(
                (a) => a.helpfulness === "a_little"
              ).length;
              const helpedNo = session.activities.filter((a) => a.helpfulness === "no").length;

              return (
                <div
                  key={session.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-4 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {new Date(session.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        Visual: {init.visualAssessment?.quality.status ?? "not used"}
                        {fin ? ` → ${fin.visualAssessment?.quality.status ?? "not used"}` : ""}
                      </span>
                      {session.comparison && (
                        <span className="rounded-md bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                          Comparison: {session.comparison.visualSignalChange.status}
                        </span>
                      )}
                    </div>

                    {onDeleteAssessmentSession && (
                      <button
                        type="button"
                        onClick={() => onDeleteAssessmentSession(session.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                    <div>
                      <strong className="text-slate-900 dark:text-white">Initial: </strong>
                      {init.selfReport.emotions.join(", ")} · Stress {init.selfReport.ratings.stress}/10 · Calm {init.selfReport.ratings.calmness}/10 · Energy {init.selfReport.ratings.energy}/10 · Mood {init.selfReport.ratings.overallMood}/10
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-white">Final: </strong>
                      {fin
                        ? `${fin.selfReport.emotions.join(", ")} · Stress ${fin.selfReport.ratings.stress}/10 · Calm ${fin.selfReport.ratings.calmness}/10 · Energy ${fin.selfReport.ratings.energy}/10 · Mood ${fin.selfReport.ratings.overallMood}/10`
                        : "Final check-in not taken yet"}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                    <span>
                      Activities: {completed.length} completed · {skipped.length} skipped ·{" "}
                      {replaced.length} replaced (of {session.activities.length})
                    </span>
                    <span>
                      Feedback: {helpedYes} Yes · {helpedLittle} A little · {helpedNo} No
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
