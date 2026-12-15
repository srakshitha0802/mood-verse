import "dotenv/config";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { closeMongoConnection, getMongoDb } from "../server/mongodb.ts";

interface BackupSnapshot {
  schemaVersion: string;
  createdAt: string;
  dbName: string;
  collections: Record<string, Array<Record<string, unknown>>>;
}

function getUniqueFilter(collection: string, doc: Record<string, unknown>): Record<string, unknown> | null {
  const userId = typeof doc.userId === "string" ? doc.userId : null;
  if (!userId) return null;
  if (collection === "userProfiles") return { userId };
  if (collection === "dailyUpdates" && typeof doc.dateKey === "string") {
    return { userId, dateKey: doc.dateKey };
  }
  if (typeof doc.id === "string") {
    return { userId, id: doc.id };
  }
  return null;
}

async function runRestore() {
  const argPath = process.argv[2];
  if (!argPath) {
    console.error("Usage: npm run restore:db -- backups/moodverse-mongo-<timestamp>.json.gz");
    process.exit(1);
  }

  const archivePath = path.resolve(process.cwd(), argPath);
  if (!fs.existsSync(archivePath)) {
    console.error("Backup file not found:", archivePath);
    process.exit(1);
  }

  const gzipped = fs.readFileSync(archivePath);
  const shaPath = `${archivePath}.sha256`;
  if (fs.existsSync(shaPath)) {
    const expectedSha = fs.readFileSync(shaPath, "utf8").trim().split(/\s+/)[0];
    const actualSha = crypto.createHash("sha256").update(gzipped).digest("hex");
    if (expectedSha !== actualSha) {
      console.error("Backup checksum mismatch! Aborting restore.");
      process.exit(1);
    }
  }

  const snapshot = JSON.parse(zlib.gunzipSync(gzipped).toString("utf8")) as BackupSnapshot;
  if (snapshot.schemaVersion !== "moodverse-db-backup-v1" || !snapshot.collections) {
    console.error("Unrecognized backup schema version.");
    process.exit(1);
  }

  const db = await getMongoDb();
  if (!db) {
    console.error("MongoDB is not configured or unreachable.");
    process.exit(1);
  }

  const restoredCounts: Record<string, number> = {};
  for (const [collectionName, docs] of Object.entries(snapshot.collections)) {
    if (!Array.isArray(docs) || docs.length === 0) {
      restoredCounts[collectionName] = 0;
      continue;
    }
    let upserted = 0;
    const col = db.collection(collectionName);
    for (const doc of docs) {
      const filter = getUniqueFilter(collectionName, doc);
      if (filter) {
        await col.updateOne(filter, { $set: doc }, { upsert: true });
        upserted += 1;
      }
    }
    restoredCounts[collectionName] = upserted;
  }

  console.log("Restore completed cleanly. Upserted counts:", JSON.stringify(restoredCounts));
  await closeMongoConnection();
}

runRestore().catch(async (err) => {
  console.error("Restore failed:", err instanceof Error ? err.message : String(err));
  await closeMongoConnection();
  process.exit(1);
});
