import {
  EmotionLabel,
  GameId,
  ModuleId,
  MoodComparisonDelta,
  MoodComparisonSession,
  MoodScanResult,
  RecoveryChecklistItem,
} from "../types";

const ACTIVE_SESSION_PREFIX = "mv_active_mood_session_v1_";
const HISTORY_SESSION_PREFIX = "mv_mood_comparison_history_v1_";

function storageKey(prefix: string, userId?: string): string {
  const safeUid = (userId || "guest").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "guest";
  return `${prefix}${safeUid}`;
}

/**
 * Computes a unified 0-100 clinical Stress / Distress Index from a MoodScanResult.
 * Higher score = higher acute emotional distress; lower score = greater calm & regulation.
 */
export function computeStressIndex(scan: MoodScanResult): number {
  const scoreFor = (em: EmotionLabel) =>
    scan.scores.find((s) => s.emotion === em)?.confidence ?? 0;

  const negativeMass =
    scoreFor("Stressed") * 1.0 +
    scoreFor("Anxious") * 1.0 +
    scoreFor("Burnout") * 0.92 +
    scoreFor("Sad") * 0.85;

  const lowValence = 100 - scan.affect.valence;
  const lowAgency = 100 - scan.affect.dominance;

  const raw = negativeMass * 0.56 + lowValence * 0.28 + lowAgency * 0.16;
  return Math.max(4, Math.min(98, Math.round(raw)));
}

/**
 * Calmness / Positive Regulation score (0-100) derived from Calm + Happy mass & low arousal strain.
 */
export function computeCalmnessScore(scan: MoodScanResult): number {
  const scoreFor = (em: EmotionLabel) =>
    scan.scores.find((s) => s.emotion === em)?.confidence ?? 0;
  const positiveMass = scoreFor("Calm") * 1.05 + scoreFor("Happy") * 0.92;
  const invertedArousalStrain =
    scan.primaryEmotion === "Happy"
      ? 72
      : Math.max(10, 100 - Math.abs(scan.affect.arousal - 28));

  return Math.max(
    6,
    Math.min(98, Math.round(positiveMass * 0.68 + invertedArousalStrain * 0.32))
  );
}

const CLINICAL_CHECKLIST_BY_EMOTION: Record<
  EmotionLabel,
  Array<Omit<RecoveryChecklistItem, "id" | "completed">>
> = {
  Stressed: [
    {
      title: "4-7-8 Nervous System Breathing",
      subtitle: "Slow your heart rate and soften jaw and shoulder tension",
      durationMin: 2,
      targetModule: "breathing",
    },
    {
      title: "Neck & Shoulder Release Yoga",
      subtitle: "Guided poses to discharge trapped upper-body stress",
      durationMin: 4,
      targetModule: "care",
    },
    {
      title: "Horizon Reset in VR Sanctuary",
      subtitle: "Step into a tranquil visual landscape to clear mental load",
      durationMin: 3,
      targetModule: "vr",
    },
    {
      title: "Play Meadow Drift Relief Game",
      subtitle: "Gentle tactile focus to quiet task-switching overload",
      durationMin: 3,
      targetModule: "games",
      targetGameId: "meadow",
    },
  ],
  Anxious: [
    {
      title: "Box Breathing Grounding Cycle",
      subtitle: "Activate vagal safety and calm racing thoughts in 90 seconds",
      durationMin: 2,
      targetModule: "breathing",
    },
    {
      title: "CBT Thought Reframe Lab",
      subtitle: "Unpack catastrophic loops into one grounded reality check",
      durationMin: 4,
      targetModule: "psychology",
    },
    {
      title: "Play Origami Calm Fold",
      subtitle: "Slow rhythmic hand-eye focus to steady nervous energy",
      durationMin: 3,
      targetModule: "games",
      targetGameId: "origami",
    },
    {
      title: "Grounding Yoga & Journal Note",
      subtitle: "Anchor back in your body with Child's Pose and a 2-line reflection",
      durationMin: 4,
      targetModule: "care",
    },
  ],
  Sad: [
    {
      title: "Warm Check-in with Aura Companion",
      subtitle: "Put heavy feelings into words in a gentle, judgment-free space",
      durationMin: 4,
      targetModule: "aura",
    },
    {
      title: "Private Mood Journal & Heart-Opening Yoga",
      subtitle: "Release chest heaviness and write one kind line to yourself",
      durationMin: 5,
      targetModule: "care",
    },
    {
      title: "Play Kintsugi Golden Repair",
      subtitle: "Slow meditative play that turns quiet heaviness into warmth",
      durationMin: 3,
      targetModule: "games",
      targetGameId: "kintsugi",
    },
    {
      title: "Soothing Rain & Warm Strings Audio",
      subtitle: "Rest with gentle ambient soundscapes without forcing positivity",
      durationMin: 4,
      targetModule: "soundscapes",
    },
  ],
  Burnout: [
    {
      title: "Zero-Effort Alpha & Ocean Soundscape",
      subtitle: "Rest your eyes and let deep audio lower cognitive fatigue",
      durationMin: 5,
      targetModule: "soundscapes",
    },
    {
      title: "Restorative Floor Yoga Sequence",
      subtitle: "Low-effort Legs-Up-the-Wall and Savasana decompression",
      durationMin: 5,
      targetModule: "care",
    },
    {
      title: "2-Minute Gentle Sigh Breathing",
      subtitle: "Passive physiological sighs to recharge depleted nervous energy",
      durationMin: 2,
      targetModule: "breathing",
    },
    {
      title: "Play Kintsugi Restorative Flow",
      subtitle: "Unpressured sensory calm with zero timers or scores",
      durationMin: 3,
      targetModule: "games",
      targetGameId: "kintsugi",
    },
  ],
  Calm: [
    {
      title: "Lock In Calm in Your Private Journal",
      subtitle: "Record what supported your steadiness today for future resilience",
      durationMin: 2,
      targetModule: "care",
    },
    {
      title: "2-Minute Mindful Breath Anchor",
      subtitle: "Deepen parasympathetic balance while you already feel settled",
      durationMin: 2,
      targetModule: "breathing",
    },
    {
      title: "Play Lumina Acoustic Harmonies",
      subtitle: "Light creative sound play to enjoy this peaceful window",
      durationMin: 3,
      targetModule: "games",
      targetGameId: "lumina",
    },
  ],
  Happy: [
    {
      title: "Capture a Gratitude Highlight",
      subtitle: "Savoring positive moments strengthens baseline emotional resilience",
      durationMin: 2,
      targetModule: "care",
    },
    {
      title: "Play Mochi Cafe Cozy Mode",
      subtitle: "Channel bright energy into joyful, lighthearted play",
      durationMin: 3,
      targetModule: "games",
      targetGameId: "mochi",
    },
    {
      title: "Energizing Flow Yoga Stretch",
      subtitle: "Celebrate vitality with an uplifting standing flow",
      durationMin: 4,
      targetModule: "care",
    },
  ],
};

