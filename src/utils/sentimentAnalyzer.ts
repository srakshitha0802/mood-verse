import { EmotionLabel, EmotionScore, ModuleId, SentimentAnalysisResult } from "../types";
import { runTrainedMoodInference } from "./moodModelEngine";

export const ALL_EMOTIONS: EmotionLabel[] = [
  "Calm",
  "Happy",
  "Stressed",
  "Anxious",
  "Sad",
  "Burnout",
];

export const EMOTION_META: Record<
  EmotionLabel,
  {
    color: string;
    barClass: string;
    softBg: string;
    textClass: string;
    valence: number; // 1 (low) to 5 (high) for trend chart
    shortHint: string;
  }
> = {
  Calm: {
    color: "#3b82f6",
    barClass: "bg-blue-500",
    softBg: "bg-blue-50/90 dark:bg-blue-500/15",
    textClass: "text-blue-700 dark:text-blue-300",
    valence: 4.5,
    shortHint: "Steady & grounded",
  },
  Happy: {
    color: "#10b981",
    barClass: "bg-emerald-500",
    softBg: "bg-emerald-50/90 dark:bg-emerald-500/15",
    textClass: "text-emerald-700 dark:text-emerald-300",
    valence: 5,
    shortHint: "Uplifted & bright",
  },
  Stressed: {
    color: "#f59e0b",
    barClass: "bg-amber-500",
    softBg: "bg-amber-50/90 dark:bg-amber-500/15",
    textClass: "text-amber-700 dark:text-amber-300",
    valence: 2.4,
    shortHint: "Pressured & tense",
  },
  Anxious: {
    color: "#7c3aed",
    barClass: "bg-violet-500",
    softBg: "bg-violet-50/90 dark:bg-violet-500/15",
    textClass: "text-violet-700 dark:text-violet-300",
    valence: 2,
    shortHint: "Restless & worried",
  },
  Sad: {
    color: "#6366f1",
    barClass: "bg-indigo-500",
    softBg: "bg-indigo-50/90 dark:bg-indigo-500/15",
    textClass: "text-indigo-700 dark:text-indigo-300",
    valence: 1.6,
    shortHint: "Heavy & low",
  },
  Burnout: {
    color: "#e11d48",
    barClass: "bg-rose-500",
    softBg: "bg-rose-50/90 dark:bg-rose-500/15",
    textClass: "text-rose-700 dark:text-rose-300",
    valence: 1.3,
    shortHint: "Drained & depleted",
  },
};

const LEXICON: Record<EmotionLabel, Record<string, number>> = {
  Calm: {
    calm: 2.4,
    peaceful: 2.6,
    relaxed: 2.3,
    serene: 2.5,
    steady: 1.8,
    balanced: 2.1,
    grounded: 2.2,
    quiet: 1.4,
    content: 2.0,
    okay: 1.3,
    fine: 1.2,
    gentle: 1.6,
    rested: 2.0,
    clear: 1.5,
    breathe: 1.3,
    mindful: 2.1,
    settled: 1.9,
    centered: 2.1,
    composed: 2.0,
  },
  Happy: {
    happy: 2.6,
    joy: 2.5,
    joyful: 2.5,
    grateful: 2.3,
    thankful: 2.1,
    excited: 2.2,
    great: 2.0,
    wonderful: 2.4,
    proud: 2.1,
    hopeful: 1.9,
    energized: 2.0,
    smiling: 2.2,
    cheerful: 2.3,
    amazing: 2.2,
    love: 1.8,
    motivated: 1.9,
    relieved: 1.8,
    blessed: 2.1,
    good: 1.5,
    bright: 1.7,
  },
  Stressed: {
    stressed: 2.8,
    stress: 2.4,
    overwhelmed: 2.6,
    pressure: 2.2,
    deadline: 2.3,
    deadlines: 2.4,
    exam: 2.0,
    exams: 2.1,
    busy: 1.7,
    rushed: 2.0,
    tense: 2.2,
    headache: 2.0,
    migraine: 2.1,
    tight: 1.6,
    frustrated: 2.1,
    behind: 1.8,
    workload: 2.3,
    juggling: 2.0,
    chaotic: 2.2,
    demanding: 1.9,
    boss: 1.5,
    family: 1.2,
  },
  Anxious: {
    anxious: 2.9,
    anxiety: 2.8,
    worried: 2.5,
    worry: 2.3,
    nervous: 2.5,
    panic: 2.8,
    panicking: 2.9,
    scared: 2.3,
    afraid: 2.2,
    racing: 2.3,
    overthinking: 2.7,
    restless: 2.2,
    uneasy: 2.3,
    dread: 2.5,
    uncertain: 1.9,
    heart: 1.2,
    spiraling: 2.6,
    fear: 2.2,
    apprehensive: 2.3,
    jittery: 2.2,
    insomnia: 2.0,
  },
  Sad: {
    sad: 2.8,
    lonely: 2.7,
    alone: 2.2,
    down: 2.0,
    blue: 1.8,
    cry: 2.4,
    crying: 2.6,
    tears: 2.4,
    heartbroken: 2.8,
    hopeless: 2.6,
    empty: 2.4,
    miss: 1.8,
    missing: 1.9,
    grief: 2.7,
    heavy: 1.9,
    hurt: 2.1,
    unhappy: 2.4,
    miserable: 2.6,
    isolated: 2.4,
    disappointed: 2.0,
    low: 1.9,
  },
  Burnout: {
    burnout: 3.1,
    burned: 2.4,
    burnt: 2.5,
    exhausted: 2.8,
    exhaustion: 2.7,
    drained: 2.7,
    depleted: 2.7,
    fatigued: 2.6,
    fatigue: 2.5,
    tired: 2.1,
    numb: 2.4,
    unmotivated: 2.3,
    cant: 1.2,
    overworked: 2.8,
    sleep: 1.3,
    sleepless: 2.2,
    running: 1.1,
    energy: 1.2,
    done: 1.5,
    wiped: 2.5,
    fried: 2.6,
    crashed: 2.3,
  },
};

