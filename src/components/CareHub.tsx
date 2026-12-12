import React, { useMemo, useState } from "react";
import {
  BookHeart,
  Search,
  Trash2,
  Plus,
  Play,
  Pause,
  RotateCcw,
  BellRing,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wind,
  Timer,
  Flame,
  ArrowRight,
  Sun,
  Moon,
} from "lucide-react";
import {
  EmotionLabel,
  JournalEntry,
  ReminderSettings,
} from "../types";
import { ALL_EMOTIONS, EMOTION_META, analyzeSentiment } from "../utils/sentimentAnalyzer";
import { playSoftChime } from "../utils/soundEngine";

import {
  GUIDED_ROUTINES,
  YOGA_POSES,
  YogaCategory,
  YogaPose,
  YogaRoutineId,
  getTodaysFeaturedPose,
} from "../data/yogaPoses";
import { YogaPoseArtwork } from "./YogaPoseArtwork";

interface CareHubProps {
  journalEntries: JournalEntry[];
  onAddJournal: (entry: JournalEntry) => void;
  onDeleteJournal: (id: string) => void;
  reminders: ReminderSettings;
  onUpdateReminders: (settings: ReminderSettings) => void;
  onSendCarePreview?: (slot: "morning" | "evening") => Promise<boolean>;
}

type CareTab = "journal" | "yoga" | "reminders";

const GRATITUDE_PROMPTS = [
  "What is one small moment today that brought even a brief sigh of relief?",
  "Who is someone you appreciate—or a quality in yourself you're proud of this week?",
  "Name one sensory comfort around you right now (warm tea, quiet air, soft light).",
  "What challenge have you already survived that reminds you of your resilience?",
];
const YOGA_STREAK_STORAGE_KEY = "moodverse_yoga_streak_v1";
const DAILY_POSE_GOAL = 3;

interface YogaStreakState {
  streakDays: number;
  lastPracticeDate: string | null;
  todayDate: string;
  completedTodayIds: string[];
}

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

