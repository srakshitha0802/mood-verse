import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  MessageSquareText,
  ScanFace,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type {
  ActivityHelpfulness,
  EmotionalAssessmentSnapshot,
  EmotionLabel,
  GameId,
  ModuleId,
  MoodEntry,
  SelfReportEmotion,
  TextAssessmentOutput,
  UserSelfReport,
  VisualAccuracyFeedbackValue,
  VisualAssessmentOutput,
  WellnessAssessmentSession,
} from "../types";
import type { TrainedOcularModel } from "../utils/ocularNeuralEngine";
import {
  analyzeTextAssessment,
  applyUserTextCorrections,
} from "../utils/textAssessmentEngine";
import {
  appendActivityFeedbackRecord,
  buildAiUserComparison,
  buildBeforeAfterComparisonReport,
  createVisualAccuracyFeedback,
  generatePersonalizedRecommendations,
  loadActiveAssessmentSession,
  loadActivityFeedbackHistory,
  loadAssessmentSessions,
  markActivityStatus,
  recordActivityHelpfulness,
  replaceRecommendedActivity,
  saveActiveAssessmentSession,
  SELF_REPORT_EMOTIONS,
  upsertAssessmentSessionLocal,
} from "../utils/wellnessAssessmentEngine";
import { SelfReportForm } from "./SelfReportForm";
import { VisualAssessmentPanel } from "./VisualAssessmentPanel";
import { WellnessSessionPlan } from "./WellnessSessionPlan";
import { AssessmentComparisonView } from "./AssessmentComparisonView";

interface UnifiedAssessmentWorkflowProps {
  userId?: string;
  experimentalOcularModel: TrainedOcularModel | null;
  onNavigate: (module: ModuleId) => void;
  onLaunchGame: (gameId: GameId) => void;
  onSaveMood: (entry: MoodEntry) => void;
  onPersistSession?: (session: WellnessAssessmentSession) => void;
}

type WorkflowStep = "initial" | "review" | "plan" | "final" | "comparison";

const VISUAL_FEEDBACK_OPTIONS: Array<{
  value: VisualAccuracyFeedbackValue;
  label: string;
}> = [
  { value: "yes", label: "Yes" },
  { value: "partly", label: "Partly" },
  { value: "no", label: "No" },
  { value: "not_sure", label: "Not sure" },
];

function mapSelfReportToLegacyEmotion(emotions: SelfReportEmotion[]): EmotionLabel {
  const first = emotions[0] ?? "Neutral";
  switch (first) {
    case "Happy":
    case "Excited":
      return "Happy";
    case "Peaceful":
    case "Neutral":
      return "Calm";
    case "Stressed":
    case "Angry":
      return "Stressed";
    case "Anxious":
      return "Anxious";
    case "Sad":
    case "Lonely":
      return "Sad";
    case "Overwhelmed":
      return "Burnout";
    default:
      return "Calm";
  }
}

