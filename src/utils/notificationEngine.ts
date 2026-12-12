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

export const MORNING_CARE_MESSAGES: Array<{ title: string; body: string }> = [
  {
    title: "Good Morning · Be Happy Today",
    body: "Good morning, {name} — be happy today. Take one bright, gentle breath and let small moments of joy find you.",
  },
  {
    title: "Morning Warmth for You",
    body: "Rise softly, {name}. You deserve a joyful, peaceful day ahead — smile at yourself and carry lightness into your morning.",
  },
  {
    title: "A Little Morning Affection",
    body: "Hey {name}, just checking in with love — be kind to your heart today and celebrate even the tiniest wins.",
  },
  {
    title: "Start Bright & Gentle",
    body: "Good morning, {name}! Today is a fresh page. Drop any heavy expectations, drink some water, and choose happiness first.",
  },
  {
    title: "You Matter Today",
    body: "Morning, {name} — be happy and proud of how far you've come. Take today one calm, joyful step at a time.",
  },
  {
    title: "Gentle 9 AM Check-In",
    body: "Sending warm morning energy, {name}. Breathe in calm, let your shoulders relax, and welcome good things today.",
  },
  {
    title: "Choose Joy This Morning",
    body: "Good morning, {name} — you don't have to rush everything at once. Stay cheerful, stay grounded, and enjoy your day.",
  },
  {
    title: "Sunshine Reminder",
    body: "Hi {name}, hope your morning feels soft and bright. Remember to smile — your peace and happiness come first today.",
  },
  {
    title: "Warm Morning Nudge",
    body: "Good morning, {name}! Take 30 quiet seconds before the rush begins. Be happy, breathe easy, and trust yourself today.",
  },
  {
    title: "Peaceful Start to Your Day",
    body: "Hey {name}, wishing you a calm, uplifting day. Whatever shows up today, you have the strength and warmth to handle it.",
  },
  {
    title: "Morning Care Note",
    body: "Good morning, {name} — pause for a warm stretch and a happy thought. You are cared for and doing better than you think.",
  },
  {
    title: "Fresh Morning Energy",
    body: "Wake up gently, {name}. Let go of yesterday's worries — today is yours to feel light, hopeful, and happy.",
  },
  {
    title: "Carry Lightness Today",
    body: "Good morning, {name}! Be gentle with your mind today, enjoy something that makes you smile, and stay hydrated.",
  },
  {
    title: "Happy Morning Check-In",
    body: "Hi {name}, a warm hello at the start of your day — be happy, breathe deeply, and take care of yourself today.",
  },
];

export const EVENING_CARE_MESSAGES: Array<{ title: string; body: string }> = [
  {
    title: "Evening Care · Don't Stress Out",
    body: "Hey {name}, don't stress out tonight. You did enough today — unclench your jaw, drop your shoulders, and let the day go.",
  },
  {
    title: "Time to Unwind Gently",
    body: "Good evening, {name}. Whatever didn't get finished can wait for tomorrow. Breathe softly and give your mind true rest.",
  },
  {
    title: "Soft Landing Tonight",
    body: "Hi {name}, don't carry today's stress into your sleep. You are safe, you did your best, and it's okay to switch off now.",
  },
  {
    title: "9 PM Gentle Hug",
    body: "Sending evening warmth, {name}. Put the worries down for tonight — take two slow exhales and let calm fill the room.",
  },
  {
    title: "Release the Day's Tension",
    body: "Hey {name}, please don't stress out. Step away from heavy thoughts, stretch your neck gently, and get cozy for the night.",
  },
  {
    title: "Rest Your Mind Tonight",
    body: "Good evening, {name}. You survived every single hour of today with grace. Let tonight be quiet, gentle, and completely pressure-free.",
  },
  {
    title: "You Did Enough Today",
    body: "Hi {name}, a caring reminder before bed: don't overthink tonight. Your body and mind deserve deep, peaceful recovery.",
  },
  {
    title: "Peaceful Night Check-In",
    body: "Evening, {name} — exhale the stress of the day. If your mind is still racing, try 2 minutes of 4-7-8 breathing before sleep.",
  },
  {
    title: "Be Gentle With Yourself Tonight",
    body: "Hey {name}, don't be hard on yourself tonight. Let go of any tension, drink a sip of water, and welcome restful sleep.",
  },
  {
    title: "Quiet Evening Care",
    body: "Good night soon, {name}. Leave work and worries outside the door — tonight is just for comfort, calm, and recharging.",
  },
  {
    title: "Breathe Out Today's Stress",
    body: "Hi {name}, checking in with care at night. Don't stress out over tomorrow — right now, all you need to do is rest.",
  },
  {
    title: "Calm Night Ahead",
    body: "Hey {name}, slow down and soften your eyes. You matter so much more than your to-do list. Sleep peacefully tonight.",
  },
  {
    title: "Warm Evening Wind-Down",
    body: "Good evening, {name}. Release tight thoughts, listen to a soft soundscape if you like, and let yourself drift into calm.",
  },
  {
    title: "Sleep Without Worry",
    body: "Hey {name}, don't stress out — tomorrow is a brand-new start. Wrap up your evening gently and take good care of yourself.",
  },
];

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / 86_400_000);
}

