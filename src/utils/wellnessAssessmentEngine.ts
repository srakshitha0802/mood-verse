/**
 * Phases 4, 5 & 6: Unified Emotional Assessment, Personalized Wellness Recommendation,
 * and Honest Before/After Comparison Engine.
 *
 * Design guarantees:
 *  - User self-reported emotions and 1–10 ratings ALWAYS take priority over uncertain AI predictions.
 *  - AI full-face observations, eye-region observations, and user self-reports are kept strictly separate.
 *  - Visual accuracy feedback ("Yes" / "Partly" / "No" / "Not sure") is stored separately from AI predictions
 *    and NEVER automatically fed into global model training.
 *  - Recommendations reuse existing Moodverse modules (games, journaling, yoga, meditation,
 *    breathing, calming music, VR experiences, reflection, voice companion).
 *  - Before/After comparisons never claim causality, never fabricate clinical/physiological outcomes,
 *    and mark visual comparisons "inconclusive" whenever lighting or scan quality differed/failed
 *    while preserving valid self-reported comparisons.
 */

import type {
  ActivityFeedbackRecord,
  ActivityHelpfulness,
  AiUserComparisonSummary,
  BeforeAfterComparisonReport,
  EmotionalAssessmentSnapshot,
  GameId,
  ModuleId,
  RecommendedActivityItem,
  SelfReportEmotion,
  SelfReportRatings,
  TextAssessmentOutput,
  UserSelfReport,
  VisualAccuracyFeedbackValue,
  VisualAssessmentOutput,
  VisualInterpretationFeedback,
  WellnessActivityCategory,
  WellnessAssessmentSession,
} from "../types";

export const SELF_REPORT_EMOTIONS: readonly SelfReportEmotion[] = [
  "Happy",
  "Sad",
  "Anxious",
  "Stressed",
  "Angry",
  "Peaceful",
  "Lonely",
  "Overwhelmed",
  "Excited",
  "Neutral",
  "Other",
] as const;

export const DEFAULT_SELF_REPORT_RATINGS: SelfReportRatings = {
  stress: 5,
  calmness: 5,
  energy: 5,
  overallMood: 5,
};

export interface SelfReportValidationResult {
  valid: boolean;
  errors: string[];
  sanitized?: UserSelfReport;
}

function clampRating(value: number): number {
  if (!Number.isFinite(value)) return 5;
  return Math.max(1, Math.min(10, Math.round(value)));
}

/**
 * Validates user self-report input (at least 1 emotion, 4 ratings strictly 1–10, bounded note).
 */
export function validateSelfReport(input: {
  emotions: SelfReportEmotion[];
  otherEmotionText?: string;
  ratings: SelfReportRatings;
  note?: string;
}): SelfReportValidationResult {
  const errors: string[] = [];
  const validSet = new Set<string>(SELF_REPORT_EMOTIONS);
  const emotions = Array.from(
    new Set((input.emotions || []).filter((e): e is SelfReportEmotion => validSet.has(e)))
  );

  if (emotions.length === 0) {
    errors.push("Please select at least one emotion that reflects how you feel.");
  }

  const keys: Array<keyof SelfReportRatings> = ["stress", "calmness", "energy", "overallMood"];
  for (const key of keys) {
    const val = input.ratings?.[key];
    if (typeof val !== "number" || !Number.isFinite(val) || val < 1 || val > 10) {
      errors.push(`Rating "${key}" must be between 1 and 10.`);
    }
  }

  const otherEmotionText = input.otherEmotionText?.trim().slice(0, 60) || undefined;
  const note = input.note?.trim().slice(0, 500) || undefined;

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    sanitized: {
      emotions,
      ...(otherEmotionText ? { otherEmotionText } : {}),
      ratings: {
        stress: clampRating(input.ratings.stress),
        calmness: clampRating(input.ratings.calmness),
        energy: clampRating(input.ratings.energy),
        overallMood: clampRating(input.ratings.overallMood),
      },
      ...(note ? { note } : {}),
      submittedAt: Date.now(),
    },
  };
}

function mapLegacyLabelToSelfReportSet(
  label: "Calm" | "Happy" | "Stressed" | "Anxious" | "Sad" | "Burnout"
): SelfReportEmotion[] {
  switch (label) {
    case "Calm":
      return ["Peaceful", "Neutral"];
    case "Happy":
      return ["Happy", "Excited"];
    case "Stressed":
      return ["Stressed", "Angry", "Overwhelmed"];
    case "Anxious":
      return ["Anxious", "Overwhelmed"];
    case "Sad":
      return ["Sad", "Lonely"];
    case "Burnout":
      return ["Overwhelmed", "Stressed", "Sad"];
  }
}

/**
 * Phase 4C: Builds a transparent comparison separating:
 *  - What the user reported
 *  - What the full-face model observed
 *  - What the eye-region model observed
 *  - Any uncertainty or conflicting signals
 * NEVER overwrites the user's self-report.
 */
