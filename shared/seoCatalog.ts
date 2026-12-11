import type { ModuleId } from "../src/types.ts";

export interface ModuleSeoMetadata {
  title: string;
  description: string;
  breadcrumbName: string;
  heading: string;
  summary: string;
}

/**
 * Single source of truth for per-module SEO metadata used by both:
 * - Server-side HTML injection (SSR crawler-ready HTML, canonical URLs, JSON-LD)
 * - Client-side dynamic navigation metadata updates
 *
 * Calibrated for SERP best practices:
 * - Titles: 30 to 60 characters
 * - Descriptions: 120 to 160 characters
 */
export const MODULE_SEO: Record<ModuleId, ModuleSeoMetadata> = {
  daily: {
    title: "Moodverse – Free Calm Mental Wellness & Voice Sanctuary",
    description:
      "Find daily calm with Moodverse: a 100% free wellness sanctuary with human voice companions in 17 languages, AI Mood Scanner, VR rooms, games, and journaling.",
    breadcrumbName: "Daily Rhythm",
    heading: "Moodverse – Free Calm Mental Wellness & Voice Sanctuary",
    summary:
      "Your 100% free, private mental wellness sanctuary with human-hearted voice companions in 17 languages, AI Mood Scanner, 3D & 360° VR sanctuaries, guided breathing, 9 calming relief games, CBT thought reframing, and journaling.",
  },
  scanner: {
    title: "AI Mood Scanner & Affective ML Lab – Moodverse",
    description:
      "Analyze emotional cues gently with Moodverse's AI Mood Scanner combining facial expression, vocal prosody, and trained machine learning wellness insights.",
    breadcrumbName: "Mood Scanner",
    heading: "AI Mood Scanner & Affective ML Lab",
    summary:
      "Analyze facial micro-expressions, vocal prosody, and written thoughts privately with our trained multi-dataset affective model and multimodal AI fusion.",
  },
  insights: {
    title: "Wellness Insights & Mood Trends – Moodverse",
    description:
      "Explore calm visual trends across sleep, mood, hydration, mindful minutes, and daily habits inside your private owner-only Moodverse wellness sanctuary.",
    breadcrumbName: "Wellness Insights",
    heading: "Wellness Insights & Mood Trends",
    summary:
      "Visualize personal patterns across daily mood check-ins, sleep hours, hydration, mindful minutes, and CBT reframes in your private account.",
  },
  rewards: {
    title: "Daily Streak, Rewards & Recovery – Moodverse",
    description:
      "Track your daily Moodverse streak, earn everyday and 10-day milestone rewards plus +5 game points, and analyze how your interaction builds calm normalcy.",
    breadcrumbName: "Streaks & Rewards",
    heading: "Daily Streak, Rewards & Recovery Analysis",
    summary:
      "Build consistent daily care with +1 everyday streak rewards, extra bonuses every 10th day, +5 points for relief games, and clear recovery progress analytics.",
  },
  checkin: {
    title: "Gentle Daily Mood Check-In – Moodverse Sanctuary",
    description:
      "Log how your heart and body feel today with quick, private mood check-ins, sentiment guidance, and caring wellness suggestions inside Moodverse for free.",
    breadcrumbName: "Mood Check-In",
    heading: "Gentle Daily Mood Check-In",
    summary:
      "Record how your heart and body feel today with instant sentiment triage and tailored calm practice recommendations.",
  },
  voice: {
    title: "Multilingual Human Voice Companions – Moodverse",
    description:
      "Talk warmly in 17 languages with humble, human-hearted voice companions including Granny, Mom, Older Sister, Best Friend, Loving Son, Calm Dad, and Aura.",
    breadcrumbName: "Voice Companion",
    heading: "Multilingual Human Voice Companions",
    summary:
      "Speak live in 17 languages with warm, unhurried voice companions including Granny, Mom, Older Sister, Best Friend, Loving Son, Calm Dad, and Aura.",
  },
  aura: {
    title: "Aura Calm Written AI Wellness Chat – Moodverse",
    description:
      "Reflect quietly in writing with Aura, your empathetic 24/7 mental wellness companion blending active listening, CBT, and grounding in Moodverse for free.",
    breadcrumbName: "Aura Chat",
    heading: "Aura Calm Written Wellness Chat",
    summary:
      "Write freely with Aura, your 24/7 compassionate wellness companion blending Person-Centered listening, CBT perspective, ACT mindfulness, and DBT grounding.",
  },
  psychology: {
    title: "Thought Lab & Gentle CBT Reframes – Moodverse",
    description:
      "Untangle heavy thoughts with guided CBT reframing, 5-4-3-2-1 sensory grounding, and calm cognitive clarity exercises inside Moodverse Thought Lab for free.",
    breadcrumbName: "Thought Lab",
    heading: "Thought Lab & Gentle CBT Reframes",
    summary:
      "Reframe unhelpful automatic thoughts with evidence-based CBT prompts, 5-4-3-2-1 sensory grounding, and a gentle wellness pulse self-check.",
  },
  vr: {
    title: "Immersive 3D & 360° VR Relaxation Rooms – Moodverse",
    description:
      "Step into peaceful 3D and 360° virtual reality sanctuaries to decompress, slow your breathing, and restore calm anytime inside Moodverse completely free.",
    breadcrumbName: "VR Sanctuaries",
    heading: "Immersive 3D & 360° VR Relaxation Rooms",
    summary:
      "Enter serene interactive 3D and 360° virtual reality environments designed for visual decompression and calm nervous system recovery.",
  },
  breathing: {
    title: "Guided Breathing Studio & Pacing – Moodverse",
    description:
      "Regulate stress in minutes with Box Breathing, 4-7-8 calm exhale, and soothing visual pacing designed for nervous system recovery in Moodverse Studio.",
    breadcrumbName: "Breathing Studio",
    heading: "Guided Breathing Studio & Visual Pacing",
    summary:
      "Slow down with guided Box Breathing, 4-7-8 calm exhale, and physiological sigh intervals paired with soothing audio-visual pacing.",
  },
  games: {
    title: "9 Calming Tactile Stress-Relief Games – Moodverse",
    description:
      "Unwind with 9 gentle tactile and cozy relief games including Mochi's Cozy Meadow, Kintsugi Galaxy, and Chrono-Origami inside Moodverse completely free.",
    breadcrumbName: "Relief Games",
    heading: "9 Calming Tactile Stress-Relief Games",
    summary:
      "Decompress through cozy tactile play including Mochi's Cozy Meadow, Kintsugi Galaxy, Chrono-Origami, Sky Café, and Lumina Constellation Harp.",
  },
  soundscapes: {
    title: "Soothing Ambient Audio Soundscapes – Moodverse",
    description:
      "Mix soft rain, gentle ocean waves, forest breezes, and warm binaural pads generated live in your browser for focus, deep rest, and sleep in Moodverse.",
    breadcrumbName: "Soundscapes",
    heading: "Soothing Ambient Audio Soundscapes",
    summary:
      "Blend procedural rain, ocean waves, forest breeze, and warm ambient pads generated directly in your browser for calm focus and sleep.",
  },
  care: {
    title: "Private Journal, Yoga & Reminders – Moodverse",
    description:
      "Write freely in your private owner-only journal, follow restorative yoga stretches, and schedule gentle daily check-in reminders inside Moodverse for free.",
    breadcrumbName: "Journal & Care",
    heading: "Private Journal, Restorative Yoga & Reminders",
    summary:
      "Capture personal reflections and gratitude privately, follow gentle restorative yoga poses, and set unhurried daily check-in reminders.",
  },
};

