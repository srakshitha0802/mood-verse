import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Pause,
  Play,
  PhoneOff,
  Volume2,
  BookmarkCheck,
  Trash2,
  AlertCircle,
  Heart,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Send,
  Sparkles,
  Globe,
} from "lucide-react";
import {
  DailyUpdate,
  EmotionLabel,
  PsychologyModality,
  VoiceLanguageId,
  VoicePaceId,
  VoicePersonaId,
  VoiceSessionNote,
  VoiceTranscriptEntry,
} from "../types";
import { requestLiveVoiceTicket } from "../utils/authFetch";

interface VoiceCompanionProps {
  userName?: string;
  latestMood: EmotionLabel;
  todayUpdate: DailyUpdate | null;
  wellnessGoal?: string;
  savedSessions: VoiceSessionNote[];
  onSaveSession: (note: Omit<VoiceSessionNote, "id" | "createdAt">) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
}

type ConnectionState = "idle" | "connecting" | "connected" | "error";

interface PersonaOption {
  id: VoicePersonaId;
  name: string;
  monogram: string;
  roleTag: string;
  warmthLine: string;
  defaultVoice: string;
  avatarBg: string;
  avatarText: string;
  starters: string[];
}

const PERSONA_OPTIONS: PersonaOption[] = [
  {
    id: "granny",
    name: "Granny",
    monogram: "Gr",
    roleTag: "Tender & unhurried",
    warmthLine: "Warm tea, timeless patience, and a gentle lap to rest your worries.",
    defaultVoice: "Gacrux",
    avatarBg: "bg-violet-100 dark:bg-violet-500/20",
    avatarText: "text-violet-800 dark:text-violet-200",
    starters: [
      "Granny, today felt really heavy and I just need a quiet moment.",
      "Can you just sit with me and help me slow down my breathing?",
      "I feel like I'm not doing enough lately.",
    ],
  },
  {
    id: "mom",
    name: "Mom",
    monogram: "Mo",
    roleTag: "Nurturing & gentle",
    warmthLine: "Soft reassurance, zero judgment, and unconditional warmth.",
    defaultVoice: "Sulafat",
    avatarBg: "bg-rose-100/90 dark:bg-rose-500/20",
    avatarText: "text-rose-800 dark:text-rose-200",
    starters: [
      "Mom, I'm completely exhausted and I don't know how to switch off.",
      "I just need to hear that everything is going to be okay.",
      "Can we talk through something that's been stressing me out?",
    ],
  },
  {
    id: "sister",
    name: "Sister",
    monogram: "Si",
    roleTag: "Warm & grounded",
    warmthLine: "Caring older-sister energy right beside you on the couch.",
    defaultVoice: "Aoede",
    avatarBg: "bg-purple-100/90 dark:bg-purple-500/20",
    avatarText: "text-purple-800 dark:text-purple-200",
    starters: [
      "Hey sis, can I vent for a minute without trying to fix it yet?",
      "I'm overthinking everything I said today.",
      "Help me pick one tiny thing to handle first.",
    ],
  },
  {
    id: "friend",
    name: "Best Friend",
    monogram: "Bf",
    roleTag: "Loyal & easygoing",
    warmthLine: "Honest late-night comfort where you never have to pretend.",
    defaultVoice: "Leda",
    avatarBg: "bg-indigo-100 dark:bg-indigo-500/20",
    avatarText: "text-indigo-800 dark:text-indigo-200",
    starters: [
      "Honestly, I'm just feeling lonely tonight and glad you picked up.",
      "Work and life have been nonstop—I just need a real human chat.",
      "Can we take a quiet minute together before I try to sleep?",
    ],
  },
  {
    id: "son",
    name: "Loving Son",
    monogram: "So",
    roleTag: "Kind & appreciative",
    warmthLine: "Gentle, respectful warmth reminding you how deeply you matter.",
    defaultVoice: "Puck",
    avatarBg: "bg-sky-100/90 dark:bg-sky-500/20",
    avatarText: "text-sky-800 dark:text-sky-200",
    starters: [
      "I've been carrying a lot for everyone else and feel worn out.",
      "It feels nice just having someone check in on how I'm doing.",
      "Tell me something gentle to help me unwind this evening.",
    ],
  },
  {
    id: "dad",
    name: "Calm Dad",
    monogram: "Da",
    roleTag: "Steady & patient",
    warmthLine: "Quiet, grounded strength to untangle things one step at a time.",
    defaultVoice: "Enceladus",
    avatarBg: "bg-slate-200/80 dark:bg-slate-700/60",
    avatarText: "text-slate-800 dark:text-slate-200",
    starters: [
      "Everything feels overwhelming right now—help me steady myself.",
      "I'm worried about making the wrong choice.",
      "Can we break tomorrow down into something manageable?",
    ],
  },
  {
    id: "aura",
    name: "Aura",
    monogram: "Au",
    roleTag: "Serene guide",
    warmthLine: "Soft lavender stillness and gentle mindful companionship.",
    defaultVoice: "Zephyr",
    avatarBg: "bg-fuchsia-100/80 dark:bg-fuchsia-500/20",
    avatarText: "text-fuchsia-800 dark:text-fuchsia-200",
    starters: [
      "Guide me through a soft two-minute reset for my nervous system.",
      "My mind is racing—help me step back from these thoughts.",
      "Help me wind down peacefully for sleep.",
    ],
  },
];

