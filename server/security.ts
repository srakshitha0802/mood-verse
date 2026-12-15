import crypto from "crypto";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { AuthenticatedRequest } from "./auth.ts";
import { containsUnsafeObjectKeys } from "./validation.ts";

/**
 * Attaches a safe X-Request-Id header on every HTTP response so load balancer,
 * Nginx, and backend logs correlate cleanly across hops.
 */
export const requestCorrelationMiddleware: RequestHandler = (req, res, next) => {
  const rawIncoming = (req.headers["x-request-id"] as string | undefined)?.trim();
  const requestId =
    rawIncoming && /^[a-zA-Z0-9._-]{8,64}$/.test(rawIncoming)
      ? rawIncoming
      : crypto.randomUUID();
  res.setHeader("X-Request-Id", requestId);
  next();
};

export interface CorsConfig {
  allowedOrigins?: string[];
  isProduction?: boolean;
}

export function buildAllowedOrigins(config?: CorsConfig): Set<string> {
  const origins = new Set<string>();
  const addNormalized = (raw?: string) => {
    if (!raw) return;
    try {
      const url = new URL(raw.trim());
      if (url.protocol === "http:" || url.protocol === "https:") {
        origins.add(url.origin);
      }
    } catch {
      // Ignore invalid origin strings
    }
  };

  addNormalized(process.env.APP_URL);
  for (const entry of (process.env.ALLOWED_ORIGINS || "").split(",")) {
    addNormalized(entry);
  }
  for (const entry of config?.allowedOrigins || []) {
    addNormalized(entry);
  }

  const isProd = config?.isProduction ?? process.env.NODE_ENV === "production";
  if (!isProd) {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
    origins.add("http://localhost:5173");
  }
  return origins;
}

function isSameOriginAsRequest(origin: string, req: Request): boolean {
  try {
    const parsedOrigin = new URL(origin);
    const forwardedHost = (req.headers["x-forwarded-host"] as string | undefined)
      ?.split(",")[0]
      ?.trim();
    const host = (forwardedHost || req.headers.host || "").trim();
    if (!host) return false;
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Strict CORS middleware:
 * - Never emits wildcard "*" on authenticated API routes.
 * - Allows explicit allowlist origins and verified same-origin requests.
 * - Rejects untrusted cross-origin requests to /api/* with HTTP 403.
 */
export function createStrictCorsMiddleware(config?: CorsConfig): RequestHandler {
  const allowedOrigins = buildAllowedOrigins(config);

  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    res.setHeader("Vary", "Origin");

    if (!origin) {
      return next();
    }

    const allowed =
      allowedOrigins.has(origin) || isSameOriginAsRequest(origin, req);

    if (!allowed) {
      if (req.path.startsWith("/api/") || req.method === "OPTIONS") {
        return res.status(403).json({
          error: "Origin not allowed by Moodverse CORS policy.",
        });
      }
      return next();
    }

    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With"
    );
    res.setHeader("Access-Control-Max-Age", "600");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  };
}

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Defense-in-depth CSRF protection for state-changing /api/* endpoints:
 * - Blocks cross-site Fetch Metadata requests (`Sec-Fetch-Site: cross-site`).
 * - Verifies `Origin` or `Referer` against the explicit allowlist or request Host.
 * - Requires the non-simple `X-Requested-With: XMLHttpRequest` header on
 *   browser-originated requests to block HTML form and sendBeacon CSRF.
 */
export function createCsrfProtectionMiddleware(
  config?: CorsConfig
): RequestHandler {
  const allowedOrigins = buildAllowedOrigins(config);

  return (req: Request, res: Response, next: NextFunction) => {
    if (
      !req.path.startsWith("/api/") ||
      !STATE_CHANGING_METHODS.has(req.method.toUpperCase())
    ) {
      return next();
    }

    const fetchSite = (req.headers["sec-fetch-site"] as string | undefined)
      ?.trim()
      .toLowerCase();
    if (fetchSite === "cross-site") {
      return res.status(403).json({
        error: "CSRF validation failed: cross-site request blocked.",
      });
    }

    const originHeader = (req.headers.origin as string | undefined)?.trim();
    const refererHeader = (req.headers.referer as string | undefined)?.trim();
    let sourceOrigin: string | null = null;

    if (originHeader) {
      sourceOrigin = originHeader;
    } else if (refererHeader) {
      try {
        sourceOrigin = new URL(refererHeader).origin;
      } catch {
        return res.status(403).json({
          error: "CSRF validation failed: invalid Referer header.",
        });
      }
    }

    if (sourceOrigin) {
      const originAllowed =
        allowedOrigins.has(sourceOrigin) ||
        isSameOriginAsRequest(sourceOrigin, req);
      if (!originAllowed) {
        return res.status(403).json({
          error: "CSRF validation failed: untrusted request origin.",
        });
      }
    }

    const isBrowserContext = Boolean(originHeader || refererHeader || fetchSite);
    if (isBrowserContext) {
      const xrw = (req.headers["x-requested-with"] as string | undefined)
        ?.trim()
        .toLowerCase();
      if (xrw !== "xmlhttprequest") {
        return res.status(403).json({
          error: "CSRF validation failed: missing X-Requested-With header.",
        });
      }
    }

    return next();
  };
}


