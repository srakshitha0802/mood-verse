import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  Wind,
  Headphones,
  ScanFace,
  Mic,
  RotateCcw,
  AlertCircle,
  Brain,
} from "lucide-react";
import {
  ChatMessage,
  EmotionLabel,
  ModuleId,
  PsychologyModality,
} from "../types";
import { analyzeSentiment } from "../utils/sentimentAnalyzer";
import { authorizedFetch } from "../utils/authFetch";

interface AuraChatProps {
  userId: string;
  latestMood: EmotionLabel;
  onNavigate: (module: ModuleId) => void;
}

const CHAT_LENSES: Array<{ id: PsychologyModality; label: string }> = [
  { id: "empathetic", label: "Empathetic" },
  { id: "cbt", label: "CBT" },
  { id: "act", label: "ACT" },
  { id: "dbt", label: "DBT Grounding" },
  { id: "coaching", label: "Burnout Coach" },
];

const QUICK_PROMPTS = [
  "I'm stressed about upcoming exams and can't focus.",
  "Work burnout has left me completely drained this week.",
  "I feel lonely tonight and just need someone to listen.",
  "I have a tension headache and feel exhausted.",
  "Family expectations feel really heavy right now.",
];

const INITIAL_MESSAGE: ChatMessage = {
  id: "aura-welcome",
  role: "assistant",
  text: "Hi, I'm Aura—I'm really glad you stopped by. There's no pressure to have everything figured out here. Whether today felt heavy, noisy, or just quietly tiring, take your time and share whatever is on your heart.",
  timestamp: Date.now(),
  suggestedActions: [
    { label: "Take a Slow Breath", targetModule: "breathing" },
    { label: "Untangle a Thought", targetModule: "psychology" },
    { label: "Talk with Granny, Mom & More", targetModule: "voice" },
  ],
};

function buildSuggestedActions(
  text: string,
  emotion: EmotionLabel
): ChatMessage["suggestedActions"] {
  const lower = text.toLowerCase();
  const actions: NonNullable<ChatMessage["suggestedActions"]> = [];

  if (
    emotion === "Anxious" ||
    emotion === "Stressed" ||
    /panic|racing|overwhelmed|exam|spiral|worry/i.test(lower)
  ) {
    actions.push({ label: "CBT Thought Reframer", targetModule: "psychology" });
    actions.push({ label: "Guided Breathing", targetModule: "breathing" });
  }
  if (/headache|neck|shoulder|tired|exhausted|fatigue/i.test(lower)) {
    actions.push({ label: "Neck & Shoulder Stretch", targetModule: "care" });
  }
  if (
    emotion === "Burnout" ||
    /sleep|tired|drained|quiet|relax/i.test(lower)
  ) {
    actions.push({ label: "Ambient Soundscapes", targetModule: "soundscapes" });
  }
  if (
    emotion === "Sad" ||
    /lonely|alone|family|help|heavy/i.test(lower)
  ) {
    actions.push({
      label: "Open Mood Scanner",
      targetModule: "scanner",
    });
  }
  if (actions.length < 2) {
    actions.push({ label: "Talk with Voice Aura", targetModule: "voice" });
  }
  return actions.slice(0, 3);
}

