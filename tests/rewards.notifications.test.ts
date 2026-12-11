import { describe, expect, it } from "vitest";
import {
  DAILY_CHECKIN_POINTS,
  GAME_SESSION_POINTS,
  analyzeRecoveryAndNormalization,
  computeStreakSnapshot,
  getMilestoneBonusPoints,
  getNextMilestoneDay,
  shiftDateKey,
} from "../src/utils/rewardsEngine.ts";
import {
  buildDailyReminderCopy,
  shouldTriggerDailyReminder,
} from "../src/utils/notificationEngine.ts";
import type {
  CbtReframe,
  DailyUpdate,
  ReminderSettings,
  RewardEvent,
} from "../src/types.ts";

describe("Daily Streak, 10th-Day Milestones (+10/+20/+30), +5 Game Rewards & Recovery Analytics", () => {
  it("awards extra milestone bonus strictly on every 10th streak day (10, 20, 30...)", () => {
    expect(getMilestoneBonusPoints(0)).toBe(0);
    expect(getMilestoneBonusPoints(1)).toBe(0);
    expect(getMilestoneBonusPoints(9)).toBe(0);
    expect(getMilestoneBonusPoints(10)).toBe(10);
    expect(getMilestoneBonusPoints(11)).toBe(0);
    expect(getMilestoneBonusPoints(20)).toBe(20);
    expect(getMilestoneBonusPoints(30)).toBe(30);
    expect(getMilestoneBonusPoints(600)).toBe(500);
    expect(getNextMilestoneDay(0)).toBe(10);
    expect(getNextMilestoneDay(9)).toBe(10);
    expect(getNextMilestoneDay(10)).toBe(20);
    expect(getNextMilestoneDay(25)).toBe(30);
  });

  it("computes consecutive streaks, +1 daily totals, upcoming 10th-day milestone bonus, and +5 game points", () => {
    const today = "2026-12-10";
    // 9 consecutive days ending yesterday (2026-12-01 .. 2026-12-09)
    const events: RewardEvent[] = [];
    for (let i = 1; i <= 9; i++) {
      const dateKey = shiftDateKey(today, -(10 - i));
      events.push({
        id: `daily-${dateKey}`,
        dateKey,
        eventType: "daily",
        points: DAILY_CHECKIN_POINTS,
        streakDay: i,
        label: `Day ${i} Daily Check-In (+1 pt)`,
        createdAt: Date.now() - (10 - i) * 86_400_000,
      });
    }
    // Add 2 stress-relief games played today (+5 each)
    events.push(
      {
        id: `game-${today}-meadow`,
        dateKey: today,
        eventType: "game",
        points: GAME_SESSION_POINTS,
        streakDay: 10,
        gameId: "meadow",
        label: "Played Cozy Meadow (+5 pts)",
        createdAt: Date.now() - 2000,
      },
      {
        id: `game-${today}-bubbles`,
        dateKey: today,
        eventType: "game",
        points: GAME_SESSION_POINTS,
        streakDay: 10,
        gameId: "bubbles",
        label: "Played Zen Bubble Pop (+5 pts)",
        createdAt: Date.now() - 1000,
      }
    );

    const snapshot = computeStreakSnapshot(events, [], today);
    expect(snapshot.claimedToday).toBe(false);
    expect(snapshot.nextClaimStreakDay).toBe(10);
    expect(snapshot.nextClaimMilestoneBonus).toBe(10);
    expect(snapshot.dailyPoints).toBe(9);
    expect(snapshot.gamePoints).toBe(10);
    expect(snapshot.totalPoints).toBe(19);
    expect(snapshot.gamesClaimedToday).toEqual(["meadow", "bubbles"]);
    expect(snapshot.gamesPlayedTotal).toBe(2);

    // Now simulate claiming Day 10 (+1 daily + +10 extra milestone bonus)
    const afterClaim = computeStreakSnapshot(
      [
        ...events,
        {
          id: `daily-${today}`,
          dateKey: today,
          eventType: "daily",
          points: 1,
          streakDay: 10,
          label: "Day 10 Daily Check-In (+1 pt)",
          createdAt: Date.now(),
        },
        {
          id: `milestone-${today}`,
          dateKey: today,
          eventType: "milestone",
          points: 10,
          streakDay: 10,
          label: "Day 10 Milestone Extra Reward (+10 pts)",
          createdAt: Date.now() + 1,
        },
      ],
      [],
      today
    );

    expect(afterClaim.claimedToday).toBe(true);
    expect(afterClaim.milestoneEarnedToday).toBe(true);
    expect(afterClaim.currentStreak).toBe(10);
    expect(afterClaim.longestStreak).toBe(10);
    expect(afterClaim.dailyPoints).toBe(10);
    expect(afterClaim.milestonePoints).toBe(10);
    expect(afterClaim.totalPoints).toBe(30);
    expect(afterClaim.nextMilestoneDay).toBe(20);
    expect(afterClaim.unlockedMilestones).toContain(10);
  });

  it("resets current streak after missed days while preserving longest historical streak", () => {
    const today = "2026-12-20";
    const events: RewardEvent[] = [
      {
        id: "daily-2026-12-01",
        dateKey: "2026-12-01",
        eventType: "daily",
        points: 1,
        streakDay: 1,
        label: "Day 1",
        createdAt: 1,
      },
      {
        id: "daily-2026-12-02",
        dateKey: "2026-12-02",
        eventType: "daily",
        points: 1,
        streakDay: 2,
        label: "Day 2",
        createdAt: 2,
      },
      {
        id: "daily-2026-12-03",
        dateKey: "2026-12-03",
        eventType: "daily",
        points: 1,
        streakDay: 3,
        label: "Day 3",
        createdAt: 3,
      },
    ];
    const snap = computeStreakSnapshot(events, [], today);
    expect(snap.currentStreak).toBe(0);
    expect(snap.longestStreak).toBe(3);
    expect(snap.nextClaimStreakDay).toBe(1);
    expect(snap.nextClaimMilestoneBonus).toBe(0);
  });

  it("analyzes interactivity and becoming-normal recovery progress from reward events and mood trends", () => {
    const today = "2026-12-14";

    // Empty baseline
    const empty = analyzeRecoveryAndNormalization({
      rewardEvents: [],
      dailyUpdates: [],
      moodHistory: [],
      journalEntries: [],
      cbtReframes: [],
      voiceSessions: [],
      todayKey: today,
    });
    expect(empty.interactionScore).toBe(0);
    expect(empty.normalizationIndex).toBe(0);
    expect(empty.stage).toBe("Starting Your Rhythm");
    expect(empty.insights.length).toBeGreaterThan(0);

    // Improving trajectory: week 1 stressed/anxious -> week 2 calm/happy with daily streak + relief games
    const dailyUpdates: DailyUpdate[] = [];
    const rewardEvents: RewardEvent[] = [];
    for (let offset = -13; offset <= 0; offset++) {
      const dateKey = shiftDateKey(today, offset);
      const isSecondWeek = offset >= -6;
      dailyUpdates.push({
        dateKey,
        mood: isSecondWeek ? "Calm" : "Anxious",
        energyLevel: isSecondWeek ? 4 : 2,
        sleepHours: isSecondWeek ? 7.5 : 5.5,
        hydrationCups: 6,
        mindfulMinutes: 15,
        habits: ["breath"],
        intention: "Stay grounded",
        reflection: "",
        updatedAt: Date.now() + offset * 86_400_000,
      });
      rewardEvents.push({
        id: `daily-${dateKey}`,
        dateKey,
        eventType: "daily",
        points: 1,
        streakDay: offset + 14,
        label: "Daily Check-In",
        createdAt: Date.now() + offset * 86_400_000,
      });
      if (isSecondWeek) {
        rewardEvents.push({
          id: `game-${dateKey}-meadow`,
          dateKey,
          eventType: "game",
          points: 5,
          streakDay: offset + 14,
          gameId: "meadow",
          label: "Played Cozy Meadow (+5 pts)",
          createdAt: Date.now() + offset * 86_400_000 + 500,
        });
      }
    }

    const cbtReframes: CbtReframe[] = [
      {
        id: "cbt-1",
        automaticThought: "I will never feel normal again.",
        distortion: "Fortune Telling",
        balancedThought: "Each calm habit steadily restores my baseline.",
        distressBefore: 8,
        distressAfter: 4,
        createdAt: Date.now(),
      },
    ];

    const improving = analyzeRecoveryAndNormalization({
      rewardEvents,
      dailyUpdates,
      moodHistory: [],
      journalEntries: [],
      cbtReframes,
      voiceSessions: [],
      todayKey: today,
    });

    expect(improving.activeDaysLast14).toBe(14);
    expect(improving.interactionScore).toBeGreaterThanOrEqual(80);
    expect(improving.interactionScore).toBeLessThanOrEqual(100);
    expect(improving.calmDeltaPct).toBeGreaterThan(20);
    expect(improving.gameDayMoodLiftPct).toBeGreaterThan(20);
    expect(improving.avgDistressDrop).toBe(4);
    expect(improving.normalizationIndex).toBeGreaterThanOrEqual(65);
    expect(improving.normalizationIndex).toBeLessThanOrEqual(100);
    expect(improving.series14.length).toBe(14);
  });

  it("schedules daily, weekday, and twice-daily reminders accurately without duplicate alerts", () => {
    const dailyCfg: ReminderSettings = {
      enabled: true,
      time: "20:00",
      frequency: "Daily",
    };
    const disabledCfg: ReminderSettings = { ...dailyCfg, enabled: false };

    const mondayBefore = new Date(2026, 11, 7, 19, 30); // Mon Dec 7 2026, 19:30
    const mondayAfter = new Date(2026, 11, 7, 20, 5); // Mon Dec 7 2026, 20:05
    const saturdayAfter = new Date(2026, 11, 12, 20, 10); // Sat Dec 12 2026, 20:10

    expect(shouldTriggerDailyReminder(disabledCfg, mondayAfter, null).due).toBe(false);
    expect(shouldTriggerDailyReminder(dailyCfg, mondayBefore, null).due).toBe(false);

    const firstDue = shouldTriggerDailyReminder(dailyCfg, mondayAfter, null);
    expect(firstDue.due).toBe(true);
    expect(firstDue.slotKey).toBe("2026-12-07-daily");
    // Same slot must not fire twice
    expect(
      shouldTriggerDailyReminder(dailyCfg, mondayAfter, firstDue.slotKey).due
    ).toBe(false);

    // Weekdays skips Saturday
    const weekdayCfg: ReminderSettings = {
      enabled: true,
      time: "20:00",
      frequency: "Weekdays",
    };
    expect(shouldTriggerDailyReminder(weekdayCfg, saturdayAfter, null).due).toBe(false);
    expect(shouldTriggerDailyReminder(weekdayCfg, mondayAfter, null).due).toBe(true);

    // Twice Daily delivers morning (09:00) and evening slots separately
    const twiceCfg: ReminderSettings = {
      enabled: true,
      time: "20:00",
      frequency: "Twice Daily",
    };
    const mondayMorning = new Date(2026, 11, 7, 9, 15);
    const morningSlot = shouldTriggerDailyReminder(twiceCfg, mondayMorning, null);
    expect(morningSlot.due).toBe(true);
    expect(morningSlot.slotKey).toBe("2026-12-07-morning");

    const eveningSlot = shouldTriggerDailyReminder(
      twiceCfg,
      mondayAfter,
      morningSlot.slotKey
    );
    expect(eveningSlot.due).toBe(true);
    expect(eveningSlot.slotKey).toBe("2026-12-07-evening");
  });

  it("crafts contextual daily notification copy for milestone days, active streaks, and +5 game nudges", () => {
    const milestoneReady = computeStreakSnapshot(
      Array.from({ length: 9 }, (_, i) => ({
        id: `daily-2026-12-0${i + 1}`,
        dateKey: `2026-12-0${i + 1}`,
        eventType: "daily" as const,
        points: 1,
        streakDay: i + 1,
        label: "Daily",
        createdAt: i + 1,
      })),
      [],
      "2026-12-10"
    );
    const milestoneCopy = buildDailyReminderCopy(milestoneReady, "Maya");
    expect(milestoneCopy.title).toContain("Day 10 Milestone");
    expect(milestoneCopy.body).toContain("+10");

    const claimedNoGames = computeStreakSnapshot(
      [
        {
          id: "daily-2026-12-10",
          dateKey: "2026-12-10",
          eventType: "daily",
          points: 1,
          streakDay: 1,
          label: "Daily",
          createdAt: 100,
        },
      ],
      [],
      "2026-12-10"
    );
    const gameNudgeCopy = buildDailyReminderCopy(claimedNoGames, "Maya");
    expect(gameNudgeCopy.title).toContain("+5 pts");
  });
});
