import React, { useEffect, useState } from "react";
import {
  Award,
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  Clock,
  Flame,
  Gamepad2,
  HeartPulse,
  Moon,
  Send,
  Sun,
  X,
  ArrowRight,
} from "lucide-react";
import type {
  AppNotification,
  ModuleId,
  ReminderSettings,
} from "../types";
import type { StreakSnapshot } from "../utils/rewardsEngine";
import { getMilestoneBonusPoints } from "../utils/rewardsEngine";
import {
  type BrowserNotificationPermission,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from "../utils/notificationEngine";

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  reminders: ReminderSettings;
  onUpdateReminders: (settings: ReminderSettings) => void;
  notifications: AppNotification[];
  unreadCount: number;
  streak: StreakSnapshot;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSendTestNotification: () => Promise<boolean>;
  onSendCarePreview?: (slot: "morning" | "evening") => Promise<boolean>;
  onNavigate: (module: ModuleId) => void;
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  return `${days}d ago`;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  reminders,
  onUpdateReminders,
  notifications,
  unreadCount,
  streak,
  onMarkRead,
  onMarkAllRead,
  onSendTestNotification,
  onSendCarePreview,
  onNavigate,
}) => {
  const [permission, setPermission] = useState<BrowserNotificationPermission>(
    () => getBrowserNotificationPermission()
  );
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPermission(getBrowserNotificationPermission());
    setTestStatus(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRequestPermission = async () => {
    const next = await requestBrowserNotificationPermission();
    setPermission(next);
    if (next === "granted" && !reminders.enabled) {
      onUpdateReminders({ ...reminders, enabled: true });
    }
  };

  const handleToggleEnabled = async () => {
    const nextEnabled = !reminders.enabled;
    onUpdateReminders({ ...reminders, enabled: nextEnabled });
    if (nextEnabled && permission === "default") {
      const nextPerm = await requestBrowserNotificationPermission();
      setPermission(nextPerm);
    }
  };

  const handleTest = async () => {
    setSendingTest(true);
    setTestStatus(null);
    try {
      const deliveredSystem = await onSendTestNotification();
      setTestStatus(
        deliveredSystem
          ? "Test notification delivered to your device and added below."
          : "Test notification added to your inbox below (enable device alerts for OS banners)."
      );
    } finally {
      setSendingTest(false);
    }
  };

  const nextBonus = getMilestoneBonusPoints(streak.nextMilestoneDay);

  const renderKindIcon = (kind: AppNotification["kind"]) => {
    switch (kind) {
      case "milestone_bonus":
        return <Award className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />;
      case "game_reward":
        return <Gamepad2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />;
      case "streak_reward":
        return <Flame className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />;
      case "recovery_insight":
        return <HeartPulse className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />;
      case "morning_care":
        return <Sun className="h-4 w-4 text-amber-500 dark:text-amber-400 shrink-0" aria-hidden="true" />;
      case "evening_care":
        return <Moon className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0" aria-hidden="true" />;
      default:
        return <BellRing className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notification-center-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white dark:bg-slate-900 border-l border-slate-200/80 dark:border-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 px-5 py-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="notification-center-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              Daily Notifications &amp; Activity
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              Day {streak.currentStreak} streak · {streak.totalPoints} pts · Next Day{" "}
              {streak.nextMilestoneDay} (+{nextBonus})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="app-scroll flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 9 AM Morning & 9 PM Evening Affectionate Care Messages */}
          <section
            aria-label="Daily caring messages"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-3.5"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Daily Caring Messages (9 AM &amp; 9 PM)
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Warm morning encouragement to be happy and soothing night care so you don&apos;t stress out.
              </p>
            </div>

            {/* 9:00 AM Morning Care Row */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sun className="h-4 w-4 text-amber-500 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Morning Care · Be Happy
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Daily uplifting message
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reminders.morningCareEnabled !== false}
                  aria-label="Toggle morning caring notification"
                  onClick={() =>
                    onUpdateReminders({
                      ...reminders,
                      morningCareEnabled: reminders.morningCareEnabled === false,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-lg p-1 transition-colors cursor-pointer ${
                    reminders.morningCareEnabled !== false
                      ? "bg-amber-500 justify-end"
                      : "bg-slate-300 dark:bg-slate-700 justify-start"
                  }`}
                >
                  <span className="h-5 w-5 rounded-md bg-white shadow-xs" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  type="time"
                  aria-label="Morning care time"
                  value={reminders.morningTime || "09:00"}
                  onChange={(e) =>
                    onUpdateReminders({ ...reminders, morningTime: e.target.value })
                  }
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                />
                {onSendCarePreview && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onSendCarePreview("morning");
                      setTestStatus("9:00 AM morning caring message sent to your inbox below.");
                    }}
                    className="h-9 px-3 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                  >
                    Preview 9 AM
                  </button>
                )}
              </div>
            </div>

            {/* 9:00 PM Evening Care Row */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Moon className="h-4 w-4 text-indigo-500 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Evening Care · Don&apos;t Stress Out
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Soothing nightly wind-down
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reminders.eveningCareEnabled !== false}
                  aria-label="Toggle evening caring notification"
                  onClick={() =>
                    onUpdateReminders({
                      ...reminders,
                      eveningCareEnabled: reminders.eveningCareEnabled === false,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-lg p-1 transition-colors cursor-pointer ${
                    reminders.eveningCareEnabled !== false
                      ? "bg-indigo-600 justify-end"
                      : "bg-slate-300 dark:bg-slate-700 justify-start"
                  }`}
                >
                  <span className="h-5 w-5 rounded-md bg-white shadow-xs" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  type="time"
                  aria-label="Evening care time"
                  value={reminders.eveningTime || "21:00"}
                  onChange={(e) =>
                    onUpdateReminders({ ...reminders, eveningTime: e.target.value })
                  }
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                />
                {onSendCarePreview && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onSendCarePreview("evening");
                      setTestStatus("9:00 PM evening caring message sent to your inbox below.");
                    }}
                    className="h-9 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                  >
                    Preview 9 PM
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Daily Reminder Schedule Card */}
          <section
            aria-label="Daily reminder schedule"
            className="rounded-2xl border border-indigo-200/70 dark:border-indigo-500/25 bg-indigo-50/55 dark:bg-slate-800/70 p-4 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Daily App-Use Reminders
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Receive gentle daily nudges to protect your streak (+1/day) and 10th-day milestone bonus.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reminders.enabled}
                aria-label="Toggle daily app reminders"
                onClick={() => void handleToggleEnabled()}
                className={`relative inline-flex h-11 w-16 shrink-0 items-center rounded-xl p-1.5 transition-colors cursor-pointer ${
                  reminders.enabled
                    ? "bg-indigo-600 justify-end"
                    : "bg-slate-300 dark:bg-slate-700 justify-start"
                }`}
              >
                <span className="h-7 w-7 rounded-lg bg-white shadow-xs" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  Reminder Time
                </span>
                <input
                  type="time"
                  value={reminders.time}
                  onChange={(e) =>
                    onUpdateReminders({ ...reminders, time: e.target.value })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Cadence
                </span>
                <select
                  value={reminders.frequency}
                  onChange={(e) =>
                    onUpdateReminders({
                      ...reminders,
                      frequency: e.target.value as ReminderSettings["frequency"],
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="Daily">Daily</option>
                  <option value="Weekdays">Weekdays</option>
                  <option value="Twice Daily">Twice Daily (9am &amp; set time)</option>
                </select>
              </label>
            </div>

            {/* Browser / OS Permission + Test Action */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-indigo-200/60 dark:border-slate-700">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {permission === "granted" && "Device alerts enabled"}
                {permission === "default" && "Device alerts not enabled yet"}
                {permission === "denied" && (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                    <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Browser blocked alerts — in-app alerts active
                  </span>
                )}
                {permission === "unsupported" && "In-app notifications active"}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {permission === "default" && (
                  <button
                    type="button"
                    onClick={() => void handleRequestPermission()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-300 dark:border-indigo-500/50 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                    Allow Device Alerts
                  </button>
                )}
                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={() => void handleTest()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {sendingTest ? "Sending..." : "Send Test"}
                </button>
              </div>
            </div>

            {testStatus && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {testStatus}
              </p>
            )}
          </section>

          {/* Activity & Reward Feed */}
          <section aria-label="Recent notifications" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recent Updates ·{" "}
                <span className="font-mono tabular-nums">
                  {unreadCount} unread
                </span>
              </h3>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No notifications yet
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Daily check-in nudges, +1 streak credits, 10th-day milestone bonuses, and +5 game rewards will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden">
                {notifications.map((item) => (
                  <li
                    key={item.id}
                    className={`p-4 transition-colors ${
                      item.read
                        ? "bg-transparent"
                        : "bg-indigo-50/45 dark:bg-indigo-950/35"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5">{renderKindIcon(item.kind)}</div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                            {item.title}
                          </p>
                          {typeof item.pointsDelta === "number" &&
                            item.pointsDelta > 0 && (
                              <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300 shrink-0">
                                +{item.pointsDelta} pts
                              </span>
                            )}
                        </div>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {item.body}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {formatRelativeTime(item.createdAt)}
                            {!item.read ? " · Unread" : ""}
                          </span>
                          <div className="flex items-center gap-2">
                            {!item.read && (
                              <button
                                type="button"
                                onClick={() => onMarkRead(item.id)}
                                className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                            {item.targetModule && (
                              <button
                                type="button"
                                onClick={() => {
                                  onMarkRead(item.id);
                                  onClose();
                                  onNavigate(item.targetModule!);
                                }}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 px-2.5 text-xs font-semibold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 cursor-pointer"
                              >
                                {item.actionLabel || "Open"}
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Footer CTA */}
        <div className="border-t border-slate-200/80 dark:border-slate-800 p-4 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate("rewards");
            }}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Award className="h-4 w-4" aria-hidden="true" />
            Open Streaks, Rewards &amp; Recovery Hub
          </button>
        </div>
      </div>
    </div>
  );
};
