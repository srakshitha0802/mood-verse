export type ModuleId =
  | "daily"
  | "scanner"
  | "insights"
  | "rewards"
  | "checkin"
  | "aura"
  | "voice"
  | "psychology"
  | "vr"
  | "breathing"
  | "games"
  | "soundscapes"
  | "care";

export type GameId =
  | "meadow"
  | "origami"
  | "turbo"
  | "kintsugi"
  | "mochi"
  | "lumina"
  | "strawberry"
  | "bubbles"
  | "starlight";

export type EmotionLabel =
  | "Calm"
  | "Happy"
  | "Stressed"
  | "Anxious"
  | "Sad"
  | "Burnout";

export type PsychologyModality =
  | "empathetic"
  | "cbt"
  | "act"
  | "dbt"
  | "sleep"
  | "coaching";

export type VoicePersonaId =
  | "granny"
  | "mom"
  | "sister"
  | "friend"
  | "son"
  | "dad"
  | "aura";

export type VoicePaceId = "gentle" | "natural" | "whisper";

export type VoiceLanguageId =
  | "auto"
  | "en"
  | "hi"
  | "te"
  | "ta"
  | "kn"
  | "ml"
  | "bn"
  | "mr"
  | "es"
  | "ja"
  | "zh"
  | "ko"
  | "fr"
  | "ar"
  | "pt"
  | "de";

export interface EmotionScore {
  emotion: EmotionLabel;
  confidence: number; // 0 to 100
}

export interface AffectiveCoordinates {
  valence: number; // 0 (unpleasant) to 100 (pleasant)
  arousal: number; // 0 (calm/low energy) to 100 (activated/high energy)
  dominance: number; // 0 (overwhelmed) to 100 (in control)
}

export interface VoiceProsodyMetrics {
  pitchHz: number;
  energyRms: number; // 0 to 100
  cadenceZcr: number; // 0 to 100
  brightnessHz: number;
  durationSec: number;
}

export interface ActionUnitSignal {
  code: string; // e.g. "AU12"
  name: string; // e.g. "Lip Corner Puller"
  intensity: "Low" | "Moderate" | "High";
  cue: string;
}

export interface MoodDatasetSample {
  id: string;
  text: string;
  emotion: EmotionLabel;
  dataset: "GoEmotions-Wellness" | "Clinical-Stress" | "Daily-Journal" | "Custom-User";
}

export interface ModelTrainingConfig {
  epochs: number;
  learningRate: number;
  l2Lambda: number;
  useNrcVad: boolean;
  useNaiveBayesBlend: boolean;
  useCustomSamples: boolean;
}

export interface ClassMetrics {
  emotion: EmotionLabel;
  precision: number; // 0 to 100
  recall: number; // 0 to 100
  f1: number; // 0 to 100
  support: number;
}

export interface ModelTrainingReport {
  trainedAt: number;
  trainCount: number;
  valCount: number;
  totalSamples: number;
  customSamplesCount: number;
  vocabSize: number;
  parameterCount: number;
  epochsRun: number;
  trainingMs: number;
  trainAccuracy: number; // 0 to 100
  valAccuracy: number; // 0 to 100
  macroF1: number; // 0 to 100
  lossHistory: Array<{ epoch: number; loss: number; valAcc: number }>;
  classMetrics: ClassMetrics[];
  confusionMatrix: number[][]; // 6x6 [actual][predicted]
  topFeatures: Record<EmotionLabel, Array<{ term: string; weight: number }>>;
}

export type OcularFeatureKey =
  | "earLeft"
  | "earRight"
  | "blinkRatePerMin"
  | "eyeWide"
  | "eyeSquint"
  | "browInnerUp"
  | "browDown"
  | "browOuterUp"
  | "cheekSquint"
  | "gazeStability"
  | "gazeDownward"
  | "gazeAversion"
  | "eyelidPtosis"
  | "browAsymmetry";

