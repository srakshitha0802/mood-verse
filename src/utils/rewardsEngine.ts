import type {
  CbtReframe,
  DailyUpdate,
  EmotionLabel,
  GameId,
  JournalEntry,
  MoodEntry,
  RewardEvent,
  VoiceSessionNote,
} from "../types";

export const DAILY_CHECKIN_POINTS = 1;
export const GAME_SESSION_POINTS = 5;
export const MILESTONE_INTERVAL_DAYS = 10;

const EMOTION_CALM_SCORE: Record<EmotionLabel, number> = {
  Happy: 96,
  Calm: 90,
  Stressed: 44,
  Anxious: 36,
  Burnout: 30,
  Sad: 32,
};

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalDateKey(dt);
}

/**
 * Extra milestone bonus awarded on every 10th streak day (10th, 20th, 30th...).
 * Day 10 => +10 extra pts, Day 20 => +20 extra pts, Day 30 => +30 extra pts...
 */
export function getMilestoneBonusPoints(streakDay: number): number {
  if (
    !Number.isInteger(streakDay) ||
    streakDay < MILESTONE_INTERVAL_DAYS ||
    streakDay % MILESTONE_INTERVAL_DAYS !== 0
  ) {
    return 0;
  }
  return Math.min(500, streakDay);
}

export function getNextMilestoneDay(currentStreak: number): number {
  const safe = Math.max(0, Math.floor(currentStreak));
  return Math.floor(safe / MILESTONE_INTERVAL_DAYS) * MILESTONE_INTERVAL_DAYS + MILESTONE_INTERVAL_DAYS;
}

export function getMilestoneBadgeTitle(milestoneDay: number): string {
  if (milestoneDay <= 10) return "10-Day Steadiness";
  if (milestoneDay <= 20) return "20-Day Calm Momentum";
  if (milestoneDay <= 30) return "30-Day Serenity Rhythm";
  if (milestoneDay <= 50) return `${milestoneDay}-Day Grounded Flow`;
  return `${milestoneDay}-Day Resilient Baseline`;
}

export interface StreakSnapshot {
  todayKey: string;
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  claimedToday: boolean;
  milestoneEarnedToday: boolean;
  nextClaimStreakDay: number;
  nextClaimMilestoneBonus: number;
  nextMilestoneDay: number;
  daysUntilNextMilestone: number;
  milestoneCycleDay: number; // 0..10 inside current 10-day cycle
  unlockedMilestones: number[];
  gamesClaimedToday: GameId[];
  totalPoints: number;
  dailyPoints: number;
  milestonePoints: number;
  gamePoints: number;
  gamesPlayedTotal: number;
}

