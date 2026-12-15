import { MongoClient, ServerApiVersion, type Db } from "mongodb";

export interface MongoStorageStatus {
  configured: boolean;
  connected: boolean;
  storage: "mongodb" | "firestore-fallback";
  dbName: string;
  hint?: string;
}

const DEFAULT_DB_NAME = "moodverse";
const RETRY_BACKOFF_MS = 10_000;

let cachedClient: MongoClient | null = null;
let cachedDb: Db | null = null;
let connectingPromise: Promise<Db | null> | null = null;
let indexesInitialized = false;
let nextRetryAfterMs = 0;
let lastFailureHint: string | undefined;

function getSafeDbName(): string {
  const raw = (process.env.MONGODB_DB_NAME || DEFAULT_DB_NAME).trim();
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, "");
  return clean || DEFAULT_DB_NAME;
}

export function isMongoConfigured(): boolean {
  const uri = (process.env.MONGODB_URI || "").trim();
  return uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://");
}

function classifyMongoConnectionError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || "");
  if (
    /SSL alert number 80|tlsv1 alert internal error|ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR/i.test(
      msg
    )
  ) {
    return "MongoDB Atlas rejected the TLS handshake (SSL alert 80). In MongoDB Atlas -> Security -> Network Access, add 0.0.0.0/0 (Allow Access from Anywhere) so this cloud server can connect, then verify the database user credentials in MONGODB_URI.";
  }
  if (/Authentication failed|bad auth/i.test(msg)) {
    return "MongoDB authentication failed. Verify the username and URL-encoded password in MONGODB_URI.";
  }
  if (/ENOTFOUND|ECONNREFUSED|Server selection timed out/i.test(msg)) {
    return "MongoDB host unreachable or timed out. Verify your cluster hostname and Atlas Network Access IP list.";
  }
  return "MongoDB is temporarily unreachable; using Firestore fallback automatically.";
}

