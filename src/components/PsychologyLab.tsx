import React, { useState } from "react";
import {
  Brain,
  Sparkles,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RotateCcw,
  ShieldCheck,
  ScanFace,
} from "lucide-react";
import { CbtReframe, ModuleId } from "../types";
import { playSoftChime } from "../utils/soundEngine";
import { authorizedFetch } from "../utils/authFetch";

interface PsychologyLabProps {
  reframes: CbtReframe[];
  onSaveReframe: (item: Omit<CbtReframe, "id" | "createdAt">) => Promise<void>;
  onDeleteReframe: (id: string) => Promise<void>;
  onNavigate: (module: ModuleId) => void;
}

type LabTab = "cbt" | "grounding" | "pulse";

const DISTORTIONS = [
  "Catastrophizing",
  "All-or-Nothing Thinking",
  "Mind Reading",
  "Fortune Telling",
  "Should Statements",
  "Emotional Reasoning",
  "Personalization",
  "Mental Filtering",
];

const GROUNDING_STEPS = [
  {
    count: 5,
    sense: "See",
    prompt: "Name 5 calm or neutral objects visible around you right now.",
    placeholder: "e.g., soft lamp glow, window frame, notebook...",
  },
  {
    count: 4,
    sense: "Feel",
    prompt: "Notice 4 physical sensations touching your body right now.",
    placeholder: "e.g., feet resting on the floor, cool desk edge, fabric on shoulders...",
  },
  {
    count: 3,
    sense: "Hear",
    prompt: "Listen gently for 3 distinct sounds near or far.",
    placeholder: "e.g., distant breeze, hum of the room, my own quiet breath...",
  },
  {
    count: 2,
    sense: "Smell",
    prompt: "Notice 2 subtle scents in the air (or recall 2 comforting scents).",
    placeholder: "e.g., fresh air, soap, coffee or tea...",
  },
  {
    count: 1,
    sense: "Taste",
    prompt: "Notice 1 taste in your mouth, or take a slow sip of water.",
    placeholder: "e.g., cool water, mint, neutral calm...",
  },
];

const PULSE_QUESTIONS = [
  "Over the past two weeks, how often have you felt nervous, anxious, or on edge?",
  "How often have you found it difficult to stop or control worrying?",
  "How often have you felt down, heavy-hearted, or discouraged?",
  "How often have you had little interest or energy in things you usually enjoy?",
];

const PULSE_CHOICES = [
  { label: "Not at all", score: 0 },
  { label: "Several days", score: 1 },
  { label: "More than half the days", score: 2 },
  { label: "Nearly every day", score: 3 },
];

