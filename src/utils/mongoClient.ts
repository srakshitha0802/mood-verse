import type {
  CbtReframe,
  DailyUpdate,
  EmotionLabel,
  GameId,
  JournalEntry,
  MoodEntry,
  MoodScanResult,
  OcularBiometrics,
  OcularDatasetSample,
  RewardEvent,
  RewardEventType,
  UserProfile,
  VoiceSessionNote,
} from "../types";
import { authorizedFetch } from "./authFetch";

interface MongoStatusResponse {
  configured: boolean;
  connected: boolean;
  storage: "mongodb" | "firestore-fallback";
  dbName: string;
}

let cachedStatus: MongoStatusResponse | null = null;
let cachedStatusAt = 0;
let statusInFlight: Promise<MongoStatusResponse> | null = null;

/**
 * Checks whether the backend MongoDB cluster is configured and reachable.
 * Caches healthy checks briefly while retrying disconnected states after 15s
 * so transient network drops recover automatically.
 */
export async function getMongoDbStatus(forceRefresh = false): Promise<MongoStatusResponse> {
  const ttlMs = cachedStatus?.connected ? 120_000 : 15_000;
  if (!forceRefresh && cachedStatus && Date.now() - cachedStatusAt < ttlMs) {
    return cachedStatus;
  }
  if (!forceRefresh && statusInFlight) return statusInFlight;

  statusInFlight = (async () => {
    try {
      const res = await authorizedFetch("/api/db/status", { method: "GET" });
      if (!res.ok) {
        const fallback: MongoStatusResponse = {
          configured: false,
          connected: false,
          storage: "firestore-fallback",
          dbName: "moodverse",
        };
        cachedStatus = fallback;
        cachedStatusAt = Date.now();
        return fallback;
      }
      const data = (await res.json()) as Partial<MongoStatusResponse>;
      const parsed: MongoStatusResponse = {
        configured: Boolean(data.configured),
        connected: Boolean(data.connected),
        storage: data.storage === "mongodb" ? "mongodb" : "firestore-fallback",
        dbName: typeof data.dbName === "string" ? data.dbName : "moodverse",
      };
      cachedStatus = parsed;
      cachedStatusAt = Date.now();
      return parsed;
    } catch {
      const fallback: MongoStatusResponse = {
        configured: false,
        connected: false,
        storage: "firestore-fallback",
        dbName: "moodverse",
      };
      cachedStatus = fallback;
      cachedStatusAt = Date.now();
      return fallback;
    } finally {
      statusInFlight = null;
    }
  })();

  return statusInFlight;
}

async function isMongoReady(): Promise<boolean> {
  const status = await getMongoDbStatus();
  return status.configured && status.connected;
}

export async function fetchMongoOcularCalibrations(): Promise<OcularDatasetSample[]> {
  if (!(await isMongoReady())) return [];
  try {
    const res = await authorizedFetch("/api/db/ocular-calibrations", { method: "GET" });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{ id: string; emotion: EmotionLabel; features: OcularBiometrics }>;
    };
    if (!Array.isArray(data.items)) return [];
    return data.items.map((item) => ({
      id: item.id,
      emotion: item.emotion,
      source: "Personal-User-Calibration" as const,
      userConfirmed: true,
      features: item.features,
    }));
  } catch {
    return [];
  }
}

