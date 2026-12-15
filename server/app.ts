import crypto from "crypto";
import express from "express";
import type http from "http";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  Modality,
  Type,
  type LiveServerMessage,
} from "@google/genai";
import {
  createFirebaseTokenVerifier,
  requireAuth,
  WsTicketStore,
  type AuthenticatedRequest,
  type TokenVerifier,
} from "./auth.ts";
import {
  blockUnsafePayloadKeys,
  createCsrfProtectionMiddleware,
  createRateLimiter,
  createSecurityHeadersMiddleware,
  createStrictCorsMiddleware,
  requestCorrelationMiddleware,
  type CorsConfig,
} from "./security.ts";
import { renderSeoHtml } from "./seo.ts";
import {
  ALLOWED_EMOTIONS,
  ALLOWED_LANGUAGES,
  ALLOWED_MODALITIES,
  ALLOWED_PACES,
  ALLOWED_PERSONAS,
  ALLOWED_SCAN_GAMES,
  ALLOWED_SCAN_MODULES,
  ALLOWED_VOICES,
  auraChatSchema,
  auraPlanSchema,
  auraReframeSchema,
  liveVoiceMessageSchema,
  mongoCbtReframeCreateSchema,
  mongoDailyUpdateUpsertSchema,
  mongoJournalEntryCreateSchema,
  mongoMoodEntryCreateSchema,
  mongoOcularCalibrationCreateSchema,
  mongoOcularScanCreateSchema,
  mongoRewardEventCreateSchema,
  mongoUserProfileUpsertSchema,
  mongoVoiceSessionCreateSchema,
  moodScanSchema,
  safeDateKeySchema,
  safeRecordIdSchema,
  sanitizeText,
  stripAndValidateBase64Image,
} from "./validation.ts";
import {
  createMongoStoreAdapter,
  type MongoStoreAdapter,
} from "./mongodb.ts";
import { handleMcpRequest } from "./mcp.ts";
import { analyzeClinicalFacialOcularCues } from "../src/utils/ocularNeuralEngine.ts";
import {
  AURA_CHAT_SYSTEM_INSTRUCTION,
  buildVoiceSystemInstruction,
  PSYCHOLOGY_MODALITY_PROMPTS,
  VOICE_LANGUAGES,
  VOICE_PERSONAS,
} from "./prompts.ts";

const VALID_SCAN_EMOTIONS = new Set<string>(ALLOWED_EMOTIONS);
const VALID_SCAN_MODULES = new Set<string>(ALLOWED_SCAN_MODULES);
const VALID_SCAN_GAMES = new Set<string>(ALLOWED_SCAN_GAMES);
const VALID_VOICES = new Set<string>(ALLOWED_VOICES);
const VALID_PERSONAS = new Set<string>(ALLOWED_PERSONAS);
const VALID_LANGUAGES = new Set<string>(ALLOWED_LANGUAGES);
const VALID_PACES = new Set<string>(ALLOWED_PACES);
const VALID_MODALITIES = new Set<string>(ALLOWED_MODALITIES);

const SITEMAP_MODULES: Array<{ module?: string; priority: string }> = [
  { priority: "1.0" },
  { module: "voice", priority: "0.9" },
  { module: "scanner", priority: "0.9" },
  { module: "aura", priority: "0.8" },
  { module: "games", priority: "0.8" },
  { module: "vr", priority: "0.8" },
  { module: "breathing", priority: "0.8" },
  { module: "psychology", priority: "0.8" },
  { module: "insights", priority: "0.7" },
  { module: "rewards", priority: "0.8" },
  { module: "checkin", priority: "0.7" },
  { module: "soundscapes", priority: "0.7" },
  { module: "care", priority: "0.7" },
];

export interface GeminiClientProvider {
  (apiVersion?: string): GoogleGenAI;
}

let sharedAiClient: GoogleGenAI | null = null;
let sharedLiveAiClient: GoogleGenAI | null = null;

export function defaultGeminiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in the server environment.");
  }
  if (apiVersion === "v1beta") {
    if (!sharedLiveAiClient) {
      // Live API (BidiGenerateContent) requires v1beta in @google/genai v3+
      sharedLiveAiClient = new GoogleGenAI({
        apiKey,
        apiVersion: "v1beta",
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
    return sharedLiveAiClient;
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return sharedAiClient;
}

function formatFriendlyAiError(
  err: unknown,
  fallback: string
): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || "");
  if (raw.includes("API_KEY") || raw.includes("GEMINI_API_KEY")) {
    return {
      status: 503,
      message:
        "Aura AI is not configured on the server right now. Please try again shortly.",
    };
  }
  if (
    raw.includes("503") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("high demand") ||
    raw.includes("429")
  ) {
    return {
      status: 503,
      message:
        "Aura is experiencing brief high demand right now. Please try again in a few seconds.",
    };
  }
  return { status: 500, message: fallback };
}

function withTimeoutPromise<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out (503 UNAVAILABLE).`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function generateContentResilient(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]
) {
  try {
    return await withTimeoutPromise(
      ai.models.generateContent(params),
      22_000,
      "Primary Gemini request"
    );
  } catch (primaryErr: unknown) {
    const msg =
      primaryErr instanceof Error ? primaryErr.message : String(primaryErr || "");
    const shouldFallback =
      msg.includes("503") ||
      msg.includes("UNAVAILABLE") ||
      msg.includes("high demand") ||
      msg.includes("429") ||
      msg.includes("404") ||
      msg.includes("NOT_FOUND") ||
      msg.includes("timed out");
    if (!shouldFallback) throw primaryErr;
    return await withTimeoutPromise(
      ai.models.generateContent({
        ...params,
        model: "gemini-3.5-flash-lite",
      }),
      22_000,
      "Fallback Gemini request"
    );
  }
}

export function resolveCanonicalOrigin(req: express.Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) {
    try {
      return new URL(envUrl).origin;
    } catch {
      // Fall back to request host
    }
  }
  const forwardedProto = (
    req.headers["x-forwarded-proto"] as string | undefined
  )
    ?.split(",")[0]
    ?.trim();
  const proto = forwardedProto === "https" ? "https" : req.protocol || "https";
  const forwardedHost = (req.headers["x-forwarded-host"] as string | undefined)
    ?.split(",")[0]
    ?.trim();
  const host = (forwardedHost || req.headers.host || "localhost:3000")
    .replace(/[^a-zA-Z0-9.:-]/g, "");
  return `${proto}://${host}`;
}

export interface CreateAppOptions {
  tokenVerifier?: TokenVerifier;
  geminiClientProvider?: GeminiClientProvider;
  wsTicketStore?: WsTicketStore;
  mongoStore?: MongoStoreAdapter;
  cors?: CorsConfig;
  isProduction?: boolean;
  strictFrameOptions?: boolean;
  trustProxyHops?: number;
  globalRateLimit?: { windowMs: number; maxRequests: number };
  aiRateLimit?: { windowMs: number; maxRequests: number };
  ticketRateLimit?: { windowMs: number; maxRequests: number };
  adminRateLimit?: { windowMs: number; maxRequests: number };
  dbRateLimit?: { windowMs: number; maxRequests: number };
  ssrHtmlTemplate?: string;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const tokenVerifier = options.tokenVerifier ?? createFirebaseTokenVerifier();
  const getGeminiClient = options.geminiClientProvider ?? defaultGeminiClient;
  const wsTicketStore = options.wsTicketStore ?? new WsTicketStore();
  const mongoStore = options.mongoStore ?? createMongoStoreAdapter();
  let shuttingDown = false;