/**
 * Produces a clean 3-4 item relief checklist tailored to the detected mood,
 * blending optional Gemini clinical steps with guaranteed Moodverse defaults.
 */
export function buildReliefChecklistForEmotion(
  emotion: EmotionLabel,
  aiChecklist?: MoodScanResult["recommendedChecklist"]
): RecoveryChecklistItem[] {
  const defaults = CLINICAL_CHECKLIST_BY_EMOTION[emotion] || CLINICAL_CHECKLIST_BY_EMOTION.Calm;

  if (Array.isArray(aiChecklist) && aiChecklist.length >= 3) {
    return aiChecklist.slice(0, 4).map((item, idx) => ({
      id: item.id || `plan-${idx + 1}`,
      title: item.title,
      subtitle: item.subtitle,
      durationMin: item.durationMin || 3,
      targetModule: item.targetModule,
      ...(item.targetGameId ? { targetGameId: item.targetGameId } : {}),
      completed: Boolean(item.completed),
    }));
  }

  return defaults.map((step, idx) => ({
    ...step,
    id: `plan-${emotion.toLowerCase()}-${idx + 1}`,
    completed: false,
  }));
}

/**
 * Computes clinical Before vs. After comparison metrics between Scan 1 (Baseline)
 * and Scan 2 (Post-Activity Follow-Up).
 */
