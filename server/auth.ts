import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Request, Response, NextFunction, RequestHandler } from "express";

export type UserRole = "admin" | "member" | "unverified_member";

export interface AuthenticatedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  role: UserRole;
  authTime: number;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export interface TokenVerifier {
  verify(idToken: string): Promise<AuthenticatedUser>;
}

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;

export function loadFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== "remixed-project-id") {
      return parsed.projectId;
    }
  } catch {
    // Fallback when config is absent in isolated test runs
  }
  return "";
}

function getConfiguredAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function base64UrlDecodeToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padding), "base64");
}

function parseJsonSegment<T>(segment: string): T {
  const text = base64UrlDecodeToBuffer(segment).toString("utf8");
  return JSON.parse(text) as T;
}

async function fetchGooglePublicCerts(
  forceRefresh = false
): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(GOOGLE_CERTS_URL, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`Unable to fetch Firebase public keys (HTTP ${res.status}).`);
      }
      const certs = (await res.json()) as Record<string, string>;
      const cacheControl = res.headers.get("cache-control") || "";
      const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
      const ttlSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
      certCache = {
        certs,
        expiresAt: now + ttlSec * 1000,
      };
      return certs;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("Unable to fetch Firebase public keys.");
}

export function deriveUserRole(claims: {
  email?: unknown;
  email_verified?: unknown;
  role?: unknown;
  admin?: unknown;
}): UserRole {
  const email =
    typeof claims.email === "string" ? claims.email.trim().toLowerCase() : null;
  const emailVerified = claims.email_verified === true;
  const adminEmails = getConfiguredAdminEmails();

  if (
    claims.role === "admin" ||
    claims.admin === true ||
    (emailVerified && email !== null && adminEmails.has(email))
  ) {
    return "admin";
  }
  if (emailVerified) {
    return "member";
  }
  return "unverified_member";
}

/**
 * Cryptographically verifies Firebase Auth RS256 ID tokens against Google's
 * official X.509 certificates without requiring IAM or service account keys.
 */
export function createFirebaseTokenVerifier(
  projectIdOverride?: string,
  certsProvider: (forceRefresh?: boolean) => Promise<Record<string, string>> = fetchGooglePublicCerts
): TokenVerifier {
  const projectId = projectIdOverride ?? loadFirebaseProjectId();

  return {
    async verify(idToken: string): Promise<AuthenticatedUser> {
      if (!projectId) {
        throw new Error("Firebase projectId is not configured on the server.");
      }
      const parts = idToken.split(".");
      if (parts.length !== 3) {
        throw new Error("Malformed authentication token.");
      }
      const [headerSeg, payloadSeg, sigSeg] = parts;

      let header: { alg?: string; kid?: string };
      let payload: Record<string, unknown>;
      try {
        header = parseJsonSegment<{ alg?: string; kid?: string }>(headerSeg);
        payload = parseJsonSegment<Record<string, unknown>>(payloadSeg);
      } catch {
        throw new Error("Unable to decode authentication token.");
      }

      if (header.alg !== "RS256" || !header.kid || typeof header.kid !== "string") {
        throw new Error("Unsupported token algorithm or missing key ID.");
      }

      let certs = await certsProvider(false);
      let cert = certs[header.kid];
      if (!cert) {
        certs = await certsProvider(true);
        cert = certs[header.kid];
      }
      if (!cert) {
        throw new Error("Token signed by unrecognized key.");
      }

      const signature = base64UrlDecodeToBuffer(sigSeg);
      const verifier = crypto.createVerify("RSA-SHA256");
      verifier.update(`${headerSeg}.${payloadSeg}`);
      verifier.end();
      const validSig = verifier.verify(cert, signature);
      if (!validSig) {
        throw new Error("Invalid token signature.");
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const expectedIssuer = `https://securetoken.google.com/${projectId}`;

      if (payload.aud !== projectId) {
        throw new Error("Token audience mismatch.");
      }
      if (payload.iss !== expectedIssuer) {
        throw new Error("Token issuer mismatch.");
      }
      if (
        typeof payload.sub !== "string" ||
        payload.sub.length === 0 ||
        payload.sub.length > 128
      ) {
        throw new Error("Invalid token subject.");
      }
      if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
        throw new Error("Authentication token has expired.");
      }
      if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
        throw new Error("Token issued-at timestamp is invalid.");
      }
      const authTime =
        typeof payload.auth_time === "number" ? payload.auth_time : payload.iat;
      if (authTime > nowSec + 300) {
        throw new Error("Token auth_time is in the future.");
      }

      return {
        uid: payload.sub,
        email: typeof payload.email === "string" ? payload.email : null,
        emailVerified: payload.email_verified === true,
        role: deriveUserRole(payload),
        authTime,
      };
    },
  };
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== "string") return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  return match ? match[1] : null;
}