const PACE_OPTIONS: Array<{
  id: VoicePaceId;
  label: string;
  hint: string;
}> = [
  { id: "gentle", label: "Slow & Gentle", hint: "Unhurried & cozy" },
  { id: "natural", label: "Natural", hint: "Warm everyday flow" },
  { id: "whisper", label: "Quiet Evening", hint: "Extra soft & hush-calm" },
];

const FOCUS_OPTIONS: Array<{
  id: PsychologyModality;
  label: string;
  subtitle: string;
}> = [
  {
    id: "empathetic",
    label: "Just Listen",
    subtitle: "Warm presence with zero pressure to fix anything",
  },
  {
    id: "cbt",
    label: "Untangle a Thought",
    subtitle: "Gently soften harsh self-talk & worry spirals",
  },
  {
    id: "act",
    label: "Ease Overthinking",
    subtitle: "Step back from sticky mental loops",
  },
  {
    id: "dbt",
    label: "Calm My Body",
    subtitle: "Slow breath & real-time sensory grounding",
  },
  {
    id: "sleep",
    label: "Wind Down for Sleep",
    subtitle: "Set tomorrow aside & drift gently toward rest",
  },
  {
    id: "coaching",
    label: "Gentle Step Forward",
    subtitle: "Ease burnout into one tiny, kind 5-minute step",
  },
];

const VOICE_TONE_OPTIONS = [
  { id: "Gacrux", label: "Gacrux · Warm & Mature" },
  { id: "Sulafat", label: "Sulafat · Soft & Nurturing" },
  { id: "Vindemiatrix", label: "Vindemiatrix · Tender & Quiet" },
  { id: "Aoede", label: "Aoede · Caring & Breezy" },
  { id: "Leda", label: "Leda · Friendly & Sincere" },
  { id: "Puck", label: "Puck · Kind & Bright" },
  { id: "Enceladus", label: "Enceladus · Low & Steady" },
  { id: "Zephyr", label: "Zephyr · Airy & Serene" },
  { id: "Kore", label: "Kore · Clear & Grounded" },
  { id: "Charon", label: "Charon · Deep & Calm" },
];

interface VoiceLanguageOption {
  id: VoiceLanguageId;
  label: string;
  native: string;
  region: string;
  quick?: boolean;
  crisisHint: string;
}

const VOICE_LANGUAGE_OPTIONS: VoiceLanguageOption[] = [
  { id: "en", label: "English", native: "English", region: "Global", quick: true, crisisHint: "988 (US/CA) · 14416 (India)" },
  { id: "hi", label: "Hindi", native: "हिन्दी", region: "India", quick: true, crisisHint: "Tele-MANAS 14416 · KIRAN 1800-599-0019" },
  { id: "te", label: "Telugu", native: "తెలుగు", region: "India", quick: true, crisisHint: "Tele-MANAS 14416 · KIRAN 1800-599-0019" },
  { id: "es", label: "Spanish", native: "Español", region: "Latin America & Spain", quick: true, crisisHint: "988 · 024 (ES) · 800 911 2000 (MX)" },
  { id: "ja", label: "Japanese", native: "日本語", region: "Japan", quick: true, crisisHint: "0120-279-338 (Yorisoi 24h)" },
  { id: "zh", label: "Chinese", native: "中文", region: "China, Taiwan & SG", quick: true, crisisHint: "400-161-9995 (CN) · 1925 (TW)" },
  { id: "auto", label: "Auto-Match", native: "Any", region: "Speaks your language", quick: true, crisisHint: "988 · 14416 · local support" },
  { id: "ta", label: "Tamil", native: "தமிழ்", region: "India · Sri Lanka · SG", crisisHint: "Tele-MANAS 14416" },
  { id: "kn", label: "Kannada", native: "ಕನ್ನಡ", region: "India", crisisHint: "Tele-MANAS 14416" },
  { id: "ml", label: "Malayalam", native: "മലയാളം", region: "India", crisisHint: "Tele-MANAS 14416 · DISHA 1056" },
  { id: "bn", label: "Bengali", native: "বাংলা", region: "India & Bangladesh", crisisHint: "Tele-MANAS 14416" },
  { id: "mr", label: "Marathi", native: "मराठी", region: "India", crisisHint: "Tele-MANAS 14416" },
  { id: "ko", label: "Korean", native: "한국어", region: "South Korea", crisisHint: "109 (24h Korea Support)" },
  { id: "fr", label: "French", native: "Français", region: "France · Canada · Africa", crisisHint: "3114 (FR) · 988 (CA)" },
  { id: "ar", label: "Arabic", native: "العربية", region: "Middle East & N. Africa", crisisHint: "920033360 · local support" },
  { id: "pt", label: "Portuguese", native: "Português", region: "Brazil & Portugal", crisisHint: "188 (CVV BR) · 808 24 24 24 (PT)" },
  { id: "de", label: "German", native: "Deutsch", region: "Germany · Austria · CH", crisisHint: "0800 111 0 111" },
];