export function computeBeforeAfterDelta(
  baseline: MoodScanResult,
  followUp: MoodScanResult,
  checklist: RecoveryChecklistItem[]
): MoodComparisonDelta {
  const stressBefore = computeStressIndex(baseline);
  const stressAfter = computeStressIndex(followUp);
  const stressReductionPts = stressBefore - stressAfter; // positive = stress reduced!

  const calmBefore = computeCalmnessScore(baseline);
  const calmAfter = computeCalmnessScore(followUp);
  const calmnessDelta = calmAfter - calmBefore;

  const valenceDelta = followUp.affect.valence - baseline.affect.valence;
  const dominanceDelta = followUp.affect.dominance - baseline.affect.dominance;

  const completedCount = checklist.filter((i) => i.completed).length;
  const totalCount = checklist.length;

  const positiveSet = new Set<EmotionLabel>(["Calm", "Happy"]);
  const shiftedToPositive =
    !positiveSet.has(baseline.primaryEmotion) && positiveSet.has(followUp.primaryEmotion);
  const maintainedPositive =
    positiveSet.has(baseline.primaryEmotion) && positiveSet.has(followUp.primaryEmotion);

  let outcome: MoodComparisonDelta["outcome"];
  let headline: string;
  let clinicalVerdict: string;

  if (stressReductionPts >= 10 || shiftedToPositive || (valenceDelta >= 10 && calmnessDelta >= 8)) {
    outcome = "improved";
    headline = shiftedToPositive
      ? `Shifted from ${baseline.primaryEmotion} to ${followUp.primaryEmotion}`
      : `Stress dropped by ${Math.max(0, stressReductionPts)} points`;
    clinicalVerdict =
      `Noticeable physiological and emotional relief detected. Your Stress Index moved from ${stressBefore} to ${stressAfter} and emotional positivity shifted ${valenceDelta >= 0 ? "+" : ""}${valenceDelta} pts after completing ${completedCount}/${totalCount} relief steps. Keep this momentum with a quick journal note or gentle rest.`;
  } else if (stressReductionPts <= -8 || valenceDelta <= -10) {
    outcome = "elevated_stress";
    headline = "Tension is still lingering — extra gentleness recommended";
    clinicalVerdict =
      `Your follow-up scan shows elevated strain (${baseline.primaryEmotion} → ${followUp.primaryEmotion}, Stress Index ${stressBefore} → ${stressAfter}). That is completely okay—some heavy days need a second layer of care. Try 2 minutes of 4-7-8 Breathing or talk warmly with Aura next.`;
  } else if (maintainedPositive) {
    outcome = "steady";
    headline = `Steady ${followUp.primaryEmotion} regulation maintained`;
    clinicalVerdict =
      `Your nervous system stayed balanced and grounded (${baseline.primaryEmotion} → ${followUp.primaryEmotion}, Stress Index ${stressAfter}/100). Protecting calm states proactively strengthens long-term resilience.`;
  } else {
    outcome = "steady";
    headline = `Gradual stabilization (${baseline.primaryEmotion} → ${followUp.primaryEmotion})`;
    clinicalVerdict =
      `Your baseline strain is beginning to level off (Stress Index ${stressBefore} → ${stressAfter}, Calmness ${calmnessDelta >= 0 ? "+" : ""}${calmnessDelta} pts). Finishing one more guided breathing or yoga step from your checklist can deepen the release.`;
  }

  return {
    stressBefore,
    stressAfter,
    stressReductionPts,
    valenceDelta,
    calmnessDelta,
    dominanceDelta,
    completedCount,
    totalCount,
    outcome,
    headline,
    clinicalVerdict,
  };
}

export function createBaselineSession(
  baselineScan: MoodScanResult
): MoodComparisonSession {
  const now = Date.now();
  const checklist = buildReliefChecklistForEmotion(
    baselineScan.primaryEmotion,
    baselineScan.recommendedChecklist
  );
  return {
    id: `session-${now}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    updatedAt: now,
    baselineScan,
    checklist,
  };
}

export function attachFollowUpToSession(
  session: MoodComparisonSession,
  followUpScan: MoodScanResult
): MoodComparisonSession {
  const delta = computeBeforeAfterDelta(
    session.baselineScan,
    followUpScan,
    session.checklist
  );
  return {
    ...session,
    updatedAt: Date.now(),
    followUpScan,
    delta,
  };
}

export function loadActiveMoodSession(userId?: string): MoodComparisonSession | null {
  try {
    const raw = localStorage.getItem(storageKey(ACTIVE_SESSION_PREFIX, userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MoodComparisonSession;
    if (!parsed || !parsed.baselineScan || !Array.isArray(parsed.checklist)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveMoodSession(
  userId: string | undefined,
  session: MoodComparisonSession
): void {
  try {
    localStorage.setItem(
      storageKey(ACTIVE_SESSION_PREFIX, userId),
      JSON.stringify(session)
    );
  } catch {
    // ignore storage quota
  }
}

export function clearActiveMoodSession(userId?: string): void {
  try {
    localStorage.removeItem(storageKey(ACTIVE_SESSION_PREFIX, userId));
  } catch {
    // ignore
  }
}

export function loadComparisonHistory(userId?: string): MoodComparisonSession[] {
  try {
    const raw = localStorage.getItem(storageKey(HISTORY_SESSION_PREFIX, userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MoodComparisonSession[]).slice(0, 15) : [];
  } catch {
    return [];
  }
}

export function saveComparisonToHistory(
  userId: string | undefined,
  completedSession: MoodComparisonSession
): MoodComparisonSession[] {
  const existing = loadComparisonHistory(userId).filter(
    (s) => s.id !== completedSession.id
  );
  const next = [completedSession, ...existing].slice(0, 15);
  try {
    localStorage.setItem(
      storageKey(HISTORY_SESSION_PREFIX, userId),
      JSON.stringify(next)
    );
  } catch {
    // ignore
  }
  return next;
}

export function getModuleLabel(mod: ModuleId, gameId?: GameId): string {
  switch (mod) {
    case "breathing":
      return "Breathing";
    case "care":
      return "Yoga & Journal";
    case "games":
      return gameId ? "Play Game" : "Relief Games";
    case "psychology":
      return "CBT Lab";
    case "vr":
      return "VR Sanctuary";
    case "aura":
      return "Aura Chat";
    case "voice":
      return "Voice Companion";
    case "soundscapes":
      return "Soundscapes";
    default:
      return "Open";
  }
}
