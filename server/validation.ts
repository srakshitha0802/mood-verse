import { z } from "zod";

export const ALLOWED_EMOTIONS = [
  "Calm",
  "Happy",
  "Stressed",
  "Anxious",
  "Sad",
  "Burnout",
] as const;

export const ALLOWED_MODALITIES = [
  "empathetic",
  "cbt",
  "act",
  "dbt",
  "sleep",
  "coaching",
] as const;

export const ALLOWED_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_SCAN_MODULES = [
  "breathing",
  "voice",
  "aura",
  "psychology",
  "vr",
  "games",
  "soundscapes",
  "care",
] as const;

export const ALLOWED_SCAN_GAMES = [
  "meadow",
  "origami",
  "turbo",
  "kintsugi",
  "mochi",
  "lumina",
  "strawberry",
  "bubbles",
  "starlight",
] as const;

export const ALLOWED_PERSONAS = [
  "granny",
  "mom",
  "sister",
  "friend",
  "son",
  "dad",
  "aura",
] as const;

export const ALLOWED_PACES = ["gentle", "natural", "whisper"] as const;

export const ALLOWED_LANGUAGES = [
  "auto",
  "en",
  "hi",
  "te",
  "ta",
  "kn",
  "ml",
  "bn",
  "mr",
  "es",
  "ja",
  "zh",
  "ko",
  "fr",
  "ar",
  "pt",
  "de",
] as const;

export const ALLOWED_VOICES = [
  "Gacrux",
  "Sulafat",
  "Aoede",
  "Leda",
  "Puck",
  "Enceladus",
  "Zephyr",
  "Vindemiatrix",
  "Kore",
  "Charon",
  "Fenrir",
  "Achernar",
] as const;

/**
 * Strips NUL bytes and unsafe C0/C1 control characters while preserving
 * newlines, tabs, and all international UTF-8 scripts.
 */
export function sanitizeText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .trim();
}

/**
 * Recursively checks parsed JSON payloads for prototype-pollution keys
 * or Mongo/NoSQL operator injection keys (e.g. "$gt", "$ne", "$where").
 */