/**
 * RBAC enforcement middleware: verifies Bearer Firebase ID token and checks
 * caller role against the endpoint's explicit allowlist.
 */
export function requireAuth(
  verifier: TokenVerifier,
  allowedRoles: ReadonlyArray<UserRole> = ["member", "unverified_member", "admin"]
): RequestHandler {
  const roleSet = new Set<UserRole>(allowedRoles);
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        error: "Authentication required. Please sign in to access Moodverse AI.",
      });
    }

    try {
      const user = await verifier.verify(token);
      if (!roleSet.has(user.role)) {
        return res.status(403).json({
          error: "Forbidden: your account role does not have access to this resource.",
        });
      }
      req.user = user;
      return next();
    } catch {
      return res.status(401).json({
        error: "Invalid or expired session token. Please refresh or sign in again.",
      });
    }
  };
}

interface StoredTicket {
  user: AuthenticatedUser;
  expiresAt: number;
  hmac: string;
}

/**
 * Single-use, short-lived HMAC-signed WebSocket ticket store.
 * Prevents leaking Firebase ID tokens in WebSocket query URLs or logs.
 */
export class WsTicketStore {
  private readonly secret: Buffer;
  private readonly tickets = new Map<string, StoredTicket>();
  private readonly ttlMs: number;

  constructor(options?: { secret?: string; ttlMs?: number }) {
    const envSecret = options?.secret || process.env.WS_TICKET_SECRET;
    this.secret = envSecret
      ? Buffer.from(envSecret, "utf8")
      : crypto.randomBytes(32);
    this.ttlMs = options?.ttlMs ?? 60_000;
  }

  private sign(id: string, uid: string, expiresAt: number): string {
    return crypto
      .createHmac("sha256", this.secret)
      .update(`${id}.${uid}.${expiresAt}`)
      .digest("base64url");
  }

  issue(user: AuthenticatedUser): { ticket: string; expiresInSec: number } {
    const now = Date.now();
    this.prune(now);
    const id = crypto.randomBytes(18).toString("base64url");
    const expiresAt = now + this.ttlMs;
    const hmac = this.sign(id, user.uid, expiresAt);
    this.tickets.set(id, { user, expiresAt, hmac });
    return {
      ticket: `${id}.${hmac}`,
      expiresInSec: Math.ceil(this.ttlMs / 1000),
    };
  }

  consume(ticket: string): AuthenticatedUser | null {
    const now = Date.now();
    this.prune(now);
    if (!ticket || typeof ticket !== "string") return null;
    const parts = ticket.split(".");
    if (parts.length !== 2) return null;
    const [id, providedHmac] = parts;
    const record = this.tickets.get(id);
    if (!record) return null;
    // Immediately burn ticket on first attempt (single-use)
    this.tickets.delete(id);

    if (record.expiresAt <= now) {
      return null;
    }

    const expectedBuf = Buffer.from(record.hmac, "utf8");
    const providedBuf = Buffer.from(providedHmac, "utf8");
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return null;
    }
    return record.user;
  }

  private prune(now: number): void {
    if (this.tickets.size < 100) return;
    for (const [id, rec] of this.tickets.entries()) {
      if (rec.expiresAt <= now) {
        this.tickets.delete(id);
      }
    }
  }
}