export interface OcularBiometrics {
  earLeft: number; // 0.05 to 0.48 Eye Aspect Ratio
  earRight: number; // 0.05 to 0.48 Eye Aspect Ratio
  blinkRatePerMin: number; // 0 to 50 blinks per minute
  eyeWide: number; // 0 to 1 (AU5 Upper Lid Raiser)
  eyeSquint: number; // 0 to 1 (AU7 Lid Tightener)
  browInnerUp: number; // 0 to 1 (AU1 Inner Brow Raiser)
  browDown: number; // 0 to 1 (AU4 Brow Lowerer)
  browOuterUp: number; // 0 to 1 (AU2 Outer Brow Raiser)
  cheekSquint: number; // 0 to 1 (AU6 Duchenne Orbicularis Oculi)
  gazeStability: number; // 0 to 1 (1 = steady calm fixation, 0 = rapid saccades)
  gazeDownward: number; // 0 to 1 (downcast gaze tendency)
  gazeAversion: number; // 0 to 1 (lateral avoidant shift)
  eyelidPtosis: number; // 0 to 1 (AU43 eyelid droop / prolonged partial closure)
  browAsymmetry: number; // 0 to 1 (periorbital tension asymmetry)
  smileIntensity?: number; // 0 to 1 (AU12 Lip Corner Puller — paired with AU6 to detect genuine vs masked smiles)
  frownTension?: number; // 0 to 1 (AU15/AU23/AU9 lower-face distress & strain cue)
  framesAnalyzed?: number;
  trackingConfidence?: number; // 0 to 100
  baselineCalibrated?: boolean;
}

export interface OcularRagDocument {
  id: string;
  emotion: EmotionLabel;
  title: string;
  source: string;
  facsPattern: string;
  clinicalSummary: string;
  prototype: OcularBiometrics;
}

export interface OcularRagMatch {
  id: string;
  emotion: EmotionLabel;
  title: string;
  source: string;
  facsPattern: string;
  clinicalSummary: string;
  similarity: number; // 0 to 100 cosine similarity %
}

export type OcularDatasetType =
  | "synthetic"
  | "real_labeled"
  | "personal_calibration";

export type OcularModelValidationStatus =
  | "unvalidated_synthetic"
  | "unvalidated_real"
  | "validated_real_world";

export interface OcularFeatureDefinition {
  key: OcularFeatureKey;
  label: string;
  auCode: string;
  unit: string;
  description: string;
}

export interface OcularDatasetProvenance {
  datasetId: string;
  datasetName: string;
  datasetType: OcularDatasetType;
  isRealHumanImageDataset: boolean;
  generationMethod: string;
  sampleCount: number;
  classCount: number;
  featureDefinitions: OcularFeatureDefinition[];
  generationSeed: number | null;
  labelGenerationMethod: string;
  intendedUse: string;
  limitations: string[];
}

export interface OcularDatasetSample {
  id: string;
  emotion: EmotionLabel;
  source:
    | "Synthetic-Profile-Generator"
    | "Real-Labeled-Dataset"
    | "Personal-User-Calibration";
  profileGroup?: string;
  participantId?: string;
  userConfirmed?: boolean;
  consentConfirmedAt?: number;
  createdAt?: number;
  features: OcularBiometrics;
}

export interface OcularLabeledDatasetBundle {
  provenance: OcularDatasetProvenance;
  samples: OcularDatasetSample[];
}

export interface OcularTrainingConfig {
  epochs: number;
  learningRate: number;
  hiddenLayer1: number;
  hiddenLayer2: number;
  l2Lambda: number;
  useCustomCalibration: boolean;
}

export interface OcularFeatureImportance {
  key: OcularFeatureKey;
  label: string;
  auCode: string;
  importance: number; // 0 to 100
}

