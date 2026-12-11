import type { ModuleId } from "../types";
import {
  buildCanonicalUrl,
  buildModuleJsonLd,
  MODULE_SEO,
  type ModuleSeoMetadata,
} from "../../shared/seoCatalog";

export { buildCanonicalUrl, buildModuleJsonLd, MODULE_SEO };
export type { ModuleSeoMetadata };

function upsertMetaTag(
  selector: string,
  attrName: "name" | "property",
  attrValue: string,
  content: string
): void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export function applyModuleSeo(moduleId: ModuleId): void {
  const seo = MODULE_SEO[moduleId] ?? MODULE_SEO.daily;
  document.title = seo.title;
  upsertMetaTag('meta[name="description"]', "name", "description", seo.description);
  upsertMetaTag('meta[property="og:title"]', "property", "og:title", seo.title);
  upsertMetaTag(
    'meta[property="og:description"]',
    "property",
    "og:description",
    seo.description
  );
  upsertMetaTag('meta[name="twitter:title"]', "name", "twitter:title", seo.title);
  upsertMetaTag(
    'meta[name="twitter:description"]',
    "name",
    "twitter:description",
    seo.description
  );

  try {
    const origin = window.location.origin;
    const pathname = window.location.pathname || "/";
    const homeUrl = `${origin}${pathname}`;
    const pageUrl = buildCanonicalUrl(origin, pathname, moduleId);

    upsertMetaTag('meta[property="og:url"]', "property", "og:url", pageUrl);

    let canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", pageUrl);

    let ldScript = document.head.querySelector<HTMLScriptElement>(
      'script#moodverse-dynamic-ld[type="application/ld+json"]'
    );
    if (!ldScript) {
      ldScript = document.createElement("script");
      ldScript.id = "moodverse-dynamic-ld";
      ldScript.type = "application/ld+json";
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify(
      buildModuleJsonLd(moduleId, pageUrl, homeUrl)
    );
  } catch {
    // Ignore URL sync errors in restricted contexts
  }
}

/**
 * Computes WCAG 2.1 contrast ratio between two 6-digit hex colors.
 * Used by automated QA tests to guarantee WCAG AA compliance (>= 4.5:1 normal text).
 */
export function computeContrastRatio(hexA: string, hexB: string): number {
  const toLuminance = (hex: string): number => {
    const clean = hex.replace(/^#/, "");
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const lin = (c: number) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const l1 = toLuminance(hexA);
  const l2 = toLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}