/**
 * Production security headers middleware (CSP, HSTS, X-Frame-Options,
 * X-Content-Type-Options, Referrer-Policy, Permissions-Policy).
 *
 * API responses receive strict non-frameable headers (`X-Frame-Options: DENY`
 * and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`).
 * Document responses receive a full CSP with iframe-safe `frame-ancestors` for
 * AI Studio preview hosting, plus optional standalone `X-Frame-Options: SAMEORIGIN`
 * when `STRICT_X_FRAME_OPTIONS=true`.
 */
export function createSecurityHeadersMiddleware(options?: {
  isProduction?: boolean;
  strictFrameOptions?: boolean;
}): RequestHandler {
  const isProd = options?.isProduction ?? process.env.NODE_ENV === "production";
  const strictFrame =
    options?.strictFrameOptions ??
    process.env.STRICT_X_FRAME_OPTIONS === "true";

  const docCsp = [
    "default-src 'self'",
    // Vite dev preamble requires 'unsafe-inline' in dev; production stays strict while permitting MediaPipe WASM/blob loaders & Firebase Auth/Analytics
    isProd
      ? "script-src 'self' 'wasm-unsafe-eval' blob: https://apis.google.com https://www.gstatic.com https://www.googletagmanager.com https://cdnjs.cloudflare.com https://cdn.tailwindcss.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://apis.google.com https://www.gstatic.com https://www.googletagmanager.com https://cdnjs.cloudflare.com https://cdn.tailwindcss.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.googleusercontent.com https://images.unsplash.com https://www.googletagmanager.com https://*.google-analytics.com",
    "media-src 'self' blob: data:",
    "connect-src 'self' blob: data: ws: wss: https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.gstatic.com https://www.googletagmanager.com https://*.google-analytics.com https://analytics.google.com",
    "frame-src 'self' https://*.firebaseapp.com https://*.web.app https://accounts.google.com https://*.google.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    strictFrame
      ? "frame-ancestors 'self'"
      : "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com",
  ].join("; ");

  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader(
      "Permissions-Policy",
      "microphone=(self), camera=(self), xr-spatial-tracking=(self), geolocation=(), payment=(), usb=()"
    );

    if (req.path.startsWith("/api/")) {
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'"
      );
      res.setHeader("Cache-Control", "no-store");
    } else {
      res.setHeader("Content-Security-Policy", docCsp);
      if (strictFrame) {
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
      }
    }

    next();
  };
}

/**
 * Rejects JSON payloads and query params containing prototype-pollution or NoSQL operator keys.
 */
export const blockUnsafePayloadKeys: RequestHandler = (req, res, next) => {
  if (
    (req.body && containsUnsafeObjectKeys(req.body)) ||
    (req.query && containsUnsafeObjectKeys(req.query))
  ) {
    return res.status(400).json({
      error: "Request payload contains disallowed property names.",
    });
  }
  return next();
};

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  keyFn?: (req: AuthenticatedRequest) => string;
}

const MAX_RATE_BUCKETS = 10_000;

/**
 * Sliding-window rate limiter keyed by authenticated UID (when present) + client IP.
 * Caps total tracked buckets cleanly to protect memory under distributed floods
 * and emits standard RateLimit-* / X-RateLimit-* and Retry-After headers.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const { windowMs, maxRequests, keyPrefix, keyFn } = options;
  const buckets = new Map<string, number[]>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const principal = keyFn
      ? keyFn(req)
      : req.user?.uid
        ? `uid:${req.user.uid}`
        : `ip:${ip}`;
    const key = `${keyPrefix}:${principal}`;
    const now = Date.now();

    const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    const resetEpochSec = Math.ceil(
      ((recent[0] ?? now) + windowMs) / 1000
    );
    const remainingSec = Math.max(
      1,
      Math.ceil(((recent[0] ?? now) + windowMs - now) / 1000)
    );

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Reset", String(resetEpochSec));
    res.setHeader("RateLimit-Limit", String(maxRequests));
    res.setHeader("RateLimit-Reset", String(remainingSec));

    if (recent.length >= maxRequests) {
      res.setHeader("X-RateLimit-Remaining", "0");
      res.setHeader("RateLimit-Remaining", "0");
      res.setHeader("Retry-After", String(remainingSec));
      return res.status(429).json({
        error:
          "You're sending requests quickly. Please pause for a few seconds and try again.",
      });
    }

    recent.push(now);
    // Refresh insertion order for FIFO/LRU-style eviction
    buckets.delete(key);
    buckets.set(key, recent);

    const remainingCount = String(Math.max(0, maxRequests - recent.length));
    res.setHeader("X-RateLimit-Remaining", remainingCount);
    res.setHeader("RateLimit-Remaining", remainingCount);

    if (buckets.size > 2000) {
      for (const [bucketKey, stamps] of buckets.entries()) {
        if (stamps.every((t) => now - t >= windowMs)) {
          buckets.delete(bucketKey);
        }
      }
      while (buckets.size > MAX_RATE_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (!oldestKey) break;
        buckets.delete(oldestKey);
      }
    }

    return next();
  };
}