  const rawProxyHops =
    options.trustProxyHops ?? Number(process.env.TRUST_PROXY_HOPS || "1");
  app.set(
    "trust proxy",
    Number.isFinite(rawProxyHops) && rawProxyHops >= 0 ? rawProxyHops : 1
  );
  app.disable("x-powered-by");

  // 0. Request correlation ID for ALB / Nginx / CloudWatch tracing
  app.use(requestCorrelationMiddleware);

  // 1. Security Headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy)
  app.use(
    createSecurityHeadersMiddleware({
      isProduction: options.isProduction,
      strictFrameOptions: options.strictFrameOptions,
    })
  );

  // 2. Strict CORS Allowlist & CSRF Protection
  app.use(createStrictCorsMiddleware(options.cors));
  app.use(createCsrfProtectionMiddleware(options.cors));

  // 3. Global IP-level baseline API rate limiter (throttles before JSON body parsing)
  const apiGlobalRateLimit = createRateLimiter({
    keyPrefix: "api-global",
    windowMs: options.globalRateLimit?.windowMs ?? 60_000,
    maxRequests: options.globalRateLimit?.maxRequests ?? 180,
    keyFn: (req) => `ip:${req.ip || req.socket.remoteAddress || "unknown"}`,
  });
  app.use("/api", apiGlobalRateLimit);

  // 4. Bounded JSON Body Parsing & Prototype/NoSQL Key Guard
  app.use(express.json({ limit: "2mb" }));
  app.use(blockUnsafePayloadKeys);