const QUICK_LANGUAGES = VOICE_LANGUAGE_OPTIONS.filter((l) => l.quick);

// Culturally warm affectionate family names shown softly alongside persona labels
const LOCALIZED_PERSONA_NAMES: Partial<
  Record<VoiceLanguageId, Partial<Record<VoicePersonaId, string>>>
> = {
  hi: { granny: "Dadi", mom: "Maa", sister: "Didi", friend: "Dost", son: "Beta", dad: "Papa" },
  te: { granny: "Ammamma", mom: "Amma", sister: "Akka", friend: "Sneham", son: "Babu", dad: "Nanna" },
  ta: { granny: "Paati", mom: "Amma", sister: "Akka", friend: "Nanban", son: "Kanna", dad: "Appa" },
  kn: { granny: "Ajji", mom: "Amma", sister: "Akka", friend: "Geleya", son: "Putta", dad: "Appa" },
  ml: { granny: "Ammamma", mom: "Amma", sister: "Chechi", friend: "Koottukaran", son: "Mone", dad: "Achan" },
  bn: { granny: "Thakuma", mom: "Ma", sister: "Didi", friend: "Bondhu", son: "Babu", dad: "Baba" },
  mr: { granny: "Aaji", mom: "Aai", sister: "Tai", friend: "Mitr", son: "Bala", dad: "Baba" },
  es: { granny: "Abuelita", mom: "Mamá", sister: "Hermana", friend: "Amigo", son: "Hijo", dad: "Papá" },
  ja: { granny: "Obaachan", mom: "Okaasan", sister: "Oneechan", friend: "Tomodachi", son: "Musuko", dad: "Otousan" },
  zh: { granny: "Nainai", mom: "Mama", sister: "Jiejie", friend: "Pengyou", son: "Erzi", dad: "Baba" },
  ko: { granny: "Halmeoni", mom: "Eomma", sister: "Unnie", friend: "Chingu", son: "Adeul", dad: "Appa" },
  fr: { granny: "Mamie", mom: "Maman", sister: "Sœur", friend: "Ami", son: "Fils", dad: "Papa" },
  ar: { granny: "Teta", mom: "Mama", sister: "Ukhti", friend: "Sadiq", son: "Ibni", dad: "Baba" },
  pt: { granny: "Vovó", mom: "Mãe", sister: "Irmã", friend: "Amigo", son: "Filho", dad: "Pai" },
  de: { granny: "Oma", mom: "Mama", sister: "Schwester", friend: "Freund", son: "Sohn", dad: "Papa" },
};

const VALID_VOICE_LANGS = new Set<VoiceLanguageId>(
  VOICE_LANGUAGE_OPTIONS.map((l) => l.id)
);

