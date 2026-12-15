import "dotenv/config";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { execFileSync } from "child_process";
import { closeMongoConnection, getMongoDb } from "../server/mongodb.ts";

const COLLECTIONS = [
  "userProfiles",
  "dailyUpdates",
  "moodEntries",
  "journalEntries",
  "cbtReframes",
  "voiceSessions",
  "rewardEvents",
  "ocularScans",
  "ocularCalibrations",
] as const;

const MAX_LOCAL_BACKUPS = Math.max(3, Number(process.env.MAX_LOCAL_BACKUPS || "14"));

async function runBackup() {
  const db = await getMongoDb();
  if (!db) {
    console.error("MongoDB is not configured or unreachable. Check MONGODB_URI.");
    process.exit(1);
  }

  const backupDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outName = `moodverse-mongo-${stamp}.json.gz`;
  const outPath = path.join(backupDir, outName);
  const shaPath = `${outPath}.sha256`;

  const snapshot: Record<string, unknown> = {
    schemaVersion: "moodverse-db-backup-v1",
    createdAt: new Date().toISOString(),
    dbName: db.databaseName,
    collections: {},
  };

  const counts: Record<string, number> = {};
  const collectionsMap = snapshot.collections as Record<string, unknown[]>;

  for (const name of COLLECTIONS) {
    const docs = await db
      .collection(name)
      .find({}, { projection: { _id: 0 } })
      .toArray();
    collectionsMap[name] = docs;
    counts[name] = docs.length;
  }

  const gzipped = zlib.gzipSync(Buffer.from(JSON.stringify(snapshot), "utf8"), {
    level: zlib.constants.Z_BEST_COMPRESSION,
  });
  const sha256 = crypto.createHash("sha256").update(gzipped).digest("hex");

  fs.writeFileSync(outPath, gzipped, { mode: 0o600 });
  fs.writeFileSync(shaPath, `${sha256}  ${outName}\n`, { mode: 0o600 });

  console.log("Backup created:", outPath);
  console.log("SHA-256:", sha256);
  console.log("Collection counts:", JSON.stringify(counts));

  // Optional encrypted upload to AWS S3 if BACKUP_S3_BUCKET is configured
  const s3Bucket = (process.env.BACKUP_S3_BUCKET || "").trim();
  if (s3Bucket) {
    const s3Prefix = `s3://${s3Bucket.replace(/^s3:\/\//, "").replace(/\/+$/, "")}/moodverse-backups`;
    execFileSync("aws", ["s3", "cp", outPath, `${s3Prefix}/${outName}`, "--sse", "AES256"], {
      stdio: "inherit",
    });
    execFileSync("aws", ["s3", "cp", shaPath, `${s3Prefix}/${outName}.sha256`, "--sse", "AES256"], {
      stdio: "inherit",
    });
    console.log("Uploaded encrypted backup to:", `${s3Prefix}/${outName}`);
  }

  // Rotate older local archives beyond MAX_LOCAL_BACKUPS
  const archives = fs
    .readdirSync(backupDir)
    .filter((f) => f.startsWith("moodverse-mongo-") && f.endsWith(".json.gz"))
    .sort()
    .reverse();

  for (const stale of archives.slice(MAX_LOCAL_BACKUPS)) {
    fs.rmSync(path.join(backupDir, stale), { force: true });
    fs.rmSync(path.join(backupDir, `${stale}.sha256`), { force: true });
  }

  await closeMongoConnection();
}

runBackup().catch(async (err) => {
  console.error("Backup failed:", err instanceof Error ? err.message : String(err));
  await closeMongoConnection();
  process.exit(1);
});
