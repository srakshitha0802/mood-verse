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
  engineUsed: "Multimodal AI + Trained ML" | "Local Trained ML Ensemble";
  modalityUsed: "camera" | "voice" | "text";
  timestamp: number;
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