export const UnifiedAssessmentWorkflow: React.FC<UnifiedAssessmentWorkflowProps> = ({
  userId,
  experimentalOcularModel,
  onNavigate,
  onLaunchGame,
  onSaveMood,
  onPersistSession,
}) => {
  const effectiveUserId = userId || "local-guest";

  const [activeSession, setActiveSession] = useState<WellnessAssessmentSession | null>(() =>
    loadActiveAssessmentSession(effectiveUserId)
  );
  const [step, setStep] = useState<WorkflowStep>(() => {
    const existing = loadActiveAssessmentSession(effectiveUserId);
    if (!existing) return "initial";
    if (existing.comparison) return "comparison";
    return "plan";
  });

  // Initial capture state
  const [initialCaptureTab, setInitialCaptureTab] = useState<"visual" | "text">("visual");
  const [initialVisual, setInitialVisual] = useState<VisualAssessmentOutput | null>(null);
  const [initialTextInput, setInitialTextInput] = useState("");
  const [initialTextResult, setInitialTextResult] = useState<TextAssessmentOutput | null>(null);
  const [textCorrections, setTextCorrections] = useState<SelfReportEmotion[]>([]);
  const [prefillEmotions, setPrefillEmotions] = useState<SelfReportEmotion[]>([]);
  const [formKey, setFormKey] = useState(0);

  // Final capture state
  const [finalVisual, setFinalVisual] = useState<VisualAssessmentOutput | null>(null);

  const feedbackHistory = useMemo(
    () => loadActivityFeedbackHistory(effectiveUserId),
    [effectiveUserId, activeSession?.updatedAt]
  );
  const recentSessions = useMemo(
    () => loadAssessmentSessions(effectiveUserId),
    [effectiveUserId, activeSession?.updatedAt]
  );

  const saveSessionEverywhere = (session: WellnessAssessmentSession) => {
    setActiveSession(session);
    saveActiveAssessmentSession(effectiveUserId, session);
    upsertAssessmentSessionLocal(effectiveUserId, session);
    onPersistSession?.(session);
  };

  const handleAnalyzeInitialText = () => {
    const out = analyzeTextAssessment(initialTextInput);
    setInitialTextResult(out);
    const detected = out.detectedEmotions.map((d) => d.emotion);
    setTextCorrections(detected);
    if (detected.length > 0) {
      setPrefillEmotions(detected);
      setFormKey((k) => k + 1);
    }
  };

  const toggleTextCorrection = (emotion: SelfReportEmotion) => {
    if (!initialTextResult) return;
    const next = textCorrections.includes(emotion)
      ? textCorrections.filter((e) => e !== emotion)
      : [...textCorrections, emotion];
    setTextCorrections(next);
    setInitialTextResult(applyUserTextCorrections(initialTextResult, next));
    setPrefillEmotions(next);
    setFormKey((k) => k + 1);
  };

  const handleSubmitInitialSelfReport = (selfReport: UserSelfReport) => {
    const inputMode: EmotionalAssessmentSnapshot["inputMode"] = initialVisual?.quality.usable
      ? initialVisual.source
      : initialTextResult
        ? "text_fallback"
        : "self_report_only";

    const aiComparison = buildAiUserComparison({
      selfReport,
      visualAssessment: initialVisual,
      textAssessment: initialTextResult,
    });

    const initialSnapshot: EmotionalAssessmentSnapshot = {
      stage: "initial",
      createdAt: Date.now(),
      inputMode,
      selfReport,
      visualAssessment: initialVisual,
      textAssessment: initialTextResult,
      aiComparison,
    };

    const activities = generatePersonalizedRecommendations({
      selfReport,
      visualAssessment: initialVisual,
      textAssessment: initialTextResult,
      feedbackHistory,
      recentSessions,
    });

    const session: WellnessAssessmentSession = {
      id: `assess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId: userId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      initialAssessment: initialSnapshot,
      activities,
    };

    saveSessionEverywhere(session);

    // Also record a compatible MoodEntry so existing streaks/charts stay in sync
    const primaryLegacy = mapSelfReportToLegacyEmotion(selfReport.emotions);
    onSaveMood({
      id: `mood-${Date.now()}`,
      timestamp: Date.now(),
      dateLabel: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      selectedMood: primaryLegacy,
      detectedEmotion: primaryLegacy,
      confidence: 100,
      note:
        selfReport.note ||
        `Initial assessment: ${selfReport.emotions.join(", ")} (Stress ${selfReport.ratings.stress}/10, Calmness ${selfReport.ratings.calmness}/10, Energy ${selfReport.ratings.energy}/10, Mood ${selfReport.ratings.overallMood}/10).`,
      scores: [{ emotion: primaryLegacy, confidence: 100 }],
      recommendedModule: activities[0]?.targetModule ?? "breathing",
    });

    setStep("review");
  };

  const handleRecordVisualFeedback = (accuracy: VisualAccuracyFeedbackValue) => {
    if (!activeSession) return;
    const fb = createVisualAccuracyFeedback(accuracy);
    const updated: WellnessAssessmentSession = {
      ...activeSession,
      updatedAt: Date.now(),
      initialAssessment: {
        ...activeSession.initialAssessment,
        visualFeedback: fb,
      },
    };
    saveSessionEverywhere(updated);
  };

  const handleMarkCompleted = (activityId: string) => {
    if (!activeSession) return;
    const updated: WellnessAssessmentSession = {
      ...activeSession,
      updatedAt: Date.now(),
      activities: markActivityStatus(activeSession.activities, activityId, "completed"),
    };
    saveSessionEverywhere(updated);
  };

  const handleSkipActivity = (activityId: string) => {
    if (!activeSession) return;
    const updated: WellnessAssessmentSession = {
      ...activeSession,
      updatedAt: Date.now(),
      activities: markActivityStatus(activeSession.activities, activityId, "skipped"),
    };
    saveSessionEverywhere(updated);
  };

  const handleReplaceActivity = (activityId: string) => {
    if (!activeSession) return;
    const { updatedActivities } = replaceRecommendedActivity(
      activeSession.activities,
      activityId,
      {
        selfReport: activeSession.initialAssessment.selfReport,
        visualAssessment: activeSession.initialAssessment.visualAssessment,
        textAssessment: activeSession.initialAssessment.textAssessment,
        feedbackHistory,
        recentSessions,
      }
    );
    const updated: WellnessAssessmentSession = {
      ...activeSession,
      updatedAt: Date.now(),
      activities: updatedActivities,
    };
    saveSessionEverywhere(updated);
  };

  const handleRecordHelpfulness = (
    activityId: string,
    helpfulness: ActivityHelpfulness
  ) => {
    if (!activeSession) return;
    const act = activeSession.activities.find((a) => a.id === activityId);
    if (act) {
      appendActivityFeedbackRecord(effectiveUserId, {
        id: `fb-${Date.now()}-${activityId}`,
        catalogId: act.catalogId,
        category: act.category,
        title: act.title,
        helpfulness,
        emotionsAtTime: activeSession.initialAssessment.selfReport.emotions,
        recordedAt: Date.now(),
      });
    }
    const updated: WellnessAssessmentSession = {
      ...activeSession,
      updatedAt: Date.now(),
      activities: recordActivityHelpfulness(activeSession.activities, activityId, helpfulness),
    };
    saveSessionEverywhere(updated);
  };

  const handleSubmitFinalSelfReport = (finalSelfReport: UserSelfReport) => {
    if (!activeSession) return;
    const finalInputMode: EmotionalAssessmentSnapshot["inputMode"] = finalVisual?.quality.usable
      ? finalVisual.source
      : "self_report_only";

    const finalAiComparison = buildAiUserComparison({
      selfReport: finalSelfReport,
      visualAssessment: finalVisual,
      textAssessment: null,
    });

    const finalSnapshot: EmotionalAssessmentSnapshot = {
      stage: "final",
      createdAt: Date.now(),
      inputMode: finalInputMode,
      selfReport: finalSelfReport,
      visualAssessment: finalVisual,
      textAssessment: null,
      aiComparison: finalAiComparison,
    };

    const comparison = buildBeforeAfterComparisonReport(
      activeSession.initialAssessment,
      finalSnapshot,
      activeSession.activities
    );

    const completedSession: WellnessAssessmentSession = {
      ...activeSession,
      updatedAt: Date.now(),
      finalAssessment: finalSnapshot,
      comparison,
    };

    saveSessionEverywhere(completedSession);
    setStep("comparison");
  };

  const handleStartNewAssessment = () => {
    saveActiveAssessmentSession(effectiveUserId, null);
    setActiveSession(null);
    setInitialVisual(null);
    setInitialTextInput("");
    setInitialTextResult(null);
    setTextCorrections([]);
    setPrefillEmotions([]);
    setFinalVisual(null);
    setFormKey((k) => k + 1);
    setStep("initial");
  };

  const stepItems: Array<{ id: WorkflowStep; label: string }> = [
    { id: "initial", label: "1. Initial Assessment" },
    { id: "review", label: "2. Interpretation" },
    { id: "plan", label: "3. Wellness Plan" },
    { id: "final", label: "4. Final Check-In" },
    { id: "comparison", label: "5. Before / After" },
  ];

  return (
    <div className="space-y-5">
      {/* Compact step progress strip */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/65 px-3 py-2.5">
        {stepItems.map((item) => {
          const isCurrent = step === item.id;
          const canJump =
            (item.id === "review" && Boolean(activeSession)) ||
            (item.id === "plan" && Boolean(activeSession)) ||
            (item.id === "final" && Boolean(activeSession)) ||
            (item.id === "comparison" && Boolean(activeSession?.comparison));
          return (
            <button
              key={item.id}
              type="button"
              disabled={!canJump && !isCurrent}
              onClick={() => {
                if (canJump) setStep(item.id);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                isCurrent
                  ? "bg-indigo-600 text-white"
                  : canJump
                    ? "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    : "text-slate-400 dark:text-slate-600 cursor-default"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ===================== STEP 1: INITIAL ASSESSMENT ===================== */}
      {step === "initial" && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInitialCaptureTab("visual")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    initialCaptureTab === "visual"
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <ScanFace className="h-3.5 w-3.5" />
                  Visual Assessment (Optional)
                </button>
                <button
                  type="button"
                  onClick={() => setInitialCaptureTab("text")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    initialCaptureTab === "text"
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Text Assessment (Mixed Emotions)
                </button>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Voice emotion scanning is postponed · Wellness Voice Companion remains available in the Voice tab
              </span>
            </div>

            {initialCaptureTab === "visual" ? (
              <VisualAssessmentPanel
                stageLabel="Initial"
                result={initialVisual}
                experimentalOcularModel={experimentalOcularModel}
                onResult={setInitialVisual}
                onSwitchToTextFallback={() => setInitialCaptureTab("text")}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Text-Based Emotional Assessment
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Supports multiple simultaneous emotions, mixed feelings, and negations. Source is always labeled as text-based analysis.
                    </p>
                  </div>
                  <span className="rounded-md bg-indigo-100 dark:bg-indigo-950/60 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200">
                    Source: Text-Based Analysis
                  </span>
                </div>

                <textarea
                  rows={3}
                  maxLength={1000}
                  value={initialTextInput}
                  onChange={(e) => setInitialTextInput(e.target.value)}
                  placeholder='Example: "I am happy that I passed my exam, but I am exhausted and worried about my future."'
                  className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!initialTextInput.trim()}
                    onClick={handleAnalyzeInitialText}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Analyze Text
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setInitialTextInput(
                        "I'm happy that I passed my exam, but I'm exhausted and worried about my future."
                      )
                    }
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Try Mixed-Emotion Example
                  </button>
                </div>

                {initialTextResult && (
                  <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        Text Analysis Result {initialTextResult.isMixedState ? "(Mixed Emotional State)" : ""}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Text-based · Uncertainty: {initialTextResult.uncertaintyLevel} · {initialTextResult.latencyMs}ms
                      </span>
                    </div>

                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                      {initialTextResult.summary}
                    </p>

                    {initialTextResult.detectedEmotions.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {initialTextResult.detectedEmotions.map((match) => (
                          <span
                            key={match.emotion}
                            className="rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200"
                          >
                            {match.emotion} · {match.intensity} ({match.evidence.join(", ")})
                          </span>
                        ))}
                      </div>
                    )}

                    {initialTextResult.negationsHandled.length > 0 && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Negations respected: {initialTextResult.negationsHandled.join("; ")}
                      </p>
                    )}

                    {initialTextResult.uncertaintyReason && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-200">
                        Uncertainty note: {initialTextResult.uncertaintyReason}
                      </p>
                    )}

                    <div className="border-t border-indigo-200/60 dark:border-indigo-800/60 pt-2.5 space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Need to correct the text interpretation? Adjust emotions below (updates your self-report options):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {SELF_REPORT_EMOTIONS.filter((e) => e !== "Other").map((em) => {
                          const active = textCorrections.includes(em);
                          return (
                            <button
                              key={em}
                              type="button"
                              onClick={() => toggleTextCorrection(em)}
                              className={`rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                active
                                  ? "border-indigo-500 bg-indigo-600 text-white"
                                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {em}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Part B: Unified User Self-Report */}
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <SelfReportForm
              key={formKey}
              title="B. Your Self-Report (Required)"
              subtitle="Select all emotions that apply and rate your Stress, Calmness, Energy, and Overall Mood (1–10). Your report is never overwritten by AI predictions."
              initialEmotions={prefillEmotions}
              submitLabel="Review Interpretation & Build Wellness Plan"
              onSubmit={handleSubmitInitialSelfReport}
            />
          </div>
        </div>
      )}

      {/* ===================== STEP 2: SEPARATE AI INTERPRETATION & ACCURACY FEEDBACK ===================== */}
      {step === "review" && activeSession && (
        <div className="space-y-5">
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                C. Assessment Interpretation (User Report vs. Visual / Text Observations)
              </h3>
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                User Self-Report Has Priority
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* 1. User Self-Report */}
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                  <UserCheck className="h-4 w-4" />
                  <span>What You Reported</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {activeSession.initialAssessment.aiComparison.userReportedSummary}
                </p>
              </div>

              {/* 2. Full-Face Observation */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <ScanFace className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Full-Face Observations</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeSession.initialAssessment.aiComparison.fullFaceSummary}
                </p>
              </div>

              {/* 3. Eye-Region Observation */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <Eye className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <span>Eye-Region Observations</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeSession.initialAssessment.aiComparison.eyeRegionSummary}
                </p>
              </div>
            </div>

            {activeSession.initialAssessment.aiComparison.textAnalysisSummary && (
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/50 p-3.5 text-xs text-slate-700 dark:text-slate-200">
                <strong>Text-Based Analysis: </strong>
                {activeSession.initialAssessment.aiComparison.textAnalysisSummary}
              </div>
            )}

            {activeSession.initialAssessment.aiComparison.conflictsAndUncertainty.length > 0 && (
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-1 text-xs text-amber-950 dark:text-amber-100">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>Uncertainty &amp; Signal Differences</span>
                </div>
                <ul className="space-y-1 pl-5 list-disc">
                  {activeSession.initialAssessment.aiComparison.conflictsAndUncertainty.map(
                    (note, idx) => (
                      <li key={idx}>{note}</li>
                    )
                  )}
                </ul>
              </div>
            )}

            {/* Visual Interpretation Accuracy Feedback (stored separately from AI predictions) */}
            {activeSession.initialAssessment.visualAssessment && (
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-4 space-y-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Does this visual interpretation feel accurate?
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Your response is stored separately from AI predictions and is never automatically
                    turned into global model training data.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {VISUAL_FEEDBACK_OPTIONS.map((opt) => {
                    const selected =
                      activeSession.initialAssessment.visualFeedback?.accuracy === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleRecordVisualFeedback(opt.value)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? "border-indigo-500 bg-indigo-600 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                  {activeSession.initialAssessment.visualFeedback && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Feedback recorded separately
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep("plan")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                Continue to Personalized Wellness Plan
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== STEP 3: PERSONALIZED WELLNESS PLAN ===================== */}
      {step === "plan" && activeSession && (
        <div className="glass-panel rounded-2xl p-5 sm:p-6">
          <WellnessSessionPlan
            activities={activeSession.activities}
            onLaunchActivity={(mod, gameId) => {
              if (mod === "games" && gameId) {
                onLaunchGame(gameId);
              } else {
                onNavigate(mod);
              }
            }}
            onMarkCompleted={handleMarkCompleted}
            onSkipActivity={handleSkipActivity}
            onReplaceActivity={handleReplaceActivity}
            onRecordHelpfulness={handleRecordHelpfulness}
            onProceedToFinalAssessment={() => setStep("final")}
          />
        </div>
      )}

      {/* ===================== STEP 4: FINAL ASSESSMENT ===================== */}
      {step === "final" && activeSession && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <VisualAssessmentPanel
              stageLabel="Final"
              result={finalVisual}
              experimentalOcularModel={experimentalOcularModel}
              onResult={setFinalVisual}
              onSwitchToTextFallback={() => setFinalVisual(null)}
            />
          </div>

          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <SelfReportForm
              title="Final Check-In Self-Report"
              subtitle="Use the exact same questions as your initial check-in so your before-and-after report reflects your genuine experience."
              initialRatings={activeSession.initialAssessment.selfReport.ratings}
              submitLabel="Generate Before & After Comparison"
              onSubmit={handleSubmitFinalSelfReport}
            />
          </div>
        </div>
      )}

      {/* ===================== STEP 5: BEFORE / AFTER COMPARISON ===================== */}
      {step === "comparison" && activeSession?.comparison && (
        <div className="glass-panel rounded-2xl p-5 sm:p-6">
          <AssessmentComparisonView
            report={activeSession.comparison}
            onStartNewAssessment={handleStartNewAssessment}
          />
        </div>
      )}
    </div>
  );
};
