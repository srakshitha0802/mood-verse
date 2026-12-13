import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  auraChatSchema,
  auraPlanSchema,
  auraReframeSchema,
  containsUnsafeObjectKeys,
  liveVoiceMessageSchema,
  moodScanSchema,
  sanitizeText,
  stripAndValidateBase64Image,
} from "../server/validation.ts";
import {
  createFirebaseTokenVerifier,
  deriveUserRole,
  loadFirebaseProjectId,
  WsTicketStore,
} from "../server/auth.ts";

function signTestJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKeyPem: string
): string {
  const b64u = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
  const headerSeg = b64u(header);
  const payloadSeg = b64u(payload);
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${headerSeg}.${payloadSeg}`);
  signer.end();
  const sigSeg = signer.sign(privateKeyPem).toString("base64url");
  return `${headerSeg}.${payloadSeg}.${sigSeg}`;
}

describe("Input Sanitization & Zod Validation Schemas", () => {
  it("strips unsafe control characters while preserving multilingual UTF-8 scripts", () => {
    const raw = "  Hello\u0000\u0007 नमस्ते తెలుగు 日本語\nCalm  ";
    expect(sanitizeText(raw)).toBe("Hello नमस्ते తెలుగు 日本語\nCalm");
  });

  it("detects prototype pollution and NoSQL operator keys recursively", () => {
    expect(containsUnsafeObjectKeys({ message: { $gt: "" } })).toBe(true);
    expect(containsUnsafeObjectKeys({ nested: [{ $where: "1==1" }] })).toBe(true);
    expect(containsUnsafeObjectKeys({ constructor: { prototype: {} } })).toBe(true);
    expect(containsUnsafeObjectKeys({ messages: [{ role: "user", text: "hi" }] })).toBe(false);
  });

  it("validates auraChatSchema happy path and enforces strict boundaries", () => {
    const ok = auraChatSchema.safeParse({
      messages: [{ role: "user", text: "Feeling a bit overwhelmed today." }],
      currentMood: "Stressed",
      modality: "cbt",
    });
    expect(ok.success).toBe(true);

    // Boundary: empty message array rejected
    expect(auraChatSchema.safeParse({ messages: [] }).success).toBe(false);

    // Boundary: message > 3000 chars rejected
    expect(
      auraChatSchema.safeParse({
        messages: [{ role: "user", text: "a".repeat(3001) }],
      }).success
    ).toBe(false);

    // Ghost / unexpected fields rejected by .strict()
    expect(
      auraChatSchema.safeParse({
        messages: [{ role: "user", text: "hi" }],
        isAdmin: true,
      }).success
    ).toBe(false);
  });

  it("validates auraReframeSchema and auraPlanSchema boundary conditions", () => {
    expect(
      auraReframeSchema.safeParse({
        automaticThought: "a".repeat(1000),
      }).success
    ).toBe(true);
    expect(
      auraReframeSchema.safeParse({
        automaticThought: "a".repeat(1001),
      }).success
    ).toBe(false);
    expect(
      auraReframeSchema.safeParse({
        automaticThought: "   ",
      }).success
    ).toBe(false);

    // Numeric boundary checks for sleepHours (0..24) and energyLevel (1..5)
    expect(
      auraPlanSchema.safeParse({ sleepHours: 0, energyLevel: 1, habitsCount: 0 }).success
    ).toBe(true);
    expect(
      auraPlanSchema.safeParse({ sleepHours: 24, energyLevel: 5, habitsCount: 50 }).success
    ).toBe(true);
    expect(auraPlanSchema.safeParse({ sleepHours: 24.5 }).success).toBe(false);
    expect(auraPlanSchema.safeParse({ energyLevel: 6 }).success).toBe(false);
    expect(auraPlanSchema.safeParse({ habitsCount: -1 }).success).toBe(false);
  });

  it("validates moodScanSchema multimodal inputs and base64 image payloads", () => {
    // Rejects completely empty scan
    expect(moodScanSchema.safeParse({ modality: "text" }).success).toBe(false);

    // Accepts valid text scan
    expect(
      moodScanSchema.safeParse({
        modality: "text",
        text: "Peaceful morning walk",
      }).success
    ).toBe(true);

    // Validates base64 image stripping
    const validPng = "data:image/png;base64,iVBORw0KGgo=";
    expect(stripAndValidateBase64Image(validPng)).toEqual({
      valid: true,
      data: "iVBORw0KGgo=",
    });

    // Rejects invalid characters / script injection inside base64 field
    expect(
      stripAndValidateBase64Image("<script>alert(1)</script>").valid
    ).toBe(false);
  });

  it("validates WebSocket liveVoiceMessageSchema frames", () => {
    expect(
      liveVoiceMessageSchema.safeParse({
        type: "updateContext",
        modality: "sleep",
        pace: "whisper",
        language: "te",
      }).success
    ).toBe(true);

    expect(
      liveVoiceMessageSchema.safeParse({
        type: "updateContext",
        language: "invalid-lang",
      }).success
    ).toBe(false);
  });
});

describe("Cryptographic Firebase RS256 Token Verifier & Single-Use WS Tickets", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const projectId = "moodverse-test-project";
  const verifier = createFirebaseTokenVerifier(projectId, async () => ({
    "test-kid-1": publicKey,
  }));

  it("verifies a validly signed Firebase RS256 token and derives RBAC roles", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = signTestJwt(
      { alg: "RS256", kid: "test-kid-1", typ: "JWT" },
      {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "uid-member-42",
        email: "member@example.com",
        email_verified: true,
        iat: now - 10,
        auth_time: now - 10,
        exp: now + 3600,
      },
      privateKey
    );

    const user = await verifier.verify(token);
    expect(user.uid).toBe("uid-member-42");
    expect(user.role).toBe("member");
    expect(user.emailVerified).toBe(true);
  });

  it("rejects expired, tampered, wrong-audience, and alg:none downgrade tokens", async () => {
    const now = Math.floor(Date.now() / 1000);

    const expiredToken = signTestJwt(
      { alg: "RS256", kid: "test-kid-1" },
      {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "uid-1",
        iat: now - 7200,
        exp: now - 60,
      },
      privateKey
    );
    await expect(verifier.verify(expiredToken)).rejects.toThrow(/expired/i);

    const wrongAudToken = signTestJwt(
      { alg: "RS256", kid: "test-kid-1" },
      {
        aud: "other-project",
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "uid-1",
        iat: now - 10,
        exp: now + 3600,
      },
      privateKey
    );
    await expect(verifier.verify(wrongAudToken)).rejects.toThrow(/audience/i);

    const algNoneToken = `${Buffer.from(JSON.stringify({ alg: "none", kid: "test-kid-1" })).toString("base64url")}.${Buffer.from(JSON.stringify({ aud: projectId, sub: "uid-1" })).toString("base64url")}.`;
    await expect(verifier.verify(algNoneToken)).rejects.toThrow(/algorithm/i);

    const validToken = signTestJwt(
      { alg: "RS256", kid: "test-kid-1" },
      {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "uid-1",
        iat: now - 10,
        exp: now + 3600,
      },
      privateKey
    );
    const tampered = `${validToken.slice(0, -4)}AAAA`;
    await expect(verifier.verify(tampered)).rejects.toThrow(/signature/i);
  });

  it("derives admin, member, and unverified_member RBAC roles accurately", () => {
    expect(deriveUserRole({ role: "admin", email_verified: true })).toBe("admin");
    expect(deriveUserRole({ email_verified: true })).toBe("member");
    expect(deriveUserRole({ email_verified: false })).toBe("unverified_member");
  });

  it("enforces single-use consumption and tamper rejection on WsTicketStore", () => {
    const store = new WsTicketStore({ secret: "unit-test-secret", ttlMs: 5000 });
    const { ticket } = store.issue({
      uid: "user-123",
      email: "user@example.com",
      emailVerified: true,
      role: "member",
      authTime: 1000,
    });

    // Tampered HMAC fails and burns ticket
    expect(store.consume(`${ticket.split(".")[0]}.invalid-hmac`)).toBeNull();

    // Fresh ticket succeeds once, then replay is rejected
    const second = store.issue({
      uid: "user-123",
      email: "user@example.com",
      emailVerified: true,
      role: "member",
      authTime: 1000,
    });
    expect(store.consume(second.ticket)?.uid).toBe("user-123");
    expect(store.consume(second.ticket)).toBeNull();
  });

  it("loads moodverse-960cd projectId and refreshes certs on key rotation", async () => {
    expect(loadFirebaseProjectId()).toBe("moodverse-960cd");

    const now = Math.floor(Date.now() / 1000);
    const rotatedToken = signTestJwt(
      { alg: "RS256", kid: "rotated-kid-2" },
      {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "uid-rotated",
        email_verified: true,
        iat: now - 10,
        exp: now + 3600,
      },
      privateKey
    );

    const rotatingVerifier = createFirebaseTokenVerifier(
      projectId,
      async (forceRefresh?: boolean): Promise<Record<string, string>> =>
        forceRefresh ? { "rotated-kid-2": publicKey } : { "old-kid-1": publicKey }
    );

    const verified = await rotatingVerifier.verify(rotatedToken);
    expect(verified.uid).toBe("uid-rotated");
  });
});
