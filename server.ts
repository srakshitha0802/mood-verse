import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import {
  attachLiveVoiceServer,
  createApp,
  resolveCanonicalOrigin,
} from "./server/app.ts";
import { renderSeoHtml } from "./server/seo.ts";
import { closeMongoConnection } from "./server/mongodb.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function isHtmlPageRequest(req: express.Request): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (
    req.path.startsWith("/api/") ||
    req.path.startsWith("/assets/") ||
    req.path.startsWith("/games/") ||
    req.path.startsWith("/src/") ||
    req.path.startsWith("/node_modules/") ||
    req.path.startsWith("/@") ||
    req.path.startsWith("/.well-known/")
  ) {
    return false;
  }
  if (/\.[a-z0-9]{2,8}$/i.test(req.path)) {
    return false;
  }
  const accept = String(req.headers.accept || "*/*");
  return accept.includes("text/html") || accept.includes("*/*");
}

async function startServer() {
  const { app, wsTicketStore, getGeminiClient, markShuttingDown } = createApp();
  const server = http.createServer(app);
  // Keep-alive longer than AWS ALB (60s) and Nginx (65s) idle timeouts to prevent intermittent 502s
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 35_000;
  const wss = attachLiveVoiceServer(server, wsTicketStore, getGeminiClient);

  // Vite middleware in development, static dist + SSR SEO HTML in production
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
        ws: { server },
      },
      appType: "custom",
    });

    app.use(vite.middlewares);

    app.get("*", async (req, res, next) => {
      if (!isHtmlPageRequest(req)) {
        return next();
      }
      try {
        const indexPath = path.resolve(__dirname, "index.html");
        const rawTemplate = await fs.promises.readFile(indexPath, "utf-8");
        const transformed = await vite.transformIndexHtml(
          req.originalUrl,
          rawTemplate
        );
        const ssrHtml = renderSeoHtml(
          transformed,
          req.originalUrl,
          resolveCanonicalOrigin(req)
        );
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        return res.status(200).send(ssrHtml);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        return next(err);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const distIndexHtml = fs.readFileSync(
      path.join(distPath, "index.html"),
      "utf-8"
    );

    app.use(
      "/assets",
      express.static(path.join(distPath, "assets"), {
        maxAge: "1y",
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders(res, filePath) {
          if (
            filePath.endsWith("sw.js") ||
            filePath.endsWith("manifest.webmanifest") ||
            filePath.endsWith("index.html")
          ) {
            res.setHeader("Cache-Control", "no-cache");
          }
        },
      })
    );
    app.get("*", (req, res, next) => {
      if (!isHtmlPageRequest(req)) {
        return next();
      }
      const ssrHtml = renderSeoHtml(
        distIndexHtml,
        req.originalUrl,
        resolveCanonicalOrigin(req)
      );
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      return res.status(200).send(ssrHtml);
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Moodverse server running at http://localhost:${PORT}`);
  });

  const gracefulShutdown = () => {
    markShuttingDown();
    wss.clients.forEach((client) => {
      try {
        client.close(1001, "Server restarting gracefully");
      } catch {
        // ignore
      }
    });
    void closeMongoConnection();
    server.close(() => {
      process.exit(0);
    });
    server.closeIdleConnections?.();
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGTERM", gracefulShutdown);
  process.on("SIGINT", gracefulShutdown);
}

startServer();
