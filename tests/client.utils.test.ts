import { describe, expect, it } from "vitest";
import {
  ALL_EMOTIONS,
  analyzeSentiment,
  detectTopicFromText,
} from "../src/utils/sentimentAnalyzer.ts";
import { runTrainedMoodInference } from "../src/utils/moodModelEngine.ts";
import { resolveModuleFromUrl } from "../shared/seoCatalog.ts";
import { renderSeoHtml } from "../server/seo.ts";

describe("Moodverse Client Sentiment, Affective ML & SEO Utility Tests", () => {
  it("classifies clear anxious and burnout inputs with calibrated 100% probability sums", () => {
    const anxious = analyzeSentiment(
      "My heart is racing and I can't stop overthinking about tomorrow's exam."
    );
    expect(["Anxious", "Stressed"]).toContain(anxious.primaryEmotion);
    const anxiousSum = anxious.scores.reduce((acc, s) => acc + s.confidence, 0);
    expect(anxiousSum).toBe(100);
    expect(anxious.scores).toHaveLength(ALL_EMOTIONS.length);
    expect(anxious.detectedTopic).toBe("Exam & study pressure");
    expect(anxious.recommendedTitle.length).toBeGreaterThan(3);

    const burnout = analyzeSentiment(
      "I am completely burnt out, exhausted, and drained from endless work deadlines."
    );
    expect(["Burnout", "Stressed"]).toContain(burnout.primaryEmotion);
    const burnoutSum = burnout.scores.reduce((acc, s) => acc + s.confidence, 0);
    expect(burnoutSum).toBe(100);
    expect(burnout.detectedTopic).toBe("Work & career fatigue");
  });

  it("handles empty, punctuation-only, negated, and very long boundary text safely", () => {
    const emptyRes = analyzeSentiment("   ");
    expect(ALL_EMOTIONS).toContain(emptyRes.primaryEmotion);
    expect(emptyRes.scores.reduce((a, s) => a + s.confidence, 0)).toBe(100);

    const symbolsRes = analyzeSentiment("!!! ??? ... 12345");
    expect(symbolsRes.scores.reduce((a, s) => a + s.confidence, 0)).toBe(100);

    const negatedRes = analyzeSentiment("I am not happy and not okay today.");
    expect(negatedRes.primaryEmotion).not.toBe("Happy");

    const hugeInput = "calm peaceful rested ".repeat(300);
    const longRes = analyzeSentiment(hugeInput);
    expect(longRes.scores.reduce((a, s) => a + s.confidence, 0)).toBe(100);
    expect(["Calm", "Happy"]).toContain(longRes.primaryEmotion);
  });

  it("runs local trained multimodal affective model with prosody and returns bounded coordinates", () => {
    const result = runTrainedMoodInference({
      text: "Feeling grounded and grateful after a quiet walk.",
      modality: "voice",
      prosody: {
        pitchHz: 170,
        energyRms: 35,
        cadenceZcr: 24,
        brightnessHz: 1100,
        durationSec: 4,
      },
    });
    expect(ALL_EMOTIONS).toContain(result.primaryEmotion);
    expect(result.scores.reduce((a, s) => a + s.confidence, 0)).toBe(100);
    expect(result.affect.valence).toBeGreaterThanOrEqual(0);
    expect(result.affect.valence).toBeLessThanOrEqual(100);
    expect(result.affect.arousal).toBeGreaterThanOrEqual(0);
    expect(result.affect.arousal).toBeLessThanOrEqual(100);
    expect(result.affect.dominance).toBeGreaterThanOrEqual(0);
    expect(result.affect.dominance).toBeLessThanOrEqual(100);
  });

  it("detects life topics cleanly and returns null when no topic matches", () => {
    expect(detectTopicFromText("Feeling so lonely and isolated tonight")).toBe(
      "Loneliness & connection"
    );
    expect(detectTopicFromText("Blue sky and morning tea")).toBeNull();
  });

  it("resolves canonical routes safely and escapes HTML special characters in SSR SEO output", () => {
    expect(resolveModuleFromUrl("/?module=voice")).toBe("voice");
    expect(resolveModuleFromUrl("/breathing")).toBe("breathing");
    expect(resolveModuleFromUrl("/?module=<script>alert(1)</script>")).toBe(
      "daily"
    );

    const sampleTemplate = `<!doctype html><html><head><title>Default</title><meta name="description" content="d" /><link rel="canonical" href="https://old" /><meta property="og:url" content="https://old" /><meta property="og:title" content="t" /><meta property="og:description" content="d" /><meta property="og:image" content="i" /><meta name="twitter:title" content="t" /><meta name="twitter:description" content="d" /><meta name="twitter:image" content="i" /></head><body><div id="root"></div></body></html>`;
    const rendered = renderSeoHtml(
      sampleTemplate,
      "/?module=psychology",
      "https://moodverse.app"
    );
    expect(rendered).toContain(
      "<title>Thought Lab &amp; Gentle CBT Reframes – Moodverse</title>"
    );
    expect(rendered).toContain(
      '<link rel="canonical" href="https://moodverse.app/?module=psychology" />'
    );
    expect(rendered).not.toContain("<script>alert");
  });
});