export const AuraChat: React.FC<AuraChatProps> = ({
  userId,
  latestMood,
  onNavigate,
}) => {
  const storageKey = `moodverse_aura_chat_v2_${userId}`;
  const [modality, setModality] = useState<PsychologyModality>("empathetic");
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [INITIAL_MESSAGE];
  });
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // ignore
    }
    setMessages([INITIAL_MESSAGE]);
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore storage quota errors
    }
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending, storageKey]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isSending) return;

    setErrorMsg(null);
    const analysis = analyzeSentiment(text, latestMood);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text,
      timestamp: Date.now(),
      detectedEmotion: analysis.primaryEmotion,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setIsSending(true);

    try {
      const res = await authorizedFetch("/api/aura/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          currentMood: analysis.primaryEmotion,
          topicHint: analysis.detectedTopic ?? undefined,
          modality,
        }),
      });

      const rawBody = await res.text();
      let data: { reply?: string; error?: string } = {};
      try {
        data = rawBody ? (JSON.parse(rawBody) as typeof data) : {};
      } catch {
        // Non-JSON response (e.g., offline or gateway error)
      }

      if (!res.ok || !data.reply) {
        throw new Error(
          data.error || "Unable to reach Aura right now. Please try again."
        );
      }

      const assistantMsg: ChatMessage = {
        id: `aura-${Date.now()}`,
        role: "assistant",
        text: data.reply,
        timestamp: Date.now(),
        detectedEmotion: analysis.primaryEmotion,
        suggestedActions: buildSuggestedActions(text, analysis.primaryEmotion),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Aura couldn't respond right now. Please check your connection and try again.";
      setErrorMsg(msg);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleReset = () => {
    setMessages([INITIAL_MESSAGE]);
    setErrorMsg(null);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Gentle Written Companion · Quiet &amp; Unhurried
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Chat with Aura
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            A calm, judgment-free corner to vent, reflect, or softly untangle heavy
            thoughts at your own pace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("voice")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5" />
            Talk Out Loud
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-200 transition-colors hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Chat
          </button>
        </div>
      </div>

      {/* Main Chat Container */}
      <div className="glass-panel rounded-2xl flex flex-col h-[calc(100vh-250px)] min-h-[520px] max-h-[760px] overflow-hidden">
        {/* Psychology Lens + One-Tap Topics Bar */}
        <div className="border-b border-slate-200/70 dark:border-slate-700/70 bg-white/55 dark:bg-slate-900/50 px-5 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                Approach:
              </span>
              {CHAT_LENSES.map((lens) => (
                <button
                  key={lens.id}
                  type="button"
                  onClick={() => setModality(lens.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    modality === lens.id
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {lens.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              Quick topics:
            </span>
            {QUICK_PROMPTS.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isSending}
                onClick={() => void sendMessage(prompt)}
                className="rounded-lg border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-800 dark:text-indigo-200 transition-colors hover:bg-indigo-100/80 dark:hover:bg-indigo-500/25 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {idx === 0
                  ? "Exam stress"
                  : idx === 1
                    ? "Work burnout"
                    : idx === 2
                      ? "Feeling lonely"
                      : idx === 3
                        ? "Headache & fatigue"
                        : "Family pressure"}
              </button>
            ))}
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div className="mb-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {isUser ? "You" : "Aura"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {isUser && msg.detectedEmotion && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-indigo-600 dark:text-indigo-300">
                        {msg.detectedEmotion}
                      </span>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-white/95 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80 shadow-xs"
                  }`}
                >
                  {msg.text}
                </div>

                {!isUser && msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {msg.suggestedActions.map((act, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onNavigate(act.targetModule)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/85 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-indigo-300 dark:hover:border-indigo-500/60 hover:bg-indigo-50/70 dark:hover:bg-indigo-500/20 hover:text-indigo-800 dark:hover:text-indigo-200 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {act.targetModule === "breathing" && (
                          <Wind className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        )}
                        {act.targetModule === "psychology" && (
                          <Brain className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        )}
                        {act.targetModule === "soundscapes" && (
                          <Headphones className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        )}
                        {act.targetModule === "voice" && (
                          <Mic className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        )}
                        {act.targetModule === "scanner" && (
                          <ScanFace className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        )}
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {isSending && (
            <div className="flex flex-col items-start">
              <span className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                Aura is reflecting...
              </span>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-800/90 px-4 py-3.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.2s]" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.1s]" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce" />
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50/90 dark:bg-rose-500/15 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="flex-1">
                <p className="font-medium">Unable to reach Aura</p>
                <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </p>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200/70 dark:border-slate-700/70 bg-white/75 dark:bg-slate-900/70 p-4"
        >
          <div className="flex items-center gap-3">
            <input
              type="text"
              maxLength={3000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isSending}
              placeholder="Share what's on your mind..."
              className="flex-1 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-4 py-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Send
              <Send className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Current mood context:{" "}
              <strong className="font-medium text-slate-700 dark:text-slate-200">
                {latestMood}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate("scanner")}
              className="inline-flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer"
            >
              <ScanFace className="h-3.5 w-3.5" />
              Run a free AI Mood Scan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