export interface OcularAlgorithmBreakdown {
  resMlpAcc: number; // Deep Residual MLP held-out val accuracy %
  rbfPrototypeAcc: number; // Mahalanobis RBF Prototype classifier accuracy %
  vectorRagAcc: number; // Cosine Vector RAG k-NN classifier accuracy %
  stackedFusionAcc: number; // Hybrid Meta-Fusion Ensemble accuracy %
}

export interface OcularIndependentTestResults {
  datasetId: string;
  datasetName: string;
  sampleCount: number;
  participantCount: number | null;
  participantDisjoint: boolean;
  accuracy: number; // 0 to 100
  macroF1: number; // 0 to 100
  evaluatedAt: string; // ISO-8601 timestamp
}

export interface OcularTrainingReport {
  modelVersion: string;
  trainedAt: number;
  evaluationDate: string; // ISO-8601 timestamp
  experimentType: "synthetic_benchmark" | "real_data_training";
  validationStatus: OcularModelValidationStatus;
  architecture: string;
  datasetProvenance: OcularDatasetProvenance;
  trainingConfig: OcularTrainingConfig;
  splitStrategy: string;
  participantLevelSplit: boolean;
  syntheticMetricsDisclaimer: string | null;
  independentTestResults: OcularIndependentTestResults | null;
  realWorldEvaluationNotice: string;
  limitations: string[];
  trainCount: number;
  valCount: number;
  totalSamples: number;
  customSamplesCount: number;
  ragCorpusSize: number;
  parameterCount: number;
  epochsRun: number;
  trainingMs: number;
  trainAccuracy: number; // 0 to 100
  valAccuracy: number; // 0 to 100
  cv5Accuracy: number; // 5-fold stratified cross-validation accuracy 0 to 100
  macroF1: number; // 0 to 100
  algorithmBreakdown: OcularAlgorithmBreakdown;
  lossHistory: Array<{ epoch: number; loss: number; valAcc: number }>;
  classMetrics: ClassMetrics[];
  confusionMatrix: number[][]; // 6x6 [actual][predicted]
  featureImportance: OcularFeatureImportance[];
}

export interface RecoveryChecklistItem {
  id: string;
  title: string;
  subtitle: string;
  durationMin: number;
  targetModule: ModuleId;
  targetGameId?: GameId;
  completed: boolean;
  completedAt?: number;
}

export interface MoodScanResult {
  primaryEmotion: EmotionLabel;
  scores: EmotionScore[];
  affect: AffectiveCoordinates;
  detectedSignals: string[];
  actionUnits: ActionUnitSignal[];
  clinicalInsight: string;
  recommendedModule: ModuleId;
  recommendedTitle: string;
  recommendedReason: string;
  recommendedGameId?: GameId;
  recommendedChecklist?: Array<{
    id?: string;
    title: string;
    subtitle: string;
    durationMin: number;
    targetModule: ModuleId;
    targetGameId?: GameId;
    completed?: boolean;
  }>;
  engineUsed:
    | "Multimodal AI + Trained ML"
    | "Local Trained ML Ensemble"
    | "Ocular Deep MLP + Gemini Vision"
    | "Ocular Deep Neural MLP"
    | "Hybrid ResMLP + Vector RAG + Gemini Vision"
    | "Hybrid ResMLP + RBF + Vector RAG";
  modalityUsed: "eyes" | "camera" | "voice" | "text";
  ocularBiometrics?: OcularBiometrics;
  ragEvidence?: OcularRagMatch[];
  experimentalStatus?:
    | "validated_production"
    | "experimental_unvalidated"
    | "unavailable";
  modelValidationNotice?: string;
  scoreSemantics?: "relative_model_score";
  timestamp: number;
}

export interface MoodComparisonDelta {
  stressBefore: number; // 0 to 100
  stressAfter: number; // 0 to 100
  stressReductionPts: number; // positive = stress dropped
  valenceDelta: number; // positive = mood brightened
  calmnessDelta: number; // positive = calmer / better regulated
  dominanceDelta: number; // positive = more in control
  completedCount: number;
  totalCount: number;
  outcome: "improved" | "steady" | "elevated_stress";
  headline: string;
  clinicalVerdict: string;
}