export const PsychologyLab: React.FC<PsychologyLabProps> = ({
  reframes,
  onSaveReframe,
  onDeleteReframe,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<LabTab>("cbt");

  // CBT Thought Reframer state
  const [automaticThought, setAutomaticThought] = useState("");
  const [distortion, setDistortion] = useState(DISTORTIONS[0]);
  const [balancedThought, setBalancedThought] = useState("");
  const [groundingCue, setGroundingCue] = useState<string | null>(null);
  const [distressBefore, setDistressBefore] = useState(7);
  const [distressAfter, setDistressAfter] = useState(4);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // 5-4-3-2-1 Grounding state
  const [groundStep, setGroundStep] = useState(0);
  const [groundNotes, setGroundNotes] = useState<string[]>(["", "", "", "", ""]);
  const [groundDone, setGroundDone] = useState(false);

  // Wellness Pulse Self-Check state
  const [pulseAnswers, setPulseAnswers] = useState<Array<number | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [pulseSubmitted, setPulseSubmitted] = useState(false);

  const handleAskAuraReframe = async () => {
    if (!automaticThought.trim() || aiLoading) return;
    setAiError(null);
    setAiLoading(true);
    try {
      const res = await authorizedFetch("/api/aura/reframe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          automaticThought: automaticThought.trim(),
          selectedDistortion: distortion,
        }),
      });
      const rawBody = await res.text();
      let data: {
        detectedDistortion?: string;
        balancedThought?: string;
        groundingCue?: string;
        error?: string;
      } = {};
      try {
        data = rawBody ? (JSON.parse(rawBody) as typeof data) : {};
      } catch {
        // Non-JSON response
      }
      if (!res.ok || !data.balancedThought) {
        throw new Error(data.error || "Unable to generate a CBT reframe.");
      }
      if (data.detectedDistortion) setDistortion(data.detectedDistortion);
      setBalancedThought(data.balancedThought);
      setGroundingCue(data.groundingCue || null);
      setDistressAfter(Math.max(1, distressBefore - 3));
    } catch (err: unknown) {
      setAiError(
        err instanceof Error ? err.message : "Could not reach Aura Reframer."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveReframe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!automaticThought.trim() || !balancedThought.trim() || saving) return;
    setSaving(true);
    try {
      await onSaveReframe({
        automaticThought: automaticThought.trim(),
        distortion,
        balancedThought: balancedThought.trim(),
        distressBefore,
        distressAfter,
      });
      setAutomaticThought("");
      setBalancedThought("");
      setGroundingCue(null);
      setDistressBefore(7);
      setDistressAfter(4);
    } finally {
      setSaving(false);
    }
  };

  const pulseTotal = pulseAnswers.reduce<number>(
    (acc, val) => acc + (val ?? 0),
    0
  );
  const allPulseAnswered = pulseAnswers.every((v) => v !== null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Evidence-Based Psychology Toolkit · CBT, Grounding &amp; Self-Check
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Psychology Lab
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Practical, therapist-inspired worksheets to challenge anxious thinking traps,
            interrupt overwhelm, and check in with your emotional load.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/75 p-1 self-start sm:self-auto">
          {(
            [
              { id: "cbt", label: "CBT Thought Reframer" },
              { id: "grounding", label: "5-4-3-2-1 Grounding" },
              { id: "pulse", label: "Wellness Self-Check" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: CBT THOUGHT REFRAMER */}
      {activeTab === "cbt" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={(e) => void handleSaveReframe(e)}
            className="glass-panel rounded-2xl p-6 lg:col-span-6 space-y-5"
          >
            <div className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Guided CBT Thought Worksheet
              </h2>
            </div>

            <div>
              <label
                htmlFor="cbt-thought"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                1. What automatic stressful thought is running through your mind?
              </label>
              <textarea
                id="cbt-thought"
                rows={3}
                maxLength={1000}
                value={automaticThought}
                onChange={(e) => setAutomaticThought(e.target.value)}
                placeholder="e.g., If I stumble on one question tomorrow, everyone will think I'm incompetent..."
                className="mt-1.5 w-full resize-none rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="cbt-distortion"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                2. Spot the Thinking Trap (Cognitive Distortion)
              </label>
              <select
                id="cbt-distortion"
                value={distortion}
                onChange={(e) => setDistortion(e.target.value)}
                className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none"
              >
                {DISTORTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cbt-balanced"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  3. Realistic, Compassionate Counter-Thought
                </label>
                <button
                  type="button"
                  disabled={!automaticThought.trim() || aiLoading}
                  onClick={() => void handleAskAuraReframe()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-200 transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-500/30 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiLoading ? "Thinking..." : "Help Me Reframe with Aura"}
                </button>
              </div>
              <textarea
                id="cbt-balanced"
                rows={3}
                maxLength={1500}
                value={balancedThought}
                onChange={(e) => setBalancedThought(e.target.value)}
                placeholder="Write a fairer, evidence-based perspective—or let Aura suggest a starting point..."
                className="w-full resize-none rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
              {groundingCue && (
                <p className="rounded-xl bg-indigo-50/80 dark:bg-indigo-500/15 px-3.5 py-2 text-xs text-indigo-800 dark:text-indigo-200">
                  <strong className="font-semibold">Grounding cue: </strong>
                  {groundingCue}
                </p>
              )}
              {aiError && (
                <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{aiError}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Distress Before
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    {distressBefore}/10
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={distressBefore}
                  onChange={(e) => setDistressBefore(Number(e.target.value))}
                  className="calm-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Distress After
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {distressAfter}/10
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={distressAfter}
                  onChange={(e) => setDistressAfter(Number(e.target.value))}
                  className="calm-slider w-full"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!automaticThought.trim() || !balancedThought.trim() || saving}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving Reframe..." : "Save CBT Reframe"}
            </button>
          </form>

          {/* Saved CBT Reframes */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Your Saved Thought Reframes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {reframes.length} cognitive shifts recorded privately in your account
              </p>
            </div>

            {reframes.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Complete your first CBT thought reframe on the left to build a personal
                library of grounded perspectives.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {reframes.map((item) => {
                  const delta = item.distressBefore - item.distressAfter;
                  return (
                    <div key={item.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                            {item.distortion}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Distress {item.distressBefore} → {item.distressAfter}
                            {delta > 0 ? ` (-${delta})` : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteReframe(item.id)}
                          aria-label="Delete CBT reframe"
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                        &ldquo;{item.automaticThought}&rdquo;
                      </p>
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                        {item.balancedThought}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 5-4-3-2-1 SENSORY GROUNDING */}
      {activeTab === "grounding" && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 max-w-3xl space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200/70 dark:border-slate-700/70 pb-4">
            <div>
              <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                DBT &amp; Somatic Anxiety Interrupter
              </p>
              <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
                5-4-3-2-1 Sensory Grounding
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setGroundStep(0);
                setGroundNotes(["", "", "", "", ""]);
                setGroundDone(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
          </div>

          {groundDone ? (
            <div className="py-8 text-center space-y-4">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                You&apos;re anchored back in the present moment
              </h3>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Notice your shoulders softening and your breathing steadying. You can
                follow this with a brief voice talk with Aura or gentle breathing.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate("breathing")}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Continue with Breathing Studio
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("voice")}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Talk with Aura Voice
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Step progress bar */}
              <div className="grid grid-cols-5 gap-2">
                {GROUNDING_STEPS.map((st, idx) => (
                  <button
                    key={st.sense}
                    type="button"
                    onClick={() => setGroundStep(idx)}
                    className={`rounded-xl py-2 text-center text-xs font-semibold transition-colors cursor-pointer ${
                      idx === groundStep
                        ? "bg-indigo-600 text-white"
                        : idx < groundStep
                          ? "bg-indigo-100 dark:bg-indigo-500/25 text-indigo-800 dark:text-indigo-200"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {st.count} · {st.sense}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {GROUNDING_STEPS[groundStep].count} things you can{" "}
                  <span className="text-indigo-700 dark:text-indigo-300">
                    {GROUNDING_STEPS[groundStep].sense.toLowerCase()}
                  </span>
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {GROUNDING_STEPS[groundStep].prompt}
                </p>
                <textarea
                  rows={3}
                  value={groundNotes[groundStep]}
                  onChange={(e) => {
                    const next = [...groundNotes];
                    next[groundStep] = e.target.value;
                    setGroundNotes(next);
                  }}
                  placeholder={GROUNDING_STEPS[groundStep].placeholder}
                  className="w-full resize-none rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900/80 px-4 py-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Step {groundStep + 1} of 5 · Take one slow breath before continuing
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playSoftChime(440 + groundStep * 55, 0.7, 0.1);
                    if (groundStep < GROUNDING_STEPS.length - 1) {
                      setGroundStep((s) => s + 1);
                    } else {
                      setGroundDone(true);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  {groundStep < GROUNDING_STEPS.length - 1
                    ? "Next Sense"
                    : "Complete Grounding"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: WELLNESS PULSE SELF-CHECK */}
      {activeTab === "pulse" && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 max-w-3xl space-y-6">
          <div className="space-y-1.5 border-b border-slate-200/70 dark:border-slate-700/70 pb-4">
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              PHQ-2 &amp; GAD-2 Inspired Educational Reflection · 100% Private
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Two-Week Emotional Load Self-Check
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              This brief check helps you notice stress and low-mood patterns early. It is
              an educational self-reflection tool, not a clinical medical diagnosis.
            </p>
          </div>

          <div className="space-y-5">
            {PULSE_QUESTIONS.map((q, idx) => (
              <div key={idx} className="space-y-2.5">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {idx + 1}. {q}
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PULSE_CHOICES.map((ch) => {
                    const selected = pulseAnswers[idx] === ch.score;
                    return (
                      <button
                        key={ch.label}
                        type="button"
                        onClick={() => {
                          const next = [...pulseAnswers];
                          next[idx] = ch.score;
                          setPulseAnswers(next);
                          setPulseSubmitted(false);
                        }}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/75 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                        }`}
                      >
                        {ch.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
            <button
              type="button"
              disabled={!allPulseAnswered}
              onClick={() => setPulseSubmitted(true)}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              View Personalized Summary
            </button>
            <button
              type="button"
              onClick={() => {
                setPulseAnswers([null, null, null, null]);
                setPulseSubmitted(false);
              }}
              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Reset answers
            </button>
          </div>

          {pulseSubmitted && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/85 dark:bg-indigo-500/15 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-indigo-950 dark:text-indigo-100 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  {pulseTotal <= 3
                    ? "Mild / Steady Emotional Load"
                    : pulseTotal <= 7
                      ? "Moderate Emotional Stress Signals"
                      : "Elevated Emotional Weight — Extra Care Recommended"}
                </h3>
                <span className="font-mono text-xs font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                  Index {pulseTotal}/12
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {pulseTotal <= 3
                  ? "Your recent two weeks appear relatively steady. Sustaining daily habits, gratitude journaling, and short breathing pauses will help protect this balance."
                  : pulseTotal <= 7
                    ? "You've been carrying noticeable mental or emotional weight lately. Try combining CBT Thought Reframing with a daily 3-minute breathing reset or talking gently with Aura Voice."
                    : "You've been carrying a heavy emotional load across most days. You don't have to manage this alone—lean on trusted people around you, use free 24/7 crisis support (988) if needed, and pair daily soothing resets with Aura Voice or the Mood Scanner."}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate("voice")}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Talk with Aura Voice
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("scanner")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-white dark:bg-slate-900/75 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 cursor-pointer"
                >
                  <ScanFace className="h-3.5 w-3.5" />
                  Open Mood Scanner
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