  // Handle malformed JSON cleanly without leaking stack traces
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (
        err instanceof SyntaxError &&
        "status" in err &&
        (err as { status?: number }).status === 400
      ) {
        return res.status(400).json({ error: "Malformed JSON request body." });
      }
      return next(err);
    }
  );

  // Role-Based Access Control middleware tiers
  const requireMemberOrAdmin = requireAuth(tokenVerifier, [
    "member",
    "unverified_member",
    "admin",
  ]);
  const requireAdmin = requireAuth(tokenVerifier, ["admin"]);

  // Short-TTL in-memory response cache to avoid duplicate Gemini token spend on retries
  const aiResponseCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const getCachedAi = <T>(key: string): T | null => {
    const entry = aiResponseCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      aiResponseCache.delete(key);
      return null;
    }
    return entry.payload as T;
  };
  const setCachedAi = (key: string, payload: unknown, ttlMs = 90_000) => {
    if (aiResponseCache.size > 150) {
      const oldestKey = aiResponseCache.keys().next().value;
      if (oldestKey) aiResponseCache.delete(oldestKey);
    }
    aiResponseCache.set(key, { expiresAt: Date.now() + ttlMs, payload });
  };
  const hashCacheKey = (uid: string, route: string, data: unknown) =>
    crypto
      .createHash("sha256")
      .update(`${uid}:${route}:${JSON.stringify(data)}`)
      .digest("hex");

  // Tiered Sliding-Window Rate Limiters
  const aiRateLimit = createRateLimiter({
    keyPrefix: "ai",
    windowMs: options.aiRateLimit?.windowMs ?? 60_000,
    maxRequests: options.aiRateLimit?.maxRequests ?? 30,
  });
  const ticketRateLimit = createRateLimiter({
    keyPrefix: "ws-ticket",
    windowMs: options.ticketRateLimit?.windowMs ?? 60_000,
    maxRequests: options.ticketRateLimit?.maxRequests ?? 15,
  });
  const adminRateLimit = createRateLimiter({
    keyPrefix: "admin",
    windowMs: options.adminRateLimit?.windowMs ?? 60_000,
    maxRequests: options.adminRateLimit?.maxRequests ?? 20,
  });
  const dbRateLimit = createRateLimiter({
    keyPrefix: "db",
    windowMs: options.dbRateLimit?.windowMs ?? 60_000,
    maxRequests: options.dbRateLimit?.maxRequests ?? 90,
  });
  const exportRateLimit = createRateLimiter({
    keyPrefix: "db-export",
    windowMs: 5 * 60_000,
    maxRequests: 6,
  });

  // Dynamic SEO endpoints: robots.txt and sitemap.xml
  app.get("/robots.txt", (req, res) => {
    const origin = resolveCanonicalOrigin(req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(
      `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`
    );
  });

  app.get("/sitemap.xml", (req, res) => {
    const origin = resolveCanonicalOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const urls = SITEMAP_MODULES.map((entry) => {
      const loc = entry.module
        ? `${origin}/?module=${encodeURIComponent(entry.module)}`
        : `${origin}/`;
      return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    }).join("\n");

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
    );
  });

  // Android Play Store TWA Digital Asset Links endpoint
  app.get("/.well-known/assetlinks.json", (_req, res) => {
    const pkg = (process.env.ANDROID_PACKAGE_NAME || "").trim();
    const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || "")
      .split(",")
      .map((fp) => fp.trim())
      .filter(Boolean);

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "public, max-age=3600");

    if (!pkg || fingerprints.length === 0) {
      return res.json([]);
    }

    return res.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: pkg,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  // Public liveness probe (ALB / App Runner / ECS; returns 503 while draining during shutdown)
  app.get("/api/health", (_req, res) => {
    if (shuttingDown) {
      return res.status(503).json({
        status: "draining",
        service: "moodverse",
        timestamp: new Date().toISOString(),
      });
    }
    return res.json({
      status: "ok",
      service: "moodverse",
      timestamp: new Date().toISOString(),
      uptimeSec: Math.round(process.uptime()),
      checks: {
        mongoConfigured: mongoStore.isConfigured(),
        geminiConfigured: Boolean(
          (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim()
        ),
      },
    });
  });

  // Deep readiness check for load balancers & orchestrators
  app.get("/api/health/ready", async (_req, res) => {
    if (shuttingDown) {
      return res.status(503).json({
        ready: false,
        reason: "Server is shutting down.",
      });
    }
    const mongoStatus = await mongoStore.getStatus().catch(() => ({
      configured: mongoStore.isConfigured(),
      connected: false,
      storage: "firestore-fallback" as const,
      dbName: "moodverse",
    }));
    const healthy = !mongoStatus.configured || mongoStatus.connected;
    return res.status(healthy ? 200 : 503).json({
      ready: healthy,
      timestamp: new Date().toISOString(),
      checks: {
        mongodb: mongoStatus.connected
          ? "connected"
          : mongoStatus.configured
            ? "disconnected"
            : "unconfigured-using-fallback",
        geminiConfigured: Boolean(
          (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim()
        ),
      },
    });
  });

  // Admin-only RBAC Security Posture endpoint (strictly enforces role === "admin")
  app.get(
    "/api/admin/security-status",
    requireAdmin,
    adminRateLimit,
    (req: AuthenticatedRequest, res) => {
      return res.json({
        status: "hardened",
        authenticatedAdminUid: req.user?.uid,
        role: req.user?.role,
        controls: {
          schemaValidation: "zod-strict",
          rbac: "firebase-rs256-bearer",
          wsAuth: "single-use-hmac-ticket",
          wsConnectionCap: "per-user-bounded",
          rateLimiting: "global-and-tiered-sliding-window",
          deepPayloadGuard: "body-and-query-depth-bounded",
          cors: "strict-allowlist",
          csrf: "origin-sec-fetch-xrw",
          backupExport: "authenticated-sha256-export",
          headers: [
            "CSP",
            "HSTS",
            "X-Frame-Options",
            "X-Content-Type-Options",
            "Referrer-Policy",
            "X-Request-Id",
          ],
        },
      });
    }
  );

  // Single-use HMAC ticket minting for authenticated Live Voice WebSocket upgrades
  app.post(
    "/api/live-voice/ticket",
    requireMemberOrAdmin,
    ticketRateLimit,
    (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        return res.status(401).json({ error: "Authentication required." });
      }
      const issued = wsTicketStore.issue(req.user);
      return res.json(issued);
    }
  );

  // Authenticated Model Context Protocol (MCP) JSON-RPC 2.0 endpoint (0 LLM tokens)
  app.post(
    "/api/mcp",
    requireMemberOrAdmin,
    aiRateLimit,
    async (req: AuthenticatedRequest, res) => {
      if (!req.user) {
        return res.status(401).json({ error: "Authentication required." });
      }
      const outcome = await handleMcpRequest(req.body, req.user, mongoStore);
      return res.status(outcome.status).json(outcome.body);
    }
  );

  // Aura AI Companion Chat endpoint
  app.post(
    "/api/aura/chat",
    requireMemberOrAdmin,
    aiRateLimit,
    async (req, res) => {
      try {
        const parsedInput = auraChatSchema.safeParse(req.body);
        if (!parsedInput.success) {
          return res.status(400).json({
            error:
              parsedInput.error.issues[0]?.message ||
              "Invalid chat request payload.",
          });
        }

        const { messages, currentMood, topicHint, modality } = parsedInput.data;

        const normalized: Array<{
          role: "user" | "model";
          parts: Array<{ text: string }>;
        }> = [];
        for (const raw of messages.slice(-8)) {
          const text = raw.text;
          if (!text) continue;
          const role: "user" | "model" =
            raw.role === "assistant" ? "model" : "user";
          if (normalized.length === 0 && role === "model") {
            continue;
          }
          const prev = normalized[normalized.length - 1];
          if (prev && prev.role === role) {
            prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`;
          } else {
            normalized.push({ role, parts: [{ text }] });
          }
        }

        if (normalized.length === 0) {
          return res
            .status(400)
            .json({ error: "Please share a thought or question for Aura." });
        }

        const ai = getGeminiClient();
        const modalityNote =
          modality && PSYCHOLOGY_MODALITY_PROMPTS[modality]
            ? `\n\nActive Psychological Approach:\n${PSYCHOLOGY_MODALITY_PROMPTS[modality]}`
            : "";

        const contextNote = [
          currentMood
            ? `The user's current detected emotional state is: ${currentMood}.`
            : "",
          topicHint ? `Relevant life context detected: ${topicHint}.` : "",
        ]
          .filter(Boolean)
          .join(" ");

        const response = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: normalized,
          config: {
            maxOutputTokens: 420,
            thinkingConfig: { thinkingBudget: 0 },
            systemInstruction: `${AURA_CHAT_SYSTEM_INSTRUCTION}${modalityNote}${
              contextNote ? `\n\nContext: ${contextNote}` : ""
            }`,
          },
        });

        const replyText = response.text?.trim();
        if (!replyText) {
          return res.status(502).json({
            error:
              "Aura received an empty response. Please try sharing that again.",
          });
        }

        return res.json({ reply: replyText });
      } catch (err: unknown) {
        console.error("[Aura Chat Error]", err);
        const formatted = formatFriendlyAiError(
          err,
          "Aura couldn't respond right now. Please try again in a moment."
        );
        return res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // CBT Thought Reframer AI Helper endpoint
  app.post(
    "/api/aura/reframe",
    requireMemberOrAdmin,
    aiRateLimit,
    async (req, res) => {
      try {
        const parsedInput = auraReframeSchema.safeParse(req.body);
        if (!parsedInput.success) {
          return res.status(400).json({
            error:
              parsedInput.error.issues[0]?.message ||
              "Please enter a valid thought to reframe.",
          });
        }

        const { automaticThought, selectedDistortion } = parsedInput.data;
        const ai = getGeminiClient();
        const response = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: `CBT reframe for: "${automaticThought}"${selectedDistortion ? ` (pattern: ${selectedDistortion})` : ""}`,
          config: {
            maxOutputTokens: 300,
            thinkingConfig: { thinkingBudget: 0 },
            systemInstruction:
              "Warm, realistic CBT practitioner. Return concise JSON: detectedDistortion, first-person balancedThought ('I...'), and 1-sentence somatic groundingCue.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedDistortion: { type: Type.STRING },
                balancedThought: { type: Type.STRING },
                groundingCue: { type: Type.STRING },
              },
              required: [
                "detectedDistortion",
                "balancedThought",
                "groundingCue",
              ],
            },
          },
        });

        const raw = (response.text || "")
          .trim()
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/\s*```$/i, "");

        let parsed: {
          detectedDistortion?: string;
          balancedThought?: string;
          groundingCue?: string;
        };
        try {
          parsed = JSON.parse(raw) as typeof parsed;
        } catch {
          return res.status(502).json({
            error:
              "Aura received an unexpected format. Please try reframing again.",
          });
        }

        if (
          !parsed?.balancedThought ||
          typeof parsed.balancedThought !== "string"
        ) {
          return res.status(502).json({
            error: "Aura could not finish that reframe. Please try again.",
          });
        }

        return res.json({
          detectedDistortion:
            typeof parsed.detectedDistortion === "string" &&
            parsed.detectedDistortion.trim()
              ? parsed.detectedDistortion.trim().slice(0, 80)
              : selectedDistortion || "Unhelpful Thought Pattern",
          balancedThought: parsed.balancedThought.trim().slice(0, 1500),
          groundingCue:
            typeof parsed.groundingCue === "string"
              ? parsed.groundingCue.trim().slice(0, 300)
              : "Unclench your jaw and take one slow breath out.",
        });
      } catch (err: unknown) {
        console.error("[Aura Reframe Error]", err);
        const formatted = formatFriendlyAiError(
          err,
          "Could not generate a CBT reframe right now. Please try again in a moment."
        );
        return res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // Personalized AI Daily Reset Plan endpoint
  app.post(
    "/api/aura/plan",
    requireMemberOrAdmin,
    aiRateLimit,
    async (req, res) => {
      try {
        const parsedInput = auraPlanSchema.safeParse(req.body);
        if (!parsedInput.success) {
          return res.status(400).json({
            error:
              parsedInput.error.issues[0]?.message ||
              "Invalid reset plan parameters.",
          });
        }

        const {
          mood,
          sleepHours,
          energyLevel,
          habitsCount,
          wellnessGoal,
          recentDistortion,
          timeOfDay,
        } = parsedInput.data;

        const uid = (req as AuthenticatedRequest).user?.uid || "anon";
        const planCacheKey = hashCacheKey(uid, "plan", parsedInput.data);
        const cachedPlan = getCachedAi<Record<string, unknown>>(planCacheKey);
        if (cachedPlan) {
          return res.json(cachedPlan);
        }

        const ai = getGeminiClient();
        const response = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: `3-step reset plan | time=${timeOfDay || "today"} mood=${mood || "Calm"} sleep=${sleepHours ?? "?"}h energy=${energyLevel ?? "?"}/5 habits=${habitsCount ?? 0} goal="${wellnessGoal || "Calm habits"}"${recentDistortion ? ` trap=${recentDistortion}` : ""}
Modules: breathing|voice|aura|psychology|vr|games|soundscapes|care. Include >=1 "games" step (meadow|kintsugi|origami|turbo|mochi|lumina).`,
          config: {
            maxOutputTokens: 450,
            thinkingConfig: { thinkingBudget: 0 },
            systemInstruction:
              "Warm clinical-psychology wellness coach. Return a concise 3-step protocol (2-10 min each) avoiding toxic positivity.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                focusAffirmation: { type: Type.STRING },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      durationMin: { type: Type.INTEGER },
                      reason: { type: Type.STRING },
                      targetModule: { type: Type.STRING },
                      recommendedGameId: { type: Type.STRING },
                    },
                    required: ["title", "durationMin", "reason", "targetModule"],
                  },
                },
              },
              required: ["headline", "focusAffirmation", "steps"],
            },
          },
        });

        const raw = (response.text || "")
          .trim()
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/\s*```$/i, "");

        let parsed: {
          headline?: string;
          focusAffirmation?: string;
          steps?: Array<{
            title: string;
            durationMin: number;
            reason: string;
            targetModule: string;
            recommendedGameId?: string;
          }>;
        };
        try {
          parsed = JSON.parse(raw) as typeof parsed;
        } catch {
          return res.status(502).json({
            error:
              "Aura received an unexpected plan format. Please tap Refresh Plan.",
          });
        }

        if (
          !parsed?.headline ||
          !Array.isArray(parsed.steps) ||
          parsed.steps.length === 0
        ) {
          return res.status(502).json({
            error: "Aura could not finish your reset plan. Please try again.",
          });
        }

        setCachedAi(planCacheKey, parsed);
        return res.json(parsed);
      } catch (err: unknown) {
        console.error("[Aura Plan Error]", err);
        const formatted = formatFriendlyAiError(
          err,
          "Could not craft your reset plan right now. Please try again in a moment."
        );
        return res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // Multimodal Mood Scanner endpoint
  app.post(
    "/api/mood-scan",
    requireMemberOrAdmin,
    aiRateLimit,
    async (req, res) => {
      try {
        const parsedInput = moodScanSchema.safeParse(req.body);
        if (!parsedInput.success) {
          return res.status(400).json({
            error:
              parsedInput.error.issues[0]?.message ||
              "Provide a valid camera snapshot, voice recording, or reflection text to scan.",
          });
        }

        const {
          modality,
          text: cleanText = "",
          imageBase64,
          eyeCropBase64,
          imageMimeType,
          prosody,
          ocularBiometrics,
          ragEvidence,
          localScores,
        } = parsedInput.data;

        const hasImage = Boolean(imageBase64 && imageBase64.trim().length > 0);
        const hasEyeCrop = Boolean(
          eyeCropBase64 && eyeCropBase64.trim().length > 0
        );
        const uid = (req as AuthenticatedRequest).user?.uid || "anon";
        const scanCacheKey = hashCacheKey(uid, "mood-scan", parsedInput.data);
        const cachedScan = getCachedAi<Record<string, unknown>>(scanCacheKey);
        if (cachedScan) {
          return res.json({ ...cachedScan, timestamp: Date.now() });
        }

        const parts: Array<
          | { text: string }
          | { inlineData: { mimeType: string; data: string } }
        > = [];

        if (hasImage && imageBase64) {
          const validatedImg = stripAndValidateBase64Image(imageBase64);
          if (!validatedImg.valid) {
            return res.status(400).json({ error: validatedImg.reason });
          }
          parts.push({
            inlineData: {
              mimeType: imageMimeType ?? "image/jpeg",
              data: validatedImg.data,
            },
          });
        }

        // Skip sending redundant second image crop to Gemini when full image + high-confidence MediaPipe telemetry are already present
        const skipRedundantEyeCrop =
          hasImage &&
          Boolean(ocularBiometrics && (ocularBiometrics.trackingConfidence ?? 0) >= 65);
        if (hasEyeCrop && eyeCropBase64 && !skipRedundantEyeCrop) {
          const validatedEyeCrop = stripAndValidateBase64Image(eyeCropBase64);
          if (!validatedEyeCrop.valid) {
            return res.status(400).json({ error: validatedEyeCrop.reason });
          }
          parts.push({
            inlineData: {
              mimeType: "image/jpeg",
              data: validatedEyeCrop.data,
            },
          });
        }

        const localHint =
          Array.isArray(localScores) && localScores.length > 0
            ? localScores
                .map((s) => `${s.emotion}:${Math.round(s.confidence)}%`)
                .join(",")
            : "none";

        const prosodySummary = prosody
          ? `Pitch=${Math.round(prosody.pitchHz ?? 0)}Hz RMS=${Math.round(
              prosody.energyRms ?? 0
            )}% ZCR=${Math.round(prosody.cadenceZcr ?? 0)}% Bright=${Math.round(
              prosody.brightnessHz ?? 0
            )}Hz`
          : "none";

        const clinicalObs = ocularBiometrics
          ? analyzeClinicalFacialOcularCues(ocularBiometrics)
          : null;
        const ocularSummary = clinicalObs
          ? clinicalObs.compactTelemetryLine
          : "none";

        const ragSummary =
          Array.isArray(ragEvidence) && ragEvidence.length > 0
            ? ragEvidence
                .map(
                  (doc, i) =>
                    `${i + 1}.[${doc.emotion} ${Math.round(doc.similarity)}%] ${doc.title} (${doc.facsPattern})`
                )
                .join(" | ")
            : "none";

        const isEyesModality = modality === "eyes";

        parts.push({
          text: `MoodScan(${modality}) text=${cleanText ? `"${cleanText}"` : "none"}
Prosody: ${prosodySummary}
FACS/Ocular: ${ocularSummary}
LocalPrior(${isEyesModality ? "synthetic-ocular" : "text-prosody"}): ${localHint}
RAG: ${ragSummary}
Rules: 1) Inspect image FACS cues FIRST (Duchenne AU6+AU12=Happy vs masked smile; AU1+M64+AU15=Sad; AU4+AU7=Stressed; AU5+saccades=Anxious; AU43 ptosis=Burnout; relaxed=Calm). Honor text negations. Non-diagnostic. 2) Return 6 integer scores summing to 100, Russell affect (0-100), 2-4 detectedSignals, <=4 actionUnits, 2-sentence clinicalInsight, recommendedModule, recommendedGameId, and 3-step recommendedChecklist.`,
        });

        const ai = getGeminiClient();
        const response = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: [{ role: "user", parts }],
          config: {
            maxOutputTokens: 650,
            thinkingConfig: { thinkingBudget: 0 },
            systemInstruction:
              "Moodverse clinician-informed affective & periocular FACS analyzer (AU1,2,4,5,6,7,12,15,43). Distinguish Duchenne joy vs masked smiles, Veraguth Omega sadness, stress, anxiety, burnout, calm. Warm, concise, non-diagnostic relative signals.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                primaryEmotion: { type: Type.STRING },
                scores: {
                  type: Type.OBJECT,
                  properties: {
                    Calm: { type: Type.INTEGER },
                    Happy: { type: Type.INTEGER },
                    Stressed: { type: Type.INTEGER },
                    Anxious: { type: Type.INTEGER },
                    Sad: { type: Type.INTEGER },
                    Burnout: { type: Type.INTEGER },
                  },
                  required: [
                    "Calm",
                    "Happy",
                    "Stressed",
                    "Anxious",
                    "Sad",
                    "Burnout",
                  ],
                },
                affect: {
                  type: Type.OBJECT,
                  properties: {
                    valence: { type: Type.INTEGER },
                    arousal: { type: Type.INTEGER },
                    dominance: { type: Type.INTEGER },
                  },
                  required: ["valence", "arousal", "dominance"],
                },
                detectedSignals: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                actionUnits: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      code: { type: Type.STRING },
                      name: { type: Type.STRING },
                      intensity: { type: Type.STRING },
                      cue: { type: Type.STRING },
                    },
                    required: ["code", "name", "intensity", "cue"],
                  },
                },
                clinicalInsight: { type: Type.STRING },
                recommendedModule: { type: Type.STRING },
                recommendedTitle: { type: Type.STRING },
                recommendedReason: { type: Type.STRING },
                recommendedGameId: { type: Type.STRING },
                recommendedChecklist: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      durationMin: { type: Type.INTEGER },
                      targetModule: { type: Type.STRING },
                      targetGameId: { type: Type.STRING },
                    },
                    required: ["title", "subtitle", "durationMin", "targetModule"],
                  },
                },
              },
              required: [
                "primaryEmotion",
                "scores",
                "affect",
                "detectedSignals",
                "clinicalInsight",
                "recommendedModule",
                "recommendedTitle",
                "recommendedReason",
              ],
            },
          },
        });

        const raw = (response.text || "")
          .trim()
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/\s*```$/i, "");

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          const firstBrace = raw.indexOf("{");
          const lastBrace = raw.lastIndexOf("}");
          if (firstBrace !== -1 && lastBrace > firstBrace) {
            try {
              parsed = JSON.parse(
                raw.slice(firstBrace, lastBrace + 1)
              ) as Record<string, unknown>;
            } catch {
              return res.status(502).json({
                error:
                  "Mood Scanner received an unexpected response format. Please scan again.",
              });
            }
          } else {
            return res.status(502).json({
              error:
                "Mood Scanner received an unexpected response format. Please scan again.",
            });
          }
        }

        const scoreMap = new Map<string, number>();
        if (Array.isArray(parsed.scores)) {
          for (const item of parsed.scores) {
            if (item && typeof item === "object") {
              const em = String((item as { emotion?: unknown }).emotion || "");
              const conf = Number(
                (item as { confidence?: unknown }).confidence || 0
              );
              if (VALID_SCAN_EMOTIONS.has(em)) {
                scoreMap.set(em, Math.max(1, Math.min(100, Math.round(conf))));
              }
            }
          }
        } else if (parsed.scores && typeof parsed.scores === "object") {
          const obj = parsed.scores as Record<string, unknown>;
          for (const em of VALID_SCAN_EMOTIONS) {
            if (obj[em] !== undefined) {
              scoreMap.set(
                em,
                Math.max(1, Math.min(100, Math.round(Number(obj[em]) || 1)))
              );
            }
          }
        }

        const normalizedScores = Array.from(VALID_SCAN_EMOTIONS).map(
          (emotion) => ({
            emotion,
            confidence: scoreMap.get(emotion) ?? 4,
          })
        );
        const totalScore =
          normalizedScores.reduce((acc, s) => acc + s.confidence, 0) || 100;
        const calibratedScores = normalizedScores
          .map((s) => ({
            emotion: s.emotion,
            confidence: Math.max(
              1,
              Math.round((s.confidence / totalScore) * 100)
            ),
          }))
          .sort((a, b) => b.confidence - a.confidence);
        const scoreDrift =
          100 - calibratedScores.reduce((acc, s) => acc + s.confidence, 0);
        calibratedScores[0].confidence += scoreDrift;

        const primaryEmotion = VALID_SCAN_EMOTIONS.has(
          String(parsed.primaryEmotion || "")
        )
          ? String(parsed.primaryEmotion)
          : calibratedScores[0].emotion;

        const rawAffect = (
          parsed.affect && typeof parsed.affect === "object"
            ? parsed.affect
            : {}
        ) as Record<string, unknown>;

        const clampPct = (v: unknown, fb: number) =>
          Math.max(4, Math.min(96, Math.round(Number(v) || fb)));

        const recommendedModule = VALID_SCAN_MODULES.has(
          String(parsed.recommendedModule || "")
        )
          ? String(parsed.recommendedModule)
          : "breathing";

        const recommendedGameId = VALID_SCAN_GAMES.has(
          String(parsed.recommendedGameId || "")
        )
          ? String(parsed.recommendedGameId)
          : "meadow";

        const actionUnits =
          (hasImage || hasEyeCrop || Boolean(ocularBiometrics)) &&
          Array.isArray(parsed.actionUnits)
            ? parsed.actionUnits
                .filter((au): au is Record<string, unknown> =>
                  Boolean(au && typeof au === "object")
                )
                .slice(0, 5)
                .map((au) => ({
                  code: String(au.code || "AU").slice(0, 12),
                  name: String(au.name || "Expression Cue").slice(0, 60),
                  intensity:
                    au.intensity === "High" || au.intensity === "Moderate"
                      ? au.intensity
                      : "Low",
                  cue: String(au.cue || "").slice(0, 160),
                }))
            : [];

        const detectedSignals = Array.isArray(parsed.detectedSignals)
          ? parsed.detectedSignals
              .map((s) => String(s || "").trim().slice(0, 160))
              .filter(Boolean)
              .slice(0, 5)
          : [];

        const recommendedChecklist = Array.isArray(parsed.recommendedChecklist)
          ? parsed.recommendedChecklist
              .filter((item): item is Record<string, unknown> =>
                Boolean(item && typeof item === "object")
              )
              .slice(0, 4)
              .map((item, idx) => {
                const mod = VALID_SCAN_MODULES.has(String(item.targetModule || ""))
                  ? String(item.targetModule)
                  : recommendedModule;
                const game = VALID_SCAN_GAMES.has(String(item.targetGameId || ""))
                  ? String(item.targetGameId)
                  : undefined;
                return {
                  id: `ai-step-${idx + 1}`,
                  title: String(item.title || "Guided Relief Step").slice(0, 80),
                  subtitle: String(item.subtitle || "Short evidence-based mood reset").slice(0, 140),
                  durationMin: Math.max(1, Math.min(20, Math.round(Number(item.durationMin) || 3))),
                  targetModule: mod,
                  ...(mod === "games" && game ? { targetGameId: game } : {}),
                  completed: false,
                };
              })
          : undefined;

        const finalScanPayload = {
          primaryEmotion,
          scores: calibratedScores,
          affect: {
            valence: clampPct(rawAffect.valence, 50),
            arousal: clampPct(rawAffect.arousal, 50),
            dominance: clampPct(rawAffect.dominance, 50),
          },
          detectedSignals,
          actionUnits,
          clinicalInsight: String(
            parsed.clinicalInsight ||
              "Your emotional signals have been analyzed across ocular, facial, vocal, and text cues."
          ).slice(0, 600),
          recommendedModule,
          recommendedTitle: String(
            parsed.recommendedTitle || "Guided Calm Practice"
          ).slice(0, 100),
          recommendedReason: String(
            parsed.recommendedReason ||
              "A brief intentional practice matched to your current affective state."
          ).slice(0, 300),
          recommendedGameId,
          ...(recommendedChecklist && recommendedChecklist.length > 0
            ? { recommendedChecklist }
            : {}),
          engineUsed: isEyesModality
            ? "Hybrid ResMLP + Vector RAG + Gemini Vision"
            : "Multimodal AI + Trained ML",
          modalityUsed: modality,
          ...(ocularBiometrics ? { ocularBiometrics } : {}),
          ...(ragEvidence && ragEvidence.length > 0 ? { ragEvidence } : {}),
          timestamp: Date.now(),
        };

        // Best-effort non-blocking archive into MongoDB when configured
        const authedUid = (req as AuthenticatedRequest).user?.uid;
        if (authedUid && mongoStore.isConfigured()) {
          void mongoStore
            .saveOcularScan(authedUid, finalScanPayload)
            .catch(() => {
              // Non-blocking storage archive
            });
        }

        setCachedAi(scanCacheKey, finalScanPayload);
        return res.json(finalScanPayload);
      } catch (err: unknown) {
        console.error("[Mood Scanner Error]", err);
        const formatted = formatFriendlyAiError(
          err,
          "Could not complete the multimodal scan right now. Please try again or run the Local Trained Model."
        );
        return res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // ============================================================================
  // Authenticated MongoDB Persistent Storage Endpoints (/api/db/*)
  // Every operation strictly scopes to req.user.uid (Firebase RS256 verified)
  // ============================================================================
  const handleMongoRouteError = (err: unknown, res: express.Response) => {
    const msg = err instanceof Error ? err.message : String(err || "");
    if (msg === "MONGODB_NOT_CONNECTED") {
      return res.status(503).json({
        error:
          "MongoDB is not connected yet. Add MONGODB_URI to your environment secrets to enable MongoDB cloud storage.",
        code: "MONGODB_NOT_CONNECTED",
      });
    }
    console.error("[MongoDB API Error]", msg);
    return res
      .status(500)
      .json({ error: "Database operation could not be completed right now." });
  };

  app.get(
    "/api/db/status",
    requireMemberOrAdmin,
    dbRateLimit,
    async (_req, res) => {
      const status = await mongoStore.getStatus();
      return res.json(status);
    }
  );

  // Ocular & Mood Scan History
  app.get(
    "/api/db/ocular-scans",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = await mongoStore.listOcularScans(req.user!.uid, 50);
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.post(
    "/api/db/ocular-scans",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoOcularScanCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid ocular scan payload.",
        });
      }
      try {
        const saved = await mongoStore.saveOcularScan(req.user!.uid, parsed.data);
        return res.status(201).json({ item: saved });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Personal Eye Calibrations (synced across devices for hybrid neural retraining)
  app.get(
    "/api/db/ocular-calibrations",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = await mongoStore.listOcularCalibrations(req.user!.uid);
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.post(
    "/api/db/ocular-calibrations",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoOcularCalibrationCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error:
            parsed.error.issues[0]?.message || "Invalid ocular calibration payload.",
        });
      }
      try {
        const saved = await mongoStore.saveOcularCalibration(
          req.user!.uid,
          parsed.data
        );
        return res.status(201).json({ item: saved });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.delete(
    "/api/db/ocular-calibrations",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const deletedCount = await mongoStore.clearOcularCalibrations(req.user!.uid);
        return res.json({ deletedCount });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Mood Entries
  app.get(
    "/api/db/mood-entries",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = await mongoStore.listMoodEntries(req.user!.uid);
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.post(
    "/api/db/mood-entries",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoMoodEntryCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid mood entry payload.",
        });
      }
      try {
        const saved = await mongoStore.saveMoodEntry(req.user!.uid, parsed.data);
        return res.status(201).json({ item: saved });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.delete(
    "/api/db/mood-entries/:id",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const idCheck = safeRecordIdSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        return res.status(400).json({ error: "Invalid mood entry ID." });
      }
      try {
        const deleted = await mongoStore.deleteMoodEntry(req.user!.uid, idCheck.data);
        return res.json({ deleted });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Daily Check-in Updates
  app.get(
    "/api/db/daily-updates",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = await mongoStore.listDailyUpdates(req.user!.uid);
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.put(
    "/api/db/daily-updates/:dateKey",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const keyCheck = safeDateKeySchema.safeParse(req.params.dateKey);
      if (!keyCheck.success) {
        return res.status(400).json({ error: "Date key must be YYYY-MM-DD." });
      }
      const parsed = mongoDailyUpdateUpsertSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid daily update payload.",
        });
      }
      try {
        const saved = await mongoStore.upsertDailyUpdate(
          req.user!.uid,
          keyCheck.data,
          parsed.data
        );
        return res.json({ item: saved });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Private Journal Entries
  app.get(
    "/api/db/journal-entries",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = await mongoStore.listJournalEntries(req.user!.uid);
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.post(
    "/api/db/journal-entries",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoJournalEntryCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid journal entry payload.",
        });
      }
      try {
        const saved = await mongoStore.saveJournalEntry(req.user!.uid, parsed.data);
        return res.status(201).json({ item: saved });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.delete(
    "/api/db/journal-entries/:id",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const idCheck = safeRecordIdSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        return res.status(400).json({ error: "Invalid journal entry ID." });
      }
      try {
        const deleted = await mongoStore.deleteJournalEntry(
          req.user!.uid,
          idCheck.data
        );
        return res.json({ deleted });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // CBT Thought Reframes
  app.get(
    "/api/db/cbt-reframes",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = await mongoStore.listCbtReframes(req.user!.uid);
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.post(
    "/api/db/cbt-reframes",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoCbtReframeCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid CBT reframe payload.",
        });
      }
      try {
        const saved = await mongoStore.saveCbtReframe(req.user!.uid, parsed.data);
        return res.status(201).json({ item: saved });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.delete(
    "/api/db/cbt-reframes/:id",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const idCheck = safeRecordIdSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        return res.status(400).json({ error: "Invalid CBT reframe ID." });
      }
      try {
        const deleted = await mongoStore.deleteCbtReframe(
          req.user!.uid,
          idCheck.data
        );
        return res.json({ deleted });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Streak & Game Rewards
  app.get(
    "/api/db/reward-events",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = await mongoStore.listRewardEvents(req.user!.uid);
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.post(
    "/api/db/reward-events",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoRewardEventCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid reward event payload.",
        });
      }
      try {
        const result = await mongoStore.saveRewardEvent(req.user!.uid, parsed.data);
        return res.status(result.created ? 201 : 200).json(result);
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Voice Companion Session Notes
  app.get(
    "/api/db/voice-sessions",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const items = mongoStore.listVoiceSessions
          ? await mongoStore.listVoiceSessions(req.user!.uid)
          : [];
        return res.json({ items });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.post(
    "/api/db/voice-sessions",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoVoiceSessionCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid voice session payload.",
        });
      }
      try {
        const saved = mongoStore.saveVoiceSession
          ? await mongoStore.saveVoiceSession(req.user!.uid, parsed.data)
          : { ...parsed.data, userId: req.user!.uid };
        return res.status(201).json({ item: saved });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.delete(
    "/api/db/voice-sessions/:id",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const idCheck = safeRecordIdSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        return res.status(400).json({ error: "Invalid voice session ID." });
      }
      try {
        const deleted = mongoStore.deleteVoiceSession
          ? await mongoStore.deleteVoiceSession(req.user!.uid, idCheck.data)
          : false;
        return res.json({ deleted });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // User Profile & Preferences
  app.get(
    "/api/db/profile",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const profile = mongoStore.getUserProfile
          ? await mongoStore.getUserProfile(req.user!.uid)
          : null;
        return res.json({ profile });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  app.put(
    "/api/db/profile",
    requireMemberOrAdmin,
    dbRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const parsed = mongoUserProfileUpsertSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid profile preferences payload.",
        });
      }
      try {
        const profile = mongoStore.upsertUserProfile
          ? await mongoStore.upsertUserProfile(req.user!.uid, parsed.data)
          : { ...parsed.data, userId: req.user!.uid };
        return res.json({ profile });
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Full per-user portable JSON backup export with SHA-256 integrity header
  app.get(
    "/api/db/export",
    requireMemberOrAdmin,
    exportRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const uid = req.user!.uid;
      try {
        const [
          profile,
          dailyUpdates,
          moodEntries,
          journalEntries,
          cbtReframes,
          rewardEvents,
          ocularScans,
          ocularCalibrations,
          voiceSessions,
        ] = await Promise.all([
          mongoStore.getUserProfile ? mongoStore.getUserProfile(uid) : null,
          mongoStore.listDailyUpdates(uid),
          mongoStore.listMoodEntries(uid),
          mongoStore.listJournalEntries(uid),
          mongoStore.listCbtReframes(uid),
          mongoStore.listRewardEvents(uid),
          mongoStore.listOcularScans(uid, 100),
          mongoStore.listOcularCalibrations(uid),
          mongoStore.listVoiceSessions ? mongoStore.listVoiceSessions(uid) : [],
        ]);

        const bundle = {
          schemaVersion: "moodverse-backup-v1",
          exportedAt: new Date().toISOString(),
          userId: uid,
          data: {
            profile,
            dailyUpdates,
            moodEntries,
            journalEntries,
            cbtReframes,
            rewardEvents,
            ocularScans,
            ocularCalibrations,
            voiceSessions,
          },
        };
        const jsonPayload = JSON.stringify(bundle, null, 2);
        const checksum = crypto
          .createHash("sha256")
          .update(jsonPayload, "utf8")
          .digest("hex");
        const dateLabel = new Date().toISOString().slice(0, 10);

        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="moodverse-backup-${dateLabel}.json"`
        );
        res.setHeader("X-Backup-Checksum", checksum);
        return res.status(200).send(jsonPayload);
      } catch (err) {
        return handleMongoRouteError(err, res);
      }
    }
  );

  // Explicit JSON 404 for unknown /api/* endpoints
  app.use("/api/*", (_req, res) => {
    return res.status(404).json({ error: "API endpoint not found." });
  });

  // Final sanitized error handler (never exposes stack traces in responses)
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error(
        "[Unhandled API Error]",
        err instanceof Error ? err.message : String(err)
      );
      if (res.headersSent) return;
      return res
        .status(500)
        .json({ error: "An unexpected server error occurred." });
    }
  );

  // Optional SSR HTML renderer when an HTML template is provided (used by prod/tests)
  if (options.ssrHtmlTemplate) {
    const htmlTemplate = options.ssrHtmlTemplate;
    app.get("*", (req, res, next) => {
      if (
        req.path.startsWith("/api/") ||
        req.path.startsWith("/assets/") ||
        req.path.startsWith("/games/") ||
        /\.[a-z0-9]{2,8}$/i.test(req.path)
      ) {
        return next();
      }
      const rendered = renderSeoHtml(
        htmlTemplate,
        req.originalUrl,
        resolveCanonicalOrigin(req)
      );
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      return res.status(200).send(rendered);
    });
  }

  const markShuttingDown = () => {
    shuttingDown = true;
  };

  return { app, wsTicketStore, tokenVerifier, getGeminiClient, markShuttingDown };
}