export const VALID_SEO_MODULES = new Set<ModuleId>(
  Object.keys(MODULE_SEO) as ModuleId[]
);

export function resolveModuleFromUrl(rawUrl: string): ModuleId {
  try {
    const parsed = new URL(rawUrl, "https://moodverse.local");
    const queryMod = parsed.searchParams.get("module") as ModuleId | null;
    if (queryMod && VALID_SEO_MODULES.has(queryMod)) {
      return queryMod;
    }
    const cleanSlug = parsed.pathname.replace(/^\/+|\/+$/g, "").toLowerCase() as ModuleId;
    if (cleanSlug && VALID_SEO_MODULES.has(cleanSlug)) {
      return cleanSlug;
    }
  } catch {
    // Fall back to home module
  }
  return "daily";
}

export function buildCanonicalUrl(
  origin: string,
  pathname: string,
  moduleId: ModuleId
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const base = `${cleanOrigin}${cleanPath}`;
  return moduleId === "daily" ? base : `${base}?module=${encodeURIComponent(moduleId)}`;
}

export function buildModuleJsonLd(
  moduleId: ModuleId,
  canonicalUrl: string,
  homeUrl: string
): Record<string, unknown> {
  const seo = MODULE_SEO[moduleId] ?? MODULE_SEO.daily;
  const breadcrumbItems: Array<Record<string, unknown>> = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Moodverse",
      item: homeUrl,
    },
  ];
  if (moduleId !== "daily") {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 2,
      name: seo.breadcrumbName,
      item: canonicalUrl,
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: seo.title,
        description: seo.description,
        url: canonicalUrl,
        isPartOf: {
          "@type": "WebSite",
          name: "Moodverse",
          url: homeUrl,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
    ],
  };
}
