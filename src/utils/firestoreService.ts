import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { User } from "firebase/auth";
import { db, handleFirestoreError, OperationType } from "../firebase";
import {
  CbtReframe,
  DailyUpdate,
  EmotionLabel,
  GameId,
  JournalEntry,
  MoodEntry,
  ModuleId,
  PsychologyModality,
  ReminderSettings,
  RewardEvent,
  RewardEventType,
  UserProfile,
  VoiceSessionNote,
  WellnessAssessmentSession,
} from "../types";
import { analyzeSentiment } from "./sentimentAnalyzer";
import { getMilestoneBonusPoints } from "./rewardsEngine";
import {
  deleteMongoCbtReframe,
  deleteMongoJournalEntry,
  deleteMongoMoodEntry,
  deleteMongoVoiceSession,
  getMongoDbStatus,
  syncMongoCbtReframe,
  syncMongoDailyUpdate,
  syncMongoJournalEntry,
  syncMongoMoodEntry,
  syncMongoRewardEvent,
  syncMongoUserProfile,
  syncMongoVoiceSession,
} from "./mongoClient";

function tsToMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "number") return val;
  return Date.now();
}

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, "").slice(0, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Ensures the parent /users/{userId} document exists before any subcollection writes
 * (enforces Master Gate relational invariant).
 */
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: user.uid,
        displayName: String(data.displayName || user.displayName || "Moodverse Member"),
        email: String(data.email || user.email || ""),
        photoURL: data.photoURL ? String(data.photoURL) : user.photoURL || "",
        wellnessGoal: data.wellnessGoal ? String(data.wellnessGoal) : "",
        preferredModality: (data.preferredModality as PsychologyModality) || "empathetic",
        reminderEnabled: Boolean(data.reminderEnabled),
        reminderTime: String(data.reminderTime || "20:00"),
        reminderFrequency:
          (data.reminderFrequency as "Daily" | "Weekdays" | "Twice Daily") || "Daily",
        createdAt: tsToMillis(data.createdAt),
        updatedAt: tsToMillis(data.updatedAt),
      };
    }

    const displayName = (
      user.displayName ||
      user.email?.split("@")[0] ||
      "Moodverse Member"
    ).slice(0, 120);
    const email = (user.email || "member@moodverse.local").slice(0, 254);
    const photoURL = (user.photoURL || "").slice(0, 600);
    let initialGoal = "Build calm daily habits and emotional clarity";
    try {
      const pending = localStorage.getItem(`moodverse_pending_goal_${user.uid}`);
      if (pending?.trim()) {
        initialGoal = pending.trim().slice(0, 200);
        localStorage.removeItem(`moodverse_pending_goal_${user.uid}`);
      }
    } catch {
      // ignore storage restrictions
    }

    await setDoc(ref, {
      userId: user.uid,
      displayName,
      email,
      photoURL,
      wellnessGoal: initialGoal,
      preferredModality: "empathetic",
      reminderEnabled: false,
      reminderTime: "20:00",
      reminderFrequency: "Daily",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      userId: user.uid,
      displayName,
      email,
      photoURL,
      wellnessGoal: initialGoal,
      preferredModality: "empathetic",
      reminderEnabled: false,
      reminderTime: "20:00",
      reminderFrequency: "Daily",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfilePrefs(
  userId: string,
  updates: {
    wellnessGoal?: string;
    preferredModality?: PsychologyModality;
    reminders?: ReminderSettings;
  }
): Promise<void> {
  const path = `users/${userId}`;
  const ref = doc(db, "users", userId);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.wellnessGoal !== undefined) {
    payload.wellnessGoal = updates.wellnessGoal.trim().slice(0, 200);
  }
  if (updates.preferredModality !== undefined) {
    payload.preferredModality = updates.preferredModality;
  }
  if (updates.reminders) {
    payload.reminderEnabled = Boolean(updates.reminders.enabled);
    const validTime = /^[0-2][0-9]:[0-5][0-9]$/.test(updates.reminders.time)
      ? updates.reminders.time
      : "20:00";
    payload.reminderTime = validTime;
    payload.reminderFrequency = updates.reminders.frequency;
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    const mongoSynced = await syncMongoUserProfile({
      ...(updates.wellnessGoal !== undefined
        ? { wellnessGoal: String(payload.wellnessGoal) }
        : {}),
      ...(updates.preferredModality !== undefined
        ? { preferredModality: updates.preferredModality }
        : {}),
      ...(updates.reminders
        ? {
            reminderEnabled: Boolean(payload.reminderEnabled),
            reminderTime: String(payload.reminderTime),
            reminderFrequency: updates.reminders.frequency,
          }
        : {}),
    }).catch(() => false);
    if (mongoSynced) return;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  void syncMongoUserProfile({
    ...(updates.wellnessGoal !== undefined
      ? { wellnessGoal: String(payload.wellnessGoal) }
      : {}),
    ...(updates.preferredModality !== undefined
      ? { preferredModality: updates.preferredModality }
      : {}),
    ...(updates.reminders
      ? {
          reminderEnabled: Boolean(payload.reminderEnabled),
          reminderTime: String(payload.reminderTime),
          reminderFrequency: updates.reminders.frequency,
        }
      : {}),
  }).catch(() => {});
}

// --- Daily Updates (single-field equality query + client sort avoids composite index requirement) ---
export function subscribeDailyUpdates(
  userId: string,
  onData: (updates: DailyUpdate[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/dailyUpdates`;
  const q = query(
    collection(db, "users", userId, "dailyUpdates"),
    where("userId", "==", userId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DailyUpdate[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            dateKey: String(data.dateKey || d.id),
            mood: (data.mood as EmotionLabel) || "Calm",
            energyLevel: Number(data.energyLevel ?? 3),
            sleepHours: Number(data.sleepHours ?? 7),
            hydrationCups: Number(data.hydrationCups ?? 4),
            mindfulMinutes: Number(data.mindfulMinutes ?? 5),
            habits: Array.isArray(data.habits)
              ? data.habits.map(String).slice(0, 10)
              : [],
            intention: String(data.intention || ""),
            reflection: String(data.reflection || ""),
            updatedAt: tsToMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function saveDailyUpdate(
  userId: string,
  update: Omit<DailyUpdate, "updatedAt">
): Promise<void> {
  const dateKey = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(update.dateKey)
    ? update.dateKey
    : getTodayDateKey();
  const path = `users/${userId}/dailyUpdates/${dateKey}`;
  const ref = doc(db, "users", userId, "dailyUpdates", dateKey);

  const sanitizedHabits = update.habits
    .map((h) => String(h).trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, 10);

  const baseFields = {
    mood: update.mood,
    energyLevel: Math.max(1, Math.min(5, Math.round(update.energyLevel))),
    sleepHours: Math.max(0, Math.min(24, Number(update.sleepHours.toFixed(1)))),
    hydrationCups: Math.max(0, Math.min(20, Math.round(update.hydrationCups))),
    mindfulMinutes: Math.max(0, Math.min(600, Math.round(update.mindfulMinutes))),
    habits: sanitizedHabits,
    intention: update.intention.trim().slice(0, 300),
    reflection: update.reflection.trim().slice(0, 1200),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, baseFields);
    } else {
      await setDoc(ref, {
        userId,
        dateKey,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    }
    void syncMongoDailyUpdate(dateKey, { ...update, dateKey }).catch(() => {});
  } catch {
    const ok = await syncMongoDailyUpdate(dateKey, { ...update, dateKey }).catch(() => false);
    if (!ok) {
      const status = await getMongoDbStatus().catch(() => null);
      if (status?.connected) {
        throw new Error("Unable to save daily update to cloud storage.");
      }
    }
  }
}

// --- Mood Entries ---
export function subscribeMoodEntries(
  userId: string,
  onData: (entries: MoodEntry[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/moodEntries`;
  const q = query(
    collection(db, "users", userId, "moodEntries"),
    where("userId", "==", userId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: MoodEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          const note = String(data.note || "");
          const selectedMood = (data.selectedMood as EmotionLabel) || "Calm";
          const detectedEmotion =
            (data.detectedEmotion as EmotionLabel) || selectedMood;
          const recomputed = analyzeSentiment(note, selectedMood);
          return {
            id: d.id,
            timestamp: tsToMillis(data.createdAt),
            dateLabel: String(data.dateLabel || ""),
            selectedMood,
            detectedEmotion,
            confidence: Number(data.confidence ?? 70),
            note,
            scores: recomputed.scores,
            recommendedModule:
              (data.recommendedModule as ModuleId) || "breathing",
          };
        })
        .sort((a, b) => b.timestamp - a.timestamp);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function addMoodEntry(userId: string, entry: MoodEntry): Promise<void> {
  const id = entry.id || sanitizeId("mood");
  try {
    await setDoc(doc(db, "users", userId, "moodEntries", id), {
      userId,
      dateLabel: entry.dateLabel.slice(0, 40) || "Today",
      selectedMood: entry.selectedMood,
      detectedEmotion: entry.detectedEmotion,
      confidence: Math.max(0, Math.min(100, Math.round(entry.confidence))),
      note: entry.note.slice(0, 1500),
      recommendedModule: entry.recommendedModule.slice(0, 32),
      createdAt: serverTimestamp(),
    });
    void syncMongoMoodEntry(id, entry).catch(() => {});
  } catch {
    await syncMongoMoodEntry(id, entry).catch(() => false);
  }
}

export async function removeMoodEntry(userId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "users", userId, "moodEntries", id));
    void deleteMongoMoodEntry(id).catch(() => {});
  } catch {
    await deleteMongoMoodEntry(id).catch(() => false);
  }
}

// --- Journal Entries ---
export function subscribeJournalEntries(
  userId: string,
  onData: (entries: JournalEntry[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/journalEntries`;
  const q = query(
    collection(db, "users", userId, "journalEntries"),
    where("userId", "==", userId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: JournalEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || "Personal Reflection"),
            content: String(data.content || ""),
            gratitude: String(data.gratitude || ""),
            emotion: (data.emotion as EmotionLabel) || "Calm",
            confidence: Number(data.confidence ?? 70),
            createdAt: tsToMillis(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function addJournalEntry(
  userId: string,
  entry: JournalEntry
): Promise<void> {
  const id = entry.id || sanitizeId("journal");
  try {
    await setDoc(doc(db, "users", userId, "journalEntries", id), {
      userId,
      title: (entry.title.trim() || "Personal Reflection").slice(0, 160),
      content: entry.content.trim().slice(0, 5000),
      gratitude: entry.gratitude.trim().slice(0, 600),
      emotion: entry.emotion,
      confidence: Math.max(0, Math.min(100, Math.round(entry.confidence))),
      createdAt: serverTimestamp(),
    });
    void syncMongoJournalEntry(id, entry).catch(() => {});
  } catch {
    await syncMongoJournalEntry(id, entry).catch(() => false);
  }
}

export async function removeJournalEntry(userId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "users", userId, "journalEntries", id));
    void deleteMongoJournalEntry(id).catch(() => {});
  } catch {
    await deleteMongoJournalEntry(id).catch(() => false);
  }
}

// --- CBT Reframes ---
export function subscribeCbtReframes(
  userId: string,
  onData: (items: CbtReframe[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/cbtReframes`;
  const q = query(
    collection(db, "users", userId, "cbtReframes"),
    where("userId", "==", userId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CbtReframe[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            automaticThought: String(data.automaticThought || ""),
            distortion: String(data.distortion || ""),
            balancedThought: String(data.balancedThought || ""),
            distressBefore: Number(data.distressBefore ?? 6),
            distressAfter: Number(data.distressAfter ?? 3),
            createdAt: tsToMillis(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function addCbtReframe(
  userId: string,
  item: Omit<CbtReframe, "id" | "createdAt">
): Promise<void> {
  const id = sanitizeId("cbt");
  try {
    await setDoc(doc(db, "users", userId, "cbtReframes", id), {
      userId,
      automaticThought: item.automaticThought.trim().slice(0, 1000),
      distortion: (item.distortion.trim() || "Unhelpful Thought Pattern").slice(0, 80),
      balancedThought: item.balancedThought.trim().slice(0, 1500),
      distressBefore: Math.max(1, Math.min(10, Math.round(item.distressBefore))),
      distressAfter: Math.max(1, Math.min(10, Math.round(item.distressAfter))),
      createdAt: serverTimestamp(),
    });
    void syncMongoCbtReframe(id, item).catch(() => {});
  } catch {
    await syncMongoCbtReframe(id, item).catch(() => false);
  }
}

export async function removeCbtReframe(userId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "users", userId, "cbtReframes", id));
    void deleteMongoCbtReframe(id).catch(() => {});
  } catch {
    await deleteMongoCbtReframe(id).catch(() => false);
  }
}

// --- Saved Voice Sessions ---
export function subscribeVoiceSessions(
  userId: string,
  onData: (items: VoiceSessionNote[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/voiceSessions`;
  const q = query(
    collection(db, "users", userId, "voiceSessions"),
    where("userId", "==", userId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: VoiceSessionNote[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            modality: (data.modality as PsychologyModality) || "empathetic",
            voiceName: String(data.voiceName || "Zephyr"),
            durationSec: Number(data.durationSec ?? 0),
            transcriptSummary: String(data.transcriptSummary || ""),
            createdAt: tsToMillis(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function addVoiceSessionNote(
  userId: string,
  note: Omit<VoiceSessionNote, "id" | "createdAt">
): Promise<void> {
  const id = sanitizeId("voice");
  const path = `users/${userId}/voiceSessions/${id}`;
  try {
    await setDoc(doc(db, "users", userId, "voiceSessions", id), {
      userId,
      modality: note.modality,
      voiceName: note.voiceName.slice(0, 32),
      durationSec: Math.max(0, Math.min(7200, Math.round(note.durationSec))),
      transcriptSummary: note.transcriptSummary.trim().slice(0, 4000),
      createdAt: serverTimestamp(),
    });
    void syncMongoVoiceSession(id, note).catch(() => {});
  } catch (error) {
    const synced = await syncMongoVoiceSession(id, note).catch(() => false);
    if (synced) return;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeVoiceSessionNote(
  userId: string,
  id: string
): Promise<void> {
  const path = `users/${userId}/voiceSessions/${id}`;
  try {
    await deleteDoc(doc(db, "users", userId, "voiceSessions", id));
    void deleteMongoVoiceSession(id).catch(() => {});
  } catch (error) {
    const deleted = await deleteMongoVoiceSession(id).catch(() => false);
    if (deleted) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Daily Streak (+1), 10th-Day Milestone Bonuses, and Relief Game (+5) Rewards ---
export function subscribeRewardEvents(
  userId: string,
  onData: (items: RewardEvent[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/rewardEvents`;
  const q = query(
    collection(db, "users", userId, "rewardEvents"),
    where("userId", "==", userId),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RewardEvent[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            dateKey: String(data.dateKey || ""),
            eventType: (data.eventType as RewardEventType) || "daily",
            points: Number(data.points ?? 1),
            streakDay: Number(data.streakDay ?? 1),
            label: String(data.label || "Daily Streak Check-In"),
            gameId: data.gameId ? (data.gameId as GameId) : undefined,
            createdAt: tsToMillis(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Records the user's daily +1 streak reward (idempotent by daily-YYYY-MM-DD)
 * and atomically awards the extra 10th/20th/30th-day milestone bonus when due.
 */
export async function recordDailyStreakReward(
  userId: string,
  dateKey: string,
  streakDay: number
): Promise<{
  dailyAwarded: boolean;
  milestoneBonus: number;
  createdEvents?: RewardEvent[];
}> {
  const safeDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey)
    ? dateKey
    : getTodayDateKey();
  const safeStreakDay = Math.max(1, Math.min(3650, Math.round(streakDay)));
  const dailyId = `daily-${safeDate}`;
  const dailyRef = doc(db, "users", userId, "rewardEvents", dailyId);
  const milestoneBonus = getMilestoneBonusPoints(safeStreakDay);
  const dailyLabel = `Day ${safeStreakDay} Daily Check-In (+1 pt)`.slice(0, 120);
  const milestoneId = `milestone-${safeDate}`;
  const milestoneLabel = `Day ${safeStreakDay} Milestone Extra Reward (+${milestoneBonus} pts)`.slice(
    0,
    120
  );

  const nowTs = Date.now();
  const fallbackEvents: RewardEvent[] = [
    {
      id: dailyId,
      dateKey: safeDate,
      eventType: "daily",
      points: 1,
      streakDay: safeStreakDay,
      label: dailyLabel,
      createdAt: nowTs,
    },
    ...(milestoneBonus > 0
      ? [
          {
            id: milestoneId,
            dateKey: safeDate,
            eventType: "milestone" as const,
            points: milestoneBonus,
            streakDay: safeStreakDay,
            label: milestoneLabel,
            createdAt: nowTs + 1,
          },
        ]
      : []),
  ];

  try {
    const existingDaily = await getDoc(dailyRef);
    if (existingDaily.exists()) {
      return { dailyAwarded: false, milestoneBonus: 0 };
    }

    const batch = writeBatch(db);

    batch.set(dailyRef, {
      userId,
      dateKey: safeDate,
      eventType: "daily",
      points: 1,
      streakDay: safeStreakDay,
      label: dailyLabel,
      createdAt: serverTimestamp(),
    });

    if (milestoneBonus > 0) {
      const milestoneRef = doc(db, "users", userId, "rewardEvents", milestoneId);
      batch.set(milestoneRef, {
        userId,
        dateKey: safeDate,
        eventType: "milestone",
        points: milestoneBonus,
        streakDay: safeStreakDay,
        label: milestoneLabel,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    void syncMongoRewardEvent({
      id: dailyId,
      dateKey: safeDate,
      eventType: "daily",
      points: 1,
      streakDay: safeStreakDay,
      label: dailyLabel,
    }).catch(() => {});
    if (milestoneBonus > 0) {
      void syncMongoRewardEvent({
        id: milestoneId,
        dateKey: safeDate,
        eventType: "milestone",
        points: milestoneBonus,
        streakDay: safeStreakDay,
        label: milestoneLabel,
      }).catch(() => {});
    }
    return { dailyAwarded: true, milestoneBonus };
  } catch {
    // Graceful fallback to MongoDB + local state when Firestore rules/DB aren't enabled yet
    const mongoDaily = await syncMongoRewardEvent({
      id: dailyId,
      dateKey: safeDate,
      eventType: "daily",
      points: 1,
      streakDay: safeStreakDay,
      label: dailyLabel,
    }).catch(() => ({ ok: false, created: false }));

    if (milestoneBonus > 0) {
      await syncMongoRewardEvent({
        id: milestoneId,
        dateKey: safeDate,
        eventType: "milestone",
        points: milestoneBonus,
        streakDay: safeStreakDay,
        label: milestoneLabel,
      }).catch(() => ({ ok: false, created: false }));
    }

    if (mongoDaily.ok && !mongoDaily.created) {
      return { dailyAwarded: false, milestoneBonus: 0 };
    }
    return {
      dailyAwarded: true,
      milestoneBonus,
      createdEvents: fallbackEvents,
    };
  }
}

/**
 * Awards +5 points for playing a stress-relief game (idempotent once per game per day).
 */
export async function recordGameReward(
  userId: string,
  dateKey: string,
  gameId: GameId,
  gameLabel: string,
  streakDay: number
): Promise<boolean> {
  const safeDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey)
    ? dateKey
    : getTodayDateKey();
  const safeStreakDay = Math.max(1, Math.min(3650, Math.round(streakDay)));
  const eventId = `game-${safeDate}-${gameId}`;
  const ref = doc(db, "users", userId, "rewardEvents", eventId);
  const label = `Played ${gameLabel} (+5 pts)`.slice(0, 120);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return false;
    }
    await setDoc(ref, {
      userId,
      dateKey: safeDate,
      eventType: "game",
      points: 5,
      streakDay: safeStreakDay,
      gameId,
      label,
      createdAt: serverTimestamp(),
    });
    void syncMongoRewardEvent({
      id: eventId,
      dateKey: safeDate,
      eventType: "game",
      points: 5,
      streakDay: safeStreakDay,
      gameId,
      label,
    }).catch(() => {});
    return true;
  } catch {
    const mongoRes = await syncMongoRewardEvent({
      id: eventId,
      dateKey: safeDate,
      eventType: "game",
      points: 5,
      streakDay: safeStreakDay,
      gameId,
      label,
    }).catch(() => ({ ok: false, created: false }));
    return mongoRes.ok ? mongoRes.created : true;
  }
}

/**
 * Converts a full WellnessAssessmentSession into a sanitized, image-free Firestore
 * summary document matching firestore.rules `isValidAssessmentSession`.
 */
function buildFirestoreAssessmentPayload(
  userId: string,
  session: WellnessAssessmentSession,
  isCreate: boolean
) {
  const init = session.initialAssessment;
  const fin = session.finalAssessment;
  const completed = session.activities
    .filter((a) => a.status === "completed")
    .map((a) => a.title.slice(0, 120))
    .slice(0, 12);
  const skipped = session.activities
    .filter((a) => a.status === "skipped")
    .map((a) => a.title.slice(0, 120))
    .slice(0, 12);
  const replaced = session.activities
    .filter((a) => a.status === "replaced")
    .map((a) => a.title.slice(0, 120))
    .slice(0, 12);

  const summaryText = session.comparison
    ? [...session.comparison.overallInterpretation.changed, ...session.comparison.overallInterpretation.unchanged]
        .slice(0, 3)
        .join(" ")
        .slice(0, 600)
    : init.aiComparison.userReportedSummary.slice(0, 600);

  return {
    userId,
    status: fin ? ("completed" as const) : ("in_progress" as const),
    initialEmotions: init.selfReport.emotions.slice(0, 11),
    initialStress: Math.max(1, Math.min(10, Math.round(init.selfReport.ratings.stress))),
    initialCalmness: Math.max(1, Math.min(10, Math.round(init.selfReport.ratings.calmness))),
    initialEnergy: Math.max(1, Math.min(10, Math.round(init.selfReport.ratings.energy))),
    initialMood: Math.max(1, Math.min(10, Math.round(init.selfReport.ratings.overallMood))),
    initialNote: (init.selfReport.note ?? "").slice(0, 500),
    initialInputMode: init.inputMode,
    initialVisualQuality: init.visualAssessment?.quality.status ?? "none",
    initialVisualFeedback: init.visualFeedback?.accuracy ?? "none",
    activitiesCount: Math.min(12, session.activities.length),
    completedActivities: completed,
    skippedActivities: skipped,
    replacedActivities: replaced,
    helpfulYesCount: Math.min(12, session.activities.filter((a) => a.helpfulness === "yes").length),
    helpfulLittleCount: Math.min(12, session.activities.filter((a) => a.helpfulness === "a_little").length),
    helpfulNoCount: Math.min(12, session.activities.filter((a) => a.helpfulness === "no").length),
    finalEmotions: fin ? fin.selfReport.emotions.slice(0, 11) : [],
    finalStress: fin ? Math.max(1, Math.min(10, Math.round(fin.selfReport.ratings.stress))) : 0,
    finalCalmness: fin ? Math.max(1, Math.min(10, Math.round(fin.selfReport.ratings.calmness))) : 0,
    finalEnergy: fin ? Math.max(1, Math.min(10, Math.round(fin.selfReport.ratings.energy))) : 0,
    finalMood: fin ? Math.max(1, Math.min(10, Math.round(fin.selfReport.ratings.overallMood))) : 0,
    finalNote: (fin?.selfReport.note ?? "").slice(0, 500),
    finalVisualQuality: fin?.visualAssessment?.quality.status ?? "none",
    visualComparisonStatus: session.comparison?.visualSignalChange.status ?? "unavailable",
    summaryText,
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };
}

export async function saveAssessmentSessionCloud(
  userId: string,
  session: WellnessAssessmentSession
): Promise<void> {
  const safeId = session.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || sanitizeId("assess");
  const path = `users/${userId}/assessmentSessions/${safeId}`;
  const ref = doc(db, "users", userId, "assessmentSessions", safeId);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, buildFirestoreAssessmentPayload(userId, session, true));
    } else if (existing.data()?.status === "in_progress") {
      const payload = buildFirestoreAssessmentPayload(userId, session, false);
      const {
        userId: _uid,
        initialEmotions: _ie,
        initialStress: _is,
        initialCalmness: _ic,
        initialEnergy: _ien,
        initialMood: _im,
        initialNote: _in,
        initialInputMode: _iim,
        initialVisualQuality: _ivq,
        ...updateFields
      } = payload;
      await updateDoc(ref, updateFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAssessmentSessionCloud(
  userId: string,
  sessionId: string
): Promise<void> {
  const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120);
  if (!safeId) return;
  const path = `users/${userId}/assessmentSessions/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", userId, "assessmentSessions", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllAssessmentSessionsCloud(userId: string): Promise<void> {
  const path = `users/${userId}/assessmentSessions`;
  try {
    const q = query(
      collection(db, "users", userId, "assessmentSessions"),
      where("userId", "==", userId)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Permanently deletes all Firestore wellness subcollections and the parent /users/{userId}
 * document owned by the signed-in user (required for Google Play Store account deletion policy).
 */
export async function deleteUserAccountData(userId: string): Promise<void> {
  const subcollections = [
    "dailyUpdates",
    "moodEntries",
    "journalEntries",
    "cbtReframes",
    "appointments",
    "voiceSessions",
    "rewardEvents",
    "assessmentSessions",
  ];

  for (const sub of subcollections) {
    const path = `users/${userId}/${sub}`;
    try {
      const q = query(
        collection(db, "users", userId, sub),
        where("userId", "==", userId)
      );
      const snap = await getDocs(q);
      if (snap.empty) continue;

      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  const profilePath = `users/${userId}`;
  try {
    await deleteDoc(doc(db, "users", userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, profilePath);
  }
}
