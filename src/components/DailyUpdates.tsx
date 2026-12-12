import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Droplets,
  Flame,
  Moon,
  Plus,
  Minus,
  Sparkles,
  Target,
  Mic,
  Brain,
  Save,
  BarChart3,
  Gamepad2,
  ScanFace,
  Award,
  ArrowRight,
  ClipboardCheck,
  ShieldCheck,
  Sun,
} from "lucide-react";
import {
  DailyUpdate,
  EmotionLabel,
  GameId,
  ModuleId,
  UserProfile,
} from "../types";
import { ALL_EMOTIONS, EMOTION_META } from "../utils/sentimentAnalyzer";
import { getTodayDateKey } from "../utils/firestoreService";
import {
  DAILY_CHECKIN_POINTS,
  type RecoveryNormalizationSummary,
  type StreakSnapshot,
  getMilestoneBonusPoints,
} from "../utils/rewardsEngine";
import { loadActiveMoodSession } from "../utils/moodComparisonEngine";
import { AiResetPlanCard } from "./AiResetPlanCard";

interface DailyUpdatesProps {
  profile: UserProfile | null;
  dailyUpdates: DailyUpdate[];
  recentDistortion?: string;
  streakSnapshot?: StreakSnapshot;
  recoverySummary?: RecoveryNormalizationSummary;
  onClaimDailyReward?: () => Promise<void>;
  onSaveDailyUpdate: (update: Omit<DailyUpdate, "updatedAt">) => Promise<void>;
  onUpdateGoal: (goal: string) => Promise<void>;
  onNavigate: (module: ModuleId) => void;
  onLaunchGame: (gameId: GameId) => void;
}

const HABIT_OPTIONS = [
  { id: "sunlight", label: "Morning sunlight" },
  { id: "hydrate", label: "Drank enough water" },
  { id: "breath", label: "Mindful breathing" },
  { id: "movement", label: "Gentle movement or walk" },
  { id: "breaks", label: "Took screen breaks" },
  { id: "gratitude", label: "Named one gratitude" },
  { id: "connection", label: "Connected with someone" },
  { id: "winddown", label: "Calm evening wind-down" },
];