const PHRASE_PATTERNS: Array<{ pattern: RegExp; emotion: EmotionLabel; weight: number }> = [
  { pattern: /can'?t\s+(sleep|focus|stop thinking)/i, emotion: "Anxious", weight: 2.6 },
  { pattern: /heart\s+(is\s+)?racing/i, emotion: "Anxious", weight: 2.8 },
  { pattern: /too\s+much\s+(work|on my plate|to do)/i, emotion: "Stressed", weight: 2.6 },
  { pattern: /burnt?\s*out|burned\s*out/i, emotion: "Burnout", weight: 3.4 },
  { pattern: /no\s+energy|zero\s+energy|completely\s+drained/i, emotion: "Burnout", weight: 3.0 },
  { pattern: /feel(ing)?\s+(so\s+)?alone|nobody\s+understands/i, emotion: "Sad", weight: 2.8 },
  { pattern: /feel(ing)?\s+(really\s+)?good|so\s+grateful/i, emotion: "Happy", weight: 2.6 },
  { pattern: /at\s+peace|deep\s+breath|feeling\s+calm/i, emotion: "Calm", weight: 2.6 },
  { pattern: /not\s+(okay|fine|good|happy)/i, emotion: "Sad", weight: 2.2 },
  { pattern: /exam(s)?\s+(tomorrow|coming|week|stress)/i, emotion: "Stressed", weight: 2.5 },
  { pattern: /splitting\s+headache|tension\s+headache/i, emotion: "Stressed", weight: 2.3 },
];

const TOPIC_RULES: Array<{ topic: string; pattern: RegExp }> = [
  { topic: "Exam & study pressure", pattern: /\b(exam|exams|test|study|studying|finals|grade|grades|college|school|homework|assignment)\b/i },
  { topic: "Work & career fatigue", pattern: /\b(work|job|boss|office|meeting|meetings|deadline|deadlines|career|burnout|overworked|shift|client)\b/i },
  { topic: "Loneliness & connection", pattern: /\b(lonely|alone|isolated|miss|missing|friends|nobody|disconnected|quiet house)\b/i },
  { topic: "Headaches, tension & fatigue", pattern: /\b(headache|migraine|neck|shoulder|shoulders|tired|exhausted|sleep|insomnia|fatigue|drained|ache)\b/i },
  { topic: "Family & caregiving pressure", pattern: /\b(family|parents|kids|children|partner|marriage|home|caregiving|mom|dad|relatives)\b/i },
];

const INTENSIFIERS = new Set(["very", "really", "so", "extremely", "super", "deeply", "totally", "completely", "utterly", "quite"]);
const NEGATIONS = new Set(["not", "never", "no", "dont", "don't", "cant", "can't", "hardly", "barely"]);

const RECOMMENDATIONS: Record<
  EmotionLabel,
  {
    module: ModuleId;
    title: string;
    reason: string;
    secondaryModule: ModuleId;
    secondaryTitle: string;
    summary: string;
  }
> = {
  Anxious: {
    module: "breathing",
    title: "4-7-8 Guided Breathing",
    reason: "Slowing your exhale activates the parasympathetic nervous system and settles racing thoughts within two minutes.",
    secondaryModule: "vr",
    secondaryTitle: "Enter a VR Relaxation Room",
    summary: "Signals of nervous energy and worry detected. Grounding your breath first will help steady your mind.",
  },
  Stressed: {
    module: "vr",
    title: "Immersive VR Sanctuary",
    reason: "Stepping into a calm visual horizon reduces cognitive load and eases mental tension between demanding tasks.",
    secondaryModule: "care",
    secondaryTitle: "Neck & Shoulder Yoga Release",
    summary: "Elevated pressure and tension cues detected. A brief sensory reset can restore clarity.",
  },
  Burnout: {
    module: "soundscapes",
    title: "Alpha Waves & Ocean Soundscape",
    reason: "Zero-effort ambient acoustics let your nervous system rest without asking for focus or productivity.",
    secondaryModule: "voice",
    secondaryTitle: "Talk Gently with Aura Voice",
    summary: "Signs of deep fatigue and emotional depletion detected. Prioritize gentle rest over pushing harder.",
  },
  Sad: {
    module: "aura",
    title: "Talk with Aura Companion",
    reason: "Sharing what feels heavy in a warm, judgment-free space can soften emotional isolation.",
    secondaryModule: "games",
    secondaryTitle: "Play Zen Bubble Pop",
    summary: "Low-mood and tender emotional signals detected. You do not have to carry this moment alone.",
  },
  Calm: {
    module: "care",
    title: "Private Gratitude Journal",
    reason: "Capturing a steady moment reinforces emotional resilience and gives you a warm anchor for harder days.",
    secondaryModule: "soundscapes",
    secondaryTitle: "Layer a Calm Soundscape",
    summary: "Grounded, steady emotional balance detected. A mindful reflection or gentle stretch will sustain this peace.",
  },
  Happy: {
    module: "games",
    title: "Starlight Catcher Mini-Game",
    reason: "Channel positive energy into playful focus, or record what brightened your day in your private journal.",
    secondaryModule: "care",
    secondaryTitle: "Save a Gratitude Entry",
    summary: "Uplifted, positive sentiment detected. Savor this bright state and capture what helped create it.",
  },
};

export function detectTopicFromText(text: string): string | null {
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(text)) {
      return rule.topic;
    }
  }
  return null;
}


