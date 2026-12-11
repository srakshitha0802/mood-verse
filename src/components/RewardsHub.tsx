import React, { useMemo, useState } from "react";
import {
  Activity,
  Award,
  BellRing,
  CheckCircle2,
  Flame,
  Gamepad2,
  HeartPulse,
  Sparkles,
  TrendingUp,
  Trophy,
  ArrowRight,
} from "lucide-react";
import type { ModuleId, ReminderSettings, RewardEvent } from "../types";
import {
  DAILY_CHECKIN_POINTS,
  GAME_SESSION_POINTS,
  MILESTONE_INTERVAL_DAYS,
  type RecoveryNormalizationSummary,
  type StreakSnapshot,
  getMilestoneBadgeTitle,
  getMilestoneBonusPoints,
} from "../utils/rewardsEngine";

interface RewardsHubProps {
  streak: StreakSnapshot;
  recovery: RecoveryNormalizationSummary;
  rewardEvents: RewardEvent[];
  reminders: ReminderSettings;
  claimingDaily?: boolean;
  onClaimDailyReward: () => Promise<void>;
  onOpenNotificationCenter: () => void;
  onNavigate: (module: ModuleId) => void;
}

export const RewardsHub: React.FC<RewardsHubProps> = ({
  streak,
  recovery,
  rewardEvents,
  reminders,
  claimingDaily = false,
  onClaimDailyReward,
  onOpenNotificationCenter,
  onNavigate,
}) => {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);

  const cycleStartDay = useMemo(() => {
    if (streak.currentStreak === 0) return 1;
    if (streak.currentStreak % MILESTONE_INTERVAL_DAYS === 0) {
      return streak.currentStreak - MILESTONE_INTERVAL_DAYS + 1;
    }
    return (
      Math.floor(streak.currentStreak / MILESTONE_INTERVAL_DAYS) *
        MILESTONE_INTERVAL_DAYS +
      1
    );
  }, [streak.currentStreak]);

  const cycleDays = useMemo(
    () =>
      Array.from({ length: MILESTONE_INTERVAL_DAYS }, (_, idx) => {
        const dayNumber = cycleStartDay + idx;
        const isMilestone = dayNumber % MILESTONE_INTERVAL_DAYS === 0;
        const completed = dayNumber <= streak.currentStreak;
        const isNextTarget =
          !streak.claimedToday && dayNumber === streak.nextClaimStreakDay;
        const milestoneBonus = isMilestone
          ? getMilestoneBonusPoints(dayNumber)
          : 0;
        return {
          dayNumber,
          isMilestone,
          completed,
          isNextTarget,
          milestoneBonus,
        };
      }),
    [cycleStartDay, streak.currentStreak, streak.claimedToday, streak.nextClaimStreakDay]
  );

  // 14-Day Dual Chart Geometry: Reward Points Bars + Calm Normalization Line
  const chartGeom = useMemo(() => {
    const W = 680;
    const H = 228;
    const padL = 38;
    const padR = 24;
    const padT = 20;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const maxPoints = Math.max(
      12,
      ...recovery.series14.map((d) => d.pointsEarned)
    );

    const points = recovery.series14.map((item, idx) => {
      const x = padL + (idx / Math.max(1, recovery.series14.length - 1)) * innerW;
      const barH = (item.pointsEarned / maxPoints) * innerH;
      const barY = padT + innerH - barH;
      const calmY =
        item.calmScore !== null
          ? padT + innerH - (Math.max(0, Math.min(100, item.calmScore)) / 100) * innerH
          : null;
      return { ...item, idx, x, barH, barY, calmY };
    });

    const calmPath = points
      .filter((p) => p.calmY !== null)
      .map(
        (p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.calmY!.toFixed(1)}`
      )
      .join(" ");

    return { W, H, padL, padR, padT, padB, innerW, innerH, maxPoints, points, calmPath };
  }, [recovery.series14]);

  const activePoint =
    selectedDayIdx !== null
      ? chartGeom.points[selectedDayIdx]
      : [...chartGeom.points].reverse().find((p) => p.active) ??
        chartGeom.points[chartGeom.points.length - 1];

  const nextMilestoneBonus = getMilestoneBonusPoints(streak.nextMilestoneDay);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Daily Rhythm · Streaks, Milestone Rewards &amp; Recovery Index
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Streaks, Rewards &amp; Recovery
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Earn +{DAILY_CHECKIN_POINTS} point every active day, extra milestone bonuses every 10th day (10th, 20th, 30th...), and +{GAME_SESSION_POINTS} points for stress-relief games—helping track how daily engagement steadies your emotional baseline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNotificationCenter}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/85 dark:bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <BellRing className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {reminders.enabled
              ? `Daily Alerts · ${reminders.time}`
              : "Set Daily Alerts"}
          </button>
          <button
            type="button"
            onClick={() => onNavigate("games")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
            Play Relief Game (+{GAME_SESSION_POINTS} pts)
          </button>
        </div>
      </div>

      {/* Hero Streak & Daily Check-In Claim Banner */}
      <section
        aria-label="Daily streak status and reward claim"
        className="glass-panel rounded-3xl p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                <Flame className="h-4 w-4" aria-hidden="true" />
                Active Daily Streak
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Best: {streak.longestStreak} days
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {streak.totalActiveDays} total active days
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="font-mono text-4xl sm:text-5xl font-extrabold tabular-nums tracking-tight text-indigo-700 dark:text-indigo-300">
                {streak.currentStreak}{" "}
                <span className="font-sans text-lg font-bold text-slate-700 dark:text-slate-200">
                  {streak.currentStreak === 1 ? "day" : "days"}
                </span>
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {streak.totalPoints}{" "}
                <span className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                  total pts ({streak.dailyPoints} daily · {streak.milestonePoints} milestone · {streak.gamePoints} games)
                </span>
              </p>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              {streak.claimedToday ? (
                streak.milestoneEarnedToday ? (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Day {streak.currentStreak} claimed today (+{DAILY_CHECKIN_POINTS} daily + milestone bonus unlocked!). Next milestone at Day {streak.nextMilestoneDay} (+{nextMilestoneBonus} pts).
                  </span>
                ) : (
                  <span>
                    Today&apos;s +{DAILY_CHECKIN_POINTS} daily check-in is locked in.{" "}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {streak.daysUntilNextMilestone}
                    </strong>{" "}
                    more {streak.daysUntilNextMilestone === 1 ? "day" : "days"} until your Day{" "}
                    <strong className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                      {streak.nextMilestoneDay}
                    </strong>{" "}
                    extra +{nextMilestoneBonus} pt milestone reward.
                  </span>
                )
              ) : streak.nextClaimMilestoneBonus > 0 ? (
                <span className="font-semibold text-amber-700 dark:text-amber-300">
                  Today is Day {streak.nextClaimStreakDay}! Claim now for +{DAILY_CHECKIN_POINTS} daily point plus +{streak.nextClaimMilestoneBonus} extra milestone points.
                </span>
              ) : (
                <span>
                  Claim today&apos;s +{DAILY_CHECKIN_POINTS} point to advance to Day{" "}
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {streak.nextClaimStreakDay}
                  </strong>{" "}
                  and keep your streak unbroken.
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {streak.claimedToday ? (
              <div className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50/90 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                Day {streak.currentStreak} Claimed · +{DAILY_CHECKIN_POINTS} pt
              </div>
            ) : (
              <button
                type="button"
                disabled={claimingDaily}
                onClick={() => void onClaimDailyReward()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                {claimingDaily
                  ? "Claiming..."
                  : streak.nextClaimMilestoneBonus > 0
                    ? `Claim Day ${streak.nextClaimStreakDay} (+${DAILY_CHECKIN_POINTS + streak.nextClaimMilestoneBonus} pts)`
                    : `Claim Today's +${DAILY_CHECKIN_POINTS} Point`}
              </button>
            )}
          </div>
        </div>

        {/* 10-Day Extra Milestone Track */}
        <div className="mt-5 pt-5 border-t border-indigo-200/45 dark:border-indigo-500/15 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              10-Day Milestone Track · Extra Reward Every 10th Day (10th, 20th, 30th...)
            </span>
            <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300 font-semibold">
              {streak.milestoneCycleDay}/{MILESTONE_INTERVAL_DAYS} days in cycle
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {cycleDays.map((step) => (
              <div
                key={step.dayNumber}
                className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2.5 text-center transition-colors ${
                  step.completed
                    ? step.isMilestone
                      ? "border-amber-400 dark:border-amber-500/70 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200"
                      : "border-indigo-500 bg-indigo-600 text-white"
                    : step.isMilestone
                      ? "border-amber-300/90 dark:border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200"
                      : step.isNextTarget
                        ? "border-indigo-400 border-dashed bg-indigo-50/60 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200"
                        : "border-slate-200/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300"
                }`}
              >
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  D{step.dayNumber}
                </span>
                <span
                  className={`mt-1 font-mono text-[10px] font-semibold tabular-nums ${
                    step.completed && !step.isMilestone
                      ? "text-indigo-100"
                      : step.isMilestone
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {step.isMilestone
                    ? `+${DAILY_CHECKIN_POINTS}+${step.milestoneBonus}`
                    : `+${DAILY_CHECKIN_POINTS}`}
                </span>
              </div>
            ))}
          </div>

          {streak.unlockedMilestones.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 pt-1">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                Unlocked Milestones:
              </span>
              {streak.unlockedMilestones.map((m, idx) => (
                <span key={m} className="font-medium text-slate-800 dark:text-slate-100">
                  {idx > 0 ? "· " : ""}
                  {getMilestoneBadgeTitle(m)} (+{getMilestoneBonusPoints(m)} pts)
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recovery & "Becoming Normal" KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Interaction Score</span>
            <Activity className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
              {recovery.interactionScore}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            {recovery.activeDaysLast14}/14 active days · {streak.gamesPlayedTotal} games
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Becoming Normal Index</span>
            <HeartPulse className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              {recovery.normalizationIndex}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span>
          </div>
          <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
            {recovery.stage}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>7-Day Calm Shift</span>
            <TrendingUp className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {recovery.calmDeltaPct !== null
                ? `${recovery.calmDeltaPct >= 0 ? "+" : ""}${recovery.calmDeltaPct}`
                : recovery.calmRatioPct !== null
                  ? `${recovery.calmRatioPct}%`
                  : "—"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {recovery.calmDeltaPct !== null ? "pts vs prior wk" : "calm days"}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            {recovery.gameDayMoodLiftPct !== null && recovery.gameDayMoodLiftPct > 0
              ? `+${recovery.gameDayMoodLiftPct} calm lift on game days`
              : "Steady daily engagement builds calm"}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Relief Games Today</span>
            <Gamepad2 className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              +{streak.gamesClaimedToday.length * GAME_SESSION_POINTS}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              pts ({streak.gamesClaimedToday.length} played)
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            +{GAME_SESSION_POINTS} pts per distinct game played daily
          </p>
        </div>
      </div>

      {/* Main Analytics Split: 14-Day Activity vs Becoming-Normal Chart + Recovery Insights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                14-Day Interactivity vs. Calm Baseline
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tracks daily reward points earned alongside your emotional normalization score.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500/75" />
                Reward pts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Calm baseline (0–100)
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartGeom.W} ${chartGeom.H}`}
              className="w-full min-w-[520px] h-auto select-none"
              role="img"
              aria-label="14-day reward points and emotional calm normalization chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = chartGeom.padT + chartGeom.innerH * (1 - t);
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
                      {Math.round(t * 100)}
                    </text>
                  </g>
                );
              })}

              {/* Daily Reward Points Bars */}
              {chartGeom.points.map((pt) => {
                const isSelected = activePoint?.idx === pt.idx;
                return (
                  <g
                    key={pt.dateKey}
                    onMouseEnter={() => setSelectedDayIdx(pt.idx)}
                    onClick={() => setSelectedDayIdx(pt.idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={pt.x - 18}
                      y={chartGeom.padT}
                      width={36}
                      height={chartGeom.innerH + 22}
                      fill={isSelected ? "rgba(99, 102, 241, 0.10)" : "transparent"}
                      rx={6}
                    />
                    {pt.pointsEarned > 0 && (
                      <rect
                        x={pt.x - 10}
                        y={pt.barY}
                        width={20}
                        height={Math.max(4, pt.barH)}
                        rx={4}
                        fill={isSelected ? "#4f46e5" : "rgba(99, 102, 241, 0.52)"}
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
                      {pt.shortDay}
                    </text>
                  </g>
                );
              })}

              {/* Calm Normalization Curve */}
              {chartGeom.calmPath && (
                <path
                  d={chartGeom.calmPath}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {chartGeom.points.map((pt) => {
                if (pt.calmY === null) return null;
                const isSelected = activePoint?.idx === pt.idx;
                return (
                  <circle
                    key={`calm-${pt.dateKey}`}
                    cx={pt.x}
                    cy={pt.calmY}
                    r={isSelected ? 5.5 : 4}
                    fill="#10b981"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                );
              })}
            </svg>
          </div>

          {/* Active Day Inspector */}
          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-800/70 px-4 py-2.5 text-xs">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                {activePoint.label} ({activePoint.dateKey})
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                  +{activePoint.pointsEarned} pts
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {activePoint.gameCount}{" "}
                  {activePoint.gameCount === 1 ? "game" : "games"}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {activePoint.calmScore !== null
                    ? `Calm ${activePoint.calmScore}/100`
                    : "No mood logged"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Personalized Recovery & Normalization Analysis */}
        <div className="glass-panel rounded-2xl p-5 sm:p-6 lg:col-span-4 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Recovery &amp; Normalization Analysis
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              How your daily rhythm and play sessions support returning to calm.
            </p>
          </div>

          <ul className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
            {recovery.insights.map((text, idx) => (
              <li
                key={idx}
                className="py-3 first:pt-0 last:pb-0 text-xs leading-relaxed text-slate-700 dark:text-slate-200"
              >
                {text}
              </li>
            ))}
          </ul>

          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              How Points Work
            </p>
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              <div className="flex items-center justify-between">
                <span className="font-sans">Daily active check-in</span>
                <strong className="text-indigo-700 dark:text-indigo-300">
                  +{DAILY_CHECKIN_POINTS} pt / day
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-sans">10th, 20th, 30th... day bonus</span>
                <strong className="text-amber-700 dark:text-amber-300">
                  +10, +20, +30...
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-sans">Stress-relief game session</span>
                <strong className="text-emerald-700 dark:text-emerald-300">
                  +{GAME_SESSION_POINTS} pts / game
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reward Activity Ledger */}
      <section
        aria-label="Recent reward activity ledger"
        className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Reward History Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified daily streak check-ins, 10th-day milestone bonuses, and +5 relief game sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("daily")}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Log Daily Mood
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {rewardEvents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 px-4 text-center space-y-2">
            <Award className="mx-auto h-6 w-6 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Your reward ledger starts today
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Claim your daily +{DAILY_CHECKIN_POINTS} point above or play a calming relief game (+{GAME_SESSION_POINTS} pts) to record your first entry.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
            {rewardEvents.slice(0, 15).map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {ev.eventType === "milestone" ? (
                    <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  ) : ev.eventType === "game" ? (
                    <Gamepad2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Flame className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {ev.label}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {ev.dateKey} · Streak Day {ev.streakDay}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                    ev.eventType === "milestone"
                      ? "text-amber-700 dark:text-amber-300"
                      : ev.eventType === "game"
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-indigo-700 dark:text-indigo-300"
                  }`}
                >
                  +{ev.points} {ev.points === 1 ? "pt" : "pts"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