const MAX_WS_PER_USER = 4;

export function attachLiveVoiceServer(
  server: http.Server,
  wsTicketStore: WsTicketStore,
  getGeminiClient: GeminiClientProvider = defaultGeminiClient
) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
  });
  const activePerUser = new Map<string, number>();
  const socketToUid = new WeakMap<WebSocket, string>();

  server.on("upgrade", (request, socket, head) => {
    const reqUrl = new URL(
      request.url || "/",
      `http://${request.headers.host || "localhost"}`
    );
    if (reqUrl.pathname !== "/api/live-voice") {
      return;
    }

    const ticket = reqUrl.searchParams.get("ticket") || "";
    const authedUser = wsTicketStore.consume(ticket);
    if (!authedUser) {
      socket.write(
        "HTTP/1.1 401 Unauthorized\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nUnauthorized: valid single-use WebSocket ticket required."
      );
      socket.destroy();
      return;
    }

    const currentActive = activePerUser.get(authedUser.uid) ?? 0;
    if (currentActive >= MAX_WS_PER_USER) {
      socket.write(
        "HTTP/1.1 429 Too Many Requests\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nToo many active voice connections for this account."
      );
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      activePerUser.set(authedUser.uid, currentActive + 1);
      socketToUid.set(ws, authedUser.uid);
      wss.emit("connection", ws, request);
    });
  });

  wss.on("connection", async (clientWs: WebSocket, req) => {
    const ownerUid = socketToUid.get(clientWs);
    const releaseSlot = () => {
      if (!ownerUid) return;
      const cur = activePerUser.get(ownerUid) ?? 0;
      if (cur <= 1) activePerUser.delete(ownerUid);
      else activePerUser.set(ownerUid, cur - 1);
    };
    const reqUrl = new URL(
      req.url || "/api/live-voice",
      `http://${req.headers.host || "localhost"}`
    );

    const requestedPersona = reqUrl.searchParams.get("persona") || "granny";
    const persona = VALID_PERSONAS.has(requestedPersona)
      ? requestedPersona
      : "granny";
    const personaCfg = VOICE_PERSONAS[persona] || VOICE_PERSONAS.granny;

    const requestedVoice = reqUrl.searchParams.get("voice") || "";
    const voiceName = VALID_VOICES.has(requestedVoice)
      ? requestedVoice
      : personaCfg.defaultVoice;

    const requestedModality = reqUrl.searchParams.get("modality") || "empathetic";
    let currentModality = VALID_MODALITIES.has(requestedModality)
      ? requestedModality
      : "empathetic";

    const requestedPace = reqUrl.searchParams.get("pace") || "gentle";
    let currentPace = VALID_PACES.has(requestedPace) ? requestedPace : "gentle";

    const requestedLang = reqUrl.searchParams.get("lang") || "en";
    let currentLang = VALID_LANGUAGES.has(requestedLang) ? requestedLang : "en";

    const rawUserName = sanitizeText(reqUrl.searchParams.get("userName") || "")
      .replace(/[^a-zA-Z0-9 '\-]/g, "")
      .slice(0, 40);
    const timeOfDay = sanitizeText(reqUrl.searchParams.get("timeOfDay") || "")
      .replace(/[^a-zA-Z ]/g, "")
      .slice(0, 20);
    const autoGreet = reqUrl.searchParams.get("autoGreet") !== "0";

    const moodContext = sanitizeText(reqUrl.searchParams.get("mood") || "").slice(
      0,
      60
    );
    const sleepHours = sanitizeText(reqUrl.searchParams.get("sleep") || "").slice(
      0,
      10
    );
    const energyLevel = sanitizeText(
      reqUrl.searchParams.get("energy") || ""
    ).slice(0, 10);
    const wellnessGoal = sanitizeText(
      reqUrl.searchParams.get("goal") || ""
    ).slice(0, 180);

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // socket closed mid-send
        }
      }
    };

    let session: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null =
      null;
    let isClosing = false;
    let isPaused = false;
    let keepAliveTimer: ReturnType<typeof setInterval> | null = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // ignore
        }
      }
    }, 25_000);

    const cleanup = () => {
      if (isClosing) return;
      isClosing = true;
      releaseSlot();
      if (keepAliveTimer) {
        clearInterval(keepAliveTimer);
        keepAliveTimer = null;
      }
      try {
        session?.close();
      } catch {
        // Ignore close race
      }
      session = null;
    };

    clientWs.on("close", cleanup);
    clientWs.on("error", cleanup);

    try {
      const liveAi = getGeminiClient("v1beta");
      const liveSystemInstruction = buildVoiceSystemInstruction({
        persona,
        modality: currentModality,
        pace: currentPace,
        language: currentLang,
        userName: rawUserName || undefined,
        timeOfDay: timeOfDay || undefined,
        mood: moodContext || undefined,
        sleepHours: sleepHours || undefined,
        energyLevel: energyLevel || undefined,
        wellnessGoal: wellnessGoal || undefined,
      });

      const connectedSession = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: liveSystemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.inputTranscription?.text && !isPaused) {
              safeSend({
                type: "inputTranscript",
                text: content.inputTranscription.text,
              });
            }
            if (content.outputTranscription?.text && !isPaused) {
              safeSend({
                type: "outputTranscript",
                text: content.outputTranscription.text,
              });
            }
            if (!isPaused) {
              for (const part of content.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({
                    type: "audio",
                    audio: part.inlineData.data,
                  });
                }
              }
            }
            if (content.interrupted) {
              safeSend({ type: "interrupted" });
            }
            if (content.turnComplete) {
              safeSend({ type: "turnComplete" });
            }
          },
          onerror: (err: unknown) => {
            const errMsg =
              err instanceof Error
                ? err.message
                : typeof err === "object" && err !== null && "message" in err
                  ? String((err as { message: unknown }).message)
                  : "Live voice connection encountered an error.";
            console.error("[Gemini Live Error]", errMsg);
            safeSend({ type: "error", message: errMsg });
          },
          onclose: () => {
            if (!isClosing) {
              safeSend({ type: "closed" });
            }
          },
        },
      });

      if (isClosing || clientWs.readyState !== WebSocket.OPEN) {
        try {
          connectedSession.close();
        } catch {
          // ignore
        }
        return;
      }

      session = connectedSession;
      const activeLangCfg = VOICE_LANGUAGES[currentLang] || VOICE_LANGUAGES.en;
      safeSend({
        type: "ready",
        persona,
        personaLabel: personaCfg.label,
        voice: voiceName,
        modality: currentModality,
        pace: currentPace,
        language: currentLang,
        languageName: activeLangCfg.name,
        model: "gemini-4-live",
      });

      if (autoGreet) {
        try {
          const nameClause = rawUserName
            ? ` Address them gently as ${rawUserName}.`
            : "";
          const timeClause = timeOfDay
            ? ` It is currently ${timeOfDay} for them.`
            : "";
          const langClause =
            currentLang === "auto"
              ? " Speak warmly in English first and let them know they can speak in any language they like."
              : ` Speak ONLY in natural, heartfelt ${activeLangCfg.name} (${activeLangCfg.nativeName}).`;
          connectedSession.sendRealtimeInput({
            text: `[Call just connected. ${personaCfg.greetingHint}${langClause}${nameClause}${timeClause} Speak naturally and warmly now.]`,
          });
        } catch {
          // Non-fatal
        }
      }
    } catch (err: unknown) {
      console.error("[Gemini Live Connect Failed]", err);
      const errMsg =
        err instanceof Error
          ? err.message
          : "Unable to connect to Gemini Live voice service.";
      safeSend({ type: "error", message: errMsg });
      try {
        clientWs.close();
      } catch {
        // ignore
      }
      return;
    }

    clientWs.on("message", (raw) => {
      if (!session || isClosing) return;
      try {
        const parsedJson = JSON.parse(raw.toString()) as unknown;
        const validated = liveVoiceMessageSchema.safeParse(parsedJson);
        if (!validated.success) {
          return;
        }
        const msg = validated.data;

        if (msg.type === "pause") {
          isPaused = true;
          safeSend({ type: "paused" });
          return;
        }
        if (msg.type === "resume") {
          isPaused = false;
          safeSend({ type: "resumed" });
          return;
        }

        if (msg.type === "updateContext") {
          const nextModality = msg.modality ?? currentModality;
          const nextPace = msg.pace ?? currentPace;
          const nextLang = msg.language ?? currentLang;
          const langChanged = nextLang !== currentLang;

          if (
            nextModality !== currentModality ||
            nextPace !== currentPace ||
            langChanged
          ) {
            currentModality = nextModality;
            currentPace = nextPace;
            currentLang = nextLang;
            const updatedInstruction = buildVoiceSystemInstruction({
              persona,
              modality: currentModality,
              pace: currentPace,
              language: currentLang,
              userName: rawUserName || undefined,
              timeOfDay: timeOfDay || undefined,
              mood: moodContext || undefined,
              sleepHours: sleepHours || undefined,
              energyLevel: energyLevel || undefined,
              wellnessGoal: wellnessGoal || undefined,
            });
            session.sendContextUpdate({ systemInstruction: updatedInstruction });
            const nextLangCfg =
              VOICE_LANGUAGES[currentLang] || VOICE_LANGUAGES.en;
            safeSend({
              type: "contextUpdated",
              modality: currentModality,
              pace: currentPace,
              language: currentLang,
              languageName: nextLangCfg.name,
            });
            if (langChanged) {
              try {
                const switchCue =
                  currentLang === "auto"
                    ? "[The listener turned on Auto-Match language mode. Acknowledge softly in 1 short sentence that they can speak in any language they prefer.]"
                    : `[The listener switched the conversation language to ${nextLangCfg.name} (${nextLangCfg.nativeName}). Gently acknowledge in 1 warm, natural sentence in ${nextLangCfg.name} that you're happy to speak in ${nextLangCfg.name} with them now.]`;
                session.sendRealtimeInput({ text: switchCue });
              } catch {
                // Non-fatal
              }
            }
          }
          return;
        }

        if (msg.audio) {
          if (isPaused) return;
          session.sendRealtimeInput({
            audio: {
              data: msg.audio,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } else if (msg.text) {
          if (isPaused) {
            isPaused = false;
            safeSend({ type: "resumed" });
          }
          session.sendRealtimeInput({
            text: msg.text,
          });
        }
      } catch (err) {
        console.error("[Live WS Message Error]", err);
      }
    });
  });

  return wss;
}