function loadYogaStreakState(): YogaStreakState {
  const today = getLocalDateKey();
  const yesterday = getYesterdayDateKey();
  const fallback: YogaStreakState = {
    streakDays: 0,
    lastPracticeDate: null,
    todayDate: today,
    completedTodayIds: [],
  };

  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(YOGA_STREAK_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<YogaStreakState>;
    const lastDate =
      typeof parsed.lastPracticeDate === "string" ? parsed.lastPracticeDate : null;
    const streakAlive = lastDate === today || lastDate === yesterday;
    const savedStreak =
      typeof parsed.streakDays === "number" && parsed.streakDays >= 0
        ? Math.floor(parsed.streakDays)
        : 0;
    const completedToday =
      parsed.todayDate === today && Array.isArray(parsed.completedTodayIds)
        ? parsed.completedTodayIds.filter((id): id is string => typeof id === "string")
        : [];

    return {
      streakDays: streakAlive ? savedStreak : 0,
      lastPracticeDate: streakAlive ? lastDate : null,
      todayDate: today,
      completedTodayIds: completedToday,
    };
  } catch {
    return fallback;
  }
}
const YogaPoseCard: React.FC<{
  pose: YogaPose;
  completed: boolean;
  onComplete: (poseId: string) => void;
}> = ({ pose, completed, onComplete }) => {
  const [secondsLeft, setSecondsLeft] = useState(pose.durationSec);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(completed);
  const [imgFailed, setImgFailed] = useState(false);

  React.useEffect(() => {
    if (completed) setDone(true);
  }, [completed]);

  React.useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setDone(true);
          onComplete(pose.id);
          playSoftChime(587.33, 1.1, 0.13);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, onComplete, pose.id]);

  const reset = () => {
    setRunning(false);
    setDone(false);
    setSecondsLeft(pose.durationSec);
  };

  const formatTimer = (s: number) =>
    `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  return (
    <article className="glass-panel rounded-2xl overflow-hidden flex flex-col justify-between">
      <div>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-indigo-50 via-blue-50 to-violet-50">
          {pose.image && !imgFailed ? (
            <img
              src={pose.image}
              alt={`${pose.name} (${pose.sanskrit}) wellness illustration`}
              width={800}
              height={600}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : pose.artworkKey ? (
            <YogaPoseArtwork
              artworkKey={pose.artworkKey}
              title={pose.name}
              sanskrit={pose.sanskrit}
              focusArea={pose.focusArea}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
              <span className="text-base font-bold text-indigo-900">{pose.name}</span>
              <span className="mt-1 text-xs text-indigo-600">{pose.sanskrit}</span>
            </div>
          )}
        </div>

        <div className="p-5 space-y-3">
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {pose.sanskrit} · {pose.focusArea} · {pose.level} · {pose.durationSec}s
            </p>
            <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              {pose.name}
            </h3>
            <p className="mt-1 text-xs font-medium text-indigo-700 dark:text-indigo-300">
              {pose.benefit}
            </p>
          </div>

          <p className="flex items-start gap-2 rounded-xl bg-indigo-50/75 dark:bg-indigo-950/40 px-3 py-2 text-xs text-indigo-900 dark:text-indigo-200">
            <Wind className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{pose.breathCue}</span>
          </p>

          <ol className="space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 list-decimal pl-4">
            {pose.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      </div>

      {/* Built-in Pose Timer */}
      <div className="border-t border-slate-200/70 dark:border-slate-700/70 bg-white/60 dark:bg-slate-900/60 px-5 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
            {formatTimer(secondsLeft)}
          </span>
          {done && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Done
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!done && !running && (
            <button
              type="button"
              onClick={() => {
                setDone(true);
                onComplete(pose.id);
                playSoftChime(587.33, 0.85, 0.11);
              }}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer whitespace-nowrap"
            >
              Mark Done
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (done) {
                setSecondsLeft(pose.durationSec);
                setDone(false);
                setRunning(true);
              } else {
                setRunning((r) => !r);
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
          >
            {running ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
            {running ? "Pause" : done ? "Repeat" : "Start"}
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label={`Reset ${pose.name} timer`}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
};

export const CareHub: React.FC<CareHubProps> = ({
  journalEntries,
  onAddJournal,
  onDeleteJournal,
  reminders,
  onUpdateReminders,
  onSendCarePreview,
}) => {
  const [activeTab, setActiveTab] = useState<CareTab>("journal");

  // Private Journal state
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [gratitude, setGratitude] = useState("");
  const [promptIdx, setPromptIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [moodFilter, setMoodFilter] = useState<EmotionLabel | "All">("All");
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);

  // Yoga & Exercises filter, search, and persistent daily pose streak state
  const [yogaCategory, setYogaCategory] = useState<YogaCategory | "all">("all");
  const [activeRoutine, setActiveRoutine] = useState<YogaRoutineId>("all");
  const [yogaLevel, setYogaLevel] = useState<"all" | "Gentle" | "Beginner">("all");
  const [yogaSearch, setYogaSearch] = useState("");
  const [yogaStreak, setYogaStreak] = useState<YogaStreakState>(() =>
    loadYogaStreakState()
  );
  const yogaLibraryRef = React.useRef<HTMLDivElement>(null);

  const completedPoseIds = yogaStreak.completedTodayIds;
  const todaysPose = useMemo(() => getTodaysFeaturedPose(), []);
  const todaysPoseDone = completedPoseIds.includes(todaysPose.id);

  const practicedSecondsToday = useMemo(
    () =>
      completedPoseIds.reduce((sum, id) => {
        const match = YOGA_POSES.find((p) => p.id === id);
        return sum + (match?.durationSec ?? 0);
      }, 0),
    [completedPoseIds]
  );

  const dailyGoalPct = Math.min(
    100,
    Math.round((completedPoseIds.length / DAILY_POSE_GOAL) * 100)
  );

  const handleMarkPoseComplete = React.useCallback((poseId: string) => {
    setYogaStreak((prev) => {
      const today = getLocalDateKey();
      const yesterday = getYesterdayDateKey();
      const currentTodayIds = prev.todayDate === today ? prev.completedTodayIds : [];
      if (currentTodayIds.includes(poseId)) return prev;

      const nextCompleted = [...currentTodayIds, poseId];
      let nextStreakDays = prev.streakDays;
      if (prev.lastPracticeDate !== today) {
        nextStreakDays =
          prev.lastPracticeDate === yesterday ? prev.streakDays + 1 : 1;
      }

      const nextState: YogaStreakState = {
        streakDays: nextStreakDays,
        lastPracticeDate: today,
        todayDate: today,
        completedTodayIds: nextCompleted,
      };

      try {
        window.localStorage.setItem(
          YOGA_STREAK_STORAGE_KEY,
          JSON.stringify(nextState)
        );
      } catch {
        // ignore storage quota failures
      }
      return nextState;
    });
  }, []);

  const handleOpenYogaLibrary = React.useCallback(
    (options?: { routine?: YogaRoutineId; search?: string }) => {
      setActiveTab("yoga");
      setActiveRoutine(options?.routine ?? "all");
      setYogaCategory("all");
      setYogaLevel("all");
      setYogaSearch(options?.search ?? "");
      window.setTimeout(() => {
        yogaLibraryRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 60);
    },
    []
  );

  const visiblePoses = useMemo(() => {
    let baseList: YogaPose[] = YOGA_POSES;

    if (activeRoutine !== "all") {
      const routine = GUIDED_ROUTINES.find((r) => r.id === activeRoutine);
      if (routine) {
        baseList = routine.poseIds
          .map((id) => YOGA_POSES.find((p) => p.id === id))
          .filter((p): p is YogaPose => Boolean(p));
      }
    } else if (yogaCategory !== "all") {
      baseList = YOGA_POSES.filter((p) => p.category === yogaCategory);
    }

    if (yogaLevel !== "all") {
      baseList = baseList.filter((p) => p.level === yogaLevel);
    }

    const q = yogaSearch.trim().toLowerCase();
    if (q) {
      baseList = baseList.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sanskrit.toLowerCase().includes(q) ||
          p.focusArea.toLowerCase().includes(q) ||
          p.benefit.toLowerCase().includes(q) ||
          p.breathCue.toLowerCase().includes(q)
      );
    }

    return baseList;
  }, [activeRoutine, yogaCategory, yogaLevel, yogaSearch]);

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !gratitude.trim()) return;

    const combined = `${title} ${content} ${gratitude}`.trim();
    const triage = analyzeSentiment(combined);

    const entry: JournalEntry = {
      id: `journal-${Date.now()}`,
      title: title.trim() || "Personal Reflection",
      content: content.trim(),
      gratitude: gratitude.trim(),
      emotion: triage.primaryEmotion,
      confidence: triage.scores[0]?.confidence ?? 70,
      createdAt: Date.now(),
    };

    onAddJournal(entry);
    setTitle("");
    setContent("");
    setGratitude("");
  };

  const filteredJournal = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journalEntries.filter((entry) => {
      if (moodFilter !== "All" && entry.emotion !== moodFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q) ||
        entry.gratitude.toLowerCase().includes(q) ||
        entry.emotion.toLowerCase().includes(q)
      );
    });
  }, [journalEntries, searchQuery, moodFilter]);

  const handleToggleReminder = async () => {
    const nextEnabled = !reminders.enabled;
    onUpdateReminders({ ...reminders, enabled: nextEnabled });

    if (nextEnabled) {
      if (typeof window !== "undefined" && "Notification" in window) {
        try {
          const perm = await Notification.requestPermission();
          if (perm === "granted") {
            setReminderFeedback(
              `Daily check-in reminder scheduled for ${reminders.time}. Browser notifications enabled.`
            );
            return;
          }
        } catch {
          // ignore
        }
      }
      setReminderFeedback(
        `Daily check-in reminder saved for ${reminders.time}. You'll see a gentle in-app reminder banner when Moodverse is open.`
      );
    } else {
      setReminderFeedback("Daily check-in reminders paused.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Personal Care Suite · 100% Free &amp; Private Storage
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Journal, Yoga &amp; Reminders
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Reflect privately with automatic mood tagging, release body tension with guided
            poses, and set gentle daily check-in reminders.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/75 p-1 self-start sm:self-auto">
          {(
            [
              { id: "journal", label: "Private Journal" },
              { id: "yoga", label: `Yoga Library (${YOGA_POSES.length})` },
              { id: "reminders", label: "Daily Reminders" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* FEATURED DAILY YOGA SPOTLIGHT & TODAY'S POSE STREAK */}
      <section
        aria-label="Featured Daily Yoga and pose streak progress"
        className="glass-panel rounded-2xl overflow-hidden"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Today's Featured Pose Watercolor Preview */}
          <div className="relative aspect-[4/3] lg:aspect-auto lg:col-span-4 bg-white overflow-hidden">
            {todaysPose.image ? (
              <img
                src={todaysPose.image}
                alt={`Daily Yoga featured pose: ${todaysPose.name} (${todaysPose.sanskrit})`}
                width={800}
                height={600}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : todaysPose.artworkKey ? (
              <YogaPoseArtwork
                artworkKey={todaysPose.artworkKey}
                title={todaysPose.name}
                sanskrit={todaysPose.sanskrit}
                focusArea={todaysPose.focusArea}
              />
            ) : null}
          </div>

          {/* Streak Progress & Direct Links to Yoga Library */}
          <div className="p-5 sm:p-6 lg:col-span-8 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
                  Daily Yoga · Today&apos;s Pose · {todaysPose.sanskrit} · {todaysPose.durationSec}s
                </p>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                  <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {yogaStreak.streakDays}{" "}
                    {yogaStreak.streakDays === 1 ? "day" : "days"} pose streak
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {todaysPose.name}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Focus: {todaysPose.focusArea}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {todaysPose.benefit} — {todaysPose.breathCue}.
              </p>
            </div>

            {/* Today's Pose Streak Progress Bar */}
            <div className="space-y-2.5 border-y border-slate-200/70 dark:border-slate-700/70 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Today&apos;s Pose Goal
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {completedPoseIds.length}/{DAILY_POSE_GOAL} poses
                  {practicedSecondsToday > 0
                    ? ` · ${Math.max(1, Math.round(practicedSecondsToday / 60))} min practiced`
                    : " · Start 1 pose to keep your streak"}
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Today's yoga pose goal progress"
                aria-valuenow={Math.min(completedPoseIds.length, DAILY_POSE_GOAL)}
                aria-valuemin={0}
                aria-valuemax={DAILY_POSE_GOAL}
                className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500 transition-[width] duration-300 ease-out"
                  style={{ width: `${dailyGoalPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  {[1, 2, 3].map((step) => {
                    const reached = completedPoseIds.length >= step;
                    return (
                      <span
                        key={step}
                        className={`inline-flex items-center gap-1 ${
                          reached
                            ? "font-semibold text-emerald-700 dark:text-emerald-300"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <CheckCircle2
                          className={`h-3.5 w-3.5 ${
                            reached ? "opacity-100" : "opacity-35"
                          }`}
                          aria-hidden="true"
                        />
                        Pose {step}
                      </span>
                    );
                  })}
                </div>

                {completedPoseIds.length >= DAILY_POSE_GOAL ? (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Daily pose goal complete
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    {DAILY_POSE_GOAL - completedPoseIds.length} more to reach daily goal
                  </span>
                )}
              </div>
            </div>

            {/* Links to Yoga Library & Quick Routines */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenYogaLibrary()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
                >
                  <span>
                    {activeTab === "yoga"
                      ? `Browse All ${YOGA_POSES.length} Poses`
                      : `Open Yoga Library (${YOGA_POSES.length})`}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleOpenYogaLibrary({ search: todaysPose.name })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 whitespace-nowrap cursor-pointer"
                >
                  {todaysPoseDone ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Repeat Today&apos;s Pose</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      <span>Practice Today&apos;s Pose</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={() => handleOpenYogaLibrary({ routine: "desk" })}
                  className="font-medium hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
                >
                  Desk Relief
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => handleOpenYogaLibrary({ routine: "sleep" })}
                  className="font-medium hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
                >
                  Sleep Wind-Down
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => handleOpenYogaLibrary({ routine: "anxiety" })}
                  className="font-medium hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
                >
                  Somatic Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TAB 1: PRIVATE JOURNAL */}
      {activeTab === "journal" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Write Entry Form */}
          <form
            onSubmit={handleSaveJournal}
            className="glass-panel rounded-2xl p-6 lg:col-span-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BookHeart className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                New Private Entry
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Auto mood-tagged
              </span>
            </div>

            <div>
              <label
                htmlFor="journal-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Entry Title
              </label>
              <input
                id="journal-title"
                type="text"
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Quiet thoughts after a long day"
                className="mt-1.5 w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="journal-body"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                What&apos;s on your mind?
              </label>
              <textarea
                id="journal-body"
                rows={5}
                maxLength={5000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write without filtering. Your journal stays privately inside your account."
                className="mt-1.5 w-full resize-none rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
            </div>

            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-500/15 p-3.5 border border-indigo-100 dark:border-indigo-500/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                  Gratitude Prompt
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPromptIdx((i) => (i + 1) % GRATITUDE_PROMPTS.length)
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Next prompt
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {GRATITUDE_PROMPTS[promptIdx]}
              </p>
              <input
                type="text"
                maxLength={600}
                value={gratitude}
                onChange={(e) => setGratitude(e.target.value)}
                placeholder="One small thing I'm grateful for..."
                className="w-full rounded-lg border border-indigo-200/80 dark:border-indigo-500/30 bg-white dark:bg-slate-900/80 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={!content.trim() && !gratitude.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Save Private Entry
            </button>
          </form>

          {/* Saved Entries List & Search */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-7 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search journal entries or emotions..."
                  className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 pl-10 pr-4 py-2 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                />
              </div>

              <select
                value={moodFilter}
                onChange={(e) =>
                  setMoodFilter(e.target.value as EmotionLabel | "All")
                }
                aria-label="Filter journal entries by emotion"
                className="rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-indigo-400 focus:outline-none"
              >
                <option value="All">All Moods ({journalEntries.length})</option>
                {ALL_EMOTIONS.map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
            </div>

            {filteredJournal.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No matching journal entries yet. Write your first reflection on the left.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {filteredJournal.map((entry) => {
                  const meta = EMOTION_META[entry.emotion];
                  return (
                    <div key={entry.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className={`font-semibold ${meta.textClass}`}>
                              {entry.emotion}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {new Date(entry.createdAt).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                          <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                            {entry.title}
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteJournal(entry.id)}
                          aria-label="Delete journal entry"
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {entry.content && (
                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {entry.content}
                        </p>
                      )}

                      {entry.gratitude && (
                        <p className="text-xs leading-relaxed text-indigo-800 dark:text-indigo-200 bg-indigo-50/70 dark:bg-indigo-500/15 rounded-lg px-3 py-2">
                          <span className="font-semibold">Gratitude: </span>
                          {entry.gratitude}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: YOGA & MINDFUL EXERCISES */}
      {activeTab === "yoga" && (
        <div ref={yogaLibraryRef} className="space-y-5 scroll-mt-24">
          {/* Guided Routine Presets, Search & Session Progress */}
          <section
            aria-label="Guided yoga routines, search, and category filters"
            className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Guided Yoga &amp; Body-Release Exercises ({YOGA_POSES.length})
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Pick a guided routine, filter by focus area, or search by body region (neck, hips, spine, sleep, calm).
                </p>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-indigo-700 dark:text-indigo-300 font-semibold">
                <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {completedPoseIds.length}/{YOGA_POSES.length} completed today
                </span>
              </div>
            </div>

            {/* Quick Guided Routines */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {GUIDED_ROUTINES.map((routine) => {
                const selected = activeRoutine === routine.id;
                const doneInRoutine = routine.poseIds.filter((id) =>
                  completedPoseIds.includes(id)
                ).length;
                return (
                  <button
                    key={routine.id}
                    type="button"
                    onClick={() => {
                      setActiveRoutine(routine.id);
                      if (routine.id !== "all") setYogaCategory("all");
                    }}
                    className={`min-h-[44px] rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 hover:border-indigo-300 dark:hover:border-indigo-500/60"
                    }`}
                  >
                    <p className="text-xs font-bold leading-snug">{routine.label}</p>
                    <p
                      className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                        selected
                          ? "text-indigo-100"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {routine.durationNote}
                      {doneInRoutine > 0 ? ` · ${doneInRoutine} done` : ""}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Search & Level Filter Bar */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={yogaSearch}
                  onChange={(e) => setYogaSearch(e.target.value)}
                  placeholder={`Search ${YOGA_POSES.length} poses by name, body area, or mood (e.g. neck, hips, sleep)...`}
                  aria-label="Search yoga poses and exercises"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 pl-10 pr-4 py-2 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                />
              </div>

              <div
                role="group"
                aria-label="Filter by intensity level"
                className="flex items-center gap-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/75 p-1 self-start sm:self-auto"
              >
                {(
                  [
                    { id: "all", label: "All Levels" },
                    { id: "Gentle", label: "Gentle" },
                    { id: "Beginner", label: "Beginner" },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setYogaLevel(lvl.id)}
                    className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      yogaLevel === lvl.id
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Focus Category Filters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {(
                [
                  { id: "all", label: "All Focus Areas", count: YOGA_POSES.length },
                  {
                    id: "restorative",
                    label: "Calm & Restorative",
                    count: YOGA_POSES.filter((p) => p.category === "restorative").length,
                  },
                  {
                    id: "mobility",
                    label: "Desk, Neck & Hips",
                    count: YOGA_POSES.filter((p) => p.category === "mobility").length,
                  },
                  {
                    id: "energy",
                    label: "Energy & Balance",
                    count: YOGA_POSES.filter((p) => p.category === "energy").length,
                  },
                  {
                    id: "breathwork",
                    label: "Somatic & Breath-Led",
                    count: YOGA_POSES.filter((p) => p.category === "breathwork").length,
                  },
                ] as const
              ).map((cat) => {
                const active = activeRoutine === "all" && yogaCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveRoutine("all");
                      setYogaCategory(cat.id);
                    }}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/75 text-indigo-800 dark:text-indigo-200"
                        : "border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:border-indigo-300"
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {(yogaSearch.trim() !== "" || yogaLevel !== "all" || activeRoutine !== "all" || yogaCategory !== "all") && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 dark:border-slate-700/60 pt-3 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">
                  Showing {visiblePoses.length} of {YOGA_POSES.length} practices
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoutine("all");
                    setYogaCategory("all");
                    setYogaLevel("all");
                    setYogaSearch("");
                  }}
                  className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline underline-offset-2 cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            )}
          </section>

          {/* Poses Grid */}
          {visiblePoses.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                No poses matched &ldquo;{yogaSearch}&rdquo; with your current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveRoutine("all");
                  setYogaCategory("all");
                  setYogaLevel("all");
                  setYogaSearch("");
                }}
                className="min-h-[44px] rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
              >
                Show All {YOGA_POSES.length} Poses
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
              {visiblePoses.map((pose) => (
                <YogaPoseCard
                  key={pose.id}
                  pose={pose}
                  completed={completedPoseIds.includes(pose.id)}
                  onComplete={handleMarkPoseComplete}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DAILY REMINDERS & FREE WELLNESS PROMISE */}
      {activeTab === "reminders" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Smart Daily Check-In Reminders */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-7 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Smart Check-In Reminders
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  A gentle daily nudge to pause, breathe, and log how you&apos;re feeling.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={reminders.enabled}
                onClick={() => void handleToggleReminder()}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  reminders.enabled ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    reminders.enabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="reminder-time"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Preferred Check-In Time
                </label>
                <input
                  id="reminder-time"
                  type="time"
                  value={reminders.time}
                  onChange={(e) =>
                    onUpdateReminders({ ...reminders, time: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 font-mono text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Cadence
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(["Daily", "Weekdays", "Twice Daily"] as const).map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() =>
                        onUpdateReminders({ ...reminders, frequency: freq })
                      }
                      className={`rounded-lg py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        reminders.frequency === freq
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/75 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                      }`}
                    >
                      {freq}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {reminderFeedback && (
              <p className="rounded-xl bg-indigo-50/80 dark:bg-indigo-500/15 px-3.5 py-2.5 text-xs leading-relaxed text-indigo-800 dark:text-indigo-200">
                {reminderFeedback}
              </p>
            )}

            {/* Daily 9:00 AM & 9:00 PM Caring Messages */}
            <div className="border-t border-slate-200/80 dark:border-slate-800 pt-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Daily 9 AM &amp; 9 PM Caring Messages
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Warm morning encouragement to be happy and evening comfort so you don&apos;t stress out.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <Sun className="h-4 w-4 text-amber-500" />
                      9:00 AM · Be Happy
                    </span>
                    <input
                      type="checkbox"
                      aria-label="Enable 9 AM morning care"
                      checked={reminders.morningCareEnabled !== false}
                      onChange={(e) =>
                        onUpdateReminders({
                          ...reminders,
                          morningCareEnabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-amber-500 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="time"
                      aria-label="Morning care message time"
                      value={reminders.morningTime || "09:00"}
                      onChange={(e) =>
                        onUpdateReminders({ ...reminders, morningTime: e.target.value })
                      }
                      className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-mono text-slate-800 dark:text-slate-100"
                    />
                    {onSendCarePreview && (
                      <button
                        type="button"
                        onClick={() => void onSendCarePreview("morning")}
                        className="h-8 px-2.5 rounded-lg border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                      >
                        Preview
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <Moon className="h-4 w-4 text-indigo-500" />
                      9:00 PM · Don&apos;t Stress
                    </span>
                    <input
                      type="checkbox"
                      aria-label="Enable 9 PM evening care"
                      checked={reminders.eveningCareEnabled !== false}
                      onChange={(e) =>
                        onUpdateReminders({
                          ...reminders,
                          eveningCareEnabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-indigo-600 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="time"
                      aria-label="Evening care message time"
                      value={reminders.eveningTime || "21:00"}
                      onChange={(e) =>
                        onUpdateReminders({ ...reminders, eveningTime: e.target.value })
                      }
                      className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-mono text-slate-800 dark:text-slate-100"
                    />
                    {onSendCarePreview && (
                      <button
                        type="button"
                        onClick={() => void onSendCarePreview("evening")}
                        className="h-8 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                      >
                        Preview
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 100% Free Self-Care & Private Support Card */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              100% Free Mental Wellness Sanctuary
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Every corner of Moodverse—including our human-hearted Voice Companions
              (Granny, Mom, Sister, Best Friend, Son, and Dad), AI Mood Scanner, Aura
              Chat, Thought Lab, peaceful VR rooms, 9 calming games, soundscapes, and
              private journaling—is 100% free with zero subscriptions or fees.
            </p>
            <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                Free 24/7 Human Crisis Helplines
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Need immediate human support? Free, confidential crisis lines are always
                available: call or text <strong>988</strong> (US/Canada), text{" "}
                <strong>HOME</strong> to <strong>741741</strong> (UK 85258 · Canada 686868), call{" "}
                <strong>14416</strong> or <strong>1800-599-0019</strong> (India Tele-MANAS / KIRAN),{" "}
                <strong>116 123</strong> (UK/Ireland), <strong>13 11 14</strong> (Australia), or visit{" "}
                <a
                  href="https://findahelpline.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-indigo-700 dark:text-indigo-300 underline underline-offset-2"
                >
                  findahelpline.com
                </a>{" "}
                for local helplines worldwide.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
