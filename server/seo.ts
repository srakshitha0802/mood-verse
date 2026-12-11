import {
  buildCanonicalUrl,
  buildModuleJsonLd,
  MODULE_SEO,
  resolveModuleFromUrl,
} from "../shared/seoCatalog.ts";
import type { ModuleId } from "../src/types.ts";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function buildSsrCrawlerShell(moduleId: ModuleId, origin: string): string {
  const seo = MODULE_SEO[moduleId] ?? MODULE_SEO.daily;
  const navLinks = (
    [
      "daily",
      "voice",
      "scanner",
      "aura",
      "psychology",
      "games",
      "vr",
      "breathing",
      "soundscapes",
      "care",
    ] as ModuleId[]
  )
    .map((id) => {
      const item = MODULE_SEO[id];
      const href = id === "daily" ? "/" : `/?module=${id}`;
      return `<a href="${href}">${escapeHtml(item.breadcrumbName)}</a>`;
    })
    .join(" · ");

  return `<div data-ssr-shell="moodverse" style="max-width:72rem;margin:0 auto;padding:2rem 1.25rem;font-family:system-ui,-apple-system,sans-serif;color:#1e1647;">
  <header style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding-bottom:1.25rem;border-bottom:1px solid rgba(107,79,212,0.14);">
    <a href="${escapeHtml(origin)}/" style="font-weight:800;font-size:1.125rem;color:#1e1647;text-decoration:none;">Moodverse</a>
    <nav aria-label="Moodverse sections" style="font-size:0.875rem;">${navLinks}</nav>
  </header>
  <main style="padding:2rem 0;">
    <article>
      <h1 style="font-size:clamp(1.5rem,1.25rem+1.1vw,2.125rem);font-weight:700;margin:0 0 0.75rem;">${escapeHtml(seo.heading)}</h1>
      <p style="font-size:1rem;line-height:1.6;color:#334155;max-width:46rem;margin:0;">${escapeHtml(seo.summary)}</p>
    </article>
  </main>
  <footer style="padding-top:1rem;border-top:1px solid rgba(107,79,212,0.14);font-size:0.8125rem;color:#475569;">
    Moodverse · 100% Free Private Mental Wellness Sanctuary
  </footer>
</div>`;
}

/**
 * Server-side SEO & semantic HTML renderer:
 * Ensures search crawlers and social link unfurlers receive complete,
 * route-specific metadata, canonical links, JSON-LD structured data, and
 * crawlable semantic HTML5 content without executing client-side JavaScript.
 */
export function renderSeoHtml(
  htmlTemplate: string,
  reqUrl: string,
  canonicalOrigin: string
): string {
  const moduleId = resolveModuleFromUrl(reqUrl);
  const seo = MODULE_SEO[moduleId] ?? MODULE_SEO.daily;
  const cleanOrigin = canonicalOrigin.replace(/\/+$/, "");
  const homeUrl = `${cleanOrigin}/`;
  const canonicalUrl = buildCanonicalUrl(cleanOrigin, "/", moduleId);
  const dynamicLd = buildModuleJsonLd(moduleId, canonicalUrl, homeUrl);

  const safeTitle = escapeHtml(seo.title);
  const safeDesc = escapeHtml(seo.description);
  const safeCanonical = escapeHtml(canonicalUrl);
  const safeOgImage = escapeHtml(`${cleanOrigin}/og-moodverse.png?v=2`);

  let html = htmlTemplate
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeOgImage}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeOgImage}" />`
    );

  const ldTag = `<script id="moodverse-dynamic-ld" type="application/ld+json">${escapeJsonForScript(dynamicLd)}</script>`;
  if (html.includes('id="moodverse-dynamic-ld"')) {
    html = html.replace(
      /<script\s+id="moodverse-dynamic-ld"[^>]*>[\s\S]*?<\/script>/i,
      ldTag
    );
  } else {
    html = html.replace("</head>", `    ${ldTag}\n  </head>`);
  }

  // Inject crawlable semantic SSR shell inside #root (replaced immediately by React createRoot on hydration)
  html = html.replace(
    /<div id="root"><\/div>/i,
    `<div id="root">${buildSsrCrawlerShell(moduleId, cleanOrigin)}</div>`
  );

  return html;
}
