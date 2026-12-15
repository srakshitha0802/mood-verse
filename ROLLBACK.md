# Moodverse Production Launch & Rollback Playbook

This checklist provides a deterministic pre-launch gate and a rapid post-launch rollback procedure if errors, regressions, or security incidents occur in production.

---

## 1. Pre-Deployment Verification Gate

Run the single automated verification pipeline before promoting any build:

```bash
npm run verify:launch
```

This executes in sequence and exits non-zero on any failure:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm run lint:rules` (`eslint firestore.rules`)
3. `npm test` (Vitest unit, schema, RBAC, CSRF, CORS, rate-limit, and SSR SEO tests)
4. `npm run build` (Production Vite + PWA bundle)
5. Live localhost smoke verification of OWASP headers, `401` auth enforcement, `403` CSRF rejection, SSR HTML rendering, `/robots.txt`, and `/sitemap.xml`
6. Read-only production dependency audit snapshot

For full multi-viewport browser & `axe-core` WCAG AA verification (320px, 768px, 1024px, 1440px):

```bash
npx playwright install chromium
npm run test:e2e
```

### Required Production Environment Variables
Verify these are configured in your deployment secret manager (never committed to Git):
- `GEMINI_API_KEY` (server-only secret)
- `APP_URL` (canonical HTTPS production URL, e.g. `https://moodverse.app`)
- `ALLOWED_ORIGINS` (comma-separated HTTPS origins allowed for CORS/CSRF)
- `ADMIN_EMAILS` (comma-separated verified admin emails for `/api/admin/*`)
- `STRICT_X_FRAME_OPTIONS=true` (recommended on standalone custom domains; keep unset/false when embedded in AI Studio preview)

---

## 2. Emergency Post-Launch Rollback Checklist

Trigger a rollback immediately if any of the following occur:
- 5xx error rate on `/api/*` exceeds 1% for >2 minutes
- Authentication sign-in or Firestore reads fail with `permission-denied`
- Core Web Vitals regress (CLS > 0.1 or LCP > 2.5s) or blank screen appears on mobile
- Any security header (`CSP`, `HSTS`, `X-Content-Type-Options`) is missing or blocks valid Firebase Auth popups

### Step 1: Roll Back Application Server Revision (Target RTO: < 2 minutes)
- **Cloud Run**:
  1. List recent revisions: `gcloud run revisions list --service=moodverse --region=<REGION>`
  2. Route 100% of traffic back to the last known-good revision:
     ```bash
     gcloud run services update-traffic moodverse \
       --region=<REGION> \
       --to-revisions=<LAST_KNOWN_GOOD_REVISION>=100
     ```
- **Docker / VM / PaaS (Vercel, Render, Fly.io)**:
  - Re-deploy the previous immutable container image digest or promote the previous release artifact via your provider CLI/dashboard.

### Step 2: Roll Back Firestore Security Rules (If Rules Changed)
1. Check out the previous known-good `firestore.rules` commit from Git:
   ```bash
   git checkout <LAST_GOOD_COMMIT> -- firestore.rules
   npx eslint firestore.rules
   ```
2. Redeploy rules via Firebase CLI or the Firebase Console Rules Release History tab (one-click rollback to previous ruleset version).

### Step 3: Revert Environment Variables / Rotate Compromised Secrets
1. If an env var misconfiguration (`ALLOWED_ORIGINS`, `APP_URL`, `STRICT_X_FRAME_OPTIONS`) caused failures, restore the previous secret/config revision in your hosting console and trigger a zero-downtime restart.
2. If `GEMINI_API_KEY` or `WS_TICKET_SECRET` is suspected exposed:
   - Immediately revoke and rotate `GEMINI_API_KEY` in Google AI Studio / GCP Console.
   - Update the server environment secret and restart all running server instances (rotating `WS_TICKET_SECRET` invalidates all in-flight WebSocket tickets immediately).

### Step 4: Invalidate Stale PWA Service Worker Cache (If Frontend Bundle Broke)
1. Because `sw.js`, `manifest.webmanifest`, and HTML responses are served with `Cache-Control: no-cache`, rolling back the server revision automatically prompts `vite-plugin-pwa` (`registerType: "autoUpdate"`) clients to fetch the previous service worker on next page load.
2. Verify `curl -I https://<YOUR_DOMAIN>/sw.js` returns `Cache-Control: no-cache` and the rolled-back build hash.

### Step 5: Post-Rollback Verification Smoke Tests
Run these checks against the live production URL immediately after rollback:
```bash
# 1. Health & OWASP headers
curl -i https://<YOUR_DOMAIN>/api/health

# 2. Protected route rejects unauthenticated traffic (expect 401)
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<YOUR_DOMAIN>/api/aura/chat

# 3. SSR HTML & SEO routes return 200 with canonical + JSON-LD
curl -s https://<YOUR_DOMAIN>/?module=voice | grep -E "rel=\"canonical\"|moodverse-dynamic-ld"
curl -s https://<YOUR_DOMAIN>/robots.txt
curl -s https://<YOUR_DOMAIN>/sitemap.xml | head -n 12
```

### Step 6: MongoDB Automated Backup & Restore
- Create a verified local gzip + SHA-256 snapshot (and optionally upload to S3 with AES-256 encryption if `BACKUP_S3_BUCKET` is set):
  ```bash
  npm run backup:db
  ```
- Restore an archive cleanly with checksum verification:
  ```bash
  npm run restore:db -- backups/moodverse-mongo-<TIMESTAMP>.json.gz
  ```
- Signed-in users can also download a SHA-256-verified JSON export of their complete personal dataset via `GET /api/db/export`.

### Step 7: Incident Post-Mortem
1. Capture server error logs (`X-Request-Id` correlation headers) and failed revision metadata before deleting any failed revision.
2. Add a regression test in `tests/` or `e2e/` reproducing the failure before attempting a forward fix.
