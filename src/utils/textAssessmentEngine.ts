/**
 * Phase 3: Context-Aware, Multi-Emotion & Mixed-State Text Assessment Engine
 *
 * Extends Moodverse's existing on-device text pipeline without duplicating or
 * breaking `moodModelEngine.ts` or `sentimentAnalyzer.ts`.
 *
 * Supports:
 *  - Multiple simultaneous emotions
 *  - Mixed emotional states across contrast clauses (e.g. "happy ..., but exhausted and worried ...")
 *  - Per-clause negation handling
 *  - Emotion intensity estimation (low / moderate / high)
 *  - User corrections stored cleanly alongside analysis
 *  - Honest uncertainty reporting
 *  - Explicit source tagging ("text_analysis", never visual)
 */

import type {
  EmotionIntensityLevel,
  MixedTextEmotionMatch,
  SelfReportEmotion,
  TextAssessmentOutput,
} from "../types";
import { runTrainedMoodInference } from "./moodModelEngine.ts";

interface EmotionCueRule {
  emotion: SelfReportEmotion;
  strongTerms: string[];
  moderateTerms: string[];
  mildTerms: string[];
}

const EMOTION_CUE_RULES: EmotionCueRule[] = [
  {
    emotion: "Happy",
    strongTerms: [
      "ecstatic",
      "overjoyed",
      "thrilled",
      "delighted",
      "so happy",
      "really happy",
      "proud of myself",
      "passed my exam",
      "passed the exam",
      "celebrating",
      "wonderful news",
    ],
    moderateTerms: [
      "happy",
      "glad",
      "joy",
      "joyful",
      "grateful",
      "thankful",
      "cheerful",
      "relieved",
      "good news",
      "smiling",
      "pleased",
      "proud",
      "passed",
      "accomplished",
      "succeeded",
    ],
    mildTerms: ["okay", "fine", "decent", "nice", "content", "hopeful"],
  },
  {
    emotion: "Excited",
    strongTerms: [
      "pumped",
      "can't wait",
      "cant wait",
      "super excited",
      "energized",
      "elated",
      "stoked",
    ],
    moderateTerms: [
      "excited",
      "enthusiastic",
      "motivated",
      "eager",
      "looking forward",
      "inspired",
      "buzzing",
    ],
    mildTerms: ["curious", "interested", "upbeat"],
  },
  {
    emotion: "Peaceful",
    strongTerms: ["deeply calm", "completely at peace", "serene", "tranquil", "deeply relaxed"],
    moderateTerms: [
      "peaceful",
      "calm",
      "relaxed",
      "grounded",
      "centered",
      "settled",
      "balanced",
      "at ease",
      "restful",
      "still",
    ],
    mildTerms: ["steady", "comfortable", "unhurried"],
  },
  {
    emotion: "Anxious",
    strongTerms: [
      "panicking",
      "panic",
      "terrified",
      "dreading",
      "racing thoughts",
      "heart racing",
      "freaking out",
      "constant worry",
    ],
    moderateTerms: [
      "anxious",
      "worried",
      "worry",
      "nervous",
      "uneasy",
      "fearful",
      "afraid",
      "scared",
      "uncertain",
      "on edge",
      "apprehensive",
      "tense about",
      "about my future",
      "what if",
    ],
    mildTerms: ["unsure", "hesitant", "jittery", "restless"],
  },
  {
    emotion: "Stressed",
    strongTerms: [
      "extremely stressed",
      "breaking point",
      "burned out",
      "burnt out",
      "burnout",
      "exhausted",
      "completely drained",
      "running on empty",
    ],
    moderateTerms: [
      "stressed",
      "stress",
      "pressure",
      "pressured",
      "deadlines",
      "deadline",
      "tense",
      "strained",
      "worn out",
      "drained",
      "fatigued",
      "tired",
      "stretched thin",
    ],
    mildTerms: ["busy", "hectic", "stretched", "weary"],
  },
  {
    emotion: "Overwhelmed",
    strongTerms: [
      "completely overwhelmed",
      "drowning",
      "can't keep up",
      "cant keep up",
      "too much to handle",
      "shutting down",
      "exhausted",
      "burned out",
      "burnt out",
    ],
    moderateTerms: [
      "overwhelmed",
      "overloaded",
      "swamped",
      "piling up",
      "too many things",
      "mentally exhausted",
      "depleted",
      "stretched thin",
    ],
    mildTerms: ["crowded", "scattered", "foggy"],
  },
  {
    emotion: "Sad",
    strongTerms: [
      "devastated",
      "heartbroken",
      "hopeless",
      "miserable",
      "crying",
      "grieving",
      "so sad",
    ],
    moderateTerms: [
      "sad",
      "down",
      "blue",
      "depressed",
      "disappointed",
      "hurt",
      "heavy hearted",
      "low",
      "tearful",
      "unhappy",
      "gloomy",
    ],
    mildTerms: ["melancholy", "flat", "somber", "bummed"],
  },
  {
    emotion: "Angry",
    strongTerms: ["furious", "enraged", "livid", "fuming", "infuriated", "rage"],
    moderateTerms: [
      "angry",
      "mad",
      "frustrated",
      "irritated",
      "annoyed",
      "resentful",
      "fed up",
      "upset with",
      "aggravated",
    ],
    mildTerms: ["bothered", "impatient", "grumpy"],
  },
  {
    emotion: "Lonely",
    strongTerms: [
      "completely alone",
      "so lonely",
      "isolated",
      "nobody cares",
      "abandoned",
      "no one to talk to",
    ],
    moderateTerms: [
      "lonely",
      "alone",
      "disconnected",
      "left out",
      "unseen",
      "unsupported",
      "missing someone",
      "distant from everyone",
    ],
    mildTerms: ["solitary", "quiet around me"],
  },
  {
    emotion: "Neutral",
    strongTerms: ["completely neutral", "neither good nor bad", "nothing in particular"],
    moderateTerms: ["neutral", "ordinary", "normal day", "just okay", "so-so", "meh", "in between"],
    mildTerms: ["fine", "average", "usual"],
  },
];