export const DailyUpdates: React.FC<DailyUpdatesProps> = ({
  profile,
  dailyUpdates,
  recentDistortion,
  streakSnapshot,
  recoverySummary,
  onClaimDailyReward,
  onSaveDailyUpdate,
  onUpdateGoal,
  onNavigate,
  onLaunchGame,
}) => {
  const todayKey = getTodayDateKey();
  const todayExisting = useMemo(
    () => dailyUpdates.find((u) => u.dateKey === todayKey) ?? null,
    [dailyUpdates, todayKey]
  );

  const [mood, setMood] = useState<EmotionLabel>(todayExisting?.mood ?? "Calm");
  const [energyLevel, setEnergyLevel] = useState<number>(
    todayExisting?.energyLevel ?? 3
  );
  const [sleepHours, setSleepHours] = useState<number>(
    todayExisting?.sleepHours ?? 7.5
  );
  const [hydrationCups, setHydrationCups] = useState<number>(
    todayExisting?.hydrationCups ?? 4
  );
  const [mindfulMinutes, setMindfulMinutes] = useState<number>(
    todayExisting?.mindfulMinutes ?? 10
  );
  const [habits, setHabits] = useState<string[]>(todayExisting?.habits ?? []);
  const [intention, setIntention] = useState<string>(
    todayExisting?.intention ?? ""
  );
  const [reflection, setReflection] = useState<string>(
    todayExisting?.reflection ?? ""
  );

  const [goalInput, setGoalInput] = useState<string>(
    profile?.wellnessGoal || "Build calm daily habits and emotional clarity"
  );
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);

  const lastHydratedStampRef = useRef<string | null>(
    todayExisting ? `${todayExisting.dateKey}:${todayExisting.updatedAt}` : null
  );

  // Sync form only when today's persisted record actually changes (prevents overwriting unsaved edits)
  useEffect(() => {
    if (!todayExisting) return;
    const stamp = `${todayExisting.dateKey}:${todayExisting.updatedAt}`;
    if (lastHydratedStampRef.current === stamp) return;
    lastHydratedStampRef.current = stamp;
    setMood(todayExisting.mood);
    setEnergyLevel(todayExisting.energyLevel);
    setSleepHours(todayExisting.sleepHours);
    setHydrationCups(todayExisting.hydrationCups);
    setMindfulMinutes(todayExisting.mindfulMinutes);
    setHabits(todayExisting.habits);
    setIntention(todayExisting.intention);
    setReflection(todayExisting.reflection);
  }, [todayExisting]);

  useEffect(() => {
    if (profile?.wellnessGoal !== undefined) {
      setGoalInput(profile.wellnessGoal);
    }
  }, [profile?.wellnessGoal]);

  // Compute current daily streak
  const streakDays = useMemo(() => {
    const keySet = new Set(dailyUpdates.map((u) => u.dateKey));
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 60; i++) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, "0");
      const d = String(cursor.getDate()).padStart(2, "0");
      const key = `${y}-${m}-${d}`;
      if (keySet.has(key)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else if (i === 0) {
        // Allow checking yesterday if user hasn't logged today yet
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }, [dailyUpdates]);

  const averages = useMemo(() => {
    const recent = dailyUpdates.slice(0, 7);
    if (recent.length === 0) {
      return { avgSleep: "—", avgEnergy: "—", totalMindful: 0 };
    }
    const sleep =
      recent.reduce((acc, u) => acc + u.sleepHours, 0) / recent.length;
    const energy =
      recent.reduce((acc, u) => acc + u.energyLevel, 0) / recent.length;
    const mindful = recent.reduce((acc, u) => acc + u.mindfulMinutes, 0);
    return {
      avgSleep: `${sleep.toFixed(1)}h`,
      avgEnergy: `${energy.toFixed(1)}/5`,
      totalMindful: mindful,
    };
  }, [dailyUpdates]);

  // 14-day calendar grid
  const last14Days = useMemo(() => {
    const map = new Map(dailyUpdates.map((u) => [u.dateKey, u]));
    const days: Array<{ key: string; shortDay: string; dayNum: number; record?: DailyUpdate }> = [];
    for (let i = 13; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(dt.getDate()).padStart(2, "0")}`;
      days.push({
        key,
        shortDay: dt.toLocaleDateString(undefined, { weekday: "narrow" }),
        dayNum: dt.getDate(),
        record: map.get(key),
      });
    }
    return days;
  }, [dailyUpdates]);

  const toggleHabit = (id: string) => {
    setHabits((prev) =>
      prev.includes(id)
        ? prev.filter((h) => h !== id)
        : prev.length < 10
          ? [...prev, id]
          : prev
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveDailyUpdate({
        dateKey: todayKey,
        mood,
        energyLevel,
        sleepHours,
        hydrationCups,
        mindfulMinutes,
        habits,
        intention,
        reflection,
      });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGoal = async () => {
    setSavingGoal(true);
    try {
      await onUpdateGoal(goalInput);
    } finally {
      setSavingGoal(false);
    }
  };

  const firstName = useMemo(() => {
    const raw = (profile?.displayName || "").trim();
    if (!raw) return "Friend";
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "Friend";
    // If display name starts with a single-letter initial (e.g. "S. Rakshitha"), use the given name
    if (parts.length >= 2 && parts[0].replace(/\./g, "").length <= 1) {
      return parts[1];
    }
    return parts[0];
  }, [profile?.displayName]);

  const greetingText = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return "Good morning";
    if (hr < 17) return "Good afternoon";
    if (hr < 21) return "Good evening";
    return "Quiet evening";
  }, []);

  return (
    <div className="space-y-6">
      {/* Warm Humanized Welcome Sanctuary Banner — Responsive on Mobile, Tablet & Laptop */}
      <section
        aria-label="Daily Rhythm Welcome"
        className="glass-panel rounded-3xl p-5 sm:p-6 lg:p-7"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <img
              src="/moodverse-logo.png?v=2"
              alt="Moodverse Calm Heart Mascot"
              width={64}
              height={64}
              decoding="async"
              fetchPriority="high"
              className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-white p-0.5 object-contain shadow-sm ring-2 ring-indigo-200/80 dark:ring-indigo-400/35 shrink-0"
            />
            <div className="min-w-0 max-w-xl">
              <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 tracking-tight">
                Daily Rhythm
              </p>
              <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                {greetingText}, {firstName}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Check in gently, scan your mood, and track real stress relief.
              </p>
            </div>
          </div>

          <div className="flex items-center sm:justify-end shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("voice")}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all hover:bg-indigo-700 hover:shadow-md whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
              Talk with Someone
            </button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-indigo-200/45 dark:border-indigo-500/15 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate("scanner")}
            className="flex items-center justify-center sm:justify-start gap-2.5 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/25 bg-white/85 dark:bg-slate-800/75 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-200 transition-all hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-400/50 hover:text-indigo-900 dark:hover:text-white whitespace-nowrap cursor-pointer min-h-[44px]"
          >
            <ScanFace className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Mood Scanner</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("games")}
            className="flex items-center justify-center sm:justify-start gap-2.5 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/25 bg-white/85 dark:bg-slate-800/75 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-200 transition-all hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-400/50 hover:text-indigo-900 dark:hover:text-white whitespace-nowrap cursor-pointer min-h-[42px]"
          >
            <Gamepad2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Relief Games</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("insights")}
            className="flex items-center justify-center sm:justify-start gap-2.5 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/25 bg-white/85 dark:bg-slate-800/75 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-200 transition-all hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-400/50 hover:text-indigo-900 dark:hover:text-white whitespace-nowrap cursor-pointer min-h-[42px]"
          >
            <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Wellness Insights</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("psychology")}
            className="flex items-center justify-center sm:justify-start gap-2.5 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/25 bg-white/85 dark:bg-slate-800/75 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-200 transition-all hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-400/50 hover:text-indigo-900 dark:hover:text-white whitespace-nowrap cursor-pointer min-h-[42px]"
          >
            <Brain className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">Thought Lab</span>
          </button>
        </div>
      </section>

      {/* Active 2-Scan Mood Comparison Quick-Resume Strip */}
      {(() => {
        const activeSession = loadActiveMoodSession(profile?.userId);
        if (!activeSession || activeSession.followUpScan) return null;
        const doneCount = activeSession.checklist.filter((c) => c.completed).length;
        return (
          <section
            aria-label="Active mood comparison session"
            className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <ClipboardCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="text-xs min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Scan 1 logged ({activeSession.baselineScan.primaryEmotion}) ·{" "}
                  <span className="font-mono tabular-nums">
                    {doneCount}/{activeSession.checklist.length}
                  </span>{" "}
                  relief steps done
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Ready to take Scan 2 and see your before vs. after mood difference?
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("scanner")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer shrink-0"
            >
              Take Scan 2
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </section>
        );
      })()}

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate("rewards")}
          className="glass-panel rounded-2xl p-4 space-y-1 text-left transition-colors hover:border-indigo-300 dark:hover:border-indigo-500/60 cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Daily Streak · Rewards
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
              {streakSnapshot ? streakSnapshot.currentStreak : streakDays}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {(streakSnapshot ? streakSnapshot.currentStreak : streakDays) === 1
                ? "day"
                : "days"}
            </span>
            <Flame className="h-4 w-4 text-amber-500 ml-auto" aria-hidden="true" />
          </div>
          {streakSnapshot && (
            <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {streakSnapshot.totalPoints} pts · Day {streakSnapshot.nextMilestoneDay} (+
              {getMilestoneBonusPoints(streakSnapshot.nextMilestoneDay)})
            </p>
          )}
        </button>

        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            7-Day Avg Sleep
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {averages.avgSleep}
            </span>
            <Moon className="h-4 w-4 text-indigo-500 dark:text-indigo-400 ml-auto" />
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            7-Day Avg Energy
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {averages.avgEnergy}
            </span>
            <Sparkles className="h-4 w-4 text-violet-500 dark:text-violet-400 ml-auto" />
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            7-Day Mindful Time
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {averages.totalMindful}m
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 ml-auto">
              {dailyUpdates.length} logs
            </span>
          </div>
        </div>
      </div>

      {/* Compact Daily Streak, 10-Day Milestone & Becoming-Normal Progress Bar */}
      {streakSnapshot && (
        <section
          aria-label="Daily reward and recovery progress"
          className="glass-panel rounded-2xl px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <Award className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <div className="min-w-0 text-xs space-y-0.5">
              <p className="font-semibold text-slate-900 dark:text-white">
                {streakSnapshot.claimedToday
                  ? `Day ${streakSnapshot.currentStreak} active (+${DAILY_CHECKIN_POINTS} pt earned)`
                  : streakSnapshot.nextClaimMilestoneBonus > 0
                    ? `Day ${streakSnapshot.nextClaimStreakDay} Milestone Ready (+${DAILY_CHECKIN_POINTS + streakSnapshot.nextClaimMilestoneBonus} pts)`
                    : `Claim today's +${DAILY_CHECKIN_POINTS} daily streak point`}
                {recoverySummary ? (
                  <span className="font-normal text-slate-600 dark:text-slate-300">
                    {" "}
                    · Recovery Index{" "}
                    <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                      {recoverySummary.normalizationIndex}/100
                    </strong>{" "}
                    ({recoverySummary.stage})
                  </span>
                ) : null}
              </p>
              <p className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                {streakSnapshot.daysUntilNextMilestone}d until Day{" "}
                {streakSnapshot.nextMilestoneDay} extra +
                {getMilestoneBonusPoints(streakSnapshot.nextMilestoneDay)} bonus · +5 pts per relief game
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!streakSnapshot.claimedToday && onClaimDailyReward && (
              <button
                type="button"
                onClick={() => void onClaimDailyReward()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
              >
                Claim +{DAILY_CHECKIN_POINTS}
                {streakSnapshot.nextClaimMilestoneBonus > 0
                  ? ` +${streakSnapshot.nextClaimMilestoneBonus}`
                  : ""}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate("rewards")}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-white/85 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Rewards Hub
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Personalized AI 3-Step Daily Reset Plan */}
      <AiResetPlanCard
        userId={profile?.userId}
        dateKey={todayKey}
        mood={mood}
        sleepHours={sleepHours}
        energyLevel={energyLevel}
        habitsCount={habits.length}
        wellnessGoal={goalInput}
        recentDistortion={recentDistortion}
        onNavigate={onNavigate}
        onLaunchGame={onLaunchGame}
      />

      {/* Main Split: Today's Daily Update Form + 14-Day History & Goal */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <form
          onSubmit={(e) => void handleSave(e)}
          className="glass-panel rounded-2xl p-6 lg:col-span-7 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700/70 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Today&apos;s Daily Update
              </h2>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {todayKey}
              </p>
            </div>
            {todayExisting && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Logged today · Update anytime
              </span>
            )}
          </div>

          {/* Mood */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Overall Mood Today
            </label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {ALL_EMOTIONS.map((em) => {
                const active = mood === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setMood(em)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 dark:border-slate-700 bg-white/75 dark:bg-slate-800/75 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sleep & Energy */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Sleep Last Night
                </span>
                <span className="font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {sleepHours.toFixed(1)} hrs
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={0.5}
                value={sleepHours}
                onChange={(e) => setSleepHours(parseFloat(e.target.value))}
                className="calm-slider w-full"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Energy Level
                </span>
                <span className="font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {energyLevel} / 5
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setEnergyLevel(lvl)}
                    className={`rounded-lg py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      energyLevel === lvl
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hydration & Mindful Minutes */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/65 dark:bg-slate-800/60 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Droplets className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Hydration
                  </p>
                  <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {hydrationCups} / 8 cups
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHydrationCups((c) => Math.max(0, c - 1))}
                  aria-label="Decrease water cups"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setHydrationCups((c) => Math.min(20, c + 1))}
                  aria-label="Increase water cups"
                  className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/65 dark:bg-slate-800/60 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Mindful Minutes
                </p>
                <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {mindfulMinutes} mins today
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMindfulMinutes((m) => Math.max(0, m - 5))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  -5m
                </button>
                <button
                  type="button"
                  onClick={() => setMindfulMinutes((m) => Math.min(600, m + 5))}
                  className="rounded-lg bg-indigo-600 px-2.5 py-1.5 font-mono text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  +5m
                </button>
              </div>
            </div>
          </div>

          {/* Daily Habits */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Daily Supportive Habits
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {habits.length}/{HABIT_OPTIONS.length} completed
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {HABIT_OPTIONS.map((h) => {
                const checked = habits.includes(h.id);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHabit(h.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      checked
                        ? "border-indigo-400 dark:border-indigo-500/70 bg-indigo-50/90 dark:bg-indigo-500/15 text-indigo-950 dark:text-indigo-100"
                        : "border-slate-200/80 dark:border-slate-700/80 bg-white/65 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                    }`}
                  >
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        checked
                          ? "text-indigo-600 dark:text-indigo-400"
                          : "text-slate-300 dark:text-slate-600"
                      }`}
                    />
                    <span>{h.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Intention & Reflection */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="daily-intention"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Today&apos;s Gentle Intention
              </label>
              <input
                id="daily-intention"
                type="text"
                maxLength={300}
                value={intention}
                onChange={(e) => setIntention(e.target.value)}
                placeholder="e.g., Pace myself kindly and step outside for ten minutes..."
                className="mt-1.5 w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="daily-reflection"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Daily Update Note / Reflection
              </label>
              <textarea
                id="daily-reflection"
                rows={3}
                maxLength={1200}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="What went well today, what drained your battery, or what do you want to remember?"
                className="mt-1.5 w-full resize-none rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 dark:border-slate-700/70 pt-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {savedToast ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Daily update synced to cloud
                </span>
              ) : (
                "Aura Voice uses today's sleep & mood to personalize support."
              )}
            </span>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Today's Update"}
            </button>
          </div>
        </form>

        {/* Right Column: Personal Goal + 14-Day Activity + Recent Daily Logs */}
        <div className="lg:col-span-5 space-y-6">
          {/* Personal Wellness Goal */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              My Personal Wellness Goal
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={200}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder="Set your focus for this season..."
                className="flex-1 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={savingGoal}
                onClick={() => void handleSaveGoal()}
                className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savingGoal ? "Saving" : "Save"}
              </button>
            </div>
          </div>

          {/* 14-Day Rhythm Heatmap */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                14-Day Consistency
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Each shaded tile represents a logged daily wellness update.
              </p>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {last14Days.map((day) => {
                const logged = Boolean(day.record);
                const isToday = day.key === todayKey;
                const color = day.record
                  ? EMOTION_META[day.record.mood]?.barClass
                  : "bg-slate-200/60 dark:bg-slate-700";

                return (
                  <div
                    key={day.key}
                    title={
                      day.record
                        ? `${day.key}: ${day.record.mood}, ${day.record.sleepHours}h sleep, energy ${day.record.energyLevel}/5`
                        : `${day.key}: Not logged`
                    }
                    className={`flex flex-col items-center justify-center rounded-xl py-2.5 text-center border ${
                      isToday
                        ? "border-indigo-500 bg-indigo-50/75 dark:bg-indigo-500/20"
                        : "border-transparent bg-white/60 dark:bg-slate-800/60"
                    }`}
                  >
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {day.shortDay}
                    </span>
                    <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                      {day.dayNum}
                    </span>
                    <span
                      className={`mt-1.5 h-1.5 w-5 rounded-full ${
                        logged ? color : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Daily Log Feed */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Recent Daily Logs
            </h2>
            {dailyUpdates.length === 0 ? (
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 py-4 text-center">
                No daily logs saved yet. Complete your first update on the left to
                start tracking your streak and trends.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {dailyUpdates.slice(0, 5).map((item) => {
                  const meta = EMOTION_META[item.mood];
                  return (
                    <div key={item.dateKey} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {item.dateKey}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${meta.textClass}`}>
                          {item.mood}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {item.sleepHours}h sleep · {item.energyLevel}/5 energy
                        </span>
                      </div>
                      {item.intention && (
                        <p className="text-xs text-slate-700 dark:text-slate-200">
                          Intention: {item.intention}
                        </p>
                      )}
                      {item.reflection && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {item.reflection}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Why Moodverse — Clinical Differentiation */}
      <section
        aria-label="Why Moodverse"
        className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Why Moodverse?
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Designed around measurable relief, not passive tracking
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
            <ClipboardCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Before &amp; After Proof
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Scan 1 creates a tailored relief checklist. Scan 2 compares your exact stress drop.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
            <ScanFace className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Self-Training Mood AI
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Reads eyes, facial cues, voice, and text — and adapts to every new photo you capture.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Full Toolkit · 100% Free
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              CBT Lab, 24+ yoga poses, VR rooms, 9 relief games, and voice companions with zero paywalls.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
            <Sun className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              9 AM &amp; 9 PM Daily Care
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Warm morning encouragement to be happy and evening comfort so you never carry stress to bed.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