export async function saveMongoOcularCalibration(
  id: string,
  emotion: EmotionLabel,
  features: OcularBiometrics
): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/ocular-calibrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, emotion, features }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function clearMongoOcularCalibrations(): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/ocular-calibrations", {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveMongoOcularScan(result: MoodScanResult): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/ocular-scans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        primaryEmotion: result.primaryEmotion,
        scores: result.scores.slice(0, 6),
        affect: result.affect,
        detectedSignals: result.detectedSignals.slice(0, 6),
        clinicalInsight: result.clinicalInsight.slice(0, 800),
        recommendedModule: result.recommendedModule,
        recommendedTitle: result.recommendedTitle.slice(0, 120),
        recommendedReason: result.recommendedReason.slice(0, 320),
        recommendedGameId: result.recommendedGameId,
        engineUsed: result.engineUsed.slice(0, 80),
        modalityUsed: result.modalityUsed,
        ocularBiometrics: result.ocularBiometrics,
        ragEvidence: result.ragEvidence?.slice(0, 3),
        timestamp: result.timestamp,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncMongoMoodEntry(id: string, entry: MoodEntry): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/mood-entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        dateLabel: entry.dateLabel.slice(0, 40) || "Today",
        selectedMood: entry.selectedMood,
        detectedEmotion: entry.detectedEmotion,
        confidence: Math.max(0, Math.min(100, Math.round(entry.confidence))),
        note: entry.note.slice(0, 1500),
        scores: entry.scores?.slice(0, 6),
        recommendedModule: entry.recommendedModule,
        timestamp: entry.timestamp,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteMongoMoodEntry(id: string): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch(`/api/db/mood-entries/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncMongoDailyUpdate(
  dateKey: string,
  update: Omit<DailyUpdate, "updatedAt">
): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch(
      `/api/db/daily-updates/${encodeURIComponent(dateKey)}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mood: update.mood,
          energyLevel: Math.max(1, Math.min(5, Math.round(update.energyLevel))),
          sleepHours: Math.max(0, Math.min(24, Number(update.sleepHours.toFixed(1)))),
          hydrationCups: Math.max(0, Math.min(20, Math.round(update.hydrationCups))),
          mindfulMinutes: Math.max(0, Math.min(600, Math.round(update.mindfulMinutes))),
          habits: update.habits
            .map((h) => String(h).trim().slice(0, 64))
            .filter(Boolean)
            .slice(0, 10),
          intention: update.intention.trim().slice(0, 300),
          reflection: update.reflection.trim().slice(0, 1200),
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncMongoJournalEntry(
  id: string,
  entry: JournalEntry
): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/journal-entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        title: (entry.title.trim() || "Personal Reflection").slice(0, 160),
        content: entry.content.trim().slice(0, 5000),
        gratitude: entry.gratitude.trim().slice(0, 600),
        emotion: entry.emotion,
        confidence: Math.max(0, Math.min(100, Math.round(entry.confidence))),
        createdAt: entry.createdAt,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteMongoJournalEntry(id: string): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch(`/api/db/journal-entries/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncMongoCbtReframe(
  id: string,
  item: Omit<CbtReframe, "id" | "createdAt">
): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/cbt-reframes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        automaticThought: item.automaticThought.trim().slice(0, 1000),
        distortion: (item.distortion.trim() || "Unhelpful Thought Pattern").slice(0, 80),
        balancedThought: item.balancedThought.trim().slice(0, 1500),
        distressBefore: Math.max(1, Math.min(10, Math.round(item.distressBefore))),
        distressAfter: Math.max(1, Math.min(10, Math.round(item.distressAfter))),
        createdAt: Date.now(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteMongoCbtReframe(id: string): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch(`/api/db/cbt-reframes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchMongoMoodEntries(): Promise<MoodEntry[]> {
  if (!(await isMongoReady())) return [];
  try {
    const res = await authorizedFetch("/api/db/mood-entries", { method: "GET" });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: MoodEntry[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchMongoDailyUpdates(): Promise<DailyUpdate[]> {
  if (!(await isMongoReady())) return [];
  try {
    const res = await authorizedFetch("/api/db/daily-updates", { method: "GET" });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: DailyUpdate[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchMongoJournalEntries(): Promise<JournalEntry[]> {
  if (!(await isMongoReady())) return [];
  try {
    const res = await authorizedFetch("/api/db/journal-entries", { method: "GET" });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: JournalEntry[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchMongoCbtReframes(): Promise<CbtReframe[]> {
  if (!(await isMongoReady())) return [];
  try {
    const res = await authorizedFetch("/api/db/cbt-reframes", { method: "GET" });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: CbtReframe[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchMongoRewardEvents(): Promise<RewardEvent[]> {
  if (!(await isMongoReady())) return [];
  try {
    const res = await authorizedFetch("/api/db/reward-events", { method: "GET" });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: RewardEvent[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function syncMongoRewardEvent(event: {
  id: string;
  dateKey: string;
  eventType: RewardEventType;
  points: number;
  streakDay: number;
  label: string;
  gameId?: GameId;
}): Promise<{ ok: boolean; created: boolean }> {
  if (!(await isMongoReady())) return { ok: false, created: false };
  try {
    const res = await authorizedFetch("/api/db/reward-events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...event,
        createdAt: Date.now(),
      }),
    });
    if (!res.ok) return { ok: false, created: false };
    const data = (await res.json().catch(() => ({}))) as { created?: boolean };
    return { ok: true, created: data.created !== false };
  } catch {
    return { ok: false, created: false };
  }
}

export async function fetchMongoVoiceSessions(): Promise<VoiceSessionNote[]> {
  if (!(await isMongoReady())) return [];
  try {
    const res = await authorizedFetch("/api/db/voice-sessions", { method: "GET" });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: VoiceSessionNote[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function syncMongoVoiceSession(
  id: string,
  note: Omit<VoiceSessionNote, "id" | "createdAt">
): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/voice-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        modality: note.modality,
        voiceName: note.voiceName.slice(0, 48),
        durationSec: Math.max(0, Math.min(7200, Math.round(note.durationSec))),
        transcriptSummary: note.transcriptSummary.trim().slice(0, 4000),
        createdAt: Date.now(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteMongoVoiceSession(id: string): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch(`/api/db/voice-sessions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchMongoUserProfile(): Promise<Partial<UserProfile> | null> {
  if (!(await isMongoReady())) return null;
  try {
    const res = await authorizedFetch("/api/db/profile", { method: "GET" });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: Partial<UserProfile> | null };
    return data.profile ?? null;
  } catch {
    return null;
  }
}

export async function syncMongoUserProfile(
  prefs: Partial<
    Pick<
      UserProfile,
      | "displayName"
      | "email"
      | "wellnessGoal"
      | "preferredModality"
      | "reminderEnabled"
      | "reminderTime"
      | "reminderFrequency"
    >
  >
): Promise<boolean> {
  if (!(await isMongoReady())) return false;
  try {
    const res = await authorizedFetch("/api/db/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(prefs),
    });
    return res.ok;
  } catch {
    return false;
  }
}
