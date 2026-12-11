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
  if (depth > 12 || value === null || typeof value !== "object") {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsUnsafeObjectKeys(item, depth + 1));
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (
      key === "__proto__" ||
      key === "constructor" ||
      key === "prototype" ||
      key.startsWith("$")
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

export const moodScanSchema = z
  .object({
    modality: z.enum(["camera", "voice", "text"]).default("text"),
    text: optionalSanitizedString(1500),
    imageBase64: z.string().max(1_600_000).optional(),
    imageMimeType: z.enum(ALLOWED_IMAGE_MIMES).optional(),
    prosody: prosodySchema.optional(),
    localScores: z.array(localScoreSchema).max(6).optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(
        (data.text && data.text.length > 0) ||
          (data.imageBase64 && data.imageBase64.trim().length > 0) ||
          data.prosody
      ),
    {
      message:
        "Provide a camera snapshot, voice recording, or reflection text to scan.",
    }
  );

export const liveVoiceMessageSchema = z
  .object({
    type: z.enum(["updateContext", "audio", "text"]).optional(),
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

export type AuraChatInput = z.infer<typeof auraChatSchema>;
export type AuraReframeInput = z.infer<typeof auraReframeSchema>;
export type AuraPlanInput = z.infer<typeof auraPlanSchema>;
export type MoodScanInput = z.infer<typeof moodScanSchema>;
export type LiveVoiceMessageInput = z.infer<typeof liveVoiceMessageSchema>;