/**
 * Sentiment triage powered by the locally trained GoEmotions + NRC-VAD ensemble
 * blended with clinical phrase patterns across Calm, Happy, Stressed, Anxious, Sad, and Burnout.
 */
export function analyzeSentiment(
  text: string,
  selectedMood?: EmotionLabel
): SentimentAnalysisResult {
  const cleanText = text.trim();
  const trainedResult = runTrainedMoodInference({
    text: cleanText,
    selectedPrior: selectedMood,
    modality: "text",
  });

  // Blend trained neural+NB+VAD probabilities with high-precision clinical phrase cues
  const logits: Record<EmotionLabel, number> = {
    Calm: 0,
    Happy: 0,
    Stressed: 0,
    Anxious: 0,
    Sad: 0,
    Burnout: 0,
  };

  for (const s of trainedResult.scores) {
    logits[s.emotion] = (s.confidence / 100) * 5.2;
  }

  for (const { pattern, emotion, weight } of PHRASE_PATTERNS) {
    if (pattern.test(cleanText)) {
      logits[emotion] += weight * 0.55;
    }
  }

  // Light lexicon reinforcement for terse single-word inputs
  const tokens = cleanText
    .toLowerCase()
    .replace(/[^a-z'\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : "";
    const prev2 = i > 1 ? tokens[i - 2] : "";
    const boost = INTENSIFIERS.has(prev) ? 1.25 : 1.0;
    const negated = NEGATIONS.has(prev) || NEGATIONS.has(prev2);

    for (const emotion of ALL_EMOTIONS) {
      const weight = LEXICON[emotion][token];
      if (!weight) continue;
      if (negated) {
        if (emotion === "Happy" || emotion === "Calm") {
          logits.Sad += weight * 0.25;
        } else {
          logits.Calm += weight * 0.22;
        }
      } else {
        logits[emotion] += weight * boost * 0.22;
      }
    }
  }

  const temperature = 1.15;
  const maxLogit = Math.max(...ALL_EMOTIONS.map((e) => logits[e]));
  const exps = ALL_EMOTIONS.map((e) => Math.exp((logits[e] - maxLogit) / temperature));
  const sumExp = exps.reduce((a, b) => a + b, 0);

  const rawScores: EmotionScore[] = ALL_EMOTIONS.map((emotion, idx) => ({
    emotion,
    confidence: Math.max(1, Math.round((exps[idx] / sumExp) * 100)),
  }));

  const total = rawScores.reduce((acc, s) => acc + s.confidence, 0);
  rawScores.sort((a, b) => b.confidence - a.confidence);
  rawScores[0].confidence += 100 - total;

  const primaryEmotion = rawScores[0].emotion;
  const detectedTopic = detectTopicFromText(cleanText);
  const rec = RECOMMENDATIONS[primaryEmotion];

  return {
    primaryEmotion,
    scores: rawScores,
    detectedTopic,
    summary: detectedTopic
      ? `${rec.summary} Context noted: ${detectedTopic}.`
      : rec.summary,
    recommendedModule: rec.module,
    recommendedTitle: rec.title,
    recommendedReason: rec.reason,
    secondaryModule: rec.secondaryModule,
    secondaryTitle: rec.secondaryTitle,
  };
}