async function ensureIndexes(db: Db): Promise<void> {
  if (indexesInitialized) return;
  indexesInitialized = true;
  try {
    await Promise.all([
      db.collection("ocularScans").createIndex({ userId: 1, timestamp: -1 }),
      db.collection("ocularCalibrations").createIndex({ userId: 1, createdAt: -1 }),
      db.collection("moodEntries").createIndex({ userId: 1, timestamp: -1 }),
      db
        .collection("dailyUpdates")
        .createIndex({ userId: 1, dateKey: 1 }, { unique: true }),
      db.collection("journalEntries").createIndex({ userId: 1, createdAt: -1 }),
      db.collection("cbtReframes").createIndex({ userId: 1, createdAt: -1 }),
      db.collection("voiceSessions").createIndex({ userId: 1, createdAt: -1 }),
      db
        .collection("userProfiles")
        .createIndex({ userId: 1 }, { unique: true }),
      db
        .collection("rewardEvents")
        .createIndex({ userId: 1, id: 1 }, { unique: true }),
    ]);
  } catch (err) {
    indexesInitialized = false;
    console.warn(
      "[MongoDB] Non-fatal index warning:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

function invalidateCachedClient(target?: MongoClient | null) {
  if (!target || cachedClient === target) {
    cachedClient = null;
    cachedDb = null;
    indexesInitialized = false;
  }
}

function isTransientMongoError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /MongoNetworkError|MongoServerSelectionError|topology.*closed|ECONNRESET|ETIMEDOUT|PoolCleared|socket.*closed/i.test(
    msg
  );
}

/**
 * Returns the connected MongoDB Db instance if MONGODB_URI is configured,
 * or null if MongoDB is not yet configured or unreachable (graceful Firestore fallback).
 */
export async function getMongoDb(): Promise<Db | null> {
  if (!isMongoConfigured()) {
    return null;
  }
  if (cachedDb && cachedClient) {
    return cachedDb;
  }
  if (Date.now() < nextRetryAfterMs) {
    return null;
  }
  if (connectingPromise) {
    return connectingPromise;
  }

  const uri = (process.env.MONGODB_URI || "").trim();
  const dbName = getSafeDbName();

  connectingPromise = (async () => {
    let client: MongoClient | null = null;
    try {
      client = new MongoClient(uri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 20_000,
        retryWrites: true,
        retryReads: true,
        autoSelectFamily: false,
        serverApi: {
          version: ServerApiVersion.v1,
          strict: true,
          deprecationErrors: true,
        },
      });
      const currentClient = client;
      currentClient.on("close", () => invalidateCachedClient(currentClient));
      currentClient.on("topologyClosed", () =>
        invalidateCachedClient(currentClient)
      );
      await currentClient.connect();
      const db = currentClient.db(dbName);
      await ensureIndexes(db);
      cachedClient = currentClient;
      cachedDb = db;
      nextRetryAfterMs = 0;
      lastFailureHint = undefined;
      return db;
    } catch (err) {
      if (client) {
        await client.close().catch(() => {});
      }
      // Never log raw URI/credentials; use warn + backoff cooldown to avoid noisy error loops
      const hint = classifyMongoConnectionError(err);
      lastFailureHint = hint;
      nextRetryAfterMs = Date.now() + RETRY_BACKOFF_MS;
      console.warn(`[MongoDB] Falling back to Firestore: ${hint}`);
      cachedClient = null;
      cachedDb = null;
      return null;
    } finally {
      connectingPromise = null;
    }
  })();

  return connectingPromise;
}

export async function getMongoStatus(): Promise<MongoStorageStatus> {
  const dbName = getSafeDbName();
  if (!isMongoConfigured()) {
    return {
      configured: false,
      connected: false,
      storage: "firestore-fallback",
      dbName,
    };
  }
  const db = await getMongoDb();
  if (!db) {
    return {
      configured: true,
      connected: false,
      storage: "firestore-fallback",
      dbName,
      ...(lastFailureHint ? { hint: lastFailureHint } : {}),
    };
  }
  try {
    await db.command({ ping: 1 });
    return {
      configured: true,
      connected: true,
      storage: "mongodb",
      dbName,
    };
  } catch (err) {
    const hint = classifyMongoConnectionError(err);
    lastFailureHint = hint;
    nextRetryAfterMs = Date.now() + RETRY_BACKOFF_MS;
    return {
      configured: true,
      connected: false,
      storage: "firestore-fallback",
      dbName,
      hint,
    };
  }
}

export async function closeMongoConnection(): Promise<void> {
  const client = cachedClient;
  cachedClient = null;
  cachedDb = null;
  indexesInitialized = false;
  nextRetryAfterMs = 0;
  lastFailureHint = undefined;
  if (client) {
    try {
      await client.close();
    } catch {
      // Ignore close race on shutdown
    }
  }
}

export interface MongoStoreAdapter {
  isConfigured: () => boolean;
  getStatus: () => Promise<MongoStorageStatus>;
  listOcularScans: (userId: string, limitCount?: number) => Promise<Record<string, unknown>[]>;
  saveOcularScan: (
    userId: string,
    scan: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  listOcularCalibrations: (userId: string) => Promise<Record<string, unknown>[]>;
  saveOcularCalibration: (
    userId: string,
    sample: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  clearOcularCalibrations: (userId: string) => Promise<number>;
  listMoodEntries: (userId: string) => Promise<Record<string, unknown>[]>;
  saveMoodEntry: (
    userId: string,
    entry: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  deleteMoodEntry: (userId: string, id: string) => Promise<boolean>;
  listDailyUpdates: (userId: string) => Promise<Record<string, unknown>[]>;
  upsertDailyUpdate: (
    userId: string,
    dateKey: string,
    update: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  listJournalEntries: (userId: string) => Promise<Record<string, unknown>[]>;
  saveJournalEntry: (
    userId: string,
    entry: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  deleteJournalEntry: (userId: string, id: string) => Promise<boolean>;
  listCbtReframes: (userId: string) => Promise<Record<string, unknown>[]>;
  saveCbtReframe: (
    userId: string,
    item: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  deleteCbtReframe: (userId: string, id: string) => Promise<boolean>;
  listRewardEvents: (userId: string) => Promise<Record<string, unknown>[]>;
  saveRewardEvent: (
    userId: string,
    event: Record<string, unknown>
  ) => Promise<{ created: boolean; event: Record<string, unknown> }>;
  listVoiceSessions?: (userId: string) => Promise<Record<string, unknown>[]>;
  saveVoiceSession?: (
    userId: string,
    note: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  deleteVoiceSession?: (userId: string, id: string) => Promise<boolean>;
  getUserProfile?: (userId: string) => Promise<Record<string, unknown> | null>;
  upsertUserProfile?: (
    userId: string,
    prefs: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
}

async function requireDb(): Promise<Db> {
  const db = await getMongoDb();
  if (!db) {
    throw new Error("MONGODB_NOT_CONNECTED");
  }
  return db;
}

async function withDbRetry<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await requireDb();
  try {
    return await fn(db);
  } catch (err) {
    if (!isTransientMongoError(err)) {
      throw err;
    }
    invalidateCachedClient();
    nextRetryAfterMs = 0;
    const freshDb = await requireDb();
    return fn(freshDb);
  }
}

export function createMongoStoreAdapter(): MongoStoreAdapter {
  return {
    isConfigured: isMongoConfigured,
    getStatus: getMongoStatus,

    async listOcularScans(userId: string, limitCount = 50) {
      return withDbRetry((db) =>
        db
          .collection("ocularScans")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ timestamp: -1 })
          .limit(Math.max(1, Math.min(100, limitCount)))
          .toArray()
      );
    },

    async saveOcularScan(userId: string, scan: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const doc = {
          ...scan,
          id: String(scan.id || `scan-${Date.now()}`),
          userId,
          timestamp: Number(scan.timestamp || Date.now()),
          storedAt: Date.now(),
        };
        await db.collection("ocularScans").insertOne(doc);
        const { _id: _omit, ...clean } = doc as Record<string, unknown>;
        return clean;
      });
    },

    async listOcularCalibrations(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("ocularCalibrations")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .limit(80)
          .toArray()
      );
    },

    async saveOcularCalibration(userId: string, sample: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const doc = {
          ...sample,
          id: String(sample.id || `cal-${Date.now()}`),
          userId,
          source: "Personal-User-Calibration",
          userConfirmed: true,
          createdAt: Date.now(),
        };
        await db.collection("ocularCalibrations").insertOne(doc);
        const { _id: _omit, ...clean } = doc as Record<string, unknown>;
        return clean;
      });
    },

    async clearOcularCalibrations(userId: string) {
      return withDbRetry(async (db) => {
        const res = await db.collection("ocularCalibrations").deleteMany({ userId });
        return res.deletedCount;
      });
    },

    async listMoodEntries(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("moodEntries")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ timestamp: -1 })
          .limit(100)
          .toArray()
      );
    },

    async saveMoodEntry(userId: string, entry: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const doc = {
          ...entry,
          id: String(entry.id || `mood-${Date.now()}`),
          userId,
          timestamp: Number(entry.timestamp || Date.now()),
        };
        await db.collection("moodEntries").updateOne(
          { userId, id: doc.id },
          { $set: doc },
          { upsert: true }
        );
        return doc;
      });
    },

    async deleteMoodEntry(userId: string, id: string) {
      return withDbRetry(async (db) => {
        const res = await db.collection("moodEntries").deleteOne({ userId, id });
        return res.deletedCount > 0;
      });
    },

    async listDailyUpdates(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("dailyUpdates")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ dateKey: -1 })
          .limit(100)
          .toArray()
      );
    },

    async upsertDailyUpdate(
      userId: string,
      dateKey: string,
      update: Record<string, unknown>
    ) {
      return withDbRetry(async (db) => {
        const doc = {
          ...update,
          userId,
          dateKey,
          updatedAt: Date.now(),
        };
        await db.collection("dailyUpdates").updateOne(
          { userId, dateKey },
          { $set: doc },
          { upsert: true }
        );
        return doc;
      });
    },

    async listJournalEntries(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("journalEntries")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray()
      );
    },

    async saveJournalEntry(userId: string, entry: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const doc = {
          ...entry,
          id: String(entry.id || `journal-${Date.now()}`),
          userId,
          createdAt: Number(entry.createdAt || Date.now()),
        };
        await db.collection("journalEntries").updateOne(
          { userId, id: doc.id },
          { $set: doc },
          { upsert: true }
        );
        return doc;
      });
    },

    async deleteJournalEntry(userId: string, id: string) {
      return withDbRetry(async (db) => {
        const res = await db.collection("journalEntries").deleteOne({ userId, id });
        return res.deletedCount > 0;
      });
    },

    async listCbtReframes(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("cbtReframes")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray()
      );
    },

    async saveCbtReframe(userId: string, item: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const doc = {
          ...item,
          id: String(item.id || `cbt-${Date.now()}`),
          userId,
          createdAt: Number(item.createdAt || Date.now()),
        };
        await db.collection("cbtReframes").updateOne(
          { userId, id: doc.id },
          { $set: doc },
          { upsert: true }
        );
        return doc;
      });
    },

    async deleteCbtReframe(userId: string, id: string) {
      return withDbRetry(async (db) => {
        const res = await db.collection("cbtReframes").deleteOne({ userId, id });
        return res.deletedCount > 0;
      });
    },

    async listRewardEvents(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("rewardEvents")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .limit(250)
          .toArray()
      );
    },

    async saveRewardEvent(userId: string, event: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const id = String(event.id || `reward-${Date.now()}`);
        const doc = {
          ...event,
          id,
          userId,
          createdAt: Number(event.createdAt || Date.now()),
        };
        const existing = await db
          .collection("rewardEvents")
          .findOne({ userId, id }, { projection: { _id: 0 } });
        if (existing) {
          return { created: false, event: existing };
        }
        await db.collection("rewardEvents").insertOne(doc);
        const { _id: _omit, ...clean } = doc as Record<string, unknown>;
        return { created: true, event: clean };
      });
    },

    async listVoiceSessions(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("voiceSessions")
          .find({ userId }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .limit(80)
          .toArray()
      );
    },

    async saveVoiceSession(userId: string, note: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const doc = {
          ...note,
          id: String(note.id || `voice-${Date.now()}`),
          userId,
          createdAt: Number(note.createdAt || Date.now()),
        };
        await db.collection("voiceSessions").updateOne(
          { userId, id: doc.id },
          { $set: doc },
          { upsert: true }
        );
        return doc;
      });
    },

    async deleteVoiceSession(userId: string, id: string) {
      return withDbRetry(async (db) => {
        const res = await db.collection("voiceSessions").deleteOne({ userId, id });
        return res.deletedCount > 0;
      });
    },

    async getUserProfile(userId: string) {
      return withDbRetry((db) =>
        db
          .collection("userProfiles")
          .findOne({ userId }, { projection: { _id: 0 } })
      );
    },

    async upsertUserProfile(userId: string, prefs: Record<string, unknown>) {
      return withDbRetry(async (db) => {
        const doc = {
          ...prefs,
          userId,
          updatedAt: Date.now(),
        };
        await db.collection("userProfiles").updateOne(
          { userId },
          { $set: doc, $setOnInsert: { createdAt: Date.now() } },
          { upsert: true }
        );
        const updated = await db
          .collection("userProfiles")
          .findOne({ userId }, { projection: { _id: 0 } });
        return updated ?? doc;
      });
    },
  };
}
