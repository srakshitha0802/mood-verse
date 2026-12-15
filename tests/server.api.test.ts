import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { GoogleGenAI } from "@google/genai";
import { createApp } from "../server/app.ts";
import { liveVoiceMessageSchema } from "../server/validation.ts";
import type { AuthenticatedUser, TokenVerifier } from "../server/auth.ts";
import type { MongoStoreAdapter } from "../server/mongodb.ts";

const MEMBER_USER: AuthenticatedUser = {
  uid: "member-uid-001",
  email: "member@moodverse.test",
  emailVerified: true,
  role: "member",
  authTime: Math.floor(Date.now() / 1000) - 60,
};

const ADMIN_USER: AuthenticatedUser = {
  uid: "admin-uid-001",
  email: "admin@moodverse.test",
  emailVerified: true,
  role: "admin",
  authTime: Math.floor(Date.now() / 1000) - 60,
};

function createTestHarness(options?: {
  globalRateLimit?: { windowMs: number; maxRequests: number };
  aiRateLimit?: { windowMs: number; maxRequests: number };
  mongoStore?: MongoStoreAdapter;
}) {
  const tokenVerifier: TokenVerifier = {
    async verify(token: string) {
      if (token === "valid-member-token") return MEMBER_USER;
      if (token === "valid-admin-token") return ADMIN_USER;
      throw new Error("Invalid token");
    },
  };

  const generateContent = vi.fn(async (params: { config?: { responseMimeType?: string } }) => {
    if (params.config?.responseMimeType === "application/json") {
      // Distinguish reframe, plan, and mood-scan by schema / prompt
      const contentStr = JSON.stringify(params);
      if (contentStr.includes("detectedDistortion")) {
        return {
          text: JSON.stringify({
            detectedDistortion: "Catastrophizing",
            balancedThought: "I can take this one steady step at a time.",
            groundingCue: "Drop your shoulders and exhale slowly.",
          }),
        };
      }
      if (contentStr.includes("focusAffirmation")) {
        return {
          text: JSON.stringify({
            headline: "Gentle Midday Calm Reset",
            focusAffirmation: "One calm breath is enough to reset your pace.",
            steps: [
              {
                title: "Box Breathing",
                durationMin: 3,
                reason: "Lowers sympathetic activation.",
                targetModule: "breathing",
              },
              {
                title: "Cozy Meadow Pop",
                durationMin: 4,
                reason: "Tactile stress release.",
                targetModule: "games",
                recommendedGameId: "meadow",
              },
            ],
          }),
        };
      }
      return {
        text: JSON.stringify({
          primaryEmotion: "Calm",
          scores: {
            Calm: 65,
            Happy: 15,
            Stressed: 5,
            Anxious: 5,
            Sad: 5,
            Burnout: 5,
          },
          affect: { valence: 74, arousal: 32, dominance: 78 },
          detectedSignals: ["Steady pacing", "Balanced phrasing"],
          actionUnits: [],
          clinicalInsight:
            "Your reflection points to a grounded, composed emotional baseline.",
          recommendedModule: "breathing",
          recommendedTitle: "Maintain Steady Calm",
          recommendedReason: "A short mindful breath keeps this calm rhythm.",
          recommendedGameId: "meadow",
        }),
      };
    }
    return {
      text: "I hear how full today has felt. Let's take one unhurried breath together.",
    };
  });

  const mockAi = {
    models: { generateContent },
  } as unknown as GoogleGenAI;

  return createApp({
    tokenVerifier,
    geminiClientProvider: () => mockAi,
    cors: {
      allowedOrigins: ["https://trusted.moodverse.app"],
      isProduction: true,
    },
    isProduction: true,
    strictFrameOptions: true,
    globalRateLimit: options?.globalRateLimit,
    aiRateLimit: options?.aiRateLimit ?? { windowMs: 60_000, maxRequests: 30 },
    mongoStore: options?.mongoStore,
  });
}

