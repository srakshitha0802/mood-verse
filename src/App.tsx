import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CalendarCheck2,
  HeartPulse,
  MessageCircleHeart,
  Mic,
  Brain,
  Compass,
  Wind,
  Gamepad2,
  Headphones,
  BookOpenText,
  LayoutGrid,
  X,
  ScanFace,
  BellRing,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  AlertCircle,
  MailCheck,
  RefreshCw,
  BarChart3,
  Search,
  ChevronLeft,
  Sun,
  Moon,
  Award,
  Bell,
  Flame,
} from "lucide-react";
import { motion } from "motion/react";
import { onAuthStateChanged, User } from "firebase/auth";
import { playSoftChime, soundscapeEngine } from "./utils/soundEngine";
import {
  auth,
  refreshVerifiedStatus,
  resendVerificationEmail,
  signOutUser,
} from "./firebase";
import {
  AppNotification,
  CbtReframe,
  DailyUpdate,
  EmotionLabel,
  GameId,
  JournalEntry,
  ModuleId,
  MoodEntry,
  ReminderSettings,
  RewardEvent,
  UserProfile,
  VoiceSessionNote,
  WellnessAssessmentSession,
} from "./types";
import {
  addCbtReframe,
  addJournalEntry,
  addMoodEntry,
  addVoiceSessionNote,
  deleteAssessmentSessionCloud,
  ensureUserProfile,
  getTodayDateKey,
  recordDailyStreakReward,
  recordGameReward,
  removeCbtReframe,
  removeJournalEntry,
  removeMoodEntry,
  removeVoiceSessionNote,
  saveAssessmentSessionCloud,
  saveDailyUpdate,
  subscribeCbtReframes,
  subscribeDailyUpdates,
  subscribeJournalEntries,
  subscribeMoodEntries,
  subscribeRewardEvents,
  subscribeVoiceSessions,
  updateUserProfilePrefs,
} from "./utils/firestoreService";
import {
  deleteMongoVoiceSession,
  fetchMongoCbtReframes,
  fetchMongoDailyUpdates,
  fetchMongoJournalEntries,
  fetchMongoMoodEntries,
  fetchMongoRewardEvents,
  fetchMongoUserProfile,
  fetchMongoVoiceSessions,
  getMongoDbStatus,
  syncMongoUserProfile,
  syncMongoVoiceSession,
} from "./utils/mongoClient";
import {
  clearAllLocalAssessmentData,
  deleteAssessmentSessionLocal,
  loadAssessmentSessions,
} from "./utils/wellnessAssessmentEngine";
import {
  clearPersonalCalibrationSamples,
  setPersonalCalibrationConsent,
} from "./utils/ocularNeuralEngine";
import {
  DAILY_CHECKIN_POINTS,
  GAME_SESSION_POINTS,
  analyzeRecoveryAndNormalization,
  computeStreakSnapshot,
  getMilestoneBonusPoints,
} from "./utils/rewardsEngine";
import {
  buildCareCheckInCopy,
  buildDailyReminderCopy,
  DEFAULT_CARE_PREFS,
  deliverSystemNotification,
  loadCareNotificationPrefs,
  loadReadNotificationIds,
  saveCareNotificationPrefs,
  saveReadNotificationIds,
  shouldTriggerCareCheckIn,
  shouldTriggerDailyReminder,
  sortNotificationsNewestFirst,
} from "./utils/notificationEngine";
import { AuthScreen } from "./components/AuthScreen";
import { AccountPrivacyModal } from "./components/AccountPrivacyModal";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { applyModuleSeo } from "./utils/seo";

// Lazy-loaded modules for fast startup and split bundles
const moduleLoaders: Record<ModuleId, () => Promise<unknown>> = {
  daily: () => import("./components/DailyUpdates"),
  scanner: () => import("./components/MoodScanner"),
  insights: () => import("./components/WellnessInsights"),
  rewards: () => import("./components/RewardsHub"),
  checkin: () => import("./components/MoodCheckIn"),
  aura: () => import("./components/AuraChat"),
  voice: () => import("./components/VoiceCompanion"),
  psychology: () => import("./components/PsychologyLab"),
  vr: () => import("./components/VRRooms"),
  breathing: () => import("./components/BreathingStudio"),
  games: () => import("./components/ReliefGames"),
  soundscapes: () => import("./components/Soundscapes"),
  care: () => import("./components/CareHub"),
};

const DailyUpdates = lazy(() =>
  import("./components/DailyUpdates").then((m) => ({ default: m.DailyUpdates }))
);
const MoodScanner = lazy(() =>
  import("./components/MoodScanner").then((m) => ({ default: m.MoodScanner }))
);
const WellnessInsights = lazy(() =>
  import("./components/WellnessInsights").then((m) => ({
    default: m.WellnessInsights,
  }))
);
const RewardsHub = lazy(() =>
  import("./components/RewardsHub").then((m) => ({ default: m.RewardsHub }))
);
const MoodCheckIn = lazy(() =>
  import("./components/MoodCheckIn").then((m) => ({ default: m.MoodCheckIn }))
);
const AuraChat = lazy(() =>
  import("./components/AuraChat").then((m) => ({ default: m.AuraChat }))
);
const VoiceCompanion = lazy(() =>
  import("./components/VoiceCompanion").then((m) => ({
    default: m.VoiceCompanion,
  }))
);
const PsychologyLab = lazy(() =>
  import("./components/PsychologyLab").then((m) => ({ default: m.PsychologyLab }))
);
const VRRooms = lazy(() =>
  import("./components/VRRooms").then((m) => ({ default: m.VRRooms }))
);
const BreathingStudio = lazy(() =>
  import("./components/BreathingStudio").then((m) => ({
    default: m.BreathingStudio,
  }))
);
const ReliefGames = lazy(() =>
  import("./components/ReliefGames").then((m) => ({ default: m.ReliefGames }))
);
const Soundscapes = lazy(() =>
  import("./components/Soundscapes").then((m) => ({ default: m.Soundscapes }))
);
const CareHub = lazy(() =>
  import("./components/CareHub").then((m) => ({ default: m.CareHub }))
);
const CrisisModal = lazy(() =>
  import("./components/CrisisModal").then((m) => ({ default: m.CrisisModal }))
);
const CommandPalette = lazy(() =>
  import("./components/CommandPalette").then((m) => ({
    default: m.CommandPalette,
  }))
);
const AmbientFocusModal = lazy(() =>
  import("./components/AmbientFocusModal").then((m) => ({
    default: m.AmbientFocusModal,
  }))
);
const QuickResetModal = lazy(() =>
  import("./components/QuickResetModal").then((m) => ({
    default: m.QuickResetModal,
  }))
);
const NotificationCenterModal = lazy(() =>
  import("./components/NotificationCenterModal").then((m) => ({
    default: m.NotificationCenterModal,
  }))
);

type NavSectionId = "daily_care" | "support" | "sanctuary" | "personal";