export interface MoodComparisonSession {
  id: string;
  createdAt: number;
  updatedAt: number;
  baselineScan: MoodScanResult;
  checklist: RecoveryChecklistItem[];
  followUpScan?: MoodScanResult;
  delta?: MoodComparisonDelta;
}

export interface SentimentAnalysisResult {
  primaryEmotion: EmotionLabel;
  scores: EmotionScore[];
  detectedTopic: string | null;
  summary: string;
  recommendedModule: ModuleId;
  recommendedTitle: string;
  recommendedReason: string;
  secondaryModule: ModuleId;
  secondaryTitle: string;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  photoURL?: string;
  wellnessGoal?: string;
  preferredModality?: PsychologyModality;
  reminderEnabled?: boolean;
  reminderTime?: string;
  reminderFrequency?: "Daily" | "Weekdays" | "Twice Daily";
  createdAt?: number;
  updatedAt?: number;
}

export interface DailyUpdate {
  dateKey: string; // YYYY-MM-DD
  mood: EmotionLabel;
  energyLevel: number; // 1 to 5
  sleepHours: number; // 0 to 24
  hydrationCups: number; // 0 to 20
  mindfulMinutes: number; // 0 to 600
  habits: string[]; // max 10 items
  intention: string;
  reflection: string;
  updatedAt: number;
}

export interface MoodEntry {
  id: string;
  timestamp: number;
  dateLabel: string;
  selectedMood: EmotionLabel;
  detectedEmotion: EmotionLabel;
  confidence: number;
  note: string;
  scores: EmotionScore[];
  recommendedModule: ModuleId;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  detectedEmotion?: EmotionLabel;
  suggestedActions?: Array<{
    label: string;
    targetModule: ModuleId;
  }>;
}

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  gratitude: string;
  emotion: EmotionLabel;
  confidence: number;
  createdAt: number;
}

export interface CbtReframe {
  id: string;
  automaticThought: string;
  distortion: string;
  balancedThought: string;
  distressBefore: number; // 1-10
  distressAfter: number; // 1-10
  createdAt: number;
}

export interface ReminderSettings {
  enabled: boolean;
  time: string; // "20:00"
  frequency: "Daily" | "Weekdays" | "Twice Daily";
  lastNotifiedDate?: string;
  morningCareEnabled?: boolean;
  morningTime?: string; // default "09:00"
  eveningCareEnabled?: boolean;
  eveningTime?: string; // default "21:00"
}

export interface VoiceTranscriptEntry {
  id: string;
  speaker: "user" | "aura";
  text: string;
  timestamp: number;
}

export interface VoiceSessionNote {
  id: string;
  modality: PsychologyModality;
  voiceName: string;
  durationSec: number;
  transcriptSummary: string;
  createdAt: number;
}

export type RewardEventType = "daily" | "milestone" | "game";

export interface RewardEvent {
  id: string;
  dateKey: string; // YYYY-MM-DD
  eventType: RewardEventType;
  points: number;
  streakDay: number;
  label: string;
  gameId?: GameId;
  createdAt: number;
}

export type AppNotificationKind =
  | "daily_reminder"
  | "morning_care"
  | "evening_care"
  | "streak_reward"
  | "milestone_bonus"
  | "game_reward"
  | "recovery_insight";

export interface AppNotification {
  id: string;
  kind: AppNotificationKind;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
  actionLabel?: string;
  targetModule?: ModuleId;
  pointsDelta?: number;
}

/* ============================================================================
 * PHASES 2–6: UNIFIED VISUAL/TEXT ASSESSMENT, RECOMMENDATIONS & COMPARISON
 * ============================================================================ */

export type SelfReportEmotion =
  | "Happy"
  | "Sad"
  | "Anxious"
  | "Stressed"
  | "Angry"
  | "Peaceful"
  | "Lonely"
  | "Overwhelmed"
  | "Excited"
  | "Neutral"
  | "Other";