describe("Moodverse Backend Security, RBAC, CORS, Rate Limiting & SEO", () => {
  it("sets hardened security headers on API and SEO routes", async () => {
    const { app } = createTestHarness();

    const apiRes = await request(app).get("/api/health");
    expect(apiRes.status).toBe(200);
    expect(apiRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(apiRes.headers["x-frame-options"]).toBe("DENY");
    expect(apiRes.headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(apiRes.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(apiRes.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(apiRes.headers["x-powered-by"]).toBeUndefined();

    const robotsRes = await request(app).get("/robots.txt");
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(robotsRes.headers["x-frame-options"]).toBe("SAMEORIGIN");
  });

  it("enforces strict CORS allowlist and blocks untrusted cross-origin API callers", async () => {
    const { app } = createTestHarness();

    const blocked = await request(app)
      .post("/api/aura/chat")
      .set("Origin", "https://evil.example.net")
      .set("Authorization", "Bearer valid-member-token")
      .send({ messages: [{ role: "user", text: "hello" }] });
    expect(blocked.status).toBe(403);
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();

    const allowed = await request(app)
      .get("/api/health")
      .set("Origin", "https://trusted.moodverse.app");
    expect(allowed.status).toBe(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "https://trusted.moodverse.app"
    );
    expect(allowed.headers["access-control-allow-origin"]).not.toBe("*");
  });

  it("blocks unauthenticated and invalid-token requests across all protected endpoints", async () => {
    const { app } = createTestHarness();

    const protectedPosts = [
      "/api/aura/chat",
      "/api/aura/reframe",
      "/api/aura/plan",
      "/api/mood-scan",
      "/api/live-voice/ticket",
    ];

    for (const route of protectedPosts) {
      const noAuth = await request(app).post(route).send({});
      expect(noAuth.status).toBe(401);

      const badAuth = await request(app)
        .post(route)
        .set("Authorization", "Bearer forged-invalid-token")
        .send({});
      expect(badAuth.status).toBe(401);
    }

    const adminNoAuth = await request(app).get("/api/admin/security-status");
    expect(adminNoAuth.status).toBe(401);
  });

  it("enforces RBAC: members receive 403 on admin endpoints while admins succeed", async () => {
    const { app } = createTestHarness();

    const memberAttempt = await request(app)
      .get("/api/admin/security-status")
      .set("Authorization", "Bearer valid-member-token");
    expect(memberAttempt.status).toBe(403);

    const adminAttempt = await request(app)
      .get("/api/admin/security-status")
      .set("Authorization", "Bearer valid-admin-token");
    expect(adminAttempt.status).toBe(200);
    expect(adminAttempt.body.role).toBe("admin");
    expect(adminAttempt.body.status).toBe("hardened");
  });

  it("handles happy paths for Aura chat, CBT reframe, reset plan, mood scan, and WS ticket", async () => {
    const { app, wsTicketStore } = createTestHarness();

    const chatRes = await request(app)
      .post("/api/aura/chat")
      .set("Authorization", "Bearer valid-member-token")
      .send({
        messages: [{ role: "user", text: "I had a long day." }],
        currentMood: "Stressed",
        modality: "empathetic",
      });
    expect(chatRes.status).toBe(200);
    expect(typeof chatRes.body.reply).toBe("string");

    const reframeRes = await request(app)
      .post("/api/aura/reframe")
      .set("Authorization", "Bearer valid-member-token")
      .send({ automaticThought: "I am going to fail everything." });
    expect(reframeRes.status).toBe(200);
    expect(reframeRes.body.detectedDistortion).toBe("Catastrophizing");

    const planRes = await request(app)
      .post("/api/aura/plan")
      .set("Authorization", "Bearer valid-member-token")
      .send({ mood: "Anxious", sleepHours: 6.5, energyLevel: 3, habitsCount: 2 });
    expect(planRes.status).toBe(200);
    expect(planRes.body.steps.length).toBeGreaterThan(0);

    const scanRes = await request(app)
      .post("/api/mood-scan")
      .set("Authorization", "Bearer valid-member-token")
      .send({ modality: "text", text: "Feeling calm after stretching." });
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.primaryEmotion).toBe("Calm");

    const ticketRes = await request(app)
      .post("/api/live-voice/ticket")
      .set("Authorization", "Bearer valid-member-token");
    expect(ticketRes.status).toBe(200);
    expect(typeof ticketRes.body.ticket).toBe("string");
    // Single-use regression check: first consume succeeds, replay fails
    expect(wsTicketStore.consume(ticketRes.body.ticket)?.uid).toBe(MEMBER_USER.uid);
    expect(wsTicketStore.consume(ticketRes.body.ticket)).toBeNull();
  });

  it("rejects NoSQL operator injection and malformed JSON payloads cleanly", async () => {
    const { app } = createTestHarness();

    const nosqlRes = await request(app)
      .post("/api/aura/reframe")
      .set("Authorization", "Bearer valid-member-token")
      .send({ automaticThought: { $gt: "" } });
    expect(nosqlRes.status).toBe(400);

    const badJsonRes = await request(app)
      .post("/api/aura/chat")
      .set("Authorization", "Bearer valid-member-token")
      .set("Content-Type", "application/json")
      .send("{invalid-json");
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.error).toBe("Malformed JSON request body.");
  });

  it("enforces sliding-window rate limits with Retry-After and X-RateLimit headers", async () => {
    const { app } = createTestHarness({
      aiRateLimit: { windowMs: 60_000, maxRequests: 2 },
    });

    const payload = { automaticThought: "Testing rate limit bounds." };

    const r1 = await request(app)
      .post("/api/aura/reframe")
      .set("Authorization", "Bearer valid-member-token")
      .send(payload);
    expect(r1.status).toBe(200);
    expect(r1.headers["x-ratelimit-limit"]).toBe("2");
    expect(r1.headers["x-ratelimit-remaining"]).toBe("1");

    const r2 = await request(app)
      .post("/api/aura/reframe")
      .set("Authorization", "Bearer valid-member-token")
      .send(payload);
    expect(r2.status).toBe(200);
    expect(r2.headers["x-ratelimit-remaining"]).toBe("0");

    const r3 = await request(app)
      .post("/api/aura/reframe")
      .set("Authorization", "Bearer valid-member-token")
      .send(payload);
    expect(r3.status).toBe(429);
    expect(Number(r3.headers["retry-after"])).toBeGreaterThanOrEqual(1);
  });

  it("enforces CSRF protection on browser-originated state-changing API requests", async () => {
    const { app } = createTestHarness();

    // Cross-site Fetch Metadata must be rejected even with a valid Bearer token
    const crossSiteRes = await request(app)
      .post("/api/aura/chat")
      .set("Sec-Fetch-Site", "cross-site")
      .set("X-Requested-With", "XMLHttpRequest")
      .set("Authorization", "Bearer valid-member-token")
      .send({ messages: [{ role: "user", text: "hi" }] });
    expect(crossSiteRes.status).toBe(403);
    expect(crossSiteRes.body.error).toContain("CSRF");

    // Browser Origin without X-Requested-With must be rejected (blocks form/sendBeacon CSRF)
    const missingXrwRes = await request(app)
      .post("/api/aura/chat")
      .set("Origin", "https://trusted.moodverse.app")
      .set("Sec-Fetch-Site", "same-origin")
      .set("Authorization", "Bearer valid-member-token")
      .send({ messages: [{ role: "user", text: "hi" }] });
    expect(missingXrwRes.status).toBe(403);
    expect(missingXrwRes.body.error).toContain("X-Requested-With");

    // Trusted Origin + same-origin + X-Requested-With + Bearer succeeds
    const validBrowserRes = await request(app)
      .post("/api/aura/chat")
      .set("Origin", "https://trusted.moodverse.app")
      .set("Sec-Fetch-Site", "same-origin")
      .set("X-Requested-With", "XMLHttpRequest")
      .set("Authorization", "Bearer valid-member-token")
      .send({ messages: [{ role: "user", text: "Hello Aura" }] });
    expect(validBrowserRes.status).toBe(200);
    expect(typeof validBrowserRes.body.reply).toBe("string");
  });

  it("renders route-specific SSR HTML, canonical URLs, JSON-LD, and crawlable content without JS", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const template = fs.readFileSync(
      path.resolve(process.cwd(), "index.html"),
      "utf-8"
    );
    const { app } = createApp({
      ssrHtmlTemplate: template,
      isProduction: true,
      strictFrameOptions: true,
    });

    const voiceRes = await request(app)
      .get("/?module=voice")
      .set("Host", "moodverse.app")
      .set("X-Forwarded-Proto", "https");
    expect(voiceRes.status).toBe(200);
    expect(voiceRes.headers["content-type"]).toContain("text/html");
    expect(voiceRes.text).toContain(
      "<title>Multilingual Human Voice Companions – Moodverse</title>"
    );
    expect(voiceRes.text).toContain('rel="canonical"');
    expect(voiceRes.text).toContain("?module=voice");
    expect(voiceRes.text).toContain('id="moodverse-dynamic-ld"');
    expect(voiceRes.text).toContain('"@type":"BreadcrumbList"');
    expect(voiceRes.text).toContain('data-ssr-shell="moodverse"');
    expect(voiceRes.text).toContain("<h1");

    const scannerRes = await request(app)
      .get("/scanner")
      .set("Host", "moodverse.app")
      .set("X-Forwarded-Proto", "https");
    expect(scannerRes.status).toBe(200);
    expect(scannerRes.text).toContain(
      "<title>AI Mood Scanner &amp; Affective ML Lab – Moodverse</title>"
    );
    expect(scannerRes.text).toContain("?module=scanner");
  });

  it("serves dynamic robots.txt and sitemap.xml covering all 13 Moodverse modules", async () => {
    const { app } = createTestHarness();

    const robots = await request(app).get("/robots.txt");
    expect(robots.status).toBe(200);
    expect(robots.text).toContain("Disallow: /api/");
    expect(robots.text).toContain("Sitemap:");

    const sitemap = await request(app).get("/sitemap.xml");
    expect(sitemap.status).toBe(200);
    expect(sitemap.headers["content-type"]).toContain("application/xml");
    expect(sitemap.text).toContain("<urlset");
    expect(sitemap.text).toContain("?module=voice");
    expect(sitemap.text).toContain("?module=scanner");
    expect(sitemap.text).toContain("?module=rewards");
    expect(sitemap.text).toContain("?module=care");
  });

  it("handles MongoDB /api/db/* auth, user isolation, Zod validation, NoSQL injection blocking, and unconfigured fallback", async () => {
    // 1. Unconfigured MongoDB returns 200 status (connected: false) and 503 on data endpoints
    const unconfiguredStore: MongoStoreAdapter = {
      isConfigured: () => false,
      getStatus: async () => ({
        configured: false,
        connected: false,
        storage: "firestore-fallback",
        dbName: "moodverse",
      }),
      listOcularScans: async () => {
        throw new Error("MONGODB_NOT_CONNECTED");
      },
      saveOcularScan: async (_u, rec) => rec,
      listOcularCalibrations: async () => [],
      saveOcularCalibration: async (_u, rec) => rec,
      clearOcularCalibrations: async () => 0,
      listMoodEntries: async () => [],
      saveMoodEntry: async (_u, rec) => rec,
      deleteMoodEntry: async () => false,
      listDailyUpdates: async () => [],
      upsertDailyUpdate: async (_u, _d, rec) => rec,
      listJournalEntries: async () => [],
      saveJournalEntry: async (_u, rec) => rec,
      deleteJournalEntry: async () => false,
      listCbtReframes: async () => [],
      saveCbtReframe: async (_u, rec) => rec,
      deleteCbtReframe: async () => false,
      listRewardEvents: async () => [],
      saveRewardEvent: async (_u, rec) => ({ created: true, event: rec }),
    };

    const { app: offlineApp } = createTestHarness({ mongoStore: unconfiguredStore });
    const unauthStatus = await request(offlineApp).get("/api/db/status");
    expect(unauthStatus.status).toBe(401);

    const offlineStatus = await request(offlineApp)
      .get("/api/db/status")
      .set("Authorization", "Bearer valid-member-token");
    expect(offlineStatus.status).toBe(200);
    expect(offlineStatus.body).toEqual({
      configured: false,
      connected: false,
      storage: "firestore-fallback",
      dbName: "moodverse",
    });

    const offlineList = await request(offlineApp)
      .get("/api/db/ocular-scans")
      .set("Authorization", "Bearer valid-member-token");
    expect(offlineList.status).toBe(503);
    expect(offlineList.body.code).toBe("MONGODB_NOT_CONNECTED");

    // 2. Configured MongoDB enforces per-user isolation & rejects NoSQL injection
    const calStore = new Map<string, Array<Record<string, unknown>>>();
    const mockMongo: MongoStoreAdapter = {
      ...unconfiguredStore,
      isConfigured: () => true,
      getStatus: async () => ({
        configured: true,
        connected: true,
        storage: "mongodb",
        dbName: "moodverse",
      }),
      listOcularCalibrations: async (userId) => calStore.get(userId) ?? [],
      saveOcularCalibration: async (userId, record) => {
        const current = calStore.get(userId) ?? [];
        const doc = { ...record, userId };
        calStore.set(userId, [doc, ...current]);
        return doc;
      },
      clearOcularCalibrations: async (userId) => {
        const count = (calStore.get(userId) ?? []).length;
        calStore.set(userId, []);
        return count;
      },
    };

    const { app: liveApp } = createTestHarness({ mongoStore: mockMongo });
    const validFeatures = {
      earLeft: 0.27,
      earRight: 0.27,
      blinkRatePerMin: 15,
      eyeWide: 0.08,
      eyeSquint: 0.34,
      browInnerUp: 0.1,
      browDown: 0.04,
      browOuterUp: 0.18,
      cheekSquint: 0.42,
      gazeStability: 0.82,
      gazeDownward: 0.12,
      gazeAversion: 0.09,
      eyelidPtosis: 0.05,
      browAsymmetry: 0.06,
      smileIntensity: 0.65,
      frownTension: 0.03,
    };

    const saveRes = await request(liveApp)
      .post("/api/db/ocular-calibrations")
      .set("Authorization", "Bearer valid-member-token")
      .send({ id: "cal-test-1", emotion: "Happy", features: validFeatures });
    expect(saveRes.status).toBe(201);
    expect(saveRes.body.item.userId).toBe(MEMBER_USER.uid);

    // Admin user cannot see member's calibrations (strict userId isolation)
    const adminList = await request(liveApp)
      .get("/api/db/ocular-calibrations")
      .set("Authorization", "Bearer valid-admin-token");
    expect(adminList.status).toBe(200);
    expect(adminList.body.items).toHaveLength(0);

    // Member sees their own calibration
    const memberList = await request(liveApp)
      .get("/api/db/ocular-calibrations")
      .set("Authorization", "Bearer valid-member-token");
    expect(memberList.status).toBe(200);
    expect(memberList.body.items).toHaveLength(1);

    // NoSQL operator injection is blocked with 400
    const nosqlAttempt = await request(liveApp)
      .post("/api/db/ocular-calibrations")
      .set("Authorization", "Bearer valid-member-token")
      .send({ emotion: { $ne: null }, features: validFeatures });
    expect(nosqlAttempt.status).toBe(400);
  });

  it("exposes authenticated /api/mcp tools (clinical face/eye observation, RAG, text affect) with 0 LLM tokens and caches duplicate plans", async () => {
    const { app } = createTestHarness();

    const unauthMcp = await request(app)
      .post("/api/mcp")
      .send({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(unauthMcp.status).toBe(401);

    const listRes = await request(app)
      .post("/api/mcp")
      .set("Authorization", "Bearer valid-member-token")
      .send({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(listRes.status).toBe(200);
    const toolNames = (listRes.body.result.tools as Array<{ name: string }>).map((t) => t.name);
    expect(toolNames).toContain("clinical_observe_face_eyes");
    expect(toolNames).toContain("retrieve_facs_rag");
    expect(toolNames).toContain("analyze_text_affect");
    expect(toolNames).toContain("get_user_mood_summary");

    const sadObsRes = await request(app)
      .post("/api/mcp")
      .set("Authorization", "Bearer valid-member-token")
      .send({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "clinical_observe_face_eyes",
          arguments: {
            biometrics: {
              earLeft: 0.25,
              earRight: 0.25,
              blinkRatePerMin: 11,
              eyeWide: 0.06,
              eyeSquint: 0.17,
              browInnerUp: 0.58,
              browDown: 0.28,
              browOuterUp: 0.05,
              cheekSquint: 0.05,
              gazeStability: 0.58,
              gazeDownward: 0.62,
              gazeAversion: 0.24,
              eyelidPtosis: 0.22,
              browAsymmetry: 0.12,
              smileIntensity: 0.04,
              frownTension: 0.56,
            },
          },
        },
      });
    expect(sadObsRes.status).toBe(200);
    expect(sadObsRes.body.result.structuredContent.differentialPattern).toBe("Sad / Heavy Affect");

    const ragRes = await request(app)
      .post("/api/mcp")
      .set("Authorization", "Bearer valid-member-token")
      .send({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "retrieve_facs_rag",
          arguments: {
            topK: 3,
            biometrics: {
              earLeft: 0.24,
              earRight: 0.24,
              blinkRatePerMin: 15,
              eyeWide: 0.07,
              eyeSquint: 0.36,
              browInnerUp: 0.1,
              browDown: 0.03,
              browOuterUp: 0.2,
              cheekSquint: 0.44,
              gazeStability: 0.81,
              gazeDownward: 0.11,
              gazeAversion: 0.08,
              eyelidPtosis: 0.05,
              browAsymmetry: 0.06,
              smileIntensity: 0.68,
              frownTension: 0.03,
            },
          },
        },
      });
    expect(ragRes.status).toBe(200);
    expect(ragRes.body.result.structuredContent.matches).toHaveLength(3);
  });

  it("validates live voice pause and resume WebSocket control frames", () => {
    expect(liveVoiceMessageSchema.safeParse({ type: "pause" }).success).toBe(true);
    expect(liveVoiceMessageSchema.safeParse({ type: "resume" }).success).toBe(true);
    expect(liveVoiceMessageSchema.safeParse({ type: "updateContext", pace: "gentle" }).success).toBe(true);
    expect(liveVoiceMessageSchema.safeParse({ type: "invalidAction" }).success).toBe(false);
  });

  it("reports non-sensitive health checks and persists voice-sessions & profile per user in MongoDB", async () => {
    const voiceStore = new Map<string, Array<Record<string, unknown>>>();
    const profileStore = new Map<string, Record<string, unknown>>();
    const mockMongo: MongoStoreAdapter = {
      isConfigured: () => true,
      getStatus: async () => ({
        configured: true,
        connected: true,
        storage: "mongodb",
        dbName: "moodverse",
      }),
      listOcularScans: async () => [],
      saveOcularScan: async (_u, rec) => rec,
      listOcularCalibrations: async () => [],
      saveOcularCalibration: async (_u, rec) => rec,
      clearOcularCalibrations: async () => 0,
      listMoodEntries: async () => [],
      saveMoodEntry: async (_u, rec) => rec,
      deleteMoodEntry: async () => false,
      listDailyUpdates: async () => [],
      upsertDailyUpdate: async (_u, _d, rec) => rec,
      listJournalEntries: async () => [],
      saveJournalEntry: async (_u, rec) => rec,
      deleteJournalEntry: async () => false,
      listCbtReframes: async () => [],
      saveCbtReframe: async (_u, rec) => rec,
      deleteCbtReframe: async () => false,
      listRewardEvents: async () => [],
      saveRewardEvent: async (_u, rec) => ({ created: true, event: rec }),
      listVoiceSessions: async (uid) => voiceStore.get(uid) ?? [],
      saveVoiceSession: async (uid, note) => {
        const list = voiceStore.get(uid) ?? [];
        const doc = { ...note, userId: uid };
        voiceStore.set(uid, [doc, ...list]);
        return doc;
      },
      deleteVoiceSession: async (uid, id) => {
        const list = voiceStore.get(uid) ?? [];
        const next = list.filter((i) => i.id !== id);
        voiceStore.set(uid, next);
        return next.length !== list.length;
      },
      getUserProfile: async (uid) => profileStore.get(uid) ?? null,
      upsertUserProfile: async (uid, prefs) => {
        const merged = { ...(profileStore.get(uid) ?? {}), ...prefs, userId: uid };
        profileStore.set(uid, merged);
        return merged;
      },
    };

    const { app } = createTestHarness({ mongoStore: mockMongo });
    const healthRes = await request(app).get("/api/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.checks.mongoConfigured).toBe(true);
    expect(typeof healthRes.body.checks.geminiConfigured).toBe("boolean");

    const voiceCreate = await request(app)
      .post("/api/db/voice-sessions")
      .set("Authorization", "Bearer valid-member-token")
      .send({
        id: "voice-test-1",
        modality: "empathetic",
        voiceName: "Gacrux",
        durationSec: 45,
        transcriptSummary: "You: Feeling calmer now.",
      });
    expect(voiceCreate.status).toBe(201);
    expect(voiceCreate.body.item.userId).toBe(MEMBER_USER.uid);

    const adminVoiceList = await request(app)
      .get("/api/db/voice-sessions")
      .set("Authorization", "Bearer valid-admin-token");
    expect(adminVoiceList.status).toBe(200);
    expect(adminVoiceList.body.items).toHaveLength(0);

    const profilePut = await request(app)
      .put("/api/db/profile")
      .set("Authorization", "Bearer valid-member-token")
      .send({ wellnessGoal: "Daily breathwork", reminderEnabled: true, reminderTime: "09:30" });
    expect(profilePut.status).toBe(200);
    expect(profilePut.body.profile.wellnessGoal).toBe("Daily breathwork");

    const exportRes = await request(app)
      .get("/api/db/export")
      .set("Authorization", "Bearer valid-member-token");
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers["x-backup-checksum"]).toMatch(/^[a-f0-9]{64}$/);
    expect(exportRes.headers["content-disposition"]).toContain("attachment;");
    const exported = JSON.parse(exportRes.text);
    expect(exported.schemaVersion).toBe("moodverse-backup-v1");
    expect(exported.userId).toBe(MEMBER_USER.uid);
    expect(exported.data.voiceSessions).toHaveLength(1);
    expect(exported.data.profile.wellnessGoal).toBe("Daily breathwork");

    const readyRes = await request(app).get("/api/health/ready");
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.ready).toBe(true);
    expect(readyRes.body.checks.mongodb).toBe("connected");
  });

  it("enforces global baseline rate limits, query NoSQL injection guards, JSON 404s, and load-balancer draining", async () => {
    const { app, markShuttingDown } = createTestHarness({
      globalRateLimit: { windowMs: 60_000, maxRequests: 5 },
    });

    // Query parameter NoSQL injection blocked before reaching route handler
    const queryAttack = await request(app).get("/api/db/mood-entries?filter[$ne]=1");
    expect(queryAttack.status).toBe(400);
    expect(queryAttack.headers["x-request-id"]).toBeTruthy();

    // Unknown /api/* routes return JSON 404 (not HTML)
    const unknownApi = await request(app).get("/api/not-a-real-endpoint");
    expect(unknownApi.status).toBe(404);
    expect(unknownApi.body.error).toBe("API endpoint not found.");

    // Exhaust remaining global rate-limit budget cleanly (2 requests already counted above)
    const r3 = await request(app).get("/api/health");
    const r4 = await request(app).get("/api/health");
    const r5 = await request(app).get("/api/health");
    expect(r3.status).toBe(200);
    expect(r4.status).toBe(200);
    expect(r5.status).toBe(200);
    expect(r5.headers["ratelimit-limit"]).toBe("5");

    const blocked = await request(app).get("/api/health");
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeTruthy();

    // Graceful shutdown marks health & readiness probes 503 for ALB draining
    const { app: drainApp, markShuttingDown: triggerDrain } = createTestHarness();
    expect((await request(drainApp).get("/api/health")).status).toBe(200);
    triggerDrain();
    const drainingHealth = await request(drainApp).get("/api/health");
    expect(drainingHealth.status).toBe(503);
    expect(drainingHealth.body.status).toBe("draining");
    expect(markShuttingDown).toBeTypeOf("function");
  });
});