/**
 * Returns a warm, affectionate morning (9 AM) or evening (9 PM) caring message,
 * rotating naturally each day of the year.
 */
export function buildCareCheckInCopy(
  slot: "morning" | "evening",
  memberName: string,
  now: Date = new Date()
): { title: string; body: string } {
  const firstName = memberName.trim().split(/\s+/)[0] || "friend";
  const bank = slot === "morning" ? MORNING_CARE_MESSAGES : EVENING_CARE_MESSAGES;
  const idx = Math.abs(getDayOfYear(now)) % bank.length;
  const item = bank[idx];
  return {
    title: item.title,
    body: item.body.replace(/\{name\}/g, firstName),
  };
}

/**
 * Determines whether the daily 9:00 AM Morning Care or 9:00 PM Evening Care
 * affectionate notification should fire right now (max once per slot per day).
 */
export function shouldTriggerCareCheckIn(
  reminders: ReminderSettings,
  now: Date,
  deliveredSlots: { morning?: string | null; evening?: string | null }
): { due: boolean; slot: "morning" | "evening" | null; slotKey: string } {
  const morningEnabled = reminders.morningCareEnabled !== false;
  const eveningEnabled = reminders.eveningCareEnabled !== false;
  if (!morningEnabled && !eveningEnabled) {
    return { due: false, slot: null, slotKey: "" };
  }

  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const dateKey = `${y}-${m}-${d}`;

  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const currentHHMM = `${hh}:${mm}`;

  const morningTime = reminders.morningTime || "09:00";
  const eveningTime = reminders.eveningTime || "21:00";

  const eveningKey = `${dateKey}-evening-care`;
  if (
    eveningEnabled &&
    currentHHMM >= eveningTime &&
    deliveredSlots.evening !== eveningKey
  ) {
    return { due: true, slot: "evening", slotKey: eveningKey };
  }

  const morningKey = `${dateKey}-morning-care`;
  if (
    morningEnabled &&
    currentHHMM >= morningTime &&
    currentHHMM < eveningTime &&
    deliveredSlots.morning !== morningKey
  ) {
    return { due: true, slot: "morning", slotKey: morningKey };
  }

  return { due: false, slot: null, slotKey: "" };
}

export interface LocalCareNotificationPrefs {
  morningCareEnabled: boolean;
  morningTime: string;
  eveningCareEnabled: boolean;
  eveningTime: string;
}

export const DEFAULT_CARE_PREFS: LocalCareNotificationPrefs = {
  morningCareEnabled: true,
  morningTime: "09:00",
  eveningCareEnabled: true,
  eveningTime: "21:00",
};

export function loadCareNotificationPrefs(uid: string): LocalCareNotificationPrefs {
  try {
    const raw = localStorage.getItem(`mv_care_notif_prefs_${uid}`);
    if (!raw) return DEFAULT_CARE_PREFS;
    const parsed = JSON.parse(raw) as Partial<LocalCareNotificationPrefs>;
    return {
      morningCareEnabled:
        typeof parsed.morningCareEnabled === "boolean"
          ? parsed.morningCareEnabled
          : true,
      morningTime:
        typeof parsed.morningTime === "string" && /^\d{2}:\d{2}$/.test(parsed.morningTime)
          ? parsed.morningTime
          : "09:00",
      eveningCareEnabled:
        typeof parsed.eveningCareEnabled === "boolean"
          ? parsed.eveningCareEnabled
          : true,
      eveningTime:
        typeof parsed.eveningTime === "string" && /^\d{2}:\d{2}$/.test(parsed.eveningTime)
          ? parsed.eveningTime
          : "21:00",
    };
  } catch {
    return DEFAULT_CARE_PREFS;
  }
}

export function saveCareNotificationPrefs(
  uid: string,
  settings: ReminderSettings
): void {
  try {
    const payload: LocalCareNotificationPrefs = {
      morningCareEnabled: settings.morningCareEnabled !== false,
      morningTime: settings.morningTime || "09:00",
      eveningCareEnabled: settings.eveningCareEnabled !== false,
      eveningTime: settings.eveningTime || "21:00",
    };
    localStorage.setItem(`mv_care_notif_prefs_${uid}`, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