export function buildAiUserComparison(params: {
  selfReport: UserSelfReport;
  visualAssessment: VisualAssessmentOutput | null;
  textAssessment: TextAssessmentOutput | null;
}): AiUserComparisonSummary {
  const { selfReport, visualAssessment, textAssessment } = params;
  const emotionLabels = selfReport.emotions.map((e) =>
    e === "Other" && selfReport.otherEmotionText ? `Other (${selfReport.otherEmotionText})` : e
  );

  const userReportedSummary = `You reported feeling ${emotionLabels.join(", ")} (Stress ${selfReport.ratings.stress}/10, Calmness ${selfReport.ratings.calmness}/10, Energy ${selfReport.ratings.energy}/10, Mood ${selfReport.ratings.overallMood}/10).`;

  const conflictsAndUncertainty: string[] = [];

  let fullFaceSummary = "Full-face visual analysis was not used for this check-in.";
  let eyeRegionSummary = "Eye-region visual analysis was not used for this check-in.";

  if (visualAssessment) {
    if (!visualAssessment.quality.usable || !visualAssessment.fullFace) {
      fullFaceSummary =
        "Full-face analysis was unavailable because the capture did not meet scan-quality requirements.";
    } else {
      fullFaceSummary = visualAssessment.fullFace.expressionSummary;
    }

    if (!visualAssessment.quality.usable || !visualAssessment.eyeRegion) {
      eyeRegionSummary =
        "Eye-region analysis was unavailable because the capture did not meet scan-quality requirements.";
    } else {
      const est = visualAssessment.eyeRegion.modelEstimate;
      const cuePreview = visualAssessment.eyeRegion.observableCues[0] ?? "Observable eye cues recorded.";
      if (est.availability === "validated_production" && est.topRelativeLabel) {
        eyeRegionSummary = `${cuePreview} Validated model relative match: ${est.topRelativeLabel}.`;
      } else if (est.availability === "experimental_only" && est.topRelativeLabel) {
        eyeRegionSummary = `${cuePreview} Experimental synthetic model relative label: ${est.topRelativeLabel} (not validated on real human data).`;
      } else {
        eyeRegionSummary = `${cuePreview} No validated eye-region classifier is loaded.`;
      }
    }

    conflictsAndUncertainty.push(...visualAssessment.uncertaintyNotes);
  }

  let textAnalysisSummary: string | undefined;
  if (textAssessment) {
    textAnalysisSummary = textAssessment.summary;
    if (textAssessment.uncertaintyReason) {
      conflictsAndUncertainty.push(`Text analysis note: ${textAssessment.uncertaintyReason}`);
    }
  }

  // Evaluate agreement without overriding user self-report
  let alignment: AiUserComparisonSummary["alignment"] = "not_applicable";
  const userSet = new Set(selfReport.emotions);

  if (visualAssessment && visualAssessment.quality.usable && visualAssessment.fullFace) {
    const ff = visualAssessment.fullFace.observableFeatures;
    const eyeEst = visualAssessment.eyeRegion?.modelEstimate;
    const positiveUser =
      userSet.has("Happy") || userSet.has("Excited") || userSet.has("Peaceful");
    const tenseUser =
      userSet.has("Stressed") ||
      userSet.has("Anxious") ||
      userSet.has("Overwhelmed") ||
      userSet.has("Angry");
    const lowMoodUser = userSet.has("Sad") || userSet.has("Lonely");

    const visualShowsSmile = ff.smileActivity >= 0.35;
    const visualShowsTension = ff.browFurrow >= 0.32 || ff.mouthTension >= 0.32;

    if (visualShowsSmile && (tenseUser || lowMoodUser) && !positiveUser) {
      alignment = "differs";
      conflictsAndUncertainty.push(
        "Full-face cues showed smile movement while your self-report reflects difficult emotions—people often smile even while stressed or sad. Your self-report takes priority."
      );
    } else if (visualShowsTension && positiveUser && !tenseUser) {
      alignment = "differs";
      conflictsAndUncertainty.push(
        "Observable brow/mouth tension differed from your positive self-report—lighting, concentration, or posture can look like tension. Your self-report takes priority."
      );
    } else if (eyeEst?.topRelativeLabel) {
      const mapped = mapLegacyLabelToSelfReportSet(eyeEst.topRelativeLabel);
      const overlap = mapped.some((m) => userSet.has(m));
      if (overlap && userSet.size === 1) {
        alignment = "aligned";
      } else if (overlap) {
        alignment = "partial";
        conflictsAndUncertainty.push(
          "You reported multiple emotions; visual cues alone cannot capture mixed internal feelings."
        );
      } else {
        alignment = "differs";
        conflictsAndUncertainty.push(
          `Eye-region experimental score (${eyeEst.topRelativeLabel}) differed from your self-report (${selfReport.emotions.join(", ")}). Your own report is preserved unchanged.`
        );
      }
    } else {
      alignment = "inconclusive";
      conflictsAndUncertainty.push(
        "Observable facial cues were neutral or no validated emotion classifier was available; visual interpretation remains inconclusive."
      );
    }
  } else if (textAssessment && textAssessment.detectedEmotions.length > 0) {
    const detectedSet = new Set(textAssessment.detectedEmotions.map((d) => d.emotion));
    const overlapCount = selfReport.emotions.filter((e) => detectedSet.has(e)).length;
    if (overlapCount === selfReport.emotions.length && overlapCount === detectedSet.size) {
      alignment = "aligned";
    } else if (overlapCount > 0) {
      alignment = "partial";
    } else {
      alignment = "differs";
      conflictsAndUncertainty.push(
        "Your final self-report differs from the text-analysis suggestions. Your self-report is kept as the source of truth."
      );
    }
  }

  return {
    alignment,
    userReportedSummary,
    fullFaceSummary,
    eyeRegionSummary,
    ...(textAnalysisSummary ? { textAnalysisSummary } : {}),
    conflictsAndUncertainty: Array.from(new Set(conflictsAndUncertainty)),
    userPriorityNotice:
      "Your self-reported feelings always take priority over visual or text estimates and are never overwritten.",
  };
}

export function createVisualAccuracyFeedback(
  accuracy: VisualAccuracyFeedbackValue,
  note?: string
): VisualInterpretationFeedback {
  const cleanedNote = note?.trim().slice(0, 300) || undefined;
  return {
    accuracy,
    recordedAt: Date.now(),
    ...(cleanedNote ? { note: cleanedNote } : {}),
    storedSeparatelyFromTraining: true,
  };
}