export interface SelfReportRatings {
  stress: number; // 1-10
  calmness: number; // 1-10
  energy: number; // 1-10
  overallMood: number; // 1-10
}

export interface UserSelfReport {
  emotions: SelfReportEmotion[];
  otherEmotionText?: string;
  ratings: SelfReportRatings;
  note?: string;
  submittedAt: number;
}

export type ScanQualityIssueCode =
  | "no_face"
  | "multiple_faces"
  | "blurry"
  | "poor_lighting"
  | "overexposed"
  | "eyes_obscured"
  | "low_resolution"
  | "face_too_small"
  | "unsuitable_upload"
  | "model_unavailable";

export interface ScanQualityIssue {
  code: ScanQualityIssueCode;
  severity: "blocking" | "warning";
  message: string;
}

export interface PixelQualityMetrics {
  width: number;
  height: number;
  brightnessMean: number; // 0-255
  contrastScore: number; // luminance std dev 0-128
  blurScore: number; // Laplacian variance estimate
  lightingCondition: "dark" | "normal" | "bright";
}

export interface ScanQualityReport {
  usable: boolean;
  status: "good" | "limited" | "unreliable";
  captureSource: "live_camera" | "image_upload";
  faceCount: number;
  faceCoverageRatio: number;
  eyesVisible: boolean;
  pixelMetrics: PixelQualityMetrics;
  issues: ScanQualityIssue[];
  recommendations: string[];
}

export interface FullFaceObservation {
  faceVisible: boolean;
  landmarkCount: number;
  faceCoverageRatio: number;
  observableFeatures: {
    smileActivity: number; // 0-1 (AU12)
    browFurrow: number; // 0-1 (AU4)
    innerBrowRaise: number; // 0-1 (AU1)
    mouthTension: number; // 0-1 (AU15/AU23)
    jawOpenness: number; // 0-1 (AU25/AU26)
    facialSymmetry: number; // 0-1 (1 = symmetric)
  };
  observableCues: string[];
  expressionSummary: string;
  limitations: string[];
}

export interface EyeRegionObservation {
  eyesVisible: boolean;
  eyeRegionQuality: "good" | "limited" | "obscured";
  isStaticCapture: boolean;
  observableCharacteristics: {
    earLeft: number;
    earRight: number;
    blinkRatePerMin: number | null; // null on static image
    lidWidening: number; // 0-1 (AU5)
    lidTightening: number; // 0-1 (AU7)
    cheekRaise: number; // 0-1 (AU6)
    lidDroop: number; // 0-1 (AU43)
    gazeStability: number | null; // null on static image
    gazeDownward: number;
    gazeAversion: number;
  };
  observableCues: string[];
  nonProofDisclaimer: string;
  modelEstimate: {
    availability: "validated_production" | "experimental_only" | "unavailable";
    modelLabel: string;
    topRelativeLabel: EmotionLabel | null;
    relativeScores: EmotionScore[] | null;
    notice: string;
  };
}

export interface VisualAssessmentOutput {
  source: "live_camera" | "image_upload";
  capturedAt: number;
  latencyMs: number;
  quality: ScanQualityReport;
  fullFace: FullFaceObservation | null;
  eyeRegion: EyeRegionObservation | null;
  modelAvailability: "validated_production" | "experimental_only" | "unavailable";
  uncertaintyNotes: string[];
}

export type EmotionIntensityLevel = "low" | "moderate" | "high";

export interface MixedTextEmotionMatch {
  emotion: SelfReportEmotion;
  intensity: EmotionIntensityLevel;
  evidence: string[];
  clauseSnippet?: string;
}

export interface TextAssessmentOutput {
  source: "text_analysis";
  rawText: string;
  analyzedAt: number;
  latencyMs: number;
  detectedEmotions: MixedTextEmotionMatch[];
  isMixedState: boolean;
  negationsHandled: string[];
  contextTopics: string[];
  uncertaintyLevel: "low" | "moderate" | "high";
  uncertaintyReason?: string;
  userCorrections?: SelfReportEmotion[];
  summary: string;
}