export function computeStreakSnapshot(
  rewardEvents: RewardEvent[],
  dailyUpdates: DailyUpdate[],
  todayKey: string
): StreakSnapshot {
  const activeDaySet = new Set<string>();
  let dailyPoints = 0;
  let milestonePoints = 0;
  let gamePoints = 0;
  let gamesPlayedTotal = 0;
  const gamesClaimedToday: GameId[] = [];
  const milestoneSet = new Set<number>();

  let claimedToday = false;
  let milestoneEarnedToday = false;

  for (const ev of rewardEvents) {
    if (ev.dateKey) activeDaySet.add(ev.dateKey);
    if (ev.eventType === "daily") {
      dailyPoints += ev.points;
      if (ev.dateKey === todayKey) claimedToday = true;
    } else if (ev.eventType === "milestone") {
      milestonePoints += ev.points;
      if (ev.streakDay >= MILESTONE_INTERVAL_DAYS) {
        milestoneSet.add(ev.streakDay);
      }
      if (ev.dateKey === todayKey) milestoneEarnedToday = true;
    } else if (ev.eventType === "game") {
      gamePoints += ev.points;
      gamesPlayedTotal += 1;
      if (ev.dateKey === todayKey && ev.gameId) {
        gamesClaimedToday.push(ev.gameId);
      }
    }
  }

  for (const upd of dailyUpdates) {
    if (upd.dateKey) activeDaySet.add(upd.dateKey);
  }

  // Compute current streak anchored at today (if active today) or yesterday (if streak still alive)
  const yesterdayKey = shiftDateKey(todayKey, -1);
  let currentStreak = 0;
  let cursor = activeDaySet.has(todayKey)
    ? todayKey
    : activeDaySet.has(yesterdayKey)
      ? yesterdayKey
      : null;

  while (cursor && activeDaySet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  // Compute consecutive streak length up to yesterday so claiming today yields exact next streak day
  let streakEndingYesterday = 0;
  let prevCursor = yesterdayKey;
  while (activeDaySet.has(prevCursor)) {
    streakEndingYesterday += 1;
    prevCursor = shiftDateKey(prevCursor, -1);
  }

  const nextClaimStreakDay = claimedToday
    ? Math.max(1, currentStreak)
    : streakEndingYesterday + 1;
  const nextClaimMilestoneBonus = claimedToday
    ? 0
    : getMilestoneBonusPoints(nextClaimStreakDay);

  // Longest streak across all recorded active dates
  const sortedDates = Array.from(activeDaySet).sort();
  let longestStreak = 0;
  let run = 0;
  let lastDate: string | null = null;
  for (const d of sortedDates) {
    if (lastDate && shiftDateKey(lastDate, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    lastDate = d;
  }

  // Also include any historical milestone multiples reached by longestStreak
  for (
    let m = MILESTONE_INTERVAL_DAYS;
    m <= longestStreak;
    m += MILESTONE_INTERVAL_DAYS
  ) {
    milestoneSet.add(m);
  }

  const nextMilestoneDay = getNextMilestoneDay(currentStreak);
  const daysUntilNextMilestone = Math.max(1, nextMilestoneDay - currentStreak);
  const milestoneCycleDay =
    currentStreak === 0
      ? 0
      : currentStreak % MILESTONE_INTERVAL_DAYS === 0
        ? MILESTONE_INTERVAL_DAYS
        : currentStreak % MILESTONE_INTERVAL_DAYS;

  return {
    todayKey,
    currentStreak,
    longestStreak,
    totalActiveDays: activeDaySet.size,
    claimedToday,
    milestoneEarnedToday,
    nextClaimStreakDay,
    nextClaimMilestoneBonus,
    nextMilestoneDay,
    daysUntilNextMilestone,
    milestoneCycleDay,
    unlockedMilestones: Array.from(milestoneSet).sort((a, b) => a - b),
    gamesClaimedToday,
    totalPoints: dailyPoints + milestonePoints + gamePoints,
    dailyPoints,
    milestonePoints,
    gamePoints,
    gamesPlayedTotal,
  };
}

export type RecoveryStage =
  | "Starting Your Rhythm"
  | "Building Daily Momentum"
  | "Steadying & Regulating"
  | "Thriving in Calm Baseline"
  | "Balanced & Resilient Normal";

export interface DailyRecoveryPoint {
  dateKey: string;
  label: string;
  shortDay: string;
  pointsEarned: number;
  dailyClaimed: boolean;
  gameCount: number;
  calmScore: number | null;
  active: boolean;
}

export interface RecoveryNormalizationSummary {
  interactionScore: number; // 0-100
  normalizationIndex: number; // 0-100 ("becoming normal / returning to calm baseline")
  stage: RecoveryStage;
  activeDaysLast14: number;
  calmRatioPct: number | null;
  calmDeltaPct: number | null;
  gameDayMoodLiftPct: number | null;
  avgDistressDrop: number | null;
  series14: DailyRecoveryPoint[];
  insights: string[];
}

export function analyzeRecoveryAndNormalization(params: {
  rewardEvents: RewardEvent[];
  dailyUpdates: DailyUpdate[];
  moodHistory: MoodEntry[];
  journalEntries: JournalEntry[];
  cbtReframes: CbtReframe[];
  voiceSessions: VoiceSessionNote[];
  todayKey: string;
}): RecoveryNormalizationSummary {
  const {
    rewardEvents,
    dailyUpdates,
    moodHistory,
    journalEntries,
    cbtReframes,
    voiceSessions,
    todayKey,
  } = params;

  const dailyByKey = new Map(dailyUpdates.map((d) => [d.dateKey, d]));
  const eventsByKey = new Map<string, RewardEvent[]>();
  for (const ev of rewardEvents) {
    const arr = eventsByKey.get(ev.dateKey) ?? [];
    arr.push(ev);
    eventsByKey.set(ev.dateKey, arr);
  }

  // Group mood entries by local dateKey
  const moodScoresByKey = new Map<string, number[]>();
  for (const m of moodHistory) {
    const dk = formatLocalDateKey(new Date(m.timestamp));
    const arr = moodScoresByKey.get(dk) ?? [];
    arr.push(EMOTION_CALM_SCORE[m.detectedEmotion] ?? 60);
    moodScoresByKey.set(dk, arr);
  }

  const series14: DailyRecoveryPoint[] = [];
  for (let offset = -13; offset <= 0; offset++) {
    const dateKey = shiftDateKey(todayKey, offset);
    const [y, m, d] = dateKey.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const evs = eventsByKey.get(dateKey) ?? [];
    const upd = dailyByKey.get(dateKey);
    const pointsEarned = evs.reduce((sum, e) => sum + e.points, 0);
    const dailyClaimed = evs.some((e) => e.eventType === "daily");
    const gameCount = evs.filter((e) => e.eventType === "game").length;

    const moodVals: number[] = [...(moodScoresByKey.get(dateKey) ?? [])];
    if (upd) {
      moodVals.push(EMOTION_CALM_SCORE[upd.mood] ?? 65);
    }
    const calmScore =
      moodVals.length > 0
        ? Math.round(moodVals.reduce((a, b) => a + b, 0) / moodVals.length)
        : null;

    series14.push({
      dateKey,
      label: dt.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      shortDay: String(d),
      pointsEarned,
      dailyClaimed,
      gameCount,
      calmScore,
      active: evs.length > 0 || Boolean(upd) || moodVals.length > 0,
    });
  }

  const activeDaysLast14 = series14.filter((d) => d.active).length;
  const pointsLast14 = series14.reduce((sum, d) => sum + d.pointsEarned, 0);
  const gamesLast14 = series14.reduce((sum, d) => sum + d.gameCount, 0);

  // Count distinct wellness tools used (out of 5)
  const toolsUsed = [
    dailyUpdates.length > 0 || rewardEvents.some((e) => e.eventType === "daily"),
    gamesLast14 > 0 || rewardEvents.some((e) => e.eventType === "game"),
    moodHistory.length > 0,
    journalEntries.length > 0,
    cbtReframes.length > 0 || voiceSessions.length > 0,
  ].filter(Boolean).length;

  // Interaction Score (0-100): consistency (50%) + reward engagement (30%) + tool diversity (20%)
  const consistencyPart = Math.min(1, activeDaysLast14 / 10) * 50;
  const rewardPart = Math.min(1, pointsLast14 / 35) * 30;
  const diversityPart = (toolsUsed / 5) * 20;
  const interactionScore = Math.round(
    Math.min(100, consistencyPart + rewardPart + diversityPart)
  );

  // Calm / Emotional Normalization Metrics
  const scoredDays = series14.filter((d) => d.calmScore !== null);
  const calmDays = scoredDays.filter((d) => (d.calmScore ?? 0) >= 70);
  const calmRatioPct =
    scoredDays.length > 0
      ? Math.round((calmDays.length / scoredDays.length) * 100)
      : null;

  const firstHalf = series14
    .slice(0, 7)
    .map((d) => d.calmScore)
    .filter((v): v is number => v !== null);
  const secondHalf = series14
    .slice(7)
    .map((d) => d.calmScore)
    .filter((v): v is number => v !== null);

  const avg = (arr: number[]) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  const firstAvg = avg(firstHalf);
  const secondAvg = avg(secondHalf);
  const calmDeltaPct =
    firstAvg !== null && secondAvg !== null
      ? Math.round(secondAvg - firstAvg)
      : null;

  // Game-day mood correlation
  const gameDayCalm = series14
    .filter((d) => d.gameCount > 0 && d.calmScore !== null)
    .map((d) => d.calmScore as number);
  const nonGameDayCalm = series14
    .filter((d) => d.gameCount === 0 && d.calmScore !== null)
    .map((d) => d.calmScore as number);
  const gameAvg = avg(gameDayCalm);
  const nonGameAvg = avg(nonGameDayCalm);
  const gameDayMoodLiftPct =
    gameAvg !== null && nonGameAvg !== null
      ? Math.round(gameAvg - nonGameAvg)
      : null;

  // CBT distress drop
  const avgDistressDrop =
    cbtReframes.length > 0
      ? Number(
          (
            cbtReframes.reduce(
              (acc, r) => acc + Math.max(0, r.distressBefore - r.distressAfter),
              0
            ) / cbtReframes.length
          ).toFixed(1)
        )
      : null;

  // Emotional Stability (inverse of day-to-day mood volatility)
  let stabilityScore = 65;
  if (scoredDays.length >= 2) {
    let diffSum = 0;
    for (let i = 1; i < scoredDays.length; i++) {
      diffSum += Math.abs(
        (scoredDays[i].calmScore ?? 65) - (scoredDays[i - 1].calmScore ?? 65)
      );
    }
    const meanJump = diffSum / (scoredDays.length - 1);
    stabilityScore = Math.max(20, Math.min(100, Math.round(100 - meanJump * 1.1)));
  }

  // Baseline calm score from available mood logs (or gentle neutral baseline if none logged yet)
  const overallCalmMean =
    avg(scoredDays.map((d) => d.calmScore as number)) ??
    (activeDaysLast14 > 0 ? 60 : 0);

  // Normalization Index (0-100): blends calm baseline (45%), stability (25%), interaction momentum (20%), distress relief bonus (10%)
  const cbtBonus =
    avgDistressDrop !== null ? Math.min(10, avgDistressDrop * 2.5) : 5;
  const rawNormalization =
    activeDaysLast14 === 0 && scoredDays.length === 0
      ? 0
      : Math.round(
          Math.min(
            100,
            overallCalmMean * 0.45 +
              stabilityScore * 0.25 +
              interactionScore * 0.2 +
              cbtBonus
          )
        );

  let stage: RecoveryStage;
  if (activeDaysLast14 <= 1 && rawNormalization < 40) {
    stage = "Starting Your Rhythm";
  } else if (rawNormalization < 50) {
    stage = "Building Daily Momentum";
  } else if (rawNormalization < 70) {
    stage = "Steadying & Regulating";
  } else if (rawNormalization < 85) {
    stage = "Thriving in Calm Baseline";
  } else {
    stage = "Balanced & Resilient Normal";
  }

  const insights: string[] = [];
  if (activeDaysLast14 === 0) {
    insights.push(
      "Claim your first daily +1 check-in or play a 2-minute relief game (+5 pts) to start mapping your return to a steady calm baseline."
    );
  } else {
    insights.push(
      `You showed up on ${activeDaysLast14} of the last 14 days (${pointsLast14} reward pts earned), which strengthens nervous-system predictability.`
    );
  }

  if (calmDeltaPct !== null) {
    if (calmDeltaPct >= 4) {
      insights.push(
        `Your recent 7-day calm baseline rose by +${calmDeltaPct} points compared to the prior week—a clear sign you are settling back toward normal.`
      );
    } else if (calmDeltaPct <= -4) {
      insights.push(
        `This week felt heavier (${calmDeltaPct} pts vs last week). Keeping your daily +1 streak and short +5 relief games can gently buffer stress.`
      );
    } else {
      insights.push(
        "Your emotional baseline stayed steady across the last two weeks with low day-to-day swings."
      );
    }
  } else if (calmRatioPct !== null) {
    insights.push(
      `${calmRatioPct}% of your logged days reflected Calm or Happy states. Keep logging daily to unlock week-over-week recovery trend comparisons.`
    );
  }

  if (gameDayMoodLiftPct !== null && gameDayMoodLiftPct > 0) {
    insights.push(
      `On days you played a stress-relief game (+5 pts), your calm score averaged +${gameDayMoodLiftPct} points higher than non-game days.`
    );
  } else if (gamesLast14 > 0) {
    insights.push(
      `You completed ${gamesLast14} stress-relief game session${gamesLast14 === 1 ? "" : "s"} (+${gamesLast14 * GAME_SESSION_POINTS} pts) in the past 14 days.`
    );
  } else {
    insights.push(
      "Try any Stress-Relief Game to earn +5 points and let Moodverse measure how short tactile play lifts your mood."
    );
  }

  return {
    interactionScore,
    normalizationIndex: rawNormalization,
    stage,
    activeDaysLast14,
    calmRatioPct,
    calmDeltaPct,
    gameDayMoodLiftPct,
    avgDistressDrop,
    series14,
    insights,
  };
}