/* ============================================================================
 * PHASE 5: PERSONALIZED WELLNESS RECOMMENDATION ENGINE
 * Reuses existing Moodverse activities without recreating them.
 * ============================================================================ */

interface WellnessActivityCatalogItem {
  catalogId: string;
  title: string;
  subtitle: string;
  category: WellnessActivityCategory;
  durationMin: number;
  targetModule: ModuleId;
  targetGameId?: GameId;
  energyDemand: "low" | "moderate" | "active";
  bestForEmotions: SelfReportEmotion[];
  highStressFriendly: boolean;
  lowCalmnessFriendly: boolean;
  lowEnergyFriendly: boolean;
  gentleNonEliminatingFraming: string;
}

export const WELLNESS_ACTIVITY_CATALOG: readonly WellnessActivityCatalogItem[] = [
  {
    catalogId: "breathing-478",
    title: "Guided Breathing Exercise",
    subtitle: "Slow paced breathing in Breathing Studio",
    category: "breathing",
    durationMin: 3,
    targetModule: "breathing",
    energyDemand: "low",
    bestForEmotions: ["Anxious", "Stressed", "Overwhelmed", "Angry"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "gives your body a steady, unhurried rhythm while tension is present",
  },
  {
    catalogId: "journaling-checkin",
    title: "Expressive Journaling",
    subtitle: "Write freely in Care Hub Private Journal",
    category: "journaling",
    durationMin: 5,
    targetModule: "care",
    energyDemand: "low",
    bestForEmotions: ["Sad", "Lonely", "Overwhelmed", "Anxious", "Happy", "Neutral", "Other"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "offers space to put mixed or heavy thoughts into words without forcing them away",
  },
  {
    catalogId: "yoga-gentle",
    title: "Gentle Yoga & Mobility",
    subtitle: "Guided restorative poses in Care Hub",
    category: "yoga",
    durationMin: 6,
    targetModule: "care",
    energyDemand: "moderate",
    bestForEmotions: ["Stressed", "Angry", "Peaceful", "Neutral", "Overwhelmed"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: false,
    gentleNonEliminatingFraming: "helps release shoulder, neck, and jaw tension through slow movement",
  },
  {
    catalogId: "meditation-grounding",
    title: "Mindful Reflection & Grounding",
    subtitle: "Guided CBT & grounding tools in Thought Lab",
    category: "meditation",
    durationMin: 5,
    targetModule: "psychology",
    energyDemand: "low",
    bestForEmotions: ["Anxious", "Sad", "Overwhelmed", "Stressed", "Lonely"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "supports stepping back to observe thoughts gently and untangle worries",
  },
  {
    catalogId: "music-soundscapes",
    title: "Calming Soundscapes",
    subtitle: "Rain, forest, and ambient frequencies",
    category: "music",
    durationMin: 6,
    targetModule: "soundscapes",
    energyDemand: "low",
    bestForEmotions: ["Overwhelmed", "Sad", "Peaceful", "Stressed", "Anxious", "Lonely"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "creates a quiet auditory buffer with zero effort required when energy is low",
  },
  {
    catalogId: "vr-sanctuary",
    title: "VR Sanctuary Experience",
    subtitle: "Immersive calming scenery in VR Rooms",
    category: "vr",
    durationMin: 5,
    targetModule: "vr",
    energyDemand: "low",
    bestForEmotions: ["Overwhelmed", "Anxious", "Peaceful", "Lonely", "Stressed"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "provides a gentle change of visual scenery and spaciousness",
  },
  {
    catalogId: "game-starlight",
    title: "Starlight Drift (Relief Game)",
    subtitle: "Gentle night-sky starlight release",
    category: "games",
    durationMin: 3,
    targetModule: "games",
    targetGameId: "starlight",
    energyDemand: "low",
    bestForEmotions: ["Sad", "Anxious", "Lonely", "Overwhelmed", "Peaceful"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "offers a calm symbolic pause to acknowledge what is on your mind",
  },
  {
    catalogId: "game-kintsugi",
    title: "Kintsugi Gold Repair (Relief Game)",
    subtitle: "Mindful tactile ceramic restoration",
    category: "games",
    durationMin: 4,
    targetModule: "games",
    targetGameId: "kintsugi",
    energyDemand: "low",
    bestForEmotions: ["Stressed", "Anxious", "Sad", "Peaceful", "Neutral"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "gives busy hands a simple, steady visual focus",
  },
  {
    catalogId: "game-bubbles",
    title: "Calm Bubble Pop (Relief Game)",
    subtitle: "Light tactile release",
    category: "games",
    durationMin: 3,
    targetModule: "games",
    targetGameId: "bubbles",
    energyDemand: "moderate",
    bestForEmotions: ["Angry", "Stressed", "Excited", "Happy"],
    highStressFriendly: true,
    lowCalmnessFriendly: false,
    lowEnergyFriendly: false,
    gentleNonEliminatingFraming: "channels restless or tense energy into light, low-stakes interaction",
  },
  {
    catalogId: "game-meadow",
    title: "Meadow Breeze (Relief Game)",
    subtitle: "Gentle interactive nature sanctuary",
    category: "games",
    durationMin: 3,
    targetModule: "games",
    targetGameId: "meadow",
    energyDemand: "low",
    bestForEmotions: ["Happy", "Peaceful", "Excited", "Neutral", "Sad"],
    highStressFriendly: false,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "supports savoring a steady or positive moment without rush",
  },
  {
    catalogId: "game-origami",
    title: "Origami Fold Studio (Relief Game)",
    subtitle: "Unwind with slow paper folding",
    category: "games",
    durationMin: 3,
    targetModule: "games",
    targetGameId: "origami",
    energyDemand: "low",
    bestForEmotions: ["Overwhelmed", "Anxious", "Sad", "Peaceful"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "offers a light, low-stimulation mental breather",
  },
  {
    catalogId: "voice-companion",
    title: "Talk with Wellness Voice Companion",
    subtitle: "Conversational reflection with your chosen persona",
    category: "voice_agent",
    durationMin: 5,
    targetModule: "voice",
    energyDemand: "moderate",
    bestForEmotions: ["Lonely", "Sad", "Overwhelmed", "Anxious", "Happy", "Excited", "Other"],
    highStressFriendly: true,
    lowCalmnessFriendly: false,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "lets you talk through what is happening at your own pace",
  },
  {
    catalogId: "aura-reflection",
    title: "Aura Reflective Check-In",
    subtitle: "Text-based reflective conversation",
    category: "reflection",
    durationMin: 4,
    targetModule: "aura",
    energyDemand: "low",
    bestForEmotions: ["Lonely", "Sad", "Anxious", "Happy", "Neutral", "Other"],
    highStressFriendly: true,
    lowCalmnessFriendly: true,
    lowEnergyFriendly: true,
    gentleNonEliminatingFraming: "helps organize thoughts in a supportive written conversation",
  },
] as const;

export interface RecommendationInput {
  selfReport: UserSelfReport;
  visualAssessment?: VisualAssessmentOutput | null;
  textAssessment?: TextAssessmentOutput | null;
  preferredCategories?: WellnessActivityCategory[];
  dislikedCatalogIds?: string[];
  feedbackHistory?: ActivityFeedbackRecord[];
  recentSessions?: WellnessAssessmentSession[];
}

function buildPersonalizedReason(
  item: WellnessActivityCatalogItem,
  input: RecommendationInput,
  matchedEmotions: SelfReportEmotion[]
): string {
  const { ratings } = input.selfReport;
  const parts: string[] = [];

  if (matchedEmotions.length > 0) {
    parts.push(`Matched to your reported ${matchedEmotions.slice(0, 2).join(" & ").toLowerCase()}`);
  } else if (ratings.stress >= 7) {
    parts.push(`Selected with your stress rating (${ratings.stress}/10) in mind`);
  } else if (ratings.energy <= 4) {
    parts.push(`Low-effort option suited to your current energy (${ratings.energy}/10)`);
  } else {
    parts.push("Chosen to support your current check-in");
  }

  if (ratings.energy <= 3 && item.lowEnergyFriendly) {
    parts.push("light on energy");
  } else if (ratings.calmness <= 4 && item.lowCalmnessFriendly) {
    parts.push("gentle pacing for settling down");
  }

  const positiveHist = (input.feedbackHistory ?? []).filter(
    (f) => f.catalogId === item.catalogId && f.helpfulness === "yes"
  ).length;
  if (positiveHist > 0) {
    parts.push("previously helpful for you");
  }

  return `${parts.join(" · ")} — ${item.gentleNonEliminatingFraming}.`;
}

function scoreCatalogItem(
  item: WellnessActivityCatalogItem,
  input: RecommendationInput
): { score: number; matchedEmotions: SelfReportEmotion[] } {
  const { emotions, ratings } = input.selfReport;
  let score = 10;

  // 1 & 2. User-selected emotions & combinations (HIGHEST priority)
  const matchedEmotions = emotions.filter((e) => item.bestForEmotions.includes(e));
  score += matchedEmotions.length * 14;

  // Mixed emotion bonus for expressive/reflective/grounding tools
  if (emotions.length >= 2 && (item.category === "journaling" || item.category === "meditation" || item.category === "music")) {
    score += 6;
  }

  // 3. Emotion intensity from text analysis if present (secondary to user self-report)
  if (input.textAssessment && input.textAssessment.detectedEmotions.length > 0) {
    const highIntensityMatches = input.textAssessment.detectedEmotions.filter(
      (d) => d.intensity === "high" && item.bestForEmotions.includes(d.emotion)
    );
    score += highIntensityMatches.length * 4;
  }

  // 4, 5, 6, 7. Consistent 1–10 ratings
  if (ratings.stress >= 7 && item.highStressFriendly) score += 9;
  if (ratings.calmness <= 4 && item.lowCalmnessFriendly) score += 8;
  if (ratings.energy <= 4) {
    if (item.lowEnergyFriendly) score += 10;
    else score -= 8;
  } else if (ratings.energy >= 7 && item.energyDemand !== "low") {
    score += 5;
  }
  if (ratings.overallMood >= 7 && (item.category === "games" || item.category === "journaling" || item.category === "music")) {
    score += 5;
  }

  // 8. Visual observations (strictly secondary & low weight, especially when uncertain)
  if (
    input.visualAssessment?.quality.usable &&
    input.visualAssessment.fullFace &&
    input.visualAssessment.quality.status === "good"
  ) {
    const ff = input.visualAssessment.fullFace.observableFeatures;
    if ((ff.browFurrow >= 0.35 || ff.mouthTension >= 0.35) && (item.category === "breathing" || item.category === "yoga")) {
      score += 3;
    }
  }

  // 10. User preferences
  if (input.preferredCategories?.includes(item.category)) {
    score += 11;
  }
  if (input.dislikedCatalogIds?.includes(item.catalogId)) {
    score -= 40;
  }

  // 11. Previous activity feedback
  const itemHistory = (input.feedbackHistory ?? []).filter((f) => f.catalogId === item.catalogId);
  for (const fb of itemHistory.slice(0, 5)) {
    if (fb.helpfulness === "yes") score += 9;
    else if (fb.helpfulness === "a_little") score += 3;
    else if (fb.helpfulness === "no") score -= 12;
  }

  // 12. Activity completion history (lightly boost categories the user actually completes, discourage repeatedly skipped items)
  let completedCount = 0;
  let skippedCount = 0;
  for (const sess of (input.recentSessions ?? []).slice(0, 6)) {
    for (const act of sess.activities) {
      if (act.catalogId === item.catalogId) {
        if (act.status === "completed") completedCount++;
        if (act.status === "skipped" || act.status === "replaced") skippedCount++;
      }
    }
  }
  score += Math.min(8, completedCount * 3);
  score -= Math.min(12, skippedCount * 4);

  return { score, matchedEmotions };
}

/**
 * Generates a flexible number (2–5) of personalized wellness activities
 * using all 12 Phase 5 signals, giving strict priority to user self-report.
 */
export function generatePersonalizedRecommendations(
  input: RecommendationInput
): RecommendedActivityItem[] {
  const { emotions, ratings } = input.selfReport;

  // Flexible count based on energy, stress, and emotional complexity (never a rigid fixed count)
  let targetCount = 3;
  if (ratings.energy <= 3) {
    // Keep it light and non-overwhelming when energy is very low
    targetCount = 2;
  } else if (emotions.length >= 3 || (ratings.stress >= 8 && ratings.energy >= 5)) {
    targetCount = 4;
  } else if (emotions.length >= 2 && ratings.energy >= 6 && ratings.overallMood >= 6) {
    targetCount = 3;
  } else if (
    emotions.length === 1 &&
    (emotions[0] === "Peaceful" || emotions[0] === "Neutral") &&
    ratings.stress <= 4
  ) {
    targetCount = 2;
  } else if (ratings.stress >= 7 || ratings.calmness <= 3) {
    targetCount = 4;
  }

  const ranked = WELLNESS_ACTIVITY_CATALOG.map((item) => ({
    item,
    ...scoreCatalogItem(item, input),
  }))
    .filter((entry) => !(input.dislikedCatalogIds ?? []).includes(entry.item.catalogId))
    .sort((a, b) => b.score - a.score);

  // Pick diverse categories first so users get genuine variety across existing Moodverse modules
  const chosen: typeof ranked = [];
  const usedCategories = new Set<WellnessActivityCategory>();

  for (const entry of ranked) {
    if (chosen.length >= targetCount) break;
    if (!usedCategories.has(entry.item.category)) {
      chosen.push(entry);
      usedCategories.add(entry.item.category);
    }
  }
  for (const entry of ranked) {
    if (chosen.length >= targetCount) break;
    if (!chosen.some((c) => c.item.catalogId === entry.item.catalogId)) {
      chosen.push(entry);
    }
  }

  return chosen.map((entry, idx) => ({
    id: `act-${Date.now()}-${idx}-${entry.item.catalogId}`,
    catalogId: entry.item.catalogId,
    title: entry.item.title,
    subtitle: entry.item.subtitle,
    category: entry.item.category,
    durationMin: entry.item.durationMin,
    targetModule: entry.item.targetModule,
    ...(entry.item.targetGameId ? { targetGameId: entry.item.targetGameId } : {}),
    reason: buildPersonalizedReason(entry.item, input, entry.matchedEmotions),
    status: "pending",
  }));
}

/**
 * Replaces a disliked activity with the next best relevant alternative while
 * preserving the replaced record in session history.
 */
export function replaceRecommendedActivity(
  currentActivities: RecommendedActivityItem[],
  activityIdToReplace: string,
  input: RecommendationInput,
  replacedReason = "User requested an alternative activity"
): { updatedActivities: RecommendedActivityItem[]; replacement: RecommendedActivityItem | null } {
  const existingCatalogIds = new Set(currentActivities.map((a) => a.catalogId));
  const rankedAlternatives = WELLNESS_ACTIVITY_CATALOG.filter(
    (c) => !existingCatalogIds.has(c.catalogId)
  )
    .map((item) => ({ item, ...scoreCatalogItem(item, input) }))
    .sort((a, b) => b.score - a.score);

  const bestAlt = rankedAlternatives[0];
  if (!bestAlt) {
    // Still allow marking skipped/replaced even if catalog exhausted
    const updated = currentActivities.map((act) =>
      act.id === activityIdToReplace
        ? { ...act, status: "replaced" as const, replacedReason }
        : act
    );
    return { updatedActivities: updated, replacement: null };
  }

  const replacement: RecommendedActivityItem = {
    id: `act-${Date.now()}-alt-${bestAlt.item.catalogId}`,
    catalogId: bestAlt.item.catalogId,
    title: bestAlt.item.title,
    subtitle: bestAlt.item.subtitle,
    category: bestAlt.item.category,
    durationMin: bestAlt.item.durationMin,
    targetModule: bestAlt.item.targetModule,
    ...(bestAlt.item.targetGameId ? { targetGameId: bestAlt.item.targetGameId } : {}),
    reason: `Alternative suggestion — ${buildPersonalizedReason(bestAlt.item, input, bestAlt.matchedEmotions)}`,
    status: "pending",
  };

  const updatedActivities: RecommendedActivityItem[] = [];
  for (const act of currentActivities) {
    if (act.id === activityIdToReplace) {
      updatedActivities.push({
        ...act,
        status: "replaced",
        replacedById: replacement.id,
        replacedReason,
      });
      updatedActivities.push(replacement);
    } else {
      updatedActivities.push(act);
    }
  }

  return { updatedActivities, replacement };
}

export function markActivityStatus(
  activities: RecommendedActivityItem[],
  activityId: string,
  status: "completed" | "skipped" | "pending"
): RecommendedActivityItem[] {
  const now = Date.now();
  return activities.map((act) => {
    if (act.id !== activityId) return act;
    if (status === "completed") {
      return { ...act, status: "completed", completedAt: now };
    }
    if (status === "skipped") {
      return { ...act, status: "skipped", skippedAt: now };
    }
    return { ...act, status: "pending", completedAt: undefined, skippedAt: undefined };
  });
}

export function recordActivityHelpfulness(
  activities: RecommendedActivityItem[],
  activityId: string,
  helpfulness: ActivityHelpfulness
): RecommendedActivityItem[] {
  return activities.map((act) =>
    act.id === activityId ? { ...act, helpfulness } : act
  );
}

/* ============================================================================
 * PHASE 6: HONEST BEFORE & AFTER COMPARISON REPORT
 * ============================================================================ */

export const NON_CAUSAL_COMPARISON_NOTICE =
  "Changes between your initial and final check-ins reflect what you reported and what was observed at two moments in time. They do not prove that any single activity caused an emotional change and are not a clinical assessment.";

function formatRatingStatement(
  label: string,
  initial: number,
  finalVal: number
): string {
  if (finalVal < initial) {
    return `Your self-reported ${label} decreased from ${initial}/10 to ${finalVal}/10.`;
  }
  if (finalVal > initial) {
    return `Your self-reported ${label} increased from ${initial}/10 to ${finalVal}/10.`;
  }
  return `Your self-reported ${label} stayed at ${finalVal}/10.`;
}

/**
 * Builds the Phase 6 structured Before/After comparison report with four strictly
 * separated sections:
 *   A. Self-Reported Change
 *   B. Visual Signal Change (Full-Face and Eye-Region compared separately,
 *      marked inconclusive when lighting or scan quality differed/failed)
 *   C. Activity Feedback
 *   D. Overall Interpretation (non-causal, honest uncertainty)
 */
export function buildBeforeAfterComparisonReport(
  initialAssessment: EmotionalAssessmentSnapshot,
  finalAssessment: EmotionalAssessmentSnapshot,
  activities: RecommendedActivityItem[]
): BeforeAfterComparisonReport {
  const initSr = initialAssessment.selfReport;
  const finSr = finalAssessment.selfReport;

  const initSet = new Set(initSr.emotions);
  const finSet = new Set(finSr.emotions);

  const addedEmotions = finSr.emotions.filter((e) => !initSet.has(e));
  const clearedEmotions = initSr.emotions.filter((e) => !finSet.has(e));
  const persistingEmotions = finSr.emotions.filter((e) => initSet.has(e));

  const ratingDeltas: SelfReportRatings = {
    stress: finSr.ratings.stress - initSr.ratings.stress,
    calmness: finSr.ratings.calmness - initSr.ratings.calmness,
    energy: finSr.ratings.energy - initSr.ratings.energy,
    overallMood: finSr.ratings.overallMood - initSr.ratings.overallMood,
  };

  const selfStatements: string[] = [
    formatRatingStatement("stress", initSr.ratings.stress, finSr.ratings.stress),
    formatRatingStatement("calmness", initSr.ratings.calmness, finSr.ratings.calmness),
    formatRatingStatement("energy", initSr.ratings.energy, finSr.ratings.energy),
    formatRatingStatement("overall mood", initSr.ratings.overallMood, finSr.ratings.overallMood),
  ];

  if (addedEmotions.length > 0) {
    selfStatements.push(`Newly reported emotions: ${addedEmotions.join(", ")}.`);
  }
  if (clearedEmotions.length > 0) {
    selfStatements.push(`Emotions no longer selected: ${clearedEmotions.join(", ")}.`);
  }
  if (persistingEmotions.length > 0 && addedEmotions.length === 0 && clearedEmotions.length === 0) {
    selfStatements.push(`Selected emotions remained the same (${persistingEmotions.join(", ")}).`);
  }

  // B. Visual Signal Change — strictly separate full-face & eye-region, check comparability first
  const initVis = initialAssessment.visualAssessment;
  const finVis = finalAssessment.visualAssessment;

  let visualStatus: BeforeAfterComparisonReport["visualSignalChange"]["status"] = "unavailable";
  const inconclusiveReasons: string[] = [];
  const fullFaceComparison: string[] = [];
  const eyeRegionComparison: string[] = [];

  if (!initVis && !finVis) {
    visualStatus = "unavailable";
    inconclusiveReasons.push("Visual scans were not used for either check-in.");
  } else if (!initVis || !finVis) {
    visualStatus = "inconclusive";
    inconclusiveReasons.push(
      "Only one of the two assessments included a visual scan, so visual signals cannot be compared."
    );
  } else if (!initVis.quality.usable || !finVis.quality.usable) {
    visualStatus = "inconclusive";
    if (!initVis.quality.usable) {
      inconclusiveReasons.push("The initial visual scan did not pass scan-quality checks.");
    }
    if (!finVis.quality.usable) {
      inconclusiveReasons.push("The final visual scan did not pass scan-quality checks.");
    }
  } else {
    const brightnessDiff = Math.abs(
      initVis.quality.pixelMetrics.brightnessMean - finVis.quality.pixelMetrics.brightnessMean
    );
    const lightingChanged =
      initVis.quality.pixelMetrics.lightingCondition !==
        finVis.quality.pixelMetrics.lightingCondition || brightnessDiff >= 45;
    const sourceChanged = initVis.source !== finVis.source;

    if (lightingChanged) {
      inconclusiveReasons.push(
        `The visual comparison is inconclusive because lighting conditions differed noticeably between scans (${initVis.quality.pixelMetrics.brightnessMean} vs ${finVis.quality.pixelMetrics.brightnessMean} mean brightness).`
      );
    }
    if (sourceChanged) {
      inconclusiveReasons.push(
        "The two scans used different capture methods (live camera vs image upload), reducing visual comparability."
      );
    }

    visualStatus = inconclusiveReasons.length > 0 ? "inconclusive" : "comparable";

    // Full-face comparison (separate from eye region)
    if (initVis.fullFace && finVis.fullFace) {
      const ff1 = initVis.fullFace.observableFeatures;
      const ff2 = finVis.fullFace.observableFeatures;
      const smileDelta = ff2.smileActivity - ff1.smileActivity;
      const browDelta = ff2.browFurrow - ff1.browFurrow;
      const mouthDelta = ff2.mouthTension - ff1.mouthTension;

      if (Math.abs(smileDelta) >= 0.14) {
        fullFaceComparison.push(
          smileDelta > 0
            ? "Full-face scan observed more smile activity in the final capture."
            : "Full-face scan observed less smile activity in the final capture."
        );
      }
      if (Math.abs(browDelta) >= 0.14) {
        fullFaceComparison.push(
          browDelta < 0
            ? "Full-face scan observed lower brow furrowing in the final capture."
            : "Full-face scan observed higher brow furrowing in the final capture."
        );
      }
      if (Math.abs(mouthDelta) >= 0.14) {
        fullFaceComparison.push(
          mouthDelta < 0
            ? "Full-face scan observed less visible mouth tension in the final capture."
            : "Full-face scan observed more visible mouth tension in the final capture."
        );
      }
      if (fullFaceComparison.length === 0) {
        fullFaceComparison.push(
          "Observable full-face expression features appeared broadly similar between scans."
        );
      }
    }

    // Eye-region comparison (separate from full face, never treated as proof of internal emotion)
    if (initVis.eyeRegion && finVis.eyeRegion) {
      if (!initVis.eyeRegion.eyesVisible || !finVis.eyeRegion.eyesVisible) {
        eyeRegionComparison.push(
          "Eye-region comparison is incomplete because eye visibility was limited in at least one scan."
        );
      } else {
        const e1 = initVis.eyeRegion.observableCharacteristics;
        const e2 = finVis.eyeRegion.observableCharacteristics;
        const squintDelta = e2.lidTightening - e1.lidTightening;
        const wideDelta = e2.lidWidening - e1.lidWidening;
        const droopDelta = e2.lidDroop - e1.lidDroop;

        if (Math.abs(squintDelta) >= 0.14) {
          eyeRegionComparison.push(
            squintDelta < 0
              ? "Eye-region scan observed less eyelid tightening in the final capture."
              : "Eye-region scan observed more eyelid tightening in the final capture."
          );
        }
        if (Math.abs(wideDelta) >= 0.14) {
          eyeRegionComparison.push(
            wideDelta > 0
              ? "Eye-region scan observed wider eyelid opening in the final capture."
              : "Eye-region scan observed narrower eyelid opening in the final capture."
          );
        }
        if (Math.abs(droopDelta) >= 0.14) {
          eyeRegionComparison.push(
            droopDelta < 0
              ? "Eye-region scan observed less upper-eyelid droop in the final capture."
              : "Eye-region scan observed more upper-eyelid droop in the final capture."
          );
        }
        if (
          e1.blinkRatePerMin !== null &&
          e2.blinkRatePerMin !== null &&
          Math.abs(e2.blinkRatePerMin - e1.blinkRatePerMin) >= 5
        ) {
          eyeRegionComparison.push(
            `Observed live blink cadence differed (${e1.blinkRatePerMin.toFixed(0)} vs ${e2.blinkRatePerMin.toFixed(0)} blinks/min); blink rate reflects many non-emotional factors such as screen fatigue or dryness.`
          );
        }
        if (eyeRegionComparison.length === 0) {
          eyeRegionComparison.push(
            "Observable eye-region characteristics appeared broadly similar between scans."
          );
        }
      }
    }
  }

  // C. Activity Feedback summary
  const completed = activities.filter((a) => a.status === "completed");
  const skipped = activities.filter((a) => a.status === "skipped");
  const replaced = activities.filter((a) => a.status === "replaced");
  const incomplete = activities.filter((a) => a.status === "pending");

  const helpfulnessCounts = {
    yes: activities.filter((a) => a.helpfulness === "yes").length,
    a_little: activities.filter((a) => a.helpfulness === "a_little").length,
    no: activities.filter((a) => a.helpfulness === "no").length,
  };

  // D. Overall Interpretation (what changed, what did not change, what remains uncertain)
  const changed: string[] = [];
  const unchanged: string[] = [];
  const uncertain: string[] = [];

  if (Math.abs(ratingDeltas.stress) >= 1) {
    changed.push(formatRatingStatement("stress", initSr.ratings.stress, finSr.ratings.stress));
  } else {
    unchanged.push(`Your self-reported stress remained at ${finSr.ratings.stress}/10.`);
  }

  if (Math.abs(ratingDeltas.calmness) >= 1) {
    changed.push(
      ratingDeltas.calmness > 0
        ? `You reported feeling calmer after your session (${initSr.ratings.calmness}/10 to ${finSr.ratings.calmness}/10).`
        : `Your self-reported calmness moved from ${initSr.ratings.calmness}/10 to ${finSr.ratings.calmness}/10.`
    );
  } else {
    unchanged.push(`Your self-reported calmness remained at ${finSr.ratings.calmness}/10.`);
  }

  if (Math.abs(ratingDeltas.energy) >= 1) {
    changed.push(formatRatingStatement("energy", initSr.ratings.energy, finSr.ratings.energy));
  } else {
    unchanged.push(`Your self-reported energy remained at ${finSr.ratings.energy}/10.`);
  }

  if (Math.abs(ratingDeltas.overallMood) >= 1) {
    changed.push(
      formatRatingStatement("overall mood", initSr.ratings.overallMood, finSr.ratings.overallMood)
    );
  } else {
    unchanged.push("Your reported overall mood remained similar.");
  }

  if (visualStatus === "comparable") {
    changed.push("Some visual signals were compared across both scans under consistent capture conditions.");
    uncertain.push(
      "Observable visual signals can vary with posture, lighting, and camera angle, and do not independently confirm internal emotional states."
    );
  } else if (visualStatus === "inconclusive") {
    uncertain.push(...inconclusiveReasons);
  } else {
    uncertain.push(
      "No visual comparison was performed; this summary is based on your self-reported ratings and activity feedback."
    );
  }

  if (completed.length === 0) {
    uncertain.push("No activities were marked completed during this session.");
  } else if (skipped.length > 0 || incomplete.length > 0) {
    uncertain.push(
      `You completed ${completed.length} activity(ies) and left ${skipped.length + incomplete.length} skipped or incomplete, which is completely fine.`
    );
  }

  return {
    generatedAt: Date.now(),
    selfReportedChange: {
      initialEmotions: initSr.emotions,
      finalEmotions: finSr.emotions,
      addedEmotions,
      clearedEmotions,
      persistingEmotions,
      initialRatings: initSr.ratings,
      finalRatings: finSr.ratings,
      ratingDeltas,
      statements: selfStatements,
    },
    visualSignalChange: {
      status: visualStatus,
      inconclusiveReasons,
      fullFaceComparison,
      eyeRegionComparison,
    },
    activitySummary: {
      recommendedCount: activities.length,
      completed,
      skipped,
      replaced,
      incomplete,
      helpfulnessCounts,
    },
    overallInterpretation: {
      changed,
      unchanged,
      uncertain: Array.from(new Set(uncertain)),
      nonCausalNotice: NON_CAUSAL_COMPARISON_NOTICE,
    },
  };
}

/* ============================================================================
 * USER-SCOPED LOCAL PERSISTENCE & COMPLETE DELETION HELPERS
 * (Never stores raw images or base64 photo strings.)
 * ============================================================================ */

const ASSESSMENTS_KEY_PREFIX = "mv_wellness_assessments_v1_";
const ACTIVE_ASSESSMENT_KEY_PREFIX = "mv_active_wellness_assessment_v1_";
const ACTIVITY_FEEDBACK_KEY_PREFIX = "mv_activity_feedback_v1_";

function safeStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadAssessmentSessions(userId: string): WellnessAssessmentSession[] {
  const storage = safeStorage();
  if (!storage || !userId) return [];
  try {
    const raw = storage.getItem(`${ASSESSMENTS_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WellnessAssessmentSession[]) : [];
  } catch {
    return [];
  }
}

export function saveAssessmentSessions(
  userId: string,
  sessions: WellnessAssessmentSession[]
): void {
  const storage = safeStorage();
  if (!storage || !userId) return;
  try {
    storage.setItem(`${ASSESSMENTS_KEY_PREFIX}${userId}`, JSON.stringify(sessions.slice(0, 60)));
  } catch {
    // ignore quota error
  }
}

export function upsertAssessmentSessionLocal(
  userId: string,
  session: WellnessAssessmentSession
): WellnessAssessmentSession[] {
  const existing = loadAssessmentSessions(userId);
  const next = [session, ...existing.filter((s) => s.id !== session.id)].slice(0, 60);
  saveAssessmentSessions(userId, next);
  return next;
}

export function deleteAssessmentSessionLocal(
  userId: string,
  sessionId: string
): WellnessAssessmentSession[] {
  const existing = loadAssessmentSessions(userId);
  const next = existing.filter((s) => s.id !== sessionId);
  saveAssessmentSessions(userId, next);
  const active = loadActiveAssessmentSession(userId);
  if (active?.id === sessionId) {
    saveActiveAssessmentSession(userId, null);
  }
  return next;
}

export function loadActiveAssessmentSession(
  userId: string
): WellnessAssessmentSession | null {
  const storage = safeStorage();
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(`${ACTIVE_ASSESSMENT_KEY_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as WellnessAssessmentSession) : null;
  } catch {
    return null;
  }
}

export function saveActiveAssessmentSession(
  userId: string,
  session: WellnessAssessmentSession | null
): void {
  const storage = safeStorage();
  if (!storage || !userId) return;
  try {
    if (!session) {
      storage.removeItem(`${ACTIVE_ASSESSMENT_KEY_PREFIX}${userId}`);
    } else {
      storage.setItem(`${ACTIVE_ASSESSMENT_KEY_PREFIX}${userId}`, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export function loadActivityFeedbackHistory(userId: string): ActivityFeedbackRecord[] {
  const storage = safeStorage();
  if (!storage || !userId) return [];
  try {
    const raw = storage.getItem(`${ACTIVITY_FEEDBACK_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ActivityFeedbackRecord[]) : [];
  } catch {
    return [];
  }
}

export function appendActivityFeedbackRecord(
  userId: string,
  record: ActivityFeedbackRecord
): ActivityFeedbackRecord[] {
  const existing = loadActivityFeedbackHistory(userId);
  const next = [record, ...existing].slice(0, 120);
  const storage = safeStorage();
  if (storage && userId) {
    try {
      storage.setItem(`${ACTIVITY_FEEDBACK_KEY_PREFIX}${userId}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function clearAllLocalAssessmentData(userId: string): void {
  const storage = safeStorage();
  if (!storage || !userId) return;
  const keys = [
    `${ASSESSMENTS_KEY_PREFIX}${userId}`,
    `${ACTIVE_ASSESSMENT_KEY_PREFIX}${userId}`,
    `${ACTIVITY_FEEDBACK_KEY_PREFIX}${userId}`,
    `mv_active_mood_session_v1_${userId}`,
    `mv_mood_comparison_history_v1_${userId}`,
  ];
  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
  }
}
