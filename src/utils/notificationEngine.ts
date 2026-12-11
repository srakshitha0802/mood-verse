import type { AppNotification, ReminderSettings } from "../types";
import type { StreakSnapshot } from "./rewardsEngine";
import { getMilestoneBonusPoints } from "./rewardsEngine";

export type BrowserNotificationPermission =
  | "granted"
  | "denied"
  | "default"
  | "unsupported";

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission as BrowserNotificationPermission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  try {
    const result = await Notification.requestPermission();
    return result as BrowserNotificationPermission;
  } catch {
    return Notification.permission as BrowserNotificationPermission;
  }
}

/**
 * Delivers an OS/browser notification using Service Worker registration when
 * available (supports installed PWAs on desktop/mobile) and falls back to the
 * Web Notifications API cleanly.
 */
export async function deliverSystemNotification(
  title: string,
  body: string,
  tag = "moodverse-daily-nudge"
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  if (Notification.permission !== "granted") {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: "/pwa-192x192.png?v=2",
    badge: "/pwa-192x192.png?v=2",
    tag,
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export function shouldTriggerDailyReminder(
  reminders: ReminderSettings,
  now: Date,
  lastDeliveredSlotKey: string | null
): { due: boolean; slotKey: string } {
  if (!reminders.enabled) {
    return { due: false, slotKey: "" };
  }

  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const dateKey = `${y}-${m}-${d}`;
  const dayOfWeek = now.getDay(); // 0 = Sun, 6 = Sat

  if (reminders.frequency === "Weekdays" && (dayOfWeek === 0 || dayOfWeek === 6)) {
    return { due: false, slotKey: "" };
  }

  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const currentHHMM = `${hh}:${mm}`;

  if (reminders.frequency === "Twice Daily") {
    // Morning check-in (09:00) + user's configured time (default 20:00)
    const morningSlot = `${dateKey}-morning`;
    const eveningSlot = `${dateKey}-evening`;
    if (currentHHMM >= reminders.time && lastDeliveredSlotKey !== eveningSlot) {
      return { due: true, slotKey: eveningSlot };
    }
    if (
      currentHHMM >= "09:00" &&
      currentHHMM < reminders.time &&
      lastDeliveredSlotKey !== morningSlot
    ) {
      return { due: true, slotKey: morningSlot };
    }
    return { due: false, slotKey: "" };
  }

  const slotKey = `${dateKey}-daily`;
  if (currentHHMM >= reminders.time && lastDeliveredSlotKey !== slotKey) {
    return { due: true, slotKey };
  }
  return { due: false, slotKey: "" };
}

export function buildDailyReminderCopy(
  streak: StreakSnapshot,
  memberName: string
): { title: string; body: string } {
  const firstName = memberName.trim().split(/\s+/)[0] || "friend";
  const nextMilestone = streak.nextMilestoneDay;
  const daysLeft = streak.daysUntilNextMilestone;
  const nextBonus = getMilestoneBonusPoints(nextMilestone);

  if (!streak.claimedToday) {
    if (streak.nextClaimMilestoneBonus > 0) {
      return {
        title: `Day ${streak.nextClaimStreakDay} Milestone Ready!`,
        body: `Hi ${firstName} — check in today for +1 daily point plus your +${streak.nextClaimMilestoneBonus} extra milestone reward!`,
      };
    }
    return {
      title:
        streak.currentStreak > 0
          ? `Keep Your ${streak.currentStreak}-Day Moodverse Streak Alive`
          : "Your Daily Moodverse Check-In Awaits",
      body: `Take a calm minute today for +1 daily point (${daysLeft} day${daysLeft === 1 ? "" : "s"} until your Day ${nextMilestone} +${nextBonus} bonus) or play a relief game for +5 pts.`,
    };
  }

  if (streak.gamesClaimedToday.length === 0) {
    return {
      title: "Unwind with a 2-Minute Relief Game (+5 pts)",
      body: `Your Day ${streak.currentStreak} streak is locked in! Play a calming game today for +5 bonus points and a gentler evening mood.`,
    };
  }

  return {
    title: "Moodverse Daily Check-In",
    body: `Beautiful consistency, ${firstName} — Day ${streak.currentStreak} active (${streak.totalPoints} pts total). Pause for a quick breath whenever you need.`,
  };
}

export function loadReadNotificationIds(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(`mv_notif_read_${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function saveReadNotificationIds(uid: string, ids: Set<string>): void {
  try {
    localStorage.setItem(
      `mv_notif_read_${uid}`,
      JSON.stringify(Array.from(ids).slice(-120))
    );
  } catch {
    // ignore storage errors
  }
}

export function sortNotificationsNewestFirst(
  items: AppNotification[]
): AppNotification[] {
  return [...items].sort((a, b) => b.createdAt - a.createdAt);
}