const CONTEXT_TOPIC_PATTERNS: Array<{ topic: string; regex: RegExp }> = [
  { topic: "academics / exams", regex: /\b(exam|exams|test|grade|grades|study|studying|class|college|school|assignment|thesis)\b/i },
  { topic: "work / career", regex: /\b(work|job|boss|meeting|deadline|deadlines|project|career|office|coworker|interview)\b/i },
  { topic: "future / uncertainty", regex: /\b(future|next step|what happens|uncertain|plans|path|tomorrow|next year)\b/i },
  { topic: "energy / fatigue", regex: /\b(exhausted|tired|sleep|insomnia|drained|fatigued|burnout|burnt out|burned out|energy)\b/i },
  { topic: "relationships / connection", regex: /\b(friend|friends|family|partner|relationship|alone|lonely|parents|breakup|argument)\b/i },
  { topic: "health / body", regex: /\b(headache|chest|stomach|sick|pain|breath|breathing|heart|body|health)\b/i },
];

const HIGH_INTENSIFIERS = /\b(very|really|extremely|deeply|so|completely|totally|utterly|severely|super|incredibly)\b/i;
const LOW_DIMINISHERS = /\b(slightly|a little|a bit|somewhat|mildly|kind of|sort of)\b/i;

const NEGATION_PREFIX_REGEX =
  /\b(not|no longer|never|don't|dont|do not|doesn't|doesnt|does not|didn't|didnt|did not|isn't|isnt|is not|aren't|arent|are not|wasn't|wasnt|was not|can't|cant|cannot|hardly|barely|without|stopped feeling|less)\s+(?:feeling\s+|being\s+|really\s+|very\s+|too\s+|so\s+|that\s+)?$/i;

const NEGATION_SUFFIX_REGEX = /^\s+(?:anymore|at all)\b/i;

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function splitIntoAffectiveClauses(rawText: string): string[] {
  const normalized = rawText.replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  // Split on sentence boundaries and contrast/conjunction transitions while keeping short clauses meaningful
  const parts = normalized
    .split(
      /(?:[.!?;]+|\s*,?\s+\b(?:but|however|although|though|yet|while|whereas|still|even though|and yet)\b\s*)/i
    )
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  // Also split long "and" clauses if they connect distinct emotional predicates
  const refined: string[] = [];
  for (const part of parts) {
    const andSplit = part.split(/\s+and\s+(?=(?:i'm|im|i am|feeling|feel|also|still|so|really|very)\b)/i);
    for (const sub of andSplit) {
      const cleaned = sub.trim();
      if (cleaned) refined.push(cleaned);
    }
  }
  return refined.length > 0 ? refined : [normalized];
}

function isTermNegatedInClause(clause: string, matchIndex: number, matchLength: number): boolean {
  const before = clause.slice(Math.max(0, matchIndex - 38), matchIndex);
  const after = clause.slice(matchIndex + matchLength, matchIndex + matchLength + 20);
  if (NEGATION_PREFIX_REGEX.test(before)) {
    return true;
  }
  // Handle patterns like "not stressed anymore" where "not" appears earlier in a short window
  if (/\b(not|no longer|never|don't|dont|isn't|isnt|wasn't|wasnt)\b/i.test(before) && NEGATION_SUFFIX_REGEX.test(after)) {
    return true;
  }
  // Handle "not X or Y" coordination: "not happy or excited"
  if (/\b(not|never|no longer|don't|dont)\s+[a-z]+\s+(?:or|nor)\s+$/i.test(before)) {
    return true;
  }
  return false;
}

function mapLegacyEmotionToSelfReport(
  legacy: "Calm" | "Happy" | "Stressed" | "Anxious" | "Sad" | "Burnout"
): SelfReportEmotion {
  switch (legacy) {
    case "Calm":
      return "Peaceful";
    case "Burnout":
      return "Overwhelmed";
    default:
      return legacy;
  }
}

function intensityRank(level: EmotionIntensityLevel): number {
  return level === "high" ? 3 : level === "moderate" ? 2 : 1;
}

/**
 * Analyzes user free-text input for multiple simultaneous emotions, mixed states,
 * negations, intensity, context topics, and honest uncertainty.
 */
export function analyzeTextAssessment(rawText: string): TextAssessmentOutput {
  const start = typeof performance !== "undefined" ? performance.now() : Date.now();
  const trimmed = rawText.trim();

  if (!trimmed) {
    const end = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
      source: "text_analysis",
      rawText: "",
      analyzedAt: Date.now(),
      latencyMs: Math.max(0, Math.round(end - start)),
      detectedEmotions: [],
      isMixedState: false,
      negationsHandled: [],
      contextTopics: [],
      uncertaintyLevel: "high",
      uncertaintyReason: "No text was provided to analyze.",
      summary: "Enter a few words describing how you feel to run text-based assessment.",
    };
  }

  const clauses = splitIntoAffectiveClauses(trimmed);
  const negationsHandled: string[] = [];
  const negatedEmotions = new Set<SelfReportEmotion>();

  const emotionMap = new Map<
    SelfReportEmotion,
    {
      score: number;
      intensity: EmotionIntensityLevel;
      evidence: Set<string>;
      clauseSnippet: string;
    }
  >();

  for (const clause of clauses) {
    const clauseHasHigh = HIGH_INTENSIFIERS.test(clause);
    const clauseHasLow = LOW_DIMINISHERS.test(clause);

    for (const rule of EMOTION_CUE_RULES) {
      const tiers: Array<{ terms: string[]; baseWeight: number; baseLevel: EmotionIntensityLevel }> = [
        { terms: rule.strongTerms, baseWeight: 3.0, baseLevel: "high" },
        { terms: rule.moderateTerms, baseWeight: 2.0, baseLevel: "moderate" },
        { terms: rule.mildTerms, baseWeight: 1.0, baseLevel: "low" },
      ];

      for (const tier of tiers) {
        for (const term of tier.terms) {
          const rx = new RegExp(`\\b${escapeRegex(term)}\\b`, "i");
          const match = rx.exec(clause);
          if (!match) continue;

          if (isTermNegatedInClause(clause, match.index, match[0].length)) {
            negationsHandled.push(`negated "${match[0]}" (${rule.emotion})`);
            negatedEmotions.add(rule.emotion);
            continue;
          }

          let level: EmotionIntensityLevel = tier.baseLevel;
          let weight = tier.baseWeight;
          if (clauseHasHigh && level !== "high") {
            level = "high";
            weight += 0.7;
          } else if (clauseHasLow && level !== "low") {
            level = "low";
            weight = Math.max(0.8, weight - 0.6);
          }

          const existing = emotionMap.get(rule.emotion);
          if (!existing) {
            emotionMap.set(rule.emotion, {
              score: weight,
              intensity: level,
              evidence: new Set([match[0]]),
              clauseSnippet: clause.slice(0, 90),
            });
          } else {
            existing.score += weight * 0.6;
            if (intensityRank(level) > intensityRank(existing.intensity)) {
              existing.intensity = level;
            }
            existing.evidence.add(match[0]);
          }
        }
      }
    }
  }

  // Handle simple single-emotion negation inferences gently (e.g., "not happy" -> Sad/Neutral uncertainty, never Happy)
  if (emotionMap.size === 0 && negatedEmotions.has("Happy")) {
    emotionMap.set("Sad", {
      score: 1.1,
      intensity: "low",
      evidence: new Set(["negated positive affect"]),
      clauseSnippet: trimmed.slice(0, 90),
    });
  } else if (
    emotionMap.size === 0 &&
    (negatedEmotions.has("Stressed") || negatedEmotions.has("Anxious"))
  ) {
    emotionMap.set("Peaceful", {
      score: 1.1,
      intensity: "low",
      evidence: new Set(["relief from prior stress/worry"]),
      clauseSnippet: trimmed.slice(0, 90),
    });
  }

  // Reuse existing trained on-device text model as a secondary signal ONLY if clause matching found nothing
  let usedSecondaryModel = false;
  if (emotionMap.size === 0 && trimmed.split(/\s+/).length >= 3) {
    try {
      const pred = runTrainedMoodInference({ text: trimmed, modality: "text" });
      const topScore = pred.scores[0];
      const mapped = mapLegacyEmotionToSelfReport(pred.primaryEmotion);
      if (topScore && topScore.confidence >= 40 && !negatedEmotions.has(mapped)) {
        usedSecondaryModel = true;
        emotionMap.set(mapped, {
          score: 1.2,
          intensity: topScore.confidence >= 68 ? "moderate" : "low",
          evidence: new Set(["overall phrasing tone"]),
          clauseSnippet: trimmed.slice(0, 90),
        });
      }
    } catch {
      // Graceful degradation if model unavailable
    }
  }

  // Remove mild "Neutral" if specific emotional states were already detected
  if (emotionMap.size > 1 && emotionMap.has("Neutral")) {
    const neutralEntry = emotionMap.get("Neutral");
    if (neutralEntry && neutralEntry.score < 2.2) {
      emotionMap.delete("Neutral");
    }
  }

  // Avoid redundant Stressed + Overwhelmed duplicate if both only matched the single word "exhausted"
  if (emotionMap.has("Stressed") && emotionMap.has("Overwhelmed")) {
    const stressedEv = Array.from(emotionMap.get("Stressed")!.evidence).map((e) =>
      e.toLowerCase()
    );
    const overEv = Array.from(emotionMap.get("Overwhelmed")!.evidence).map((e) =>
      e.toLowerCase()
    );
    if (
      stressedEv.length === 1 &&
      overEv.length === 1 &&
      stressedEv[0] === overEv[0]
    ) {
      // Keep Overwhelmed (captures exhaustion/depletion cleanly) and let other cues stand out
      emotionMap.delete("Stressed");
    }
  }

  const detectedEmotions: MixedTextEmotionMatch[] = Array.from(emotionMap.entries())
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 5)
    .map(([emotion, info]) => ({
      emotion,
      intensity: info.intensity,
      evidence: Array.from(info.evidence),
      clauseSnippet: info.clauseSnippet,
    }));

  const contextTopics = CONTEXT_TOPIC_PATTERNS.filter((p) => p.regex.test(trimmed)).map(
    (p) => p.topic
  );

  // Determine whether mixed emotional states are present (multiple distinct emotions, or positive + challenging mix)
  const positiveSet = new Set<SelfReportEmotion>(["Happy", "Excited", "Peaceful"]);
  const challengingSet = new Set<SelfReportEmotion>([
    "Sad",
    "Anxious",
    "Stressed",
    "Angry",
    "Lonely",
    "Overwhelmed",
  ]);
  const hasPositive = detectedEmotions.some((d) => positiveSet.has(d.emotion));
  const hasChallenging = detectedEmotions.some((d) => challengingSet.has(d.emotion));
  const isMixedState = detectedEmotions.length >= 2 && (hasPositive && hasChallenging || detectedEmotions.length >= 2);

  // Honest uncertainty estimation
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  let uncertaintyLevel: TextAssessmentOutput["uncertaintyLevel"] = "low";
  let uncertaintyReason: string | undefined;

  if (detectedEmotions.length === 0) {
    uncertaintyLevel = "high";
    uncertaintyReason =
      "Your description did not contain strong or unambiguous emotion keywords. Please select the emotions that fit you best below.";
  } else if (usedSecondaryModel || wordCount < 4) {
    uncertaintyLevel = "high";
    uncertaintyReason =
      wordCount < 4
        ? "Very brief text leaves room for multiple interpretations."
        : "Emotion cues were indirect, so this text estimate has higher uncertainty.";
  } else if (isMixedState || negationsHandled.length > 0 || detectedEmotions.every((d) => d.intensity === "low")) {
    uncertaintyLevel = "moderate";
    uncertaintyReason = isMixedState
      ? "Multiple overlapping feelings were expressed; intensities and nuances are best confirmed by your own selection."
      : "Nuanced phrasing or negation was detected; verify that the suggested emotions match what you meant.";
  }

  let summary: string;
  if (detectedEmotions.length === 0) {
    summary =
      "Text analysis did not find clear emotional keywords. You can directly select your emotions in the self-report.";
  } else if (detectedEmotions.length === 1) {
    const only = detectedEmotions[0];
    summary = `Text analysis suggests possible ${only.emotion.toLowerCase()} (${only.intensity} intensity), based on "${only.evidence.join(", ")}".`;
  } else {
    const names = detectedEmotions.map((d) => `${d.emotion} (${d.intensity})`).join(", ");
    summary = `Text analysis noticed a mixed emotional state involving ${names}. Multiple feelings can coexist—confirm or adjust them in your self-report.`;
  }

  const end = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    source: "text_analysis",
    rawText: trimmed,
    analyzedAt: Date.now(),
    latencyMs: Math.max(0, Math.round(end - start)),
    detectedEmotions,
    isMixedState,
    negationsHandled: Array.from(new Set(negationsHandled)),
    contextTopics,
    uncertaintyLevel,
    uncertaintyReason,
    summary,
  };
}

/**
 * Records explicit user corrections to a text assessment without fabricating AI agreement.
 */
export function applyUserTextCorrections(
  assessment: TextAssessmentOutput,
  correctedEmotions: SelfReportEmotion[]
): TextAssessmentOutput {
  const unique = Array.from(new Set(correctedEmotions));
  return {
    ...assessment,
    userCorrections: unique,
  };
}
