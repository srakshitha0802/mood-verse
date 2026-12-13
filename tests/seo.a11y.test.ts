import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildCanonicalUrl,
  buildModuleJsonLd,
  computeContrastRatio,
  MODULE_SEO,
} from "../src/utils/seo.ts";
import type { ModuleId } from "../src/types.ts";

describe("SEO Metadata, Structured Data & WCAG AA Contrast QA", () => {
  const allModules = Object.keys(MODULE_SEO) as ModuleId[];

  it("calibrates all 13 module SEO titles (30-60 chars) and descriptions (120-160 chars)", () => {
    expect(allModules.length).toBe(13);
    for (const mod of allModules) {
      const { title, description } = MODULE_SEO[mod];
      expect(title.length, `${mod} title length`).toBeGreaterThanOrEqual(30);
      expect(title.length, `${mod} title length`).toBeLessThanOrEqual(60);
      expect(title).not.toMatch(/^(AI App|React App|Vite App|Home)$/i);

      expect(description.length, `${mod} description length`).toBeGreaterThanOrEqual(120);
      expect(description.length, `${mod} description length`).toBeLessThanOrEqual(160);
    }
  });

  it("generates accurate canonical URLs and Schema.org WebPage + BreadcrumbList JSON-LD", () => {
    const home = buildCanonicalUrl("https://moodverse.app/", "/", "daily");
    expect(home).toBe("https://moodverse.app/");

    const voiceUrl = buildCanonicalUrl("https://moodverse.app", "/", "voice");
    expect(voiceUrl).toBe("https://moodverse.app/?module=voice");

    const ld = buildModuleJsonLd("voice", voiceUrl, home) as {
      "@context": string;
      "@graph": Array<{ "@type": string; url?: string; itemListElement?: unknown[] }>;
    };
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@graph"][0]["@type"]).toBe("WebPage");
    expect(ld["@graph"][0].url).toBe(voiceUrl);
    expect(ld["@graph"][1]["@type"]).toBe("BreadcrumbList");
    expect(ld["@graph"][1].itemListElement?.length).toBe(2);
  });

  it("verifies static index.html JSON-LD blocks are valid JSON and contain WebApplication + FAQPage", () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");
    const matches = Array.from(
      html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/g)
    );
    expect(matches.length).toBeGreaterThanOrEqual(2);

    const parsedTypes = matches.map((m) => {
      const parsed = JSON.parse(m[1]) as { "@type": string };
      return parsed["@type"];
    });
    expect(parsedTypes).toContain("WebApplication");
    expect(parsedTypes).toContain("FAQPage");
  });

  it("meets WCAG AA contrast ratio (>= 4.5:1) across Moodverse daylight and dark text tokens", () => {
    // Daylight body text (#1f1a38) on canvas (#f7f5fc)
    expect(computeContrastRatio("#1f1a38", "#f7f5fc")).toBeGreaterThanOrEqual(4.5);
    // Primary indigo button text (#ffffff) on indigo-600 (#6b4fd4)
    expect(computeContrastRatio("#ffffff", "#6b4fd4")).toBeGreaterThanOrEqual(4.5);
    // Muted label slate-600 (#475569) on white (#ffffff)
    expect(computeContrastRatio("#475569", "#ffffff")).toBeGreaterThanOrEqual(4.5);
    // Dark mode primary text (#f1eefc) on twilight canvas (#0f0c1d)
    expect(computeContrastRatio("#f1eefc", "#0f0c1d")).toBeGreaterThanOrEqual(4.5);
    // Dark mode muted label slate-300 (#cbd5e1) on dark surface (#18132c)
    expect(computeContrastRatio("#cbd5e1", "#18132c")).toBeGreaterThanOrEqual(4.5);
  });

  it("ensures embedded HTML games contain zero inline executable scripts (strict CSP compatibility)", () => {
    const gamesDir = path.resolve(process.cwd(), "public", "games");
    const htmlFiles = fs.readdirSync(gamesDir).filter((f) => f.endsWith(".html"));
    expect(htmlFiles.length).toBeGreaterThanOrEqual(4);

    for (const file of htmlFiles) {
      const content = fs.readFileSync(path.join(gamesDir, file), "utf8");
      // Any <script ...> without a src attribute would violate production CSP (no 'unsafe-inline')
      const inlineScripts = content.match(/<script(?![^>]*\bsrc=)[^>]*>/gi) || [];
      expect(inlineScripts, `${file} contains inline script`).toEqual([]);
      const externalScript = content.match(/<script[^>]*src="(\/games\/[^"]+\.js)"[^>]*>/i);
      expect(externalScript, `${file} missing external game script`).not.toBeNull();
      const jsPath = path.resolve(process.cwd(), "public", externalScript![1].replace(/^\//, ""));
      expect(fs.existsSync(jsPath), `${jsPath} should exist`).toBe(true);
    }
  });
});
