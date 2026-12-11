import { execSync } from "child_process";
import fs from "fs";
import http from "http";
import path from "path";
import { createApp } from "../server/app.ts";

interface StepResult {
  name: string;
  ok: boolean;
  detail: string;
}

const results: StepResult[] = [];

function runCommandStep(name: string, cmd: string): boolean {
  console.log(`\n▶ ${name} (${cmd})`);
  try {
    execSync(cmd, { stdio: "inherit" });
    results.push({ name, ok: true, detail: "Passed" });
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, ok: false, detail: msg });
    return false;
  }
}

async function runLiveOwaspAndSeoSmokeTest(): Promise<boolean> {
  const stepName = "Live OWASP Headers, CSRF, RBAC & SSR SEO Smoke Check";
  console.log(`\n▶ ${stepName}`);
  const distIndexPath = path.resolve(process.cwd(), "dist", "index.html");
  if (!fs.existsSync(distIndexPath)) {
    results.push({
      name: stepName,
      ok: false,
      detail: "dist/index.html missing — run build first",
    });
    return false;
  }

  const template = fs.readFileSync(distIndexPath, "utf-8");
  const { app } = createApp({
    ssrHtmlTemplate: template,
    isProduction: true,
    strictFrameOptions: true,
    cors: {
      allowedOrigins: ["https://moodverse.app"],
      isProduction: true,
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    results.push({ name: stepName, ok: false, detail: "Failed to bind port" });
    return false;
  }

  const base = `http://127.0.0.1:${address.port}`;

  try {
    // 1. OWASP headers on /api/health
    const healthRes = await fetch(`${base}/api/health`);
    const checks: Array<[string, boolean]> = [
      ["/api/health status 200", healthRes.status === 200],
      [
        "X-Content-Type-Options: nosniff",
        healthRes.headers.get("x-content-type-options") === "nosniff",
      ],
      [
        "X-Frame-Options: DENY on API",
        healthRes.headers.get("x-frame-options") === "DENY",
      ],
      [
        "Strict-Transport-Security present",
        Boolean(
          healthRes.headers
            .get("strict-transport-security")
            ?.includes("max-age=31536000")
        ),
      ],
      [
        "Referrer-Policy set",
        healthRes.headers.get("referrer-policy") ===
          "strict-origin-when-cross-origin",
      ],
      [
        "API CSP blocks framing",
        Boolean(
          healthRes.headers
            .get("content-security-policy")
            ?.includes("frame-ancestors 'none'")
        ),
      ],
    ];

    // 2. Unauthenticated protected route must return 401
    const unauthRes = await fetch(`${base}/api/aura/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", text: "test" }] }),
    });
    checks.push(["Unauthenticated /api/aura/chat -> 401", unauthRes.status === 401]);

    // 3. Cross-site CSRF attempt must return 403
    const csrfRes = await fetch(`${base}/api/aura/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "cross-site",
      },
      body: JSON.stringify({ messages: [{ role: "user", text: "test" }] }),
    });
    checks.push(["Cross-site CSRF /api/aura/chat -> 403", csrfRes.status === 403]);

    // 4. SSR HTML check for crawler route
    const ssrRes = await fetch(`${base}/?module=voice`);
    const ssrHtml = await ssrRes.text();
    checks.push(["SSR /?module=voice -> 200", ssrRes.status === 200]);
    checks.push([
      "SSR route title injected",
      ssrHtml.includes("Multilingual Human Voice Companions"),
    ]);
    checks.push([
      "SSR canonical & JSON-LD injected",
      ssrHtml.includes('rel="canonical"') &&
        ssrHtml.includes('id="moodverse-dynamic-ld"'),
    ]);
    checks.push([
      "SSR crawlable shell injected",
      ssrHtml.includes('data-ssr-shell="moodverse"'),
    ]);

    // 5. robots.txt and sitemap.xml
    const robotsText = await (await fetch(`${base}/robots.txt`)).text();
    const sitemapText = await (await fetch(`${base}/sitemap.xml`)).text();
    checks.push([
      "robots.txt disallows /api/ and links sitemap",
      robotsText.includes("Disallow: /api/") && robotsText.includes("Sitemap:"),
    ]);
    checks.push([
      "sitemap.xml contains module routes",
      sitemapText.includes("<urlset") && sitemapText.includes("?module=voice"),
    ]);

    const failed = checks.filter(([, ok]) => !ok);
    if (failed.length > 0) {
      results.push({
        name: stepName,
        ok: false,
        detail: `Failed assertions: ${failed.map(([label]) => label).join("; ")}`,
      });
      return false;
    }

    console.log(`  ✓ Verified ${checks.length}/${checks.length} live security & SEO checks.`);
    results.push({
      name: stepName,
      ok: true,
      detail: `${checks.length}/${checks.length} assertions passed`,
    });
    return true;
  } finally {
    server.close();
  }
}

function runDependencyAuditAdvisory(): void {
  const stepName = "Dependency Audit Snapshot (informational)";
  console.log(`\n▶ ${stepName}`);
  try {
    const output = execSync("npm audit --omit=dev --audit-level=critical", {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    console.log(output.trim().split("\n").slice(-5).join("\n"));
    results.push({ name: stepName, ok: true, detail: "No critical prod advisories" });
  } catch (err) {
    const stderrOrOut =
      (err as { stdout?: string; stderr?: string }).stdout ||
      (err as { stdout?: string; stderr?: string }).stderr ||
      "Audit completed with upstream advisories; review npm audit output.";
    const summaryLine =
      stderrOrOut
        .split("\n")
        .find((l) => /vulnerabilities/i.test(l))
        ?.trim() || "Review upstream transitive advisories before release";
    console.warn(`  ⚠ ${summaryLine}`);
    results.push({ name: stepName, ok: true, detail: summaryLine });
  }
}

async function main() {
  console.log("=== Moodverse Pre-Deployment Launch Verification ===");

  const typecheckOk = runCommandStep("TypeScript Typecheck", "npm run typecheck");
  const rulesOk = runCommandStep("Firestore Rules Security Lint", "npm run lint:rules");
  const testsOk = runCommandStep("Unit & Integration Tests (Vitest)", "npm test");
  const buildOk = runCommandStep("Production Build (Vite)", "npm run build");
  const smokeOk = buildOk ? await runLiveOwaspAndSeoSmokeTest() : false;
  runDependencyAuditAdvisory();

  console.log("\n=== Verification Summary ===");
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name} — ${r.detail}`);
  }

  const allCriticalPassed =
    typecheckOk && rulesOk && testsOk && buildOk && smokeOk;
  if (!allCriticalPassed) {
    console.error("\nPre-deployment verification FAILED. Resolve issues before deploying.");
    process.exit(1);
  }
  console.log("\nAll pre-deployment verification checks PASSED.");
}

main();