interface NavItem {
  id: ModuleId;
  section: NavSectionId;
  label: string;
  shortLabel: string;
  breadcrumb: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_SECTIONS: Array<{ id: NavSectionId; title: string }> = [
  { id: "daily_care", title: "Daily Rhythm" },
  { id: "support", title: "Talk & Reflect" },
  { id: "sanctuary", title: "Breathe & Unwind" },
  { id: "personal", title: "Personal Space" },
];

const NAV_ITEMS: NavItem[] = [
  {
    id: "daily",
    section: "daily_care",
    label: "Home",
    shortLabel: "Home",
    breadcrumb: "Daily Rhythm · Home",
    icon: CalendarCheck2,
  },
  {
    id: "scanner",
    section: "daily_care",
    label: "Mood Scanner",
    shortLabel: "Scan",
    breadcrumb: "Mood Scanner",
    icon: ScanFace,
  },
  {
    id: "insights",
    section: "daily_care",
    label: "Wellness Insights",
    shortLabel: "Insights",
    breadcrumb: "Wellness Insights",
    icon: BarChart3,
  },
  {
    id: "rewards",
    section: "daily_care",
    label: "Streaks & Rewards",
    shortLabel: "Rewards",
    breadcrumb: "Streaks & Rewards",
    icon: Award,
  },
  {
    id: "checkin",
    section: "daily_care",
    label: "Mood Check-In",
    shortLabel: "Mood",
    breadcrumb: "Mood Check-In",
    icon: HeartPulse,
  },
  {
    id: "voice",
    section: "support",
    label: "Voice Companion",
    shortLabel: "Talk",
    breadcrumb: "Voice Companion",
    icon: Mic,
  },
  {
    id: "aura",
    section: "support",
    label: "Aura Chat",
    shortLabel: "Aura",
    breadcrumb: "Talk & Reflect · Quiet Written Chat",
    icon: MessageCircleHeart,
  },
  {
    id: "psychology",
    section: "support",
    label: "Thought Lab",
    shortLabel: "CBT Lab",
    breadcrumb: "Talk & Reflect · Gentle Reframes & Grounding",
    icon: Brain,
  },
  {
    id: "games",
    section: "sanctuary",
    label: "Relief Games",
    shortLabel: "Games",
    breadcrumb: "Breathe & Unwind · 9 Calming Games",
    icon: Gamepad2,
  },
  {
    id: "breathing",
    section: "sanctuary",
    label: "Breathing Studio",
    shortLabel: "Breathe",
    breadcrumb: "Breathe & Unwind · Guided Breathwork",
    icon: Wind,
  },
  {
    id: "vr",
    section: "sanctuary",
    label: "VR Sanctuaries",
    shortLabel: "VR",
    breadcrumb: "Breathe & Unwind · Peaceful 3D & 360° Rooms",
    icon: Compass,
  },
  {
    id: "soundscapes",
    section: "sanctuary",
    label: "Soundscapes",
    shortLabel: "Sounds",
    breadcrumb: "Breathe & Unwind · Soothing Ambient Audio",
    icon: Headphones,
  },
  {
    id: "care",
    section: "personal",
    label: "Journal & Care",
    shortLabel: "Journal",
    breadcrumb: "Personal Space · Private Journal, Yoga & Reminders",
    icon: BookOpenText,
  },
];

// Primary 4 thumb destinations + 5th "Menu" button in mobile app dock
const PRIMARY_MOBILE_TABS: ModuleId[] = ["daily", "scanner", "voice", "games"];
const VALID_MODULE_IDS = new Set<ModuleId>(NAV_ITEMS.map((item) => item.id));

function getInitialModule(): ModuleId {
  try {
    const param = new URLSearchParams(window.location.search).get(
      "module"
    ) as ModuleId | null;
    if (param && VALID_MODULE_IDS.has(param)) {
      return param;
    }
  } catch {
    // ignore URL parsing errors
  }
  return "daily";
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function clearLocalKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

const ModuleSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading view">
    <div className="h-8 w-52 rounded-xl bg-white/80" />
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="h-28 rounded-2xl bg-white/80" />
      <div className="h-28 rounded-2xl bg-white/80" />
      <div className="h-28 rounded-2xl bg-white/80 hidden lg:block" />
    </div>
    <div className="h-64 rounded-3xl bg-white/80" />
  </div>
);

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  const [activeModule, setActiveModule] = useState<ModuleId>(getInitialModule);
  const [selectedGameId, setSelectedGameId] = useState<GameId | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [crisisModalOpen, setCrisisModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [ambientModalOpen, setAmbientModalOpen] = useState(false);
  const [quickResetOpen, setQuickResetOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
  const [syncRetryTick, setSyncRetryTick] = useState(0);

  // Night Sanctuary / Daylight Theme
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem("moodverse_theme_v1") === "dark";
    } catch {
      return false;
    }
  });

  // Global persistent ambient audio & focus timer state
  const [ambientPlaying, setAmbientPlaying] = useState(() =>
    soundscapeEngine.isRunning()
  );
  const [timerDurationMin, setTimerDurationMin] = useState(10);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(10 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerCompletedMin, setTimerCompletedMin] = useState<number | null>(null);

  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  // Sync theme class on <html> and notify Expo Go native shell if running inside WebView
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    try {
      localStorage.setItem("moodverse_theme_v1", isDark ? "dark" : "light");
    } catch {
      // ignore
    }
    try {
      const bridge = (
        window as Window & {
          ReactNativeWebView?: { postMessage: (msg: string) => void };
        }
      ).ReactNativeWebView;
      bridge?.postMessage(JSON.stringify({ type: "MOODVERSE_THEME", isDark }));
    } catch {
      // ignore bridge errors
    }
  }, [isDark]);

  // Subscribe to global soundscapeEngine state
  useEffect(() => {
    return soundscapeEngine.subscribe(() => {
      setAmbientPlaying(soundscapeEngine.isRunning());
    });
  }, []);

  // Persistent Mindful Focus countdown across all screens
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerCompletedMin(timerDurationMin);
          playSoftChime(523.25, 1.2, 0.14);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerDurationMin]);

  // Verification banner state for newly created Email/Password accounts
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Synced (or local-first while awaiting email verification) data
  const [dailyUpdates, setDailyUpdates] = useState<DailyUpdate[]>([]);
  const [moodHistory, setMoodHistory] = useState<MoodEntry[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [cbtReframes, setCbtReframes] = useState<CbtReframe[]>([]);
  const [voiceSessions, setVoiceSessions] = useState<VoiceSessionNote[]>([]);
  const [rewardEvents, setRewardEvents] = useState<RewardEvent[]>([]);
  const [dailyUpdatesLoaded, setDailyUpdatesLoaded] = useState(false);
  const [rewardsLoaded, setRewardsLoaded] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [customNotifications, setCustomNotifications] = useState<AppNotification[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(
    () => new Set()
  );
  const [rewardToast, setRewardToast] = useState<{
    title: string;
    detail: string;
  } | null>(null);
  const [reminders, setReminders] = useState<ReminderSettings>({
    enabled: false,
    time: "20:00",
    frequency: "Daily",
    ...DEFAULT_CARE_PREFS,
  });
  const [dueReminderBanner, setDueReminderBanner] = useState<{
    title: string;
    body: string;
  } | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const autoClaimedDayRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showRewardToast = useCallback((title: string, detail: string) => {
    setRewardToast({ title, detail });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setRewardToast(null);
      toastTimerRef.current = null;
    }, 5200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setEmailVerified(Boolean(fbUser?.emailVerified));
      setAuthReady(true);
      setSyncError(null);
      setVerifyNotice(null);
      setDailyUpdatesLoaded(false);
      setRewardsLoaded(false);
      autoClaimedDayRef.current = null;
      if (!fbUser) {
        setProfile(null);
        setProfileReady(false);
        setDailyUpdates([]);
        setMoodHistory([]);
        setJournalEntries([]);
        setCbtReframes([]);
        setVoiceSessions([]);
        setRewardEvents([]);
        setCustomNotifications([]);
        setReadNotificationIds(new Set());
        setDueReminderBanner(null);
      } else {
        setReadNotificationIds(loadReadNotificationIds(fbUser.uid));
      }
    });
    return () => unsub();
  }, []);

  const currentUid = user?.uid ?? null;
  const currentUserRef = React.useRef<User | null>(user);
  currentUserRef.current = user;
  const firestoreFallbackRef = React.useRef(false);
  const hydratedFallbackUidRef = React.useRef<string | null>(null);

  const hydrateFromMongoAndLocal = useCallback(async (targetUid: string) => {
    firestoreFallbackRef.current = true;
    const localDaily = readLocalJson<DailyUpdate[]>(`mv_local_${targetUid}_daily`, []);
    const localMoods = readLocalJson<MoodEntry[]>(`mv_local_${targetUid}_moods`, []);
    const localJournals = readLocalJson<JournalEntry[]>(`mv_local_${targetUid}_journals`, []);
    const localCbt = readLocalJson<CbtReframe[]>(`mv_local_${targetUid}_cbt`, []);
    const localVoice = readLocalJson<VoiceSessionNote[]>(`mv_local_${targetUid}_voice`, []);
    const localRewards = readLocalJson<RewardEvent[]>(`mv_local_${targetUid}_rewards`, []);

    const [mDaily, mMoods, mJournals, mCbt, mRewards, mVoice, mProfile, mStatus] = await Promise.all([
      fetchMongoDailyUpdates().catch(() => null),
      fetchMongoMoodEntries().catch(() => null),
      fetchMongoJournalEntries().catch(() => null),
      fetchMongoCbtReframes().catch(() => null),
      fetchMongoRewardEvents().catch(() => null),
      fetchMongoVoiceSessions().catch(() => null),
      fetchMongoUserProfile().catch(() => null),
      getMongoDbStatus().catch(() => null),
    ]);

    if (currentUserRef.current?.uid !== targetUid) return;

    if (mProfile) {
      setProfile((prev) => {
        if (!prev) return prev;
        const merged: UserProfile = {
          ...prev,
          ...(typeof mProfile.wellnessGoal === "string" && mProfile.wellnessGoal
            ? { wellnessGoal: mProfile.wellnessGoal }
            : {}),
          ...(mProfile.preferredModality
            ? { preferredModality: mProfile.preferredModality }
            : {}),
          ...(mProfile.reminderEnabled !== undefined
            ? { reminderEnabled: Boolean(mProfile.reminderEnabled) }
            : {}),
          ...(typeof mProfile.reminderTime === "string"
            ? { reminderTime: mProfile.reminderTime }
            : {}),
          ...(mProfile.reminderFrequency
            ? { reminderFrequency: mProfile.reminderFrequency }
            : {}),
        };
        writeLocalJson(`mv_local_${targetUid}_profile`, merged);
        return merged;
      });
      setReminders((prev) => ({
        ...prev,
        ...(mProfile.reminderEnabled !== undefined
          ? { enabled: Boolean(mProfile.reminderEnabled) }
          : {}),
        ...(typeof mProfile.reminderTime === "string"
          ? { time: mProfile.reminderTime }
          : {}),
        ...(mProfile.reminderFrequency
          ? { frequency: mProfile.reminderFrequency }
          : {}),
      }));
    }

    const mergeByKey = <T,>(
      primary: T[] | null,
      secondary: T[],
      getKey: (item: T) => string,
      sortFn: (a: T, b: T) => number
    ): T[] => {
      const map = new Map<string, T>();
      for (const item of secondary) map.set(getKey(item), item);
      for (const item of primary ?? []) map.set(getKey(item), item);
      return Array.from(map.values()).sort(sortFn);
    };

    const mergedDaily = mergeByKey(
      mDaily,
      localDaily,
      (d) => d.dateKey,
      (a, b) => b.dateKey.localeCompare(a.dateKey)
    );
    const mergedMoods = mergeByKey(
      mMoods,
      localMoods,
      (m) => m.id,
      (a, b) => b.timestamp - a.timestamp
    );
    const mergedJournals = mergeByKey(
      mJournals,
      localJournals,
      (j) => j.id,
      (a, b) => b.createdAt - a.createdAt
    );
    const mergedCbt = mergeByKey(
      mCbt,
      localCbt,
      (c) => c.id,
      (a, b) => b.createdAt - a.createdAt
    );
    const mergedRewards = mergeByKey(
      mRewards,
      localRewards,
      (r) => r.id,
      (a, b) => b.createdAt - a.createdAt
    );

    const mergedVoice = mergeByKey(
      mVoice,
      localVoice,
      (v) => v.id,
      (a, b) => b.createdAt - a.createdAt
    );

    setDailyUpdates(mergedDaily);
    setMoodHistory(mergedMoods);
    setJournalEntries(mergedJournals);
    setCbtReframes(mergedCbt);
    setVoiceSessions(mergedVoice);
    setRewardEvents(mergedRewards);

    writeLocalJson(`mv_local_${targetUid}_daily`, mergedDaily);
    writeLocalJson(`mv_local_${targetUid}_moods`, mergedMoods);
    writeLocalJson(`mv_local_${targetUid}_journals`, mergedJournals);
    writeLocalJson(`mv_local_${targetUid}_cbt`, mergedCbt);
    writeLocalJson(`mv_local_${targetUid}_voice`, mergedVoice);
    writeLocalJson(`mv_local_${targetUid}_rewards`, mergedRewards);

    setDailyUpdatesLoaded(true);
    setRewardsLoaded(true);
    if (mStatus?.connected) {
      setSyncError(null);
    }
  }, []);

  // Bootstrap profile: Firestore when verified, instant local-first profile while awaiting verification
  useEffect(() => {
    const activeUser = currentUserRef.current;
    if (!authReady || !currentUid || !activeUser) return;
    let cancelled = false;
    const uid = currentUid;
    firestoreFallbackRef.current = false;
    hydratedFallbackUidRef.current = null;

    if (!emailVerified) {
      let initialGoal = "Build calm daily habits and emotional clarity";
      try {
        const pending = localStorage.getItem(`moodverse_pending_goal_${uid}`);
        if (pending?.trim()) initialGoal = pending.trim();
      } catch {
        // ignore
      }
      const localProfile = readLocalJson<UserProfile>(`mv_local_${uid}_profile`, {
        userId: uid,
        displayName:
          activeUser.displayName || activeUser.email?.split("@")[0] || "Moodverse Member",
        email: activeUser.email || "",
        photoURL: activeUser.photoURL || "",
        wellnessGoal: initialGoal,
        preferredModality: "empathetic",
        reminderEnabled: false,
        reminderTime: "20:00",
        reminderFrequency: "Daily",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      setProfile(localProfile);
      setDailyUpdates(readLocalJson<DailyUpdate[]>(`mv_local_${uid}_daily`, []));
      setMoodHistory(readLocalJson<MoodEntry[]>(`mv_local_${uid}_moods`, []));
      setJournalEntries(
        readLocalJson<JournalEntry[]>(`mv_local_${uid}_journals`, [])
      );
      setCbtReframes(readLocalJson<CbtReframe[]>(`mv_local_${uid}_cbt`, []));
      setVoiceSessions(
        readLocalJson<VoiceSessionNote[]>(`mv_local_${uid}_voice`, [])
      );
      setRewardEvents(readLocalJson<RewardEvent[]>(`mv_local_${uid}_rewards`, []));
      setDailyUpdatesLoaded(true);
      setRewardsLoaded(true);
      setReminders({
        enabled: Boolean(localProfile.reminderEnabled),
        time: localProfile.reminderTime || "20:00",
        frequency: localProfile.reminderFrequency || "Daily",
        ...loadCareNotificationPrefs(uid),
      });
      setProfileReady(true);
      return;
    }

    const bootstrap = async () => {
      try {
        const prof = await ensureUserProfile(activeUser);
        if (cancelled) return;

        // Seamlessly migrate any local records created before email verification
        const localDaily = readLocalJson<DailyUpdate[]>(`mv_local_${uid}_daily`, []);
        const localMoods = readLocalJson<MoodEntry[]>(`mv_local_${uid}_moods`, []);
        const localJournals = readLocalJson<JournalEntry[]>(`mv_local_${uid}_journals`, []);
        const localCbt = readLocalJson<CbtReframe[]>(`mv_local_${uid}_cbt`, []);
        const localVoice = readLocalJson<VoiceSessionNote[]>(`mv_local_${uid}_voice`, []);
        const localRewards = readLocalJson<RewardEvent[]>(`mv_local_${uid}_rewards`, []);

        if (
          localDaily.length ||
          localMoods.length ||
          localJournals.length ||
          localCbt.length ||
          localVoice.length ||
          localRewards.length
        ) {
          await Promise.allSettled([
            ...localDaily.map((d) =>
              saveDailyUpdate(uid, {
                dateKey: d.dateKey,
                mood: d.mood,
                energyLevel: d.energyLevel,
                sleepHours: d.sleepHours,
                hydrationCups: d.hydrationCups,
                mindfulMinutes: d.mindfulMinutes,
                habits: d.habits,
                intention: d.intention,
                reflection: d.reflection,
              })
            ),
            ...localMoods.map((m) => addMoodEntry(uid, m)),
            ...localJournals.map((j) => addJournalEntry(uid, j)),
            ...localCbt.map((c) =>
              addCbtReframe(uid, {
                automaticThought: c.automaticThought,
                distortion: c.distortion,
                balancedThought: c.balancedThought,
                distressBefore: c.distressBefore,
                distressAfter: c.distressAfter,
              })
            ),
            ...localVoice.map((v) =>
              addVoiceSessionNote(uid, {
                modality: v.modality,
                voiceName: v.voiceName,
                durationSec: v.durationSec,
                transcriptSummary: v.transcriptSummary,
              })
            ),
            ...localRewards
              .filter((r) => r.eventType === "daily")
              .map((r) => recordDailyStreakReward(uid, r.dateKey, r.streakDay)),
            ...localRewards
              .filter((r) => r.eventType === "game" && r.gameId)
              .map((r) =>
                recordGameReward(
                  uid,
                  r.dateKey,
                  r.gameId!,
                  r.label.replace(/^Played\s+/i, "").replace(/\s*\(\+5 pts\)$/i, "") ||
                    r.gameId!,
                  r.streakDay
                )
              ),
          ]);
          clearLocalKey(`mv_local_${uid}_daily`);
          clearLocalKey(`mv_local_${uid}_moods`);
          clearLocalKey(`mv_local_${uid}_journals`);
          clearLocalKey(`mv_local_${uid}_cbt`);
          clearLocalKey(`mv_local_${uid}_appts`);
          clearLocalKey(`mv_local_${uid}_voice`);
          clearLocalKey(`mv_local_${uid}_rewards`);
          clearLocalKey(`mv_local_${uid}_profile`);
        }

        if (cancelled) return;
        setProfile(prof);
        setReminders({
          enabled: Boolean(prof.reminderEnabled),
          time: prof.reminderTime || "20:00",
          frequency: prof.reminderFrequency || "Daily",
          ...loadCareNotificationPrefs(uid),
        });
        setProfileReady(true);
      } catch (err: unknown) {
        if (!cancelled) {
          const savedLocalProfile = readLocalJson<UserProfile | null>(
            `mv_local_${uid}_profile`,
            null
          );
          const fallbackProfile: UserProfile = savedLocalProfile ?? {
            userId: uid,
            displayName:
              activeUser.displayName || activeUser.email?.split("@")[0] || "Moodverse Member",
            email: activeUser.email || "",
            photoURL: activeUser.photoURL || "",
            wellnessGoal: "Build calm daily habits and emotional clarity",
            preferredModality: "empathetic",
            reminderEnabled: false,
            reminderTime: "20:00",
            reminderFrequency: "Daily",
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          setProfile((prev) => prev ?? fallbackProfile);
          setReminders({
            enabled: Boolean(fallbackProfile.reminderEnabled),
            time: fallbackProfile.reminderTime || "20:00",
            frequency: fallbackProfile.reminderFrequency || "Daily",
            ...loadCareNotificationPrefs(uid),
          });
          hydratedFallbackUidRef.current = uid;
          void hydrateFromMongoAndLocal(uid);
          const msg = err instanceof Error ? err.message : "";
          setSyncError(
            msg.includes("permission-denied") || msg.includes("Missing or insufficient permissions")
              ? null
              : "Using MongoDB & local sync while cloud Firestore reconnects."
          );
          setProfileReady(true);
        }
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [authReady, currentUid, emailVerified, syncRetryTick, hydrateFromMongoAndLocal]);

  // Real-time Firestore listeners once auth, email verification & profile are ready
  useEffect(() => {
    if (!authReady || !currentUid || !emailVerified || !profileReady) return;
    let active = true;
    const uid = currentUid;
    const handleSubError = () => {
      if (!active) return;
      firestoreFallbackRef.current = true;
      if (hydratedFallbackUidRef.current !== uid) {
        hydratedFallbackUidRef.current = uid;
        void hydrateFromMongoAndLocal(uid);
      }
    };

    const unsubs = [
      subscribeDailyUpdates(
        uid,
        (items) => {
          if (!active) return;
          setDailyUpdates(items);
          setDailyUpdatesLoaded(true);
        },
        handleSubError
      ),
      subscribeMoodEntries(
        uid,
        (items) => {
          if (active) setMoodHistory(items);
        },
        handleSubError
      ),
      subscribeJournalEntries(
        uid,
        (items) => {
          if (active) setJournalEntries(items);
        },
        handleSubError
      ),
      subscribeCbtReframes(
        uid,
        (items) => {
          if (active) setCbtReframes(items);
        },
        handleSubError
      ),
      subscribeVoiceSessions(
        uid,
        (items) => {
          if (active) setVoiceSessions(items);
        },
        handleSubError
      ),
      subscribeRewardEvents(
        uid,
        (items) => {
          if (!active) return;
          setRewardEvents(items);
          setRewardsLoaded(true);
        },
        handleSubError
      ),
    ];

    return () => {
      active = false;
      unsubs.forEach((u) => {
        try {
          u();
        } catch {
          // Ignore already-closed listener teardown errors
        }
      });
    };
  }, [authReady, currentUid, emailVerified, profileReady, syncRetryTick, hydrateFromMongoAndLocal]);

  const todayKey = getTodayDateKey();
  const todayUpdate = useMemo(
    () => dailyUpdates.find((u) => u.dateKey === todayKey) ?? null,
    [dailyUpdates, todayKey]
  );

  const latestMood: EmotionLabel =
    todayUpdate?.mood ?? moodHistory[0]?.detectedEmotion ?? "Calm";

  const streakSnapshot = useMemo(
    () => computeStreakSnapshot(rewardEvents, dailyUpdates, todayKey),
    [rewardEvents, dailyUpdates, todayKey]
  );

  const recoverySummary = useMemo(
    () =>
      analyzeRecoveryAndNormalization({
        rewardEvents,
        dailyUpdates,
        moodHistory,
        journalEntries,
        cbtReframes,
        voiceSessions,
        todayKey,
      }),
    [
      rewardEvents,
      dailyUpdates,
      moodHistory,
      journalEntries,
      cbtReframes,
      voiceSessions,
      todayKey,
    ]
  );

  const currentMemberName =
    profile?.displayName ||
    user?.displayName ||
    user?.email?.split("@")[0] ||
    "Member";

  const pushLiveNotification = useCallback(
    (entry: Omit<AppNotification, "read">) => {
      setCustomNotifications((prev) => {
        if (prev.some((n) => n.id === entry.id)) return prev;
        return [{ ...entry, read: false }, ...prev].slice(0, 40);
      });
    },
    []
  );

  const notifications = useMemo<AppNotification[]>(() => {
    const derivedFromRewards: AppNotification[] = rewardEvents
      .slice(0, 12)
      .map((ev) => {
        if (ev.eventType === "milestone") {
          return {
            id: `reward-${ev.id}`,
            kind: "milestone_bonus",
            title: `Day ${ev.streakDay} Extra Milestone Unlocked!`,
            body: `You earned +${ev.points} extra bonus points for maintaining a ${ev.streakDay}-day Moodverse streak.`,
            createdAt: ev.createdAt,
            read: readNotificationIds.has(`reward-${ev.id}`),
            actionLabel: "View Rewards",
            targetModule: "rewards",
            pointsDelta: ev.points,
          };
        }
        if (ev.eventType === "game") {
          return {
            id: `reward-${ev.id}`,
            kind: "game_reward",
            title: ev.label,
            body: `Stress-relief play boosts your interactivity and emotional normalization score.`,
            createdAt: ev.createdAt,
            read: readNotificationIds.has(`reward-${ev.id}`),
            actionLabel: "Recovery Hub",
            targetModule: "rewards",
            pointsDelta: ev.points,
          };
        }
        return {
          id: `reward-${ev.id}`,
          kind: "streak_reward",
          title: `Day ${ev.streakDay} Daily Streak Logged`,
          body: `Earned +${DAILY_CHECKIN_POINTS} daily point on ${ev.dateKey}. Showing up daily keeps your nervous system steady.`,
          createdAt: ev.createdAt,
          read: readNotificationIds.has(`reward-${ev.id}`),
          actionLabel: "View Streak",
          targetModule: "rewards",
          pointsDelta: ev.points,
        };
      });

    const merged = new Map<string, AppNotification>();
    for (const item of [...customNotifications, ...derivedFromRewards]) {
      merged.set(item.id, {
        ...item,
        read: item.read || readNotificationIds.has(item.id),
      });
    }
    return sortNotificationsNewestFirst(Array.from(merged.values()));
  }, [customNotifications, rewardEvents, readNotificationIds]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleMarkNotificationRead = useCallback(
    (id: string) => {
      if (!user) return;
      setReadNotificationIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        saveReadNotificationIds(user.uid, next);
        return next;
      });
    },
    [user]
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    if (!user) return;
    setReadNotificationIds((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.id));
      saveReadNotificationIds(user.uid, next);
      return next;
    });
  }, [user, notifications]);

  const handleClaimDailyReward = useCallback(async () => {
    if (!user || streakSnapshot.claimedToday || claimingDaily) return;
    setClaimingDaily(true);
    const activeUid = user.uid;
    const nextDay = streakSnapshot.nextClaimStreakDay;
    const bonus = getMilestoneBonusPoints(nextDay);
    try {
      if (!emailVerified) {
        const nowTs = Date.now();
        const dailyEv: RewardEvent = {
          id: `daily-${todayKey}`,
          dateKey: todayKey,
          eventType: "daily",
          points: DAILY_CHECKIN_POINTS,
          streakDay: nextDay,
          label: `Day ${nextDay} Daily Check-In (+${DAILY_CHECKIN_POINTS} pt)`,
          createdAt: nowTs,
        };
        const created: RewardEvent[] = [dailyEv];
        if (bonus > 0) {
          created.unshift({
            id: `milestone-${todayKey}`,
            dateKey: todayKey,
            eventType: "milestone",
            points: bonus,
            streakDay: nextDay,
            label: `Day ${nextDay} Milestone Extra Reward (+${bonus} pts)`,
            createdAt: nowTs + 1,
          });
        }
        setRewardEvents((prev) => {
          if (prev.some((e) => e.id === dailyEv.id)) return prev;
          const next = [...created, ...prev].sort(
            (a, b) => b.createdAt - a.createdAt
          );
          writeLocalJson(`mv_local_${activeUid}_rewards`, next);
          return next;
        });
        playSoftChime(bonus > 0 ? 659.25 : 523.25, 0.9, 0.12);
        showRewardToast(
          bonus > 0
            ? `Day ${nextDay} Milestone! +${DAILY_CHECKIN_POINTS + bonus} pts`
            : `Day ${nextDay} Streak Active · +${DAILY_CHECKIN_POINTS} pt`,
          bonus > 0
            ? `Extra +${bonus} milestone reward unlocked on top of your daily +1!`
            : `Keep coming back daily—extra milestone bonus unlocks every 10th day.`
        );
        if (bonus > 0) {
          void deliverSystemNotification(
            `Day ${nextDay} Milestone Unlocked!`,
            `You earned +1 daily point plus +${bonus} extra milestone points on Moodverse.`,
            `moodverse-milestone-${todayKey}`
          );
        }
        return;
      }

      const res = await recordDailyStreakReward(activeUid, todayKey, nextDay);
      if (res.createdEvents && res.createdEvents.length > 0) {
        firestoreFallbackRef.current = true;
        setRewardEvents((prev) => {
          const map = new Map(prev.map((e) => [e.id, e]));
          for (const ev of res.createdEvents ?? []) {
            if (!map.has(ev.id)) map.set(ev.id, ev);
          }
          const next = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
          writeLocalJson(`mv_local_${activeUid}_rewards`, next);
          return next;
        });
      }
      if (res.dailyAwarded) {
        playSoftChime(res.milestoneBonus > 0 ? 659.25 : 523.25, 0.9, 0.12);
        showRewardToast(
          res.milestoneBonus > 0
            ? `Day ${nextDay} Milestone! +${DAILY_CHECKIN_POINTS + res.milestoneBonus} pts`
            : `Day ${nextDay} Streak Active · +${DAILY_CHECKIN_POINTS} pt`,
          res.milestoneBonus > 0
            ? `Extra +${res.milestoneBonus} milestone reward unlocked on top of your daily +1!`
            : `Your daily streak is active. Play a relief game for +${GAME_SESSION_POINTS} pts.`
        );
        if (res.milestoneBonus > 0) {
          void deliverSystemNotification(
            `Day ${nextDay} Milestone Unlocked!`,
            `You earned +1 daily point plus +${res.milestoneBonus} extra milestone points on Moodverse.`,
            `moodverse-milestone-${todayKey}`
          );
        }
      }
    } catch {
      const dailyId = `daily-${todayKey}`;
      const bonus = getMilestoneBonusPoints(nextDay);
      const milestoneId = `milestone-${todayKey}-d${nextDay}`;
      const now = Date.now();
      let awardedLocally = false;
      setRewardEvents((prev) => {
        if (prev.some((e) => e.id === dailyId)) return prev;
        awardedLocally = true;
        const added: RewardEvent[] = [
          {
            id: dailyId,
            dateKey: todayKey,
            eventType: "daily",
            points: DAILY_CHECKIN_POINTS,
            streakDay: nextDay,
            label: `Day ${nextDay} App Streak (+${DAILY_CHECKIN_POINTS} pt)`,
            createdAt: now,
          },
        ];
        if (bonus > 0) {
          added.push({
            id: milestoneId,
            dateKey: todayKey,
            eventType: "milestone",
            points: bonus,
            streakDay: nextDay,
            label: `Day ${nextDay} Milestone Bonus (+${bonus} pts)`,
            createdAt: now + 1,
          });
        }
        const next = [...added, ...prev].sort((a, b) => b.createdAt - a.createdAt);
        writeLocalJson(`mv_local_${activeUid}_rewards`, next);
        return next;
      });
      if (awardedLocally) {
        playSoftChime(bonus > 0 ? 659.25 : 523.25, 0.9, 0.12);
        showRewardToast(
          bonus > 0
            ? `Day ${nextDay} Milestone! +${DAILY_CHECKIN_POINTS + bonus} pts`
            : `Day ${nextDay} Streak Active · +${DAILY_CHECKIN_POINTS} pt`,
          bonus > 0
            ? `Extra +${bonus} milestone reward unlocked on top of your daily +1!`
            : `Your daily streak is active. Play a relief game for +${GAME_SESSION_POINTS} pts.`
        );
      }
    } finally {
      setClaimingDaily(false);
    }
  }, [
    user,
    emailVerified,
    todayKey,
    streakSnapshot.claimedToday,
    streakSnapshot.nextClaimStreakDay,
    claimingDaily,
    showRewardToast,
  ]);

  const handleClaimGameReward = useCallback(
    async (gameId: GameId, gameLabel: string): Promise<boolean> => {
      if (!user || streakSnapshot.gamesClaimedToday.includes(gameId)) {
        return false;
      }
      const activeUid = user.uid;
      const streakDay = Math.max(
        1,
        streakSnapshot.currentStreak || streakSnapshot.nextClaimStreakDay
      );
      try {
        if (!emailVerified) {
          const eventId = `game-${todayKey}-${gameId}`;
          const ev: RewardEvent = {
            id: eventId,
            dateKey: todayKey,
            eventType: "game",
            points: GAME_SESSION_POINTS,
            streakDay,
            gameId,
            label: `Played ${gameLabel} (+${GAME_SESSION_POINTS} pts)`,
            createdAt: Date.now(),
          };
          let added = false;
          setRewardEvents((prev) => {
            if (prev.some((e) => e.id === eventId)) return prev;
            added = true;
            const next = [ev, ...prev].sort((a, b) => b.createdAt - a.createdAt);
            writeLocalJson(`mv_local_${activeUid}_rewards`, next);
            return next;
          });
          if (added) {
            playSoftChime(587.33, 0.85, 0.12);
            showRewardToast(
              `+${GAME_SESSION_POINTS} Game Reward Earned`,
              `Played ${gameLabel} — added to your interactivity & calm recovery score.`
            );
          }
          return added;
        }

        const awarded = await recordGameReward(
          activeUid,
          todayKey,
          gameId,
          gameLabel,
          streakDay
        );
        if (awarded) {
          const eventId = `game-${todayKey}-${gameId}`;
          setRewardEvents((prev) => {
            if (prev.some((e) => e.id === eventId)) return prev;
            const next: RewardEvent[] = [
              {
                id: eventId,
                dateKey: todayKey,
                eventType: "game" as const,
                points: GAME_SESSION_POINTS,
                streakDay,
                gameId,
                label: `Played ${gameLabel} (+${GAME_SESSION_POINTS} pts)`,
                createdAt: Date.now(),
              },
              ...prev,
            ].sort((a, b) => b.createdAt - a.createdAt);
            writeLocalJson(`mv_local_${activeUid}_rewards`, next);
            return next;
          });
          playSoftChime(587.33, 0.85, 0.12);
          showRewardToast(
            `+${GAME_SESSION_POINTS} Game Reward Earned`,
            `Played ${gameLabel} — added to your interactivity & calm recovery score.`
          );
        }
        return awarded;
      } catch {
        const eventId = `game-${todayKey}-${gameId}`;
        let added = false;
        setRewardEvents((prev) => {
          if (prev.some((e) => e.id === eventId)) return prev;
          added = true;
          const next: RewardEvent[] = [
            {
              id: eventId,
              dateKey: todayKey,
              eventType: "game" as const,
              points: GAME_SESSION_POINTS,
              streakDay,
              gameId,
              label: `Played ${gameLabel} (+${GAME_SESSION_POINTS} pts)`,
              createdAt: Date.now(),
            },
            ...prev,
          ].sort((a, b) => b.createdAt - a.createdAt);
          writeLocalJson(`mv_local_${activeUid}_rewards`, next);
          return next;
        });
        if (added) {
          playSoftChime(587.33, 0.85, 0.12);
          showRewardToast(
            `+${GAME_SESSION_POINTS} Game Reward Earned`,
            `Played ${gameLabel} — added to your interactivity & calm recovery score.`
          );
        }
        return added;
      }
    },
    [
      user,
      emailVerified,
      todayKey,
      streakSnapshot.gamesClaimedToday,
      streakSnapshot.currentStreak,
      streakSnapshot.nextClaimStreakDay,
      showRewardToast,
    ]
  );

  // Automatically record the user's daily +1 app-use streak reward once per day after data loads
  useEffect(() => {
    if (!user || !profileReady || !rewardsLoaded || !dailyUpdatesLoaded) return;
    if (streakSnapshot.claimedToday) return;
    const guardKey = `${user.uid}:${todayKey}`;
    if (autoClaimedDayRef.current === guardKey) return;
    autoClaimedDayRef.current = guardKey;
    void handleClaimDailyReward();
  }, [
    user,
    profileReady,
    rewardsLoaded,
    dailyUpdatesLoaded,
    streakSnapshot.claimedToday,
    todayKey,
    handleClaimDailyReward,
  ]);

  // Scheduled Daily Notification Engine (Custom Check-In + 9:00 AM & 9:00 PM Caring Messages)
  useEffect(() => {
    if (!user || !profileReady) return;
    const slotStorageKey = `mv_notif_slot_${user.uid}`;
    const morningSlotKey = `mv_care_morning_slot_${user.uid}`;
    const eveningSlotKey = `mv_care_evening_slot_${user.uid}`;

    const checkReminder = () => {
      const now = new Date();

      // 1. Daily 9:00 AM ("be happy") & 9:00 PM ("don't stress out") caring messages
      try {
        const deliveredCare = {
          morning: localStorage.getItem(morningSlotKey),
          evening: localStorage.getItem(eveningSlotKey),
        };
        const careCheck = shouldTriggerCareCheckIn(reminders, now, deliveredCare);
        if (careCheck.due && careCheck.slot) {
          localStorage.setItem(
            careCheck.slot === "morning" ? morningSlotKey : eveningSlotKey,
            careCheck.slotKey
          );
          const careCopy = buildCareCheckInCopy(careCheck.slot, currentMemberName, now);
          setDueReminderBanner(careCopy);
          pushLiveNotification({
            id: `care-${careCheck.slotKey}`,
            kind: careCheck.slot === "morning" ? "morning_care" : "evening_care",
            title: careCopy.title,
            body: careCopy.body,
            createdAt: Date.now(),
            actionLabel: careCheck.slot === "morning" ? "Scan Mood" : "Breathe & Unwind",
            targetModule: careCheck.slot === "morning" ? "scanner" : "breathing",
          });
          void deliverSystemNotification(
            careCopy.title,
            careCopy.body,
            `moodverse-${careCheck.slotKey}`
          );
        }
      } catch {
        // ignore storage restrictions
      }

      // 2. Streak / Custom Daily Check-In Reminder
      if (!reminders.enabled) return;
      let lastSlot: string | null = null;
      try {
        lastSlot = localStorage.getItem(slotStorageKey);
      } catch {
        // ignore
      }

      const check = shouldTriggerDailyReminder(reminders, now, lastSlot);
      if (!check.due) return;

      try {
        localStorage.setItem(slotStorageKey, check.slotKey);
      } catch {
        // ignore
      }

      const copy = buildDailyReminderCopy(streakSnapshot, currentMemberName);
      setDueReminderBanner(copy);
      pushLiveNotification({
        id: `nudge-${check.slotKey}`,
        kind: "daily_reminder",
        title: copy.title,
        body: copy.body,
        createdAt: Date.now(),
        actionLabel: streakSnapshot.claimedToday ? "Play a Game (+5)" : "Check In",
        targetModule: streakSnapshot.claimedToday ? "games" : "daily",
      });
      void deliverSystemNotification(
        copy.title,
        copy.body,
        `moodverse-${check.slotKey}`
      );
    };

    checkReminder();
    const id = window.setInterval(checkReminder, 30000);
    return () => window.clearInterval(id);
  }, [
    user,
    profileReady,
    reminders,
    streakSnapshot,
    currentMemberName,
    pushLiveNotification,
  ]);

  const handleSendTestNotification = useCallback(async (): Promise<boolean> => {
    const copy = buildDailyReminderCopy(streakSnapshot, currentMemberName);
    playSoftChime(523.25, 0.85, 0.12);
    pushLiveNotification({
      id: `test-nudge-${Date.now()}`,
      kind: "daily_reminder",
      title: copy.title,
      body: copy.body,
      createdAt: Date.now(),
      actionLabel: "Open Rewards",
      targetModule: "rewards",
    });
    return deliverSystemNotification(
      copy.title,
      copy.body,
      `moodverse-test-${Date.now()}`
    );
  }, [streakSnapshot, currentMemberName, pushLiveNotification]);

  const handleSendCarePreview = useCallback(
    async (slot: "morning" | "evening"): Promise<boolean> => {
      const copy = buildCareCheckInCopy(slot, currentMemberName, new Date());
      playSoftChime(slot === "morning" ? 587.33 : 440, 0.85, 0.12);
      setDueReminderBanner(copy);
      pushLiveNotification({
        id: `care-preview-${slot}-${Date.now()}`,
        kind: slot === "morning" ? "morning_care" : "evening_care",
        title: copy.title,
        body: copy.body,
        createdAt: Date.now(),
        actionLabel: slot === "morning" ? "Scan Mood" : "Breathe & Unwind",
        targetModule: slot === "morning" ? "scanner" : "breathing",
      });
      return deliverSystemNotification(
        copy.title,
        copy.body,
        `moodverse-care-preview-${slot}-${Date.now()}`
      );
    },
    [currentMemberName, pushLiveNotification]
  );

  const prefetchModule = useCallback((id: ModuleId) => {
    void moduleLoaders[id]?.();
  }, []);

  const scrollStageTop = useCallback(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const navigateTo = useCallback(
    (id: ModuleId) => {
      setActiveModule(id);
      setDrawerOpen(false);
      scrollStageTop();
    },
    [scrollStageTop]
  );

  const launchGame = useCallback(
    (gameId: GameId) => {
      setSelectedGameId(gameId);
      setActiveModule("games");
      setDrawerOpen(false);
      scrollStageTop();
    },
    [scrollStageTop]
  );

  const consumeInitialGame = useCallback(() => {
    setSelectedGameId(null);
  }, []);

  // Global Cmd/Ctrl + K Quick Jump shortcut and Escape drawer close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === "Escape" && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  // Keep active module synced with browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setActiveModule(getInitialModule());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleCheckVerification = async () => {
    setCheckingVerify(true);
    setVerifyNotice(null);
    try {
      const verified = await refreshVerifiedStatus();
      if (verified) {
        setEmailVerified(true);
        setVerifyNotice(null);
      } else {
        setVerifyNotice(
          "Email not verified yet. Open the verification link in your inbox, then tap I've Verified."
        );
      }
    } catch {
      setVerifyNotice("Could not check verification right now. Please try again.");
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleResendVerification = async () => {
    setResendCooldown(true);
    setVerifyNotice(null);
    try {
      await resendVerificationEmail();
      setVerifyNotice("Verification email sent. Check your inbox or spam folder.");
    } catch {
      setVerifyNotice(
        "Please wait a moment before requesting another verification email."
      );
    } finally {
      window.setTimeout(() => setResendCooldown(false), 15000);
    }
  };

  // Dynamic per-module SEO metadata, canonical URL, and JSON-LD sync
  useEffect(() => {
    applyModuleSeo(activeModule);
    try {
      const url = new URL(window.location.href);
      if (activeModule === "daily") {
        url.searchParams.delete("module");
      } else {
        url.searchParams.set("module", activeModule);
      }
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(null, "", nextUrl);
      }
    } catch {
      // ignore history sync errors in restricted contexts
    }
  }, [activeModule]);

  const [assessmentSessions, setAssessmentSessions] = useState<WellnessAssessmentSession[]>([]);

  useEffect(() => {
    const targetUid = user?.uid;
    if (!targetUid) {
      setAssessmentSessions([]);
      return;
    }
    setAssessmentSessions(loadAssessmentSessions(targetUid));
  }, [user?.uid]);

  if (!authReady) {
    return (
      <div className="moodverse-canvas h-dvh flex items-center justify-center p-6">
        <div className="glass-panel rounded-3xl px-9 py-7 text-center space-y-3">
          <img
            src="/moodverse-logo.png?v=2"
            alt="Moodverse Calm Heart Mascot"
            width={64}
            height={64}
            className="mx-auto h-16 w-16 rounded-full bg-white p-0.5 object-contain shadow-sm ring-2 ring-indigo-100"
          />
          <p className="font-display text-lg font-bold text-indigo-950 dark:text-white">
            Moodverse
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Preparing your calm sanctuary...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen />
        <OfflineIndicator />
      </>
    );
  }

  const uid = user.uid;
  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeModule) ?? NAV_ITEMS[0];
  const isOverflowModuleActive = !PRIMARY_MOBILE_TABS.includes(activeModule);
  const memberName =
    profile?.displayName || user.displayName || user.email?.split("@")[0] || "Member";

  const runSafe = async (fn: () => Promise<void>, label: string) => {
    try {
      setSyncError(null);
      await fn();
    } catch {
      setSyncError(
        `Could not ${label}. Please check your connection and try again.`
      );
    }
  };

  const handleSaveDaily = async (update: Omit<DailyUpdate, "updatedAt">) => {
    const applyLocalDaily = () => {
      setDailyUpdates((prev) => {
        const nextItem: DailyUpdate = { ...update, updatedAt: Date.now() };
        const filtered = prev.filter((item) => item.dateKey !== update.dateKey);
        const next = [nextItem, ...filtered].sort((a, b) =>
          b.dateKey.localeCompare(a.dateKey)
        );
        writeLocalJson(`mv_local_${uid}_daily`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalDaily();
      return;
    }
    await runSafe(async () => {
      await saveDailyUpdate(uid, update);
      applyLocalDaily();
    }, "save your daily update");
  };

  const handleUpdateGoal = async (goal: string) => {
    const applyLocalGoal = () => {
      setProfile((prev) => {
        if (!prev) return prev;
        const next = { ...prev, wellnessGoal: goal, updatedAt: Date.now() };
        writeLocalJson(`mv_local_${uid}_profile`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalGoal();
      return;
    }
    applyLocalGoal();
    try {
      await updateUserProfilePrefs(uid, { wellnessGoal: goal });
    } catch {
      // Profile goal already persisted locally
    }
  };

  const handleSaveMood = (entry: MoodEntry) => {
    const applyLocalMood = () => {
      setMoodHistory((prev) => {
        if (prev.some((m) => m.id === entry.id)) return prev;
        const next = [entry, ...prev];
        writeLocalJson(`mv_local_${uid}_moods`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalMood();
      return;
    }
    void runSafe(async () => {
      await addMoodEntry(uid, entry);
      applyLocalMood();
    }, "save your mood check-in");
  };

  const handleDeleteMood = (id: string) => {
    const applyLocalDeleteMood = () => {
      setMoodHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeLocalJson(`mv_local_${uid}_moods`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalDeleteMood();
      return;
    }
    void runSafe(async () => {
      await removeMoodEntry(uid, id);
      applyLocalDeleteMood();
    }, "delete that mood entry");
  };

  const handleAddJournal = (entry: JournalEntry) => {
    const applyLocalJournal = () => {
      setJournalEntries((prev) => {
        if (prev.some((j) => j.id === entry.id)) return prev;
        const next = [entry, ...prev];
        writeLocalJson(`mv_local_${uid}_journals`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalJournal();
      return;
    }
    void runSafe(async () => {
      await addJournalEntry(uid, entry);
      applyLocalJournal();
    }, "save your journal entry");
  };

  const handleDeleteJournal = (id: string) => {
    const applyLocalDeleteJournal = () => {
      setJournalEntries((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeLocalJson(`mv_local_${uid}_journals`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalDeleteJournal();
      return;
    }
    void runSafe(async () => {
      await removeJournalEntry(uid, id);
      applyLocalDeleteJournal();
    }, "delete that journal entry");
  };

  const handleSaveReframe = async (
    item: Omit<CbtReframe, "id" | "createdAt">
  ) => {
    const applyLocalReframe = (reframeId = `cbt-local-${Date.now()}`) => {
      setCbtReframes((prev) => {
        const next: CbtReframe[] = [
          {
            ...item,
            id: reframeId,
            createdAt: Date.now(),
          },
          ...prev,
        ];
        writeLocalJson(`mv_local_${uid}_cbt`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalReframe();
      return;
    }
    await runSafe(async () => {
      await addCbtReframe(uid, item);
      if (firestoreFallbackRef.current) {
        applyLocalReframe();
      }
    }, "save your CBT reframe");
  };

  const handleDeleteReframe = async (id: string) => {
    const applyLocalDeleteReframe = () => {
      setCbtReframes((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeLocalJson(`mv_local_${uid}_cbt`, next);
        return next;
      });
    };
    if (!emailVerified) {
      applyLocalDeleteReframe();
      return;
    }
    await runSafe(async () => {
      await removeCbtReframe(uid, id);
      applyLocalDeleteReframe();
    }, "delete that CBT reframe");
  };

  const handleSaveVoiceSession = async (
    note: Omit<VoiceSessionNote, "id" | "createdAt">
  ) => {
    const applyLocalVoice = () => {
      setVoiceSessions((prev) => {
        const next: VoiceSessionNote[] = [
          {
            ...note,
            id: `voice-local-${Date.now()}`,
            createdAt: Date.now(),
          },
          ...prev,
        ];
        writeLocalJson(`mv_local_${uid}_voice`, next);
        return next;
      });
    };
    if (!emailVerified || firestoreFallbackRef.current) {
      const voiceId = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setVoiceSessions((prev) => {
        const next: VoiceSessionNote[] = [
          {
            ...note,
            id: voiceId,
            createdAt: Date.now(),
          },
          ...prev,
        ];
        writeLocalJson(`mv_local_${uid}_voice`, next);
        return next;
      });
      if (emailVerified) {
        void syncMongoVoiceSession(voiceId, note).catch(() => {});
      }
      return;
    }
    try {
      await addVoiceSessionNote(uid, note);
    } catch {
      firestoreFallbackRef.current = true;
      applyLocalVoice();
    }
  };

  const handleDeleteVoiceSession = async (id: string) => {
    const applyLocalDeleteVoice = () => {
      setVoiceSessions((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeLocalJson(`mv_local_${uid}_voice`, next);
        return next;
      });
    };
    if (!emailVerified || firestoreFallbackRef.current || id.startsWith("voice-local-")) {
      applyLocalDeleteVoice();
      if (emailVerified) {
        void deleteMongoVoiceSession(id).catch(() => {});
      }
      return;
    }
    try {
      await removeVoiceSessionNote(uid, id);
      applyLocalDeleteVoice();
    } catch {
      firestoreFallbackRef.current = true;
      applyLocalDeleteVoice();
    }
  };

  const handleUpdateReminders = (settings: ReminderSettings) => {
    setReminders(settings);
    saveCareNotificationPrefs(uid, settings);
    setProfile((prev) => {
      if (!prev) return prev;
      const next: UserProfile = {
        ...prev,
        reminderEnabled: settings.enabled,
        reminderTime: settings.time,
        reminderFrequency: settings.frequency,
        updatedAt: Date.now(),
      };
      writeLocalJson(`mv_local_${uid}_profile`, next);
      return next;
    });
    if (!emailVerified) {
      return;
    }
    if (firestoreFallbackRef.current) {
      void syncMongoUserProfile({
        reminderEnabled: settings.enabled,
        reminderTime: settings.time,
        reminderFrequency: settings.frequency,
      }).catch(() => {});
      return;
    }
    void updateUserProfilePrefs(uid, { reminders: settings }).catch(() => {
      firestoreFallbackRef.current = true;
    });
  };

  const handlePersistAssessmentSession = (session: WellnessAssessmentSession) => {
    setAssessmentSessions((prev) =>
      [session, ...prev.filter((s) => s.id !== session.id)].slice(0, 60)
    );
    if (uid && emailVerified) {
      void saveAssessmentSessionCloud(uid, session).catch(() => {});
    }
  };

  const handleDeleteAssessmentSession = (sessionId: string) => {
    if (!uid) return;
    const next = deleteAssessmentSessionLocal(uid, sessionId);
    setAssessmentSessions(next);
    if (emailVerified) {
      void deleteAssessmentSessionCloud(uid, sessionId).catch(() => {});
    }
  };

  const clearLocalUserData = (targetUid: string) => {
    const exactKeys = [
      `mv_local_${targetUid}_profile`,
      `mv_local_${targetUid}_daily`,
      `mv_local_${targetUid}_moods`,
      `mv_local_${targetUid}_journals`,
      `mv_local_${targetUid}_cbt`,
      `mv_local_${targetUid}_appts`,
      `mv_local_${targetUid}_voice`,
      `mv_local_${targetUid}_rewards`,
      `mv_notif_read_${targetUid}`,
      `mv_notif_slot_${targetUid}`,
      `moodverse_pending_goal_${targetUid}`,
      `moodverse_aura_chat_v2_${targetUid}`,
      "moodverse_aura_chat_v2",
    ];
    exactKeys.forEach(clearLocalKey);
    clearAllLocalAssessmentData(targetUid);
    clearPersonalCalibrationSamples();
    setPersonalCalibrationConsent(false);
    setAssessmentSessions([]);
    try {
      const planPrefix = `mv_ai_plan_${targetUid}_`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(planPrefix)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
  };

  const handleSignOut = async () => {
    soundscapeEngine.stop();
    await runSafe(() => signOutUser(), "sign out");
  };

  const handleSelectTimerDuration = (min: number) => {
    setTimerRunning(false);
    setTimerCompletedMin(null);
    setTimerDurationMin(min);
    setTimerSecondsLeft(min * 60);
  };

  const handleToggleTimer = () => {
    if (timerSecondsLeft <= 0) {
      setTimerSecondsLeft(timerDurationMin * 60);
      setTimerCompletedMin(null);
    }
    setTimerRunning((r) => !r);
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setTimerCompletedMin(null);
    setTimerSecondsLeft(timerDurationMin * 60);
  };

  const handleLogFocusMinutes = async (minutes: number) => {
    const base = todayUpdate;
    await handleSaveDaily({
      dateKey: todayKey,
      mood: base?.mood ?? latestMood,
      energyLevel: base?.energyLevel ?? 3,
      sleepHours: base?.sleepHours ?? 7.5,
      hydrationCups: base?.hydrationCups ?? 4,
      mindfulMinutes: Math.min(600, (base?.mindfulMinutes ?? 0) + minutes),
      habits: base?.habits ?? [],
      intention: base?.intention ?? "",
      reflection: base?.reflection ?? "",
    });
  };

  const timerClockLabel = `${String(Math.floor(timerSecondsLeft / 60)).padStart(
    2,
    "0"
  )}:${String(timerSecondsLeft % 60).padStart(2, "0")}`;

  return (
    <div className="moodverse-canvas h-dvh w-full flex overflow-hidden text-slate-900 dark:text-slate-100">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Organized App Navigation Rail */}
      <aside
        aria-label="Moodverse workspace sidebar"
        className="glass-sidebar hidden lg:flex lg:w-64 lg:flex-col shrink-0 h-full"
      >
        {/* App Brand Header */}
        <div className="flex h-16 items-center justify-between gap-2 px-4 border-b border-indigo-200/45 dark:border-indigo-500/15 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo("daily")}
            aria-label="Moodverse Home"
            className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <img
              src="/moodverse-logo.png?v=2"
              alt="Moodverse Calm Heart Mascot"
              width={36}
              height={36}
              decoding="async"
              fetchPriority="high"
              className="h-9 w-9 rounded-full bg-white p-0.5 object-contain shadow-xs ring-1 ring-indigo-200/70 shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-indigo-950 dark:text-white">
              Moodverse
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? "Switch to Daylight Theme" : "Switch to Night Theme"}
            title={isDark ? "Daylight Mode" : "Night Sanctuary Mode"}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-indigo-200 transition-colors hover:border-indigo-300 hover:text-indigo-700 cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>

        {/* Grouped Section Navigation */}
        <nav
          className="app-scroll flex-1 overflow-y-auto px-3 py-3 space-y-4"
          aria-label="Moodverse navigation"
        >
          {NAV_SECTIONS.map((section) => {
            const sectionItems = NAV_ITEMS.filter(
              (item) => item.section === section.id
            );
            return (
              <div key={section.id} className="space-y-0.5">
                <p className="px-3 pb-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {section.title}
                </p>
                {sectionItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onMouseEnter={() => prefetchModule(item.id)}
                      onFocus={() => prefetchModule(item.id)}
                      onClick={() => navigateTo(item.id)}
                      className={`flex w-full min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "text-slate-700 dark:text-slate-200 hover:bg-indigo-50/80 dark:hover:bg-slate-800/80 hover:text-indigo-950 dark:hover:text-white"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? "text-white"
                            : "text-indigo-600 dark:text-indigo-300"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Rail Footer: Install, Crisis Grounding & Member Profile */}
        <div className="border-t border-slate-200/70 dark:border-slate-800/80 p-3 space-y-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setCrisisModalOpen(true)}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-200/80 dark:border-rose-900/70 bg-rose-50/80 dark:bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200 transition-colors hover:bg-rose-100/80 dark:hover:bg-rose-950/80 cursor-pointer"
          >
            <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            Crisis Help · 988 / 14416 / Global
          </button>

          <div className="flex items-center justify-between gap-1 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2 py-1.5">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              title="Account, Privacy & Data Controls"
              aria-label={`Account and privacy controls for ${memberName}`}
              className="flex min-h-[44px] items-center gap-2 min-w-0 text-left cursor-pointer group px-1"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={memberName}
                  width={32}
                  height={32}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover shrink-0 border border-indigo-100 dark:border-slate-700"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-950 text-xs font-bold text-indigo-700 dark:text-indigo-200">
                  {memberName[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">
                  {memberName}
                </p>
                <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                  Mood · {latestMood}
                </p>
              </div>
            </button>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => setAccountModalOpen(true)}
                title="Account & Privacy"
                aria-label="Account and privacy settings"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Standalone App Stage */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Compact Native App Bar */}
        <header className="shrink-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-indigo-200/45 dark:border-indigo-500/15 bg-white/84 dark:bg-[#130f26]/86 px-4 sm:px-7 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeModule !== "daily" ? (
              <button
                type="button"
                onClick={() => navigateTo("daily")}
                aria-label="Back to Home"
                className="lg:hidden flex h-11 w-11 -ml-1.5 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <img
                src="/moodverse-logo.png?v=2"
                alt="Moodverse Calm Heart Mascot"
                width={36}
                height={36}
                decoding="async"
                fetchPriority="high"
                className="h-9 w-9 rounded-full bg-white p-0.5 object-contain ring-1 ring-indigo-200/70 lg:hidden shrink-0"
              />
            )}
            <span className="truncate font-display text-sm font-bold text-slate-900 dark:text-white lg:hidden">
              {currentNav.label}
            </span>
            <span className="hidden lg:inline truncate text-xs font-medium text-slate-600 dark:text-slate-300">
              {currentNav.breadcrumb}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo("rewards")}
              aria-label={`Daily streak ${streakSnapshot.currentStreak} days, ${streakSnapshot.totalPoints} points`}
              title="Streaks, Rewards & Recovery"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-200/90 dark:border-amber-500/35 bg-amber-50/85 dark:bg-amber-950/45 px-2.5 sm:px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 transition-colors hover:border-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Flame className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {streakSnapshot.currentStreak}d
              </span>
              <span className="hidden xl:inline font-mono tabular-nums text-[11px] text-amber-800/80 dark:text-amber-300/90">
                · {streakSnapshot.totalPoints} pts
              </span>
            </button>

            <button
              type="button"
              onClick={() => setNotificationCenterOpen(true)}
              aria-label={`Daily notifications (${unreadNotificationCount} unread)`}
              title="Daily Notifications & Activity"
              className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-indigo-300 dark:hover:border-indigo-600 shrink-0 cursor-pointer"
            >
              <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              {unreadNotificationCount > 0 && (
                <span className="ml-1 font-mono text-[11px] font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQuickResetOpen(true)}
              aria-label="60-Second Calm Reset"
              title="60-Second Calm Reset"
              className="hidden sm:inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-indigo-300 dark:hover:border-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wind className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span className="hidden xl:inline">60s Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setAmbientModalOpen(true)}
              aria-label="Ambient Audio and Focus Timer"
              className={`hidden md:inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                ambientPlaying || timerRunning
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-200"
                  : "border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-600"
              }`}
            >
              <Headphones className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span className="font-mono tabular-nums text-[11px]">
                {timerRunning
                  ? timerClockLabel
                  : ambientPlaying
                    ? "Audio On"
                    : "Focus"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open Quick Jump"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-indigo-300 dark:hover:border-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-slate-600 dark:text-slate-300">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => navigateTo("scanner")}
              aria-label="Open Mood Scanner"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanFace className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Mood Scanner</span>
            </button>
          </div>
        </header>

        {/* Independent Scrolling App Viewport */}
        <div
          ref={mainScrollRef}
          className="app-scroll flex-1 overflow-y-auto overscroll-contain"
        >
          {/* Verification Notice for Newly Created Email/Password Accounts */}
          {!emailVerified && (
            <div className="mx-auto mt-3.5 w-full max-w-6xl px-4 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/90 px-4 py-3 text-xs sm:text-sm text-indigo-950">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <MailCheck className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      Verify <span className="font-semibold">{user.email}</span> to
                      sync across devices. Everything you save now is preserved automatically.
                    </p>
                    {verifyNotice && (
                      <p className="text-xs text-indigo-700">{verifyNotice}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={checkingVerify}
                    onClick={() => void handleCheckVerification()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${checkingVerify ? "animate-spin" : ""}`}
                    />
                    {checkingVerify ? "Checking..." : "I've Verified"}
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown}
                    onClick={() => void handleResendVerification()}
                    className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {resendCooldown ? "Sent" : "Resend Email"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Smart Daily Reminder Banner */}
          {dueReminderBanner && (
            <div className="mx-auto mt-3.5 w-full max-w-6xl px-4 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/95 dark:bg-indigo-950/75 px-4 py-3 text-sm text-indigo-950 dark:text-indigo-100">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <BellRing className="h-4 w-4 text-indigo-600 dark:text-indigo-300 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold text-xs sm:text-sm">
                      {dueReminderBanner.title}
                    </p>
                    <p className="text-xs text-indigo-800 dark:text-indigo-200">
                      {dueReminderBanner.body}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setDueReminderBanner(null);
                      navigateTo(streakSnapshot.claimedToday ? "games" : "rewards");
                    }}
                    className="min-h-[40px] rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    {streakSnapshot.claimedToday ? "Play Game (+5)" : "Open Rewards"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDueReminderBanner(null)}
                    className="min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Sync Error Alert Banner */}
          {syncError && (
            <div className="mx-auto mt-3.5 w-full max-w-6xl px-4 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/95 dark:bg-rose-950/60 px-4 py-3 text-sm text-rose-900 dark:text-rose-100">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>{syncError}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSyncError(null);
                      setSyncRetryTick((t) => t + 1);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncError(null)}
                    className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Workspace Content */}
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl px-4 pt-5 pb-6 sm:px-8 sm:pt-6 outline-none"
          >
            <Suspense fallback={<ModuleSkeleton />}>
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeModule === "daily" && (
                  <DailyUpdates
                    profile={profile}
                    dailyUpdates={dailyUpdates}
                    recentDistortion={cbtReframes[0]?.distortion}
                    streakSnapshot={streakSnapshot}
                    recoverySummary={recoverySummary}
                    onClaimDailyReward={handleClaimDailyReward}
                    onSaveDailyUpdate={handleSaveDaily}
                    onUpdateGoal={handleUpdateGoal}
                    onNavigate={navigateTo}
                    onLaunchGame={launchGame}
                  />
                )}

                {activeModule === "scanner" && (
                  <MoodScanner
                    userId={uid}
                    moodHistory={moodHistory}
                    onSaveMood={handleSaveMood}
                    onNavigate={navigateTo}
                    onLaunchGame={launchGame}
                    onPersistAssessmentSession={handlePersistAssessmentSession}
                  />
                )}

                {activeModule === "insights" && (
                  <WellnessInsights
                    profile={profile}
                    dailyUpdates={dailyUpdates}
                    moodHistory={moodHistory}
                    journalEntries={journalEntries}
                    cbtReframes={cbtReframes}
                    voiceSessions={voiceSessions}
                    assessmentSessions={assessmentSessions}
                    onDeleteAssessmentSession={handleDeleteAssessmentSession}
                    latestMood={latestMood}
                    streak={streakSnapshot}
                    recovery={recoverySummary}
                    onNavigate={navigateTo}
                    onLaunchGame={launchGame}
                  />
                )}

                {activeModule === "rewards" && (
                  <RewardsHub
                    streak={streakSnapshot}
                    recovery={recoverySummary}
                    rewardEvents={rewardEvents}
                    reminders={reminders}
                    claimingDaily={claimingDaily}
                    onClaimDailyReward={handleClaimDailyReward}
                    onOpenNotificationCenter={() => setNotificationCenterOpen(true)}
                    onNavigate={navigateTo}
                  />
                )}

                {activeModule === "checkin" && (
                  <MoodCheckIn
                    moodHistory={moodHistory}
                    onSaveMood={handleSaveMood}
                    onDeleteMood={handleDeleteMood}
                    onNavigate={navigateTo}
                  />
                )}

                {activeModule === "voice" && (
                  <VoiceCompanion
                    userName={memberName}
                    latestMood={latestMood}
                    todayUpdate={todayUpdate}
                    wellnessGoal={profile?.wellnessGoal}
                    savedSessions={voiceSessions}
                    onSaveSession={handleSaveVoiceSession}
                    onDeleteSession={handleDeleteVoiceSession}
                  />
                )}

                {activeModule === "aura" && (
                  <AuraChat
                    userId={uid}
                    latestMood={latestMood}
                    onNavigate={navigateTo}
                  />
                )}

                {activeModule === "psychology" && (
                  <PsychologyLab
                    reframes={cbtReframes}
                    onSaveReframe={handleSaveReframe}
                    onDeleteReframe={handleDeleteReframe}
                    onNavigate={navigateTo}
                  />
                )}

                {activeModule === "vr" && <VRRooms />}

                {activeModule === "breathing" && <BreathingStudio />}

                {activeModule === "games" && (
                  <ReliefGames
                    latestMood={latestMood}
                    initialGameId={selectedGameId}
                    onConsumeInitialGame={consumeInitialGame}
                    gamesClaimedToday={streakSnapshot.gamesClaimedToday}
                    onClaimGameReward={handleClaimGameReward}
                  />
                )}

                {activeModule === "soundscapes" && <Soundscapes />}

                {activeModule === "care" && (
                  <CareHub
                    journalEntries={journalEntries}
                    onAddJournal={handleAddJournal}
                    onDeleteJournal={handleDeleteJournal}
                    reminders={reminders}
                    onUpdateReminders={handleUpdateReminders}
                    onSendCarePreview={handleSendCarePreview}
                  />
                )}
              </motion.div>
            </Suspense>
          </main>

          <footer className="mx-auto w-full max-w-6xl px-4 pb-24 pt-2 sm:px-8 lg:pb-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200/50 dark:border-indigo-500/15 pt-4 text-xs text-slate-600 dark:text-slate-300">
              <p>
                Moodverse · Free private wellness sanctuary · Not a substitute for
                emergency medical care
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCrisisModalOpen(true)}
                  className="min-h-[44px] rounded-xl px-3 font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  Crisis Support (988 · 14416 · Global)
                </button>
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="min-h-[44px] rounded-xl px-3 font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Privacy &amp; Data
                </button>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* Native Mobile Fixed Bottom App Dock */}
      <nav
        aria-label="Primary app navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-indigo-200/50 dark:border-indigo-500/20 bg-white/94 dark:bg-[#130f26]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-14 px-1">
          {PRIMARY_MOBILE_TABS.map((tabId) => {
            const item = NAV_ITEMS.find((n) => n.id === tabId)!;
            const Icon = item.icon;
            const active = activeModule === item.id && !drawerOpen;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                onTouchStart={() => prefetchModule(item.id)}
                onClick={() => navigateTo(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-colors cursor-pointer ${
                  active
                    ? "text-indigo-700 dark:text-indigo-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="mt-0.5 text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={drawerOpen}
            aria-controls="mobile-app-drawer"
            aria-label="Open all Moodverse sections"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className={`flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-colors cursor-pointer ${
              drawerOpen || isOverflowModuleActive
                ? "text-indigo-700 dark:text-indigo-300"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            <span className="mt-0.5 text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Menu
            </span>
          </button>
        </div>
      </nav>

      {/* Organized Mobile App Directory Sheet */}
      {drawerOpen && (
        <div
          id="mobile-app-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Moodverse App Directory"
          className="fixed inset-0 z-50 lg:hidden flex items-end bg-slate-950/55 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white dark:bg-slate-900 px-5 pt-3 pb-safe shadow-2xl border-t border-slate-200/80 dark:border-slate-800 max-h-[86dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 dark:bg-slate-700" />

            {/* Member Profile Header + Theme Toggle */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-950 text-xs font-bold text-indigo-700 dark:text-indigo-200">
                  {memberName[0].toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {memberName}
                  </p>
                  <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                    {user.email} · Mood: {latestMood}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDark((d) => !d)}
                  aria-label={isDark ? "Switch to Daylight Theme" : "Switch to Night Theme"}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 dark:text-indigo-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close app menu"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Grouped App Sections */}
            <div className="py-4 space-y-4">
              {NAV_SECTIONS.map((section) => {
                const sectionItems = NAV_ITEMS.filter(
                  (item) => item.section === section.id
                );
                return (
                  <div key={section.id} className="space-y-2">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {section.title}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {sectionItems.map((item) => {
                        const Icon = item.icon;
                        const active = activeModule === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onTouchStart={() => prefetchModule(item.id)}
                            onClick={() => navigateTo(item.id)}
                            className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left text-xs font-semibold transition-colors cursor-pointer min-h-[48px] ${
                              active
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : "border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-slate-800"
                            }`}
                          >
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                active
                                  ? "text-white"
                                  : "text-indigo-600 dark:text-indigo-400"
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Support, Account & Sign Out Actions */}
            <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3 pb-3">
              <PWAInstallButton />

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setCrisisModalOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/60 px-3 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200 cursor-pointer min-h-[44px]"
              >
                <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                Crisis Help · 988 / 14416 / Global
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setAccountModalOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer min-h-[44px]"
                >
                  <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Account &amp; Privacy
                </button>

                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer min-h-[44px]"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {crisisModalOpen && (
          <CrisisModal
            isOpen={crisisModalOpen}
            onClose={() => setCrisisModalOpen(false)}
          />
        )}
        {quickResetOpen && (
          <QuickResetModal
            isOpen={quickResetOpen}
            onClose={() => setQuickResetOpen(false)}
          />
        )}
        {ambientModalOpen && (
          <AmbientFocusModal
            isOpen={ambientModalOpen}
            onClose={() => setAmbientModalOpen(false)}
            timerSecondsLeft={timerSecondsLeft}
            timerDurationMin={timerDurationMin}
            timerRunning={timerRunning}
            timerCompletedMin={timerCompletedMin}
            onSelectDuration={handleSelectTimerDuration}
            onToggleTimer={handleToggleTimer}
            onResetTimer={handleResetTimer}
            onLogMindfulMinutes={handleLogFocusMinutes}
            onDismissCompleted={() => setTimerCompletedMin(null)}
          />
        )}
        {accountModalOpen && (
          <AccountPrivacyModal
            isOpen={accountModalOpen}
            onClose={() => setAccountModalOpen(false)}
            user={user}
            emailVerified={emailVerified}
            onClearLocalUserData={clearLocalUserData}
            onAssessmentsCleared={() => setAssessmentSessions([])}
          />
        )}
        {commandOpen && (
          <CommandPalette
            isOpen={commandOpen}
            onClose={() => setCommandOpen(false)}
            modules={NAV_ITEMS.map((n) => ({
              id: n.id,
              label: n.label,
              breadcrumb: n.breadcrumb,
            }))}
            onSelectModule={navigateTo}
            onSelectGame={launchGame}
            onOpenCrisis={() => setCrisisModalOpen(true)}
            onOpenQuickReset={() => setQuickResetOpen(true)}
            onOpenAmbientStudio={() => setAmbientModalOpen(true)}
            onToggleTheme={() => setIsDark((d) => !d)}
            isDark={isDark}
          />
        )}
        {notificationCenterOpen && (
          <NotificationCenterModal
            isOpen={notificationCenterOpen}
            onClose={() => setNotificationCenterOpen(false)}
            reminders={reminders}
            onUpdateReminders={handleUpdateReminders}
            notifications={notifications}
            unreadCount={unreadNotificationCount}
            streak={streakSnapshot}
            onMarkRead={handleMarkNotificationRead}
            onMarkAllRead={handleMarkAllNotificationsRead}
            onSendTestNotification={handleSendTestNotification}
            onSendCarePreview={handleSendCarePreview}
            onNavigate={navigateTo}
          />
        )}
      </Suspense>

      {/* Subtle Non-Blocking Reward Toast */}
      {rewardToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 z-40 max-w-sm rounded-2xl border border-indigo-200 dark:border-indigo-500/45 bg-white/96 dark:bg-slate-900/95 px-4 py-3 shadow-lg backdrop-blur-md"
        >
          <div className="flex items-start gap-2.5">
            <Award className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {rewardToast.title}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                {rewardToast.detail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRewardToast(null)}
              aria-label="Dismiss reward message"
              className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