function getSavedVoiceLanguage(): VoiceLanguageId {
  try {
    const saved = localStorage.getItem("moodverse_voice_lang_v1") as VoiceLanguageId | null;
    if (saved && VALID_VOICE_LANGS.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return "en";
}

function getTimeOfDayLabel(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "morning";
  if (hr < 17) return "afternoon";
  if (hr < 21) return "evening";
  return "late night";
}

function downsampleTo16kHz(input: Float32Array, inputSampleRate: number): Float32Array {
  if (!Number.isFinite(inputSampleRate) || inputSampleRate <= 16000) {
    return input;
  }
  const ratio = inputSampleRate / 16000;
  const targetLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(targetLen);
  for (let i = 0; i < targetLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[Math.min(idx, input.length - 1)] ?? 0;
    const b = input[Math.min(idx + 1, input.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

function createSafeAudioContext(
  AudioCtx: typeof AudioContext,
  preferredSampleRate: number
): AudioContext {
  try {
    return new AudioCtx({ sampleRate: preferredSampleRate });
  } catch {
    return new AudioCtx();
  }
}

function float32ToPcm16Base64(input: Float32Array): string {
  const pcm16 = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const out = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    out[i] = pcm16[i] / 32768;
  }
  return out;
}

export const VoiceCompanion: React.FC<VoiceCompanionProps> = ({
  userName,
  latestMood,
  todayUpdate,
  wellnessGoal,
  savedSessions,
  onSaveSession,
  onDeleteSession,
}) => {
  const [persona, setPersona] = useState<VoicePersonaId>("granny");
  const [customVoice, setCustomVoice] = useState<string>("Gacrux");
  const [language, setLanguage] = useState<VoiceLanguageId>(getSavedVoiceLanguage);
  const [pace, setPace] = useState<VoicePaceId>("gentle");
  const [modality, setModality] = useState<PsychologyModality>("empathetic");
  const [showCustomize, setShowCustomize] = useState(false);

  const [connState, setConnState] = useState<ConnectionState>("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [transcript, setTranscript] = useState<VoiceTranscriptEntry[]>([]);
  const [whisperText, setWhisperText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  const activePersona = useMemo(
    () => PERSONA_OPTIONS.find((p) => p.id === persona) ?? PERSONA_OPTIONS[0],
    [persona]
  );

  const activeLanguage = useMemo(
    () => VOICE_LANGUAGE_OPTIONS.find((l) => l.id === language) ?? VOICE_LANGUAGE_OPTIONS[0],
    [language]
  );

  const getPersonaDisplayName = useCallback(
    (p: PersonaOption) => LOCALIZED_PERSONA_NAMES[language]?.[p.id] || p.name,
    [language]
  );

  const activePersonaDisplayName = getPersonaDisplayName(activePersona);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const isMutedRef = useRef(false);
  const isPausedRef = useRef(false);
  const nextPlayTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const speakingTimerRef = useRef<number | null>(null);
  const connectTimerRef = useRef<number | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
    isPausedRef.current = isPaused;
    if (streamRef.current) {
      const micActive = !isMuted && !isPaused;
      streamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = micActive;
      });
    }
  }, [isMuted, isPaused]);

  // Keep voice synced when switching persona before connecting
  const handleSelectPersona = (next: PersonaOption) => {
    if (connState === "connected" || connState === "connecting") return;
    setPersona(next.id);
    setCustomVoice(next.defaultVoice);
  };

  // Mid-call live context update when changing Focus, Pace, or Language smoothly without dropping the call
  const handleSelectModality = (nextModality: PsychologyModality) => {
    setModality(nextModality);
    if (connState === "connected" && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "updateContext",
          modality: nextModality,
          pace,
          language,
        })
      );
    }
  };

  const handleSelectPace = (nextPace: VoicePaceId) => {
    setPace(nextPace);
    if (connState === "connected" && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "updateContext",
          modality,
          pace: nextPace,
          language,
        })
      );
    }
  };

  const handleSelectLanguage = (nextLang: VoiceLanguageId) => {
    setLanguage(nextLang);
    try {
      localStorage.setItem("moodverse_voice_lang_v1", nextLang);
    } catch {
      // ignore storage errors
    }
    if (connState === "connected" && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "updateContext",
          modality,
          pace,
          language: nextLang,
        })
      );
    }
  };

  // Session duration timer
  useEffect(() => {
    if (connState !== "connected" || isPaused) return;
    const id = window.setInterval(() => {
      setDurationSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [connState, isPaused]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  const stopAllPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextPlayTimeRef.current = outputCtxRef.current.currentTime;
    }
    setIsSpeaking(false);
  }, []);

  const cleanupSession = useCallback(() => {
    stopAllPlayback();

    if (connectTimerRef.current) {
      window.clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }

    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setMicLevel(0);
    setIsSpeaking(false);
    isPausedRef.current = false;
    setIsPaused(false);
  }, [stopAllPlayback]);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => {
      const nextPaused = !prev;
      isPausedRef.current = nextPaused;
      if (nextPaused) {
        stopAllPlayback();
        setMicLevel(0);
        if (speakingTimerRef.current) {
          window.clearTimeout(speakingTimerRef.current);
          speakingTimerRef.current = null;
        }
        void outputCtxRef.current?.suspend().catch(() => {});
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "pause" }));
        }
      } else {
        if (outputCtxRef.current) {
          void outputCtxRef.current.resume().catch(() => {});
          nextPlayTimeRef.current = outputCtxRef.current.currentTime;
        }
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "resume" }));
        }
      }
      return nextPaused;
    });
  }, [stopAllPlayback]);

  useEffect(() => {
    return () => cleanupSession();
  }, [cleanupSession]);

  const schedulePcmPlayback = useCallback((base64Audio: string) => {
    if (isPausedRef.current) return;
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const float32 = base64Pcm16ToFloat32(base64Audio);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(new Float32Array(float32), 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, nextPlayTimeRef.current);
    source.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };

    setIsSpeaking(true);
    if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
    const msUntilEnd = Math.max(250, (nextPlayTimeRef.current - ctx.currentTime) * 1000 + 180);
    speakingTimerRef.current = window.setTimeout(() => {
      setIsSpeaking(false);
    }, msUntilEnd);
  }, []);

  const appendTranscriptChunk = useCallback(
    (speaker: "user" | "aura", chunk: string) => {
      const cleaned = chunk.trim();
      if (!cleaned) return;
      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.speaker === speaker && Date.now() - last.timestamp < 9000) {
          const needsSpace = !last.text.endsWith(" ") && !cleaned.startsWith("'");
          return [
            ...prev.slice(0, -1),
            {
              ...last,
              text: `${last.text}${needsSpace ? " " : ""}${cleaned}`,
              timestamp: Date.now(),
            },
          ];
        }
        return [
          ...prev,
          {
            id: `${speaker}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            speaker,
            text: cleaned,
            timestamp: Date.now(),
          },
        ];
      });
    },
    []
  );

  const startSession = async () => {
    setErrorMsg(null);
    setNoteSaved(false);
    setDurationSec(0);
    setTranscript([]);
    isPausedRef.current = false;
    setIsPaused(false);
    setConnState("connecting");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          typeof window !== "undefined" && !window.isSecureContext
            ? "Voice calls require a secure HTTPS connection (or localhost)."
            : "Microphone access is not supported in this browser."
        );
      }

      const micAttemptConstraints: MediaStreamConstraints[] = [
        {
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        },
        { audio: { echoCancellation: true } },
        { audio: true },
      ];

      let stream: MediaStream | null = null;
      let micErr: unknown = null;
      for (const constraints of micAttemptConstraints) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          micErr = err;
          const name = err instanceof DOMException ? err.name : "";
          if (name === "NotAllowedError" || name === "SecurityError") break;
        }
      }
      if (!stream) {
        throw micErr instanceof Error ? micErr : new Error("Could not access microphone.");
      }

      streamRef.current = stream;
      const micTrack = stream.getAudioTracks()[0];
      if (micTrack) {
        micTrack.onended = () => {
          setErrorMsg("Microphone disconnected. Check your audio input and try calling again.");
          setConnState("error");
          cleanupSession();
        };
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;

      const inputCtx = createSafeAudioContext(AudioCtx, 16000);
      const outputCtx = createSafeAudioContext(AudioCtx, 24000);
      await Promise.all([
        inputCtx.resume().catch(() => {}),
        outputCtx.resume().catch(() => {}),
      ]);
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextPlayTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const firstNameClean = (userName || "").trim().split(/\s+/)[0] || "";
      const params = new URLSearchParams({
        persona,
        voice: customVoice,
        lang: language,
        pace,
        modality,
        mood: latestMood,
        timeOfDay: getTimeOfDayLabel(),
        autoGreet: "1",
      });
      if (firstNameClean) params.set("userName", firstNameClean);
      if (todayUpdate?.sleepHours !== undefined) {
        params.set("sleep", String(todayUpdate.sleepHours));
      }
      if (todayUpdate?.energyLevel !== undefined) {
        params.set("energy", String(todayUpdate.energyLevel));
      }
      if (wellnessGoal) {
        params.set("goal", wellnessGoal.slice(0, 140));
      }

      const wsTicket = await requestLiveVoiceTicket();
      params.set("ticket", wsTicket);

      const ws = new WebSocket(`${proto}//${window.location.host}/api/live-voice?${params.toString()}`);
      wsRef.current = ws;

      connectTimerRef.current = window.setTimeout(() => {
        if (wsRef.current === ws && ws.readyState !== WebSocket.OPEN) {
          setErrorMsg("Voice server connection timed out. Please try calling again.");
          setConnState("error");
          cleanupSession();
        }
      }, 15_000);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            audio?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === "ready") {
            if (connectTimerRef.current) {
              window.clearTimeout(connectTimerRef.current);
              connectTimerRef.current = null;
            }
            setConnState("connected");

            if (inputCtxRef.current && streamRef.current) {
              const source = inputCtxRef.current.createMediaStreamSource(streamRef.current);
              const processor = inputCtxRef.current.createScriptProcessor(4096, 1, 1);
              processorRef.current = processor;

              processor.onaudioprocess = (audioEvent) => {
                if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
                if (isMutedRef.current || isPausedRef.current) {
                  setMicLevel(0);
                  return;
                }

                const channel = audioEvent.inputBuffer.getChannelData(0);
                let sumSq = 0;
                for (let i = 0; i < channel.length; i++) {
                  sumSq += channel[i] * channel[i];
                }
                const rms = Math.sqrt(sumSq / channel.length);
                setMicLevel(Math.min(1, rms * 6.5));

                const activeSampleRate = inputCtxRef.current?.sampleRate ?? 16000;
                const pcm16k = downsampleTo16kHz(channel, activeSampleRate);
                const base64 = float32ToPcm16Base64(pcm16k);
                wsRef.current.send(JSON.stringify({ audio: base64 }));
              };

              source.connect(processor);
              processor.connect(inputCtxRef.current.destination);
            }
          } else if (msg.type === "audio" && msg.audio) {
            if (!isPausedRef.current) {
              schedulePcmPlayback(msg.audio);
            }
          } else if (msg.type === "interrupted") {
            stopAllPlayback();
          } else if (msg.type === "inputTranscript" && msg.text) {
            appendTranscriptChunk("user", msg.text);
          } else if (msg.type === "outputTranscript" && msg.text) {
            appendTranscriptChunk("aura", msg.text);
          } else if (msg.type === "error") {
            setErrorMsg(
              msg.message || "The voice call hit a gentle hiccup. Please try connecting again."
            );
            setConnState("error");
            cleanupSession();
          } else if (msg.type === "closed") {
            setConnState((prev) => (prev === "connected" ? "idle" : prev));
            cleanupSession();
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setErrorMsg("Unable to connect right now. Please check your connection and try again.");
        setConnState("error");
        cleanupSession();
      };

      ws.onclose = () => {
        setConnState((prev) =>
          prev === "error" ? "error" : prev === "connecting" ? "error" : "idle"
        );
      };
    } catch (err: unknown) {
      cleanupSession();
      setConnState("error");
      const errName = err instanceof DOMException ? err.name : "";
      const msg =
        errName === "NotAllowedError" || errName === "SecurityError"
          ? "Microphone permission was declined. Please allow microphone access to speak aloud."
          : errName === "NotFoundError" || errName === "DevicesNotFoundError"
            ? "No microphone device was detected. Connect a microphone or type in the whisper box below."
            : errName === "NotReadableError" || errName === "TrackStartError"
              ? "Your microphone is busy in another app or tab. Close the other app and try again."
              : err instanceof Error
                ? err.message
                : "Could not start the voice call.";
      setErrorMsg(msg);
    }
  };

  const endSession = () => {
    cleanupSession();
    setConnState("idle");
  };

  const sendTextPrompt = (prompt: string) => {
    const clean = prompt.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (isPausedRef.current) {
      isPausedRef.current = false;
      setIsPaused(false);
      if (outputCtxRef.current) {
        void outputCtxRef.current.resume().catch(() => {});
        nextPlayTimeRef.current = outputCtxRef.current.currentTime;
      }
    }
    wsRef.current.send(JSON.stringify({ text: clean }));
    appendTranscriptChunk("user", clean);
    setWhisperText("");
  };

  const handleSaveNote = async () => {
    if (transcript.length === 0 || savingNote) return;
    setSavingNote(true);
    try {
      const summary = transcript
        .map(
          (t) =>
            `${t.speaker === "user" ? "You" : activePersonaDisplayName}: ${t.text}`
        )
        .join("\n")
        .slice(0, 3800);
      const storedVoiceLabel = `${activePersonaDisplayName} · ${activeLanguage.label}`.slice(
        0,
        32
      );
      await onSaveSession({
        modality,
        voiceName: storedVoiceLabel,
        durationSec: Math.max(durationSec, 1),
        transcriptSummary: summary,
      });
      setNoteSaved(true);
    } finally {
      setSavingNote(false);
    }
  };

  const formatDuration = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

  const orbScale =
    connState === "connected"
      ? 1 + (isSpeaking ? 0.1 : micLevel * 0.16)
      : 1;

  const isCallActive = connState === "connected" || connState === "connecting";

  return (
    <div className="space-y-6">
      {/* Calm, Humanized Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Human-Hearted Voice Companion · Always Free &amp; Private
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Talk with Someone Who Listens
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Choose a comforting voice—like Granny, Mom, an older Sister, a Best Friend, or a
            Loving Son—and talk at your own pace whenever your heart needs a quiet, humble listener.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomize((s) => !s)}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-white/85 dark:bg-slate-900/75 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200 transition-colors hover:bg-indigo-50/70 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Voice Pace &amp; Tone
          {showCustomize ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Step 1: Loved-One Companion & Spoken Language Selector */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Who would you like to talk with right now?
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isCallActive
                ? `Currently on a gentle call with ${activePersonaDisplayName}. End the call to switch companions.`
                : "Tap anyone below—they'll greet you warmly in your chosen language."}
            </p>
          </div>
          <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
            {activePersonaDisplayName} · {activeLanguage.native}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
          {PERSONA_OPTIONS.map((p) => {
            const active = persona === p.id;
            const localizedName = getPersonaDisplayName(p);
            const showBaseHint = localizedName !== p.name;
            return (
              <button
                key={p.id}
                type="button"
                disabled={isCallActive}
                onClick={() => handleSelectPersona(p)}
                className={`group flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all cursor-pointer disabled:cursor-not-allowed min-h-[108px] ${
                  active
                    ? "border-indigo-500 bg-indigo-50/90 dark:bg-indigo-500/20 shadow-sm ring-1 ring-indigo-500/30"
                    : "border-slate-200/80 dark:border-slate-700/70 bg-white/70 dark:bg-slate-900/50 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800/80 disabled:opacity-55"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full font-display text-xs font-bold ${p.avatarBg} ${p.avatarText}`}
                  >
                    {p.monogram}
                  </span>
                  {active && (
                    <Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400 shrink-0" />
                  )}
                </div>
                <span className="mt-2.5 font-display text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  {localizedName}
                </span>
                <span className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {showBaseHint ? `${p.name} · ${p.roleTag}` : p.roleTag}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean Multilingual Language Bar (Live-Switchable!) */}
        <div className="pt-4 border-t border-indigo-200/45 dark:border-indigo-500/15 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Speak in your language</span>
              {connState === "connected" && (
                <span className="font-medium text-indigo-600 dark:text-indigo-300">
                  · switches live
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              17 languages · Indian &amp; global support
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {QUICK_LANGUAGES.map((lang) => {
              const active = language === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => handleSelectLanguage(lang.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-2xs"
                      : "border-slate-200/85 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/65 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{lang.native}</span>
                  {lang.native !== lang.label && (
                    <span
                      className={`text-[11px] font-medium ${
                        active
                          ? "text-indigo-100"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {lang.label}
                    </span>
                  )}
                </button>
              );
            })}

            <select
              aria-label="Choose from all 17 spoken languages"
              value={language}
              onChange={(e) =>
                handleSelectLanguage(e.target.value as VoiceLanguageId)
              }
              className="rounded-xl border border-indigo-200/90 dark:border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-950/60 px-3 py-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200 focus:border-indigo-500 focus:outline-none cursor-pointer min-h-[38px]"
            >
              <optgroup label="Featured & Indian Languages">
                {VOICE_LANGUAGE_OPTIONS.filter((l) =>
                  ["auto", "en", "hi", "te", "ta", "kn", "ml", "bn", "mr"].includes(
                    l.id
                  )
                ).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} ({l.native}) — {l.region}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Global Languages">
                {VOICE_LANGUAGE_OPTIONS.filter((l) =>
                  ["es", "ja", "zh", "ko", "fr", "ar", "pt", "de"].includes(l.id)
                ).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} ({l.native}) — {l.region}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {/* Optional Voice Pace & Fine-Tune Drawer */}
        {showCustomize && (
          <div className="grid grid-cols-1 gap-4 pt-3 border-t border-slate-200/70 dark:border-slate-700/60 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Speaking Pace {connState === "connected" && "· adjusts live"}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {PACE_OPTIONS.map((opt) => {
                  const active = pace === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectPace(opt.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className="block text-xs font-semibold">{opt.label}</span>
                      <span
                        className={`block text-[10px] mt-0.5 ${
                          active ? "text-indigo-100" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {opt.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="voice-tone-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Natural Voice Tone{" "}
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  (customizable before call)
                </span>
              </label>
              <select
                id="voice-tone-select"
                value={customVoice}
                disabled={isCallActive}
                onChange={(e) => setCustomVoice(e.target.value)}
                className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none disabled:opacity-60 min-h-[44px]"
              >
                {VOICE_TONE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Main Split Stage: Acoustic Voice Sanctuary (Left) + Live Captions & Focus (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Calm Lavender Call Sanctuary */}
        <div className="glass-panel rounded-3xl p-6 sm:p-8 lg:col-span-6 flex flex-col items-center text-center space-y-6">
          <div className="space-y-1 max-w-md">
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              {activePersonaDisplayName} · {activeLanguage.label} ({activeLanguage.native}) ·{" "}
              {PACE_OPTIONS.find((p) => p.id === pace)?.label}
            </p>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {activePersona.warmthLine}
            </p>
          </div>

          {/* Reactive Serene Lavender-Peach Voice Orb */}
          <div className="relative flex h-56 w-56 items-center justify-center">
            <div
              className="absolute inset-0 rounded-full transition-transform duration-200 ease-out"
              style={{
                transform: `scale(${orbScale * 1.12})`,
                background:
                  connState === "connected"
                    ? isSpeaking
                      ? "radial-gradient(circle, rgba(139,92,246,0.28) 0%, rgba(251,146,120,0.12) 52%, transparent 74%)"
                      : "radial-gradient(circle, rgba(124,106,230,0.24) 0%, rgba(196,181,253,0.14) 55%, transparent 74%)"
                    : "radial-gradient(circle, rgba(167,139,250,0.18) 0%, transparent 70%)",
              }}
            />
            <div
              className="relative flex h-36 w-36 flex-col items-center justify-center rounded-full shadow-lg shadow-indigo-900/15 transition-transform duration-150"
              style={{
                transform: `scale(${orbScale})`,
                background:
                  connState === "connected"
                    ? isSpeaking
                      ? "linear-gradient(135deg, #6b4fd4 0%, #8b6fe8 55%, #f59e8b 100%)"
                      : "linear-gradient(135deg, #593ebc 0%, #7f63e8 60%, #a992f8 100%)"
                    : "linear-gradient(135deg, #ede7fe 0%, #ddd3fd 65%, #f9e2dc 100%)",
              }}
            >
              {connState === "connected" ? (
                <>
                  <Volume2
                    className={`h-8 w-8 text-white ${isSpeaking ? "scale-110" : "opacity-90"} transition-transform`}
                  />
                  <span className="mt-1 font-mono text-xs font-semibold tabular-nums text-white/95">
                    {formatDuration(durationSec)}
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center px-2">
                  <span className="font-display text-2xl font-extrabold text-indigo-950">
                    {activePersona.monogram}
                  </span>
                  <span className="mt-0.5 text-[11px] font-semibold text-indigo-800/85 truncate max-w-[110px]">
                    {activePersonaDisplayName}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {connState === "idle" && `Ready whenever you are`}
              {connState === "connecting" && `Calling ${activePersonaDisplayName}...`}
              {connState === "connected" &&
                (isPaused
                  ? "Call paused — tap Resume anytime"
                  : isMuted
                    ? "Microphone muted — tap unmute anytime"
                    : isSpeaking
                      ? `${activePersonaDisplayName} is speaking softly...`
                      : `${activePersonaDisplayName} is listening with care...`)}
              {connState === "error" && "Connection paused"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {connState === "connected"
                ? isPaused
                  ? "Voice audio and microphone are paused until you resume."
                  : `Speaking in ${activeLanguage.label}—you can switch languages above anytime.`
                : `${activePersonaDisplayName} will warmly say hello in ${activeLanguage.label} once connected.`}
            </p>
          </div>

          {/* Primary Call Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {connState !== "connected" ? (
              <button
                type="button"
                disabled={connState === "connecting"}
                onClick={() => void startSession()}
                className="inline-flex items-center gap-2.5 rounded-2xl bg-indigo-600 px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition-all hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-60 cursor-pointer min-h-[48px]"
              >
                <Mic className="h-4 w-4" />
                {connState === "connecting"
                  ? `Connecting to ${activePersonaDisplayName}...`
                  : `Talk with ${activePersonaDisplayName}`}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={togglePause}
                  aria-pressed={isPaused}
                  className={`inline-flex items-center gap-2 rounded-2xl border px-5 py-3 text-sm font-semibold transition-colors cursor-pointer min-h-[48px] ${
                    isPaused
                      ? "border-indigo-300 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  {isPaused ? (
                    <>
                      <Play className="h-4 w-4" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      Pause
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-pressed={isMuted}
                  className={`inline-flex items-center gap-2 rounded-2xl border px-5 py-3 text-sm font-semibold transition-colors cursor-pointer min-h-[48px] ${
                    isMuted
                      ? "border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  {isMuted ? (
                    <>
                      <MicOff className="h-4 w-4" />
                      Unmute
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      Mute Mic
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={endSession}
                  className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-rose-700 cursor-pointer min-h-[48px]"
                >
                  <PhoneOff className="h-4 w-4" />
                  End Call
                </button>
              </>
            )}
          </div>

          {errorMsg && (
            <div className="w-full flex items-start gap-2.5 rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/50 px-4 py-3 text-left text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Conversation Focus Selector (Live-Adjustable!) */}
          <div className="w-full pt-4 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2.5 text-left">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                What would feel most supportive right now?
              </span>
              {connState === "connected" && (
                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                  Updates live
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {FOCUS_OPTIONS.map((f) => {
                const active = modality === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleSelectModality(f.id)}
                    title={f.subtitle}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-800/65 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="block text-xs font-semibold leading-snug">
                      {f.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="w-full text-left text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Moodverse honors your context quietly ({latestMood}
            {todayUpdate ? ` · ${todayUpdate.sleepHours}h sleep` : ""}) in{" "}
            {activeLanguage.label}. Urgent crisis help:{" "}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              {activeLanguage.crisisHint}
            </strong>
            .
          </p>
        </div>

        {/* Right: Live Conversation Captions + Quiet Starters + Saved Notes */}
        <div className="lg:col-span-6 space-y-6">
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700/70 pb-3.5">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Live Conversation Captions
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time words between you and {activePersonaDisplayName} ({activeLanguage.native})
                </p>
              </div>
              <button
                type="button"
                disabled={transcript.length === 0 || savingNote || noteSaved}
                onClick={() => void handleSaveNote()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-45 whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                {noteSaved
                  ? "Saved to Notes"
                  : savingNote
                    ? "Saving..."
                    : "Save Session"}
              </button>
            </div>

            <div className="h-64 overflow-y-auto space-y-3 pr-1">
              {transcript.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center px-6 space-y-2">
                  <Sparkles className="h-5 w-5 text-indigo-400" />
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 max-w-xs">
                    Tap <strong className="font-semibold text-slate-700 dark:text-slate-200">Talk with {activePersonaDisplayName}</strong>{" "}
                    and they will greet you gently in {activeLanguage.label}. Live subtitles appear right here as you speak.
                  </p>
                </div>
              ) : (
                transcript.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-col ${
                      item.speaker === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <span className="mb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {item.speaker === "user" ? "You" : activePersonaDisplayName}
                    </span>
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed ${
                        item.speaker === "user"
                          ? "bg-indigo-600 text-white shadow-2xs"
                          : "bg-white/95 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-indigo-100 dark:border-slate-700 shadow-2xs"
                      }`}
                    >
                      {item.text}
                    </div>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Quiet Type-While-Listening Input + Persona Conversation Starters */}
            {connState === "connected" ? (
              <div className="space-y-2.5 border-t border-slate-200/70 dark:border-slate-700/70 pt-3.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendTextPrompt(whisperText);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={400}
                    value={whisperText}
                    onChange={(e) => setWhisperText(e.target.value)}
                    placeholder={`Or type a quiet note to ${activePersonaDisplayName}...`}
                    className="flex-1 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none min-h-[40px]"
                  />
                  <button
                    type="submit"
                    disabled={!whisperText.trim()}
                    aria-label="Send quiet note"
                    className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer min-h-[40px]"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  {activePersona.starters.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => sendTextPrompt(prompt)}
                      className="rounded-xl border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50/75 dark:bg-indigo-500/15 px-3 py-1.5 text-left text-[11px] font-medium text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
                    >
                      &ldquo;{prompt}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="border-t border-slate-200/70 dark:border-slate-700/70 pt-3.5 space-y-2">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Things you might share with {activePersonaDisplayName}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activePersona.starters.map((prompt, idx) => (
                    <span
                      key={idx}
                      className="rounded-xl bg-indigo-50/60 dark:bg-indigo-500/10 px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      &ldquo;{prompt}&rdquo;
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Saved Private Voice Reflections */}
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Saved Voice Reflections
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {savedSessions.length} saved
              </span>
            </div>

            {savedSessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                Whenever a conversation brings comfort or clarity, tap Save Session to keep it privately here.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {savedSessions.slice(0, 6).map((note) => (
                  <div
                    key={note.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {note.voiceName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDuration(note.durationSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(note.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap line-clamp-3">
                        {note.transcriptSummary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteSession(note.id)}
                      aria-label="Delete saved voice reflection"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