export function containsUnsafeObjectKeys(
  value: unknown,
  depth = 0
): boolean {
  if (value === null || typeof value !== "object") {
    return false;
  }
  if (depth > 16) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsUnsafeObjectKeys(item, depth + 1));
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (
      key === "__proto__" ||
      key === "constructor" ||
      key === "prototype" ||
      key.startsWith("$") ||
      key.includes("\0")
    ) {
      return true;
    }
    if (containsUnsafeObjectKeys(obj[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

const sanitizedString = (minLen: number, maxLen: number) =>
  z
    .string()
    .transform((s) => sanitizeText(s))
    .refine((s) => s.length >= minLen, {
      message: `Must be at least ${minLen} character(s).`,
    })
    .refine((s) => s.length <= maxLen, {
      message: `Must be at most ${maxLen} characters.`,
    });

const optionalSanitizedString = (maxLen: number) =>
  z
    .string()
    .transform((s) => sanitizeText(s))
    .refine((s) => s.length <= maxLen, {
      message: `Must be at most ${maxLen} characters.`,
    })
    .optional();

export const auraChatSchema = z
  .object({
    messages: z
      .array(
        z
          .object({
            role: z.enum(["user", "assistant"]),
            text: sanitizedString(1, 3000),
          })
          .strict()
      )
      .min(1, "Please provide at least one message for Aura.")
      .max(40, "Conversation window exceeds maximum length."),
    currentMood: z.enum(ALLOWED_EMOTIONS).optional(),
    topicHint: optionalSanitizedString(120),
    modality: z.enum(ALLOWED_MODALITIES).optional(),
  })
  .strict();

export const auraReframeSchema = z
  .object({
    automaticThought: sanitizedString(1, 1000),
    selectedDistortion: optionalSanitizedString(80),
  })
  .strict();

export const auraPlanSchema = z
  .object({
    mood: z.enum(ALLOWED_EMOTIONS).optional(),
    sleepHours: z.number().finite().min(0).max(24).optional(),
    energyLevel: z.number().finite().min(1).max(5).optional(),
    habitsCount: z.number().int().min(0).max(50).optional(),
    wellnessGoal: optionalSanitizedString(200),
    recentDistortion: optionalSanitizedString(80),
    timeOfDay: optionalSanitizedString(30),
  })
  .strict();

const prosodySchema = z
  .object({
    pitchHz: z.number().finite().min(0).max(2000).optional(),
    energyRms: z.number().finite().min(0).max(100).optional(),
    cadenceZcr: z.number().finite().min(0).max(100).optional(),
    brightnessHz: z.number().finite().min(0).max(12000).optional(),
    durationSec: z.number().finite().min(0).max(300).optional(),
  })
  .strict();

const localScoreSchema = z
  .object({
    emotion: z.enum(ALLOWED_EMOTIONS),
    confidence: z.number().finite().min(0).max(100),
  })
  .strict();

export function stripAndValidateBase64Image(
  raw: string
): { valid: true; data: string } | { valid: false; reason: string } {
  const stripped = raw
    .replace(/^data:image\/(?:jpeg|jpg|png|webp);base64,/i, "")
    .trim();
  if (!stripped || stripped.length > 1_500_000) {
    return {
      valid: false,
      reason: "Captured image was empty or exceeded the 1.5MB limit.",
    };
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    return {
      valid: false,
      reason: "Captured image encoding was invalid.",
    };
  }
  return { valid: true, data: stripped };
}

const ocularBiometricsSchema = z
  .object({
    earLeft: z.number().finite().min(0).max(1),
    earRight: z.number().finite().min(0).max(1),
    blinkRatePerMin: z.number().finite().min(0).max(120),
    eyeWide: z.number().finite().min(0).max(1),
    eyeSquint: z.number().finite().min(0).max(1),
    browInnerUp: z.number().finite().min(0).max(1),
    browDown: z.number().finite().min(0).max(1),
    browOuterUp: z.number().finite().min(0).max(1),
    cheekSquint: z.number().finite().min(0).max(1),
    gazeStability: z.number().finite().min(0).max(1),
    gazeDownward: z.number().finite().min(0).max(1),
    gazeAversion: z.number().finite().min(0).max(1),
    eyelidPtosis: z.number().finite().min(0).max(1),
    browAsymmetry: z.number().finite().min(0).max(1),
    smileIntensity: z.number().finite().min(0).max(1).optional(),
    frownTension: z.number().finite().min(0).max(1).optional(),
    baselineCalibrated: z.boolean().optional(),
    framesAnalyzed: z.number().int().min(0).max(100000).optional(),
    trackingConfidence: z.number().finite().min(0).max(100).optional(),
  })
  .strict();

const ragMatchSchema = z
  .object({
    id: sanitizedString(1, 64),
    emotion: z.enum(ALLOWED_EMOTIONS),
    title: sanitizedString(1, 140),
    source: sanitizedString(1, 120),
    facsPattern: sanitizedString(1, 160),
    clinicalSummary: sanitizedString(1, 360),
    similarity: z.number().finite().min(0).max(100),
  })
  .strict();

export const moodScanSchema = z
  .object({
    modality: z.enum(["eyes", "camera", "voice", "text"]).default("text"),
    text: optionalSanitizedString(1500),
    imageBase64: z.string().max(1_600_000).optional(),
    eyeCropBase64: z.string().max(1_600_000).optional(),
    imageMimeType: z.enum(ALLOWED_IMAGE_MIMES).optional(),
    prosody: prosodySchema.optional(),
    ocularBiometrics: ocularBiometricsSchema.optional(),
    ragEvidence: z.array(ragMatchSchema).max(3).optional(),
    localScores: z.array(localScoreSchema).max(6).optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(
        (data.text && data.text.length > 0) ||
          (data.imageBase64 && data.imageBase64.trim().length > 0) ||
          (data.eyeCropBase64 && data.eyeCropBase64.trim().length > 0) ||
          data.prosody ||
          data.ocularBiometrics
      ),
    {
      message:
        "Provide an eye scan, camera snapshot, voice recording, or reflection text to scan.",
    }
  );

export const liveVoiceMessageSchema = z
  .object({
    type: z.enum(["updateContext", "audio", "text", "pause", "resume"]).optional(),
    audio: z
      .string()
      .max(200_000)
      .regex(/^[A-Za-z0-9+/=]+$/, "Invalid PCM audio payload.")
      .optional(),
    text: optionalSanitizedString(1000),
    modality: z.enum(ALLOWED_MODALITIES).optional(),
    pace: z.enum(ALLOWED_PACES).optional(),
    language: z.enum(ALLOWED_LANGUAGES).optional(),
  })
  .strict();

export const safeRecordIdSchema = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{3,80}$/, "Invalid record identifier.");

export const safeDateKeySchema = z
  .string()
  .regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, "Date key must be YYYY-MM-DD.");

export const mongoOcularScanCreateSchema = z
  .object({
    id: safeRecordIdSchema.optional(),
    primaryEmotion: z.enum(ALLOWED_EMOTIONS),
    scores: z.array(localScoreSchema).min(1).max(6),
    affect: z
      .object({
        valence: z.number().finite().min(0).max(100),
        arousal: z.number().finite().min(0).max(100),
        dominance: z.number().finite().min(0).max(100),
      })
      .strict(),
    detectedSignals: z.array(sanitizedString(1, 200)).max(6).default([]),
    clinicalInsight: sanitizedString(1, 800),
    recommendedModule: z.enum(ALLOWED_SCAN_MODULES),
    recommendedTitle: sanitizedString(1, 120),
    recommendedReason: sanitizedString(1, 320),
    recommendedGameId: z.enum(ALLOWED_SCAN_GAMES).optional(),
    engineUsed: sanitizedString(1, 80),
    modalityUsed: z.enum(["eyes", "camera", "voice", "text"]),
    ocularBiometrics: ocularBiometricsSchema.optional(),
    ragEvidence: z.array(ragMatchSchema).max(3).optional(),
    timestamp: z.number().int().positive().optional(),
  })
  .strict();

export const mongoOcularCalibrationCreateSchema = z
  .object({
    id: safeRecordIdSchema.optional(),
    emotion: z.enum(ALLOWED_EMOTIONS),
    features: ocularBiometricsSchema,
  })
  .strict();

export const mongoMoodEntryCreateSchema = z
  .object({
    id: safeRecordIdSchema.optional(),
    dateLabel: sanitizedString(1, 40),
    selectedMood: z.enum(ALLOWED_EMOTIONS),
    detectedEmotion: z.enum(ALLOWED_EMOTIONS),
    confidence: z.number().finite().min(0).max(100),
    note: optionalSanitizedString(1500).default(""),
    scores: z.array(localScoreSchema).max(6).optional(),
    recommendedModule: z.enum(ALLOWED_SCAN_MODULES).default("breathing"),
    timestamp: z.number().int().positive().optional(),
  })
  .strict();

export const mongoDailyUpdateUpsertSchema = z
  .object({
    mood: z.enum(ALLOWED_EMOTIONS),
    energyLevel: z.number().finite().min(1).max(5),
    sleepHours: z.number().finite().min(0).max(24),
    hydrationCups: z.number().finite().min(0).max(20),
    mindfulMinutes: z.number().finite().min(0).max(600),
    habits: z.array(sanitizedString(1, 64)).max(10).default([]),
    intention: optionalSanitizedString(300).default(""),
    reflection: optionalSanitizedString(1200).default(""),
  })
  .strict();

export const mongoJournalEntryCreateSchema = z
  .object({
    id: safeRecordIdSchema.optional(),
    title: sanitizedString(1, 160),
    content: sanitizedString(1, 5000),
    gratitude: optionalSanitizedString(600).default(""),
    emotion: z.enum(ALLOWED_EMOTIONS),
    confidence: z.number().finite().min(0).max(100),
    createdAt: z.number().int().positive().optional(),
  })
  .strict();

export const mongoCbtReframeCreateSchema = z
  .object({
    id: safeRecordIdSchema.optional(),
    automaticThought: sanitizedString(1, 1000),
    distortion: sanitizedString(1, 80),
    balancedThought: sanitizedString(1, 1500),
    distressBefore: z.number().int().min(1).max(10),
    distressAfter: z.number().int().min(1).max(10),
    createdAt: z.number().int().positive().optional(),
  })
  .strict();

export const mongoRewardEventCreateSchema = z
  .object({
    id: safeRecordIdSchema,
    dateKey: safeDateKeySchema,
    eventType: z.enum(["daily", "milestone", "game"]),
    points: z.number().int().min(1).max(500),
    streakDay: z.number().int().min(1).max(3650),
    label: sanitizedString(1, 120),
    gameId: z.enum(ALLOWED_SCAN_GAMES).optional(),
    createdAt: z.number().int().positive().optional(),
  })
  .strict();

export const mongoVoiceSessionCreateSchema = z
  .object({
    id: safeRecordIdSchema.optional(),
    modality: z.enum(ALLOWED_MODALITIES).default("empathetic"),
    voiceName: sanitizedString(1, 48),
    durationSec: z.number().int().min(0).max(7200),
    transcriptSummary: sanitizedString(1, 4000),
    createdAt: z.number().int().positive().optional(),
  })
  .strict();

export const mongoUserProfileUpsertSchema = z
  .object({
    displayName: optionalSanitizedString(120),
    email: optionalSanitizedString(160),
    wellnessGoal: optionalSanitizedString(200),
    preferredModality: z.enum(ALLOWED_MODALITIES).optional(),
    reminderEnabled: z.boolean().optional(),
    reminderTime: z
      .string()
      .regex(/^[0-2][0-9]:[0-5][0-9]$/)
      .optional(),
    reminderFrequency: z.enum(["Daily", "Weekdays", "Twice Daily"]).optional(),
  })
  .strict();

export type AuraChatInput = z.infer<typeof auraChatSchema>;
export type AuraReframeInput = z.infer<typeof auraReframeSchema>;
export type AuraPlanInput = z.infer<typeof auraPlanSchema>;
export type MoodScanInput = z.infer<typeof moodScanSchema>;
export type LiveVoiceMessageInput = z.infer<typeof liveVoiceMessageSchema>;