export type VisualAccuracyFeedbackValue = "yes" | "partly" | "no" | "not_sure";

export interface VisualInterpretationFeedback {
  accuracy: VisualAccuracyFeedbackValue;
  recordedAt: number;
  note?: string;
  storedSeparatelyFromTraining: true;
}

export interface AiUserComparisonSummary {
  alignment: "aligned" | "partial" | "differs" | "inconclusive" | "not_applicable";
  userReportedSummary: string;
  fullFaceSummary: string;
  eyeRegionSummary: string;
  textAnalysisSummary?: string;
  conflictsAndUncertainty: string[];
  userPriorityNotice: string;
}

export type ActivityHelpfulness = "yes" | "a_little" | "no";
export type ActivityStatus = "pending" | "completed" | "skipped" | "replaced";
export type WellnessActivityCategory =
  | "breathing"
  | "yoga"
  | "meditation"
  | "journaling"
  | "games"
  | "music"
  | "vr"
  | "reflection"
  | "voice_agent";

export interface RecommendedActivityItem {
  id: string;
  catalogId: string;
  title: string;
  subtitle: string;
  category: WellnessActivityCategory;
  durationMin: number;
  targetModule: ModuleId;
  targetGameId?: GameId;
  reason: string;
  status: ActivityStatus;
  helpfulness?: ActivityHelpfulness;
  completedAt?: number;
  skippedAt?: number;
  replacedById?: string;
  replacedReason?: string;
}

export interface ActivityFeedbackRecord {
  id: string;
  catalogId: string;
  category: WellnessActivityCategory;
  title: string;
  helpfulness: ActivityHelpfulness;
  emotionsAtTime: SelfReportEmotion[];
  recordedAt: number;
}

export interface EmotionalAssessmentSnapshot {
  stage: "initial" | "final";
  createdAt: number;
  inputMode: "live_camera" | "image_upload" | "text_fallback" | "self_report_only";
  selfReport: UserSelfReport;
  visualAssessment: VisualAssessmentOutput | null;
  textAssessment: TextAssessmentOutput | null;
  aiComparison: AiUserComparisonSummary;
  visualFeedback?: VisualInterpretationFeedback;
}

export interface BeforeAfterComparisonReport {
  generatedAt: number;
  selfReportedChange: {
    initialEmotions: SelfReportEmotion[];
    finalEmotions: SelfReportEmotion[];
    addedEmotions: SelfReportEmotion[];
    clearedEmotions: SelfReportEmotion[];
    persistingEmotions: SelfReportEmotion[];
    initialRatings: SelfReportRatings;
    finalRatings: SelfReportRatings;
    ratingDeltas: SelfReportRatings; // final - initial
    statements: string[];
  };
  visualSignalChange: {
    status: "comparable" | "inconclusive" | "unavailable";
    inconclusiveReasons: string[];
    fullFaceComparison: string[];
    eyeRegionComparison: string[];
  };
  activitySummary: {
    recommendedCount: number;
    completed: RecommendedActivityItem[];
    skipped: RecommendedActivityItem[];
    replaced: RecommendedActivityItem[];
    incomplete: RecommendedActivityItem[];
    helpfulnessCounts: {
      yes: number;
      a_little: number;
      no: number;
    };
  };
  overallInterpretation: {
    changed: string[];
    unchanged: string[];
    uncertain: string[];
    nonCausalNotice: string;
  };
}

export interface WellnessAssessmentSession {
  id: string;
  userId?: string;
  createdAt: number;
  updatedAt: number;
  initialAssessment: EmotionalAssessmentSnapshot;
  activities: RecommendedActivityItem[];
  finalAssessment?: EmotionalAssessmentSnapshot;
  comparison?: BeforeAfterComparisonReport;
}


