import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Sparkles,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Undo2,
  RotateCcw,
  Compass,
  BookOpen,
  Star,
  Plus,
  Check,
  ChevronRight,
  ChevronLeft,
  Sliders,
  X,
  Palette,
  Wand2,
} from "lucide-react";

const STORAGE_KEY = "lumina_loom_celestial_atlas_v1";

const CELESTIAL_NOTES = [
  261.63, 293.66, 329.63, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99,
  880.0, 987.77,
];

const STAR_HUES = [
  { id: "rose", name: "Rose Quartz", core: "#fff1f5", glow: "#ff85b3" },
  { id: "sapphire", name: "Ice Sapphire", core: "#f0f7ff", glow: "#84adeb" },
  { id: "amber", name: "Warm Amber", core: "#fffbeb", glow: "#fcd34d" },
  { id: "pearl", name: "Moonstone Pearl", core: "#ffffff", glow: "#e2e8f0" },
];

type SkyThemeId = "midnightRose" | "glacialAurora" | "solsticeAmber";

const SKY_THEMES: Record<
  SkyThemeId,
  {
    id: SkyThemeId;
    name: string;
    bgTop: string;
    bgMid: string;
    bgBottom: string;
    nebula1: string;
    nebula2: string;
    threadPrimary: string;
    threadHighlight: string;
    threadGlow: string;
    guideColor: string;
    silhouetteFill: string;
    silhouetteStroke: string;
  }
> = {
  midnightRose: {
    id: "midnightRose",
    name: "Midnight Rose",
    bgTop: "#120718",
    bgMid: "#1a0b1e",
    bgBottom: "#261132",
    nebula1: "rgba(255, 133, 179, 0.09)",
    nebula2: "rgba(168, 85, 247, 0.08)",
    threadPrimary: "#ff85b3",
    threadHighlight: "#fce7f3",
    threadGlow: "rgba(255, 133, 179, 0.55)",
    guideColor: "rgba(252, 231, 243, 0.16)",
    silhouetteFill: "rgba(255, 133, 179, 0.10)",
    silhouetteStroke: "rgba(252, 231, 243, 0.35)",
  },
  glacialAurora: {
    id: "glacialAurora",
    name: "Glacial Aurora",
    bgTop: "#050d1f",
    bgMid: "#091936",
    bgBottom: "#0f2852",
    nebula1: "rgba(132, 173, 235, 0.11)",
    nebula2: "rgba(56, 189, 248, 0.08)",
    threadPrimary: "#84adeb",
    threadHighlight: "#d3e5fd",
    threadGlow: "rgba(132, 173, 235, 0.55)",
    guideColor: "rgba(211, 229, 253, 0.16)",
    silhouetteFill: "rgba(132, 173, 235, 0.11)",
    silhouetteStroke: "rgba(211, 229, 253, 0.36)",
  },
  solsticeAmber: {
    id: "solsticeAmber",
    name: "Solstice Amber",
    bgTop: "#140c1c",
    bgMid: "#1e1428",
    bgBottom: "#2e1d36",
    nebula1: "rgba(252, 211, 77, 0.09)",
    nebula2: "rgba(244, 114, 182, 0.07)",
    threadPrimary: "#fcd34d",
    threadHighlight: "#fef3c7",
    threadGlow: "rgba(252, 211, 77, 0.55)",
    guideColor: "rgba(254, 243, 199, 0.16)",
    silhouetteFill: "rgba(252, 211, 77, 0.10)",
    silhouetteStroke: "rgba(254, 243, 199, 0.35)",
  },
};

interface BlueprintStar {
  id: number;
  x: number;
  y: number;
  note: number;
  hue: string;
}

interface ConstellationBlueprint {
  id: string;
  name: string;
  subtitle: string;
  lore: string;
  stars: BlueprintStar[];
  edges: Array<[number, number]>;
  silhouette: Array<[number, number]>;
}

interface SavedFreeformConstellation {
  id: string;
  name: string;
  stars: BlueprintStar[];
  edges: Array<[number, number]>;
  date: string;
}

const CONSTELLATIONS: ConstellationBlueprint[] = [
  {
    id: "celestial_diamond",
    name: "Starlight Compass",
    subtitle: "First Light of Dusk",
    lore: "A quiet four-pointed beacon guiding wandering travelers across the velvet horizon.",
    stars: [
      { id: 0, x: 0, y: -0.62, note: 6, hue: "pearl" },
      { id: 1, x: 0.54, y: 0, note: 4, hue: "rose" },
      { id: 2, x: 0, y: 0.62, note: 2, hue: "pearl" },
      { id: 3, x: -0.54, y: 0, note: 4, hue: "sapphire" },
      { id: 4, x: 0, y: 0, note: 8, hue: "amber" },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4]],
    silhouette: [[0, -0.62], [0.54, 0], [0, 0.62], [-0.54, 0]],
  },
  {
    id: "crescent_lute",
    name: "Moonlit Crescent",
    subtitle: "Song of the Silver Tide",
    lore: "Curved like an ancient celestial harp, its strings hum whenever solar winds drift past.",
    stars: [
      { id: 0, x: 0.24, y: -0.68, note: 9, hue: "pearl" },
      { id: 1, x: -0.22, y: -0.45, note: 7, hue: "sapphire" },
      { id: 2, x: -0.42, y: 0, note: 5, hue: "pearl" },
      { id: 3, x: -0.22, y: 0.45, note: 3, hue: "sapphire" },
      { id: 4, x: 0.24, y: 0.68, note: 1, hue: "pearl" },
      { id: 5, x: -0.05, y: 0.24, note: 4, hue: "rose" },
      { id: 6, x: -0.14, y: 0, note: 6, hue: "amber" },
      { id: 7, x: -0.05, y: -0.24, note: 8, hue: "rose" },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]],
    silhouette: [[0.24, -0.68], [-0.22, -0.45], [-0.42, 0], [-0.22, 0.45], [0.24, 0.68], [-0.05, 0.24], [-0.14, 0], [-0.05, -0.24]],
  },
  {
    id: "lotus_bloom",
    name: "Nebula Lotus",
    subtitle: "Blossom of Stillness",
    lore: "Petals of folded starlight open slowly at midnight, releasing peaceful dreams into the ether.",
    stars: [
      { id: 0, x: 0, y: 0.35, note: 0, hue: "amber" },
      { id: 1, x: 0, y: -0.62, note: 8, hue: "rose" },
      { id: 2, x: -0.34, y: -0.18, note: 5, hue: "pearl" },
      { id: 3, x: 0.34, y: -0.18, note: 5, hue: "pearl" },
      { id: 4, x: -0.66, y: 0.12, note: 3, hue: "rose" },
      { id: 5, x: 0.66, y: 0.12, note: 3, hue: "rose" },
      { id: 6, x: -0.32, y: 0.56, note: 2, hue: "sapphire" },
      { id: 7, x: 0.32, y: 0.56, note: 2, hue: "sapphire" },
    ],
    edges: [[0, 2], [2, 1], [1, 3], [3, 0], [0, 4], [4, 2], [0, 5], [5, 3], [0, 6], [6, 4], [0, 7], [7, 5]],
    silhouette: [[0, 0.58], [-0.32, 0.56], [-0.66, 0.12], [-0.34, -0.18], [0, -0.62], [0.34, -0.18], [0.66, 0.12], [0.32, 0.56]],
  },
  {
    id: "origami_crane",
    name: "Astral Crane",
    subtitle: "Messenger of Peace",
    lore: "Folded from silver twilight, this celestial bird glides effortlessly between distant galaxies.",
    stars: [
      { id: 0, x: -0.72, y: -0.15, note: 9, hue: "pearl" },
      { id: 1, x: -0.45, y: -0.24, note: 7, hue: "amber" },
      { id: 2, x: -0.24, y: 0.12, note: 4, hue: "rose" },
      { id: 3, x: 0.04, y: -0.66, note: 10, hue: "sapphire" },
      { id: 4, x: 0.16, y: 0.06, note: 5, hue: "pearl" },
      { id: 5, x: 0.02, y: 0.62, note: 2, hue: "sapphire" },
      { id: 6, x: 0.44, y: 0.16, note: 3, hue: "rose" },
      { id: 7, x: 0.74, y: -0.44, note: 8, hue: "pearl" },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 4], [2, 5], [5, 4], [4, 6], [6, 7]],
    silhouette: [[-0.72, -0.15], [-0.45, -0.24], [-0.24, 0.12], [0.02, 0.62], [0.16, 0.06], [0.44, 0.16], [0.74, -0.44], [0.32, -0.05], [0.04, -0.66]],
  },
  {
    id: "celestial_fox",
    name: "Kitsune of Aurora",
    subtitle: "Guardian of Twilight",
    lore: "A gentle spirit fox whose luminous tail paints ribbons of aurora across the polar sky.",
    stars: [
      { id: 0, x: 0, y: 0.48, note: 2, hue: "amber" },
      { id: 1, x: -0.38, y: 0.08, note: 4, hue: "rose" },
      { id: 2, x: 0.38, y: 0.08, note: 4, hue: "rose" },
      { id: 3, x: -0.52, y: -0.56, note: 8, hue: "pearl" },
      { id: 4, x: -0.16, y: -0.24, note: 6, hue: "amber" },
      { id: 5, x: 0.16, y: -0.24, note: 6, hue: "amber" },
      { id: 6, x: 0.52, y: -0.56, note: 8, hue: "pearl" },
      { id: 7, x: 0, y: 0.08, note: 7, hue: "sapphire" },
    ],
    edges: [[0, 1], [1, 3], [3, 4], [4, 5], [5, 6], [6, 2], [2, 0], [1, 7], [2, 7], [4, 7], [5, 7], [0, 7]],
    silhouette: [[0, 0.48], [-0.38, 0.08], [-0.52, -0.56], [-0.16, -0.24], [0.16, -0.24], [0.52, -0.56], [0.38, 0.08]],
  },
  {
    id: "snow_owl",
    name: "Stargazer Owl",
    subtitle: "Watcher of the Quiet Hours",
    lore: "Perched upon an invisible branch of stardust, seeing clarity through the deepest night.",
    stars: [
      { id: 0, x: -0.34, y: -0.56, note: 8, hue: "pearl" },
      { id: 1, x: 0, y: -0.38, note: 6, hue: "amber" },
      { id: 2, x: 0.34, y: -0.56, note: 8, hue: "pearl" },
      { id: 3, x: -0.22, y: -0.22, note: 7, hue: "sapphire" },
      { id: 4, x: 0.22, y: -0.22, note: 7, hue: "sapphire" },
      { id: 5, x: 0, y: -0.06, note: 5, hue: "amber" },
      { id: 6, x: -0.44, y: 0.16, note: 3, hue: "rose" },
      { id: 7, x: 0.44, y: 0.16, note: 3, hue: "rose" },
      { id: 8, x: 0, y: 0.62, note: 1, hue: "pearl" },
    ],
    edges: [[0, 1], [1, 2], [0, 3], [3, 1], [1, 4], [4, 2], [3, 5], [4, 5], [3, 6], [4, 7], [6, 8], [7, 8], [5, 8]],
    silhouette: [[-0.34, -0.56], [0, -0.38], [0.34, -0.56], [0.44, 0.16], [0, 0.62], [-0.44, 0.16]],
  },
  {
    id: "sacred_hexagram",
    name: "Harmonic Mandala",
    subtitle: "Sacred Symmetry",
    lore: "Interlocking triangles of dawn and dusk balanced in effortless celestial harmony.",
    stars: [
      { id: 0, x: 0, y: -0.68, note: 9, hue: "amber" },
      { id: 1, x: 0.58, y: 0.34, note: 5, hue: "rose" },
      { id: 2, x: -0.58, y: 0.34, note: 5, hue: "rose" },
      { id: 3, x: 0, y: 0.68, note: 2, hue: "sapphire" },
      { id: 4, x: 0.58, y: -0.34, note: 7, hue: "pearl" },
      { id: 5, x: -0.58, y: -0.34, note: 7, hue: "pearl" },
      { id: 6, x: 0, y: 0, note: 11, hue: "amber" },
    ],
    edges: [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3], [0, 6], [3, 6]],
    silhouette: [[0, -0.68], [0.58, -0.34], [0.58, 0.34], [0, 0.68], [-0.58, 0.34], [-0.58, -0.34]],
  },
  {
    id: "spiral_galaxy",
    name: "Andromeda Spiral",
    subtitle: "Infinite Stardust",
    lore: "A swirling river of a billion quiet suns rotating in slow, hypnotic grace.",
    stars: [
      { id: 0, x: 0, y: 0, note: 6, hue: "amber" },
      { id: 1, x: 0.18, y: -0.14, note: 7, hue: "pearl" },
      { id: 2, x: 0.42, y: 0.06, note: 8, hue: "rose" },
      { id: 3, x: 0.34, y: 0.44, note: 9, hue: "sapphire" },
      { id: 4, x: -0.14, y: 0.64, note: 10, hue: "pearl" },
      { id: 5, x: -0.18, y: 0.14, note: 5, hue: "pearl" },
      { id: 6, x: -0.42, y: -0.06, note: 4, hue: "rose" },
      { id: 7, x: -0.34, y: -0.44, note: 3, hue: "sapphire" },
      { id: 8, x: 0.14, y: -0.64, note: 2, hue: "pearl" },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8]],
    silhouette: [[0.14, -0.64], [0.42, 0.06], [0.34, 0.44], [-0.14, 0.64], [-0.42, -0.06], [-0.34, -0.44]],
  },
];

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

class LuminaAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicVol = 0.6;
  private padVol = 0.45;
  private padGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private initialized = false;

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.updatePadVolume();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      const freqs = [87.31, 130.81, 220.0, 329.63];
      this.padFilter = this.ctx.createBiquadFilter();
      this.padFilter.type = "lowpass";
      this.padFilter.frequency.value = 340;
      this.padFilter.Q.value = 0.8;

      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = this.muted ? 0 : this.padVol * 0.055;

      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.padFilter) return;
        const osc = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 4;
        subGain.gain.value = idx === 0 ? 0.42 : 0.22;
        osc.connect(subGain);
        subGain.connect(this.padFilter);
        osc.start();
      });

      this.padFilter.connect(this.padGain);
      this.padGain.connect(this.ctx.destination);
      this.initialized = true;
    } catch {
      // ignore
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === "running") {
      this.ctx.suspend().catch(() => {});
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.updatePadVolume();
  }

  setVolumes(musicVol: number, padVol: number) {
    this.musicVol = musicVol;
    this.padVol = padVol;
    this.updatePadVolume();
  }

  updatePadVolume() {
    if (!this.initialized || !this.ctx || !this.padGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0.0001 : Math.max(0.0001, this.padVol * 0.055);
    this.padGain.gain.setTargetAtTime(target, now, 0.25);
  }

  pluckNote(noteIndex = 0, velocity = 0.75) {
    if (this.muted || this.musicVol <= 0.01) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const freq = CELESTIAL_NOTES[Math.abs(noteIndex) % CELESTIAL_NOTES.length];
      const fundamental = this.ctx.createOscillator();
      const shimmer = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const shimmerGain = this.ctx.createGain();

      fundamental.type = "sine";
      fundamental.frequency.setValueAtTime(freq, now);
      shimmer.type = "triangle";
      shimmer.frequency.setValueAtTime(freq * 2.0, now);
      shimmerGain.gain.setValueAtTime(0.18, now);
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

      const peak = this.musicVol * 0.14 * Math.max(0.25, Math.min(1.0, velocity));
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

      fundamental.connect(env);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(env);
      env.connect(this.ctx.destination);

      fundamental.start(now);
      shimmer.start(now);
      fundamental.stop(now + 2.3);
      shimmer.stop(now + 2.3);
    } catch {
      // ignore
    }
  }

  playAwakeningArpeggio() {
    if (this.muted || this.musicVol <= 0.01) return;
    this.init();
    const notes = [0, 2, 4, 5, 6, 8, 9, 11];
    notes.forEach((n, idx) => {
      window.setTimeout(() => {
        this.pluckNote(n, 0.85);
      }, idx * 115);
    });
  }
}

const luminaAudio = new LuminaAudioEngine();

export const LuminaLoom: React.FC<{ isFullscreen?: boolean }> = ({
  isFullscreen = false,
}) => {
  const [mode, setMode] = useState<"guided" | "freeform">("guided");
  const [constellationIdx, setConstellationIdx] = useState(0);
  const [themeId, setThemeId] = useState<SkyThemeId>("midnightRose");
  const [showGuides, setShowGuides] = useState(true);
  const [zenHideUI, setZenHideUI] = useState(false);

  const [showAtlas, setShowAtlas] = useState(false);
  const [showAudioPanel, setShowAudioPanel] = useState(false);
  const [unlockedIds, setUnlockedIds] = useState<string[]>([]);
  const [savedFreeform, setSavedFreeform] = useState<SavedFreeformConstellation[]>([]);
  const [freeformTitle, setFreeformTitle] = useState("");
  const [activeHueId, setActiveHueId] = useState("rose");

  const [muted, setMuted] = useState(false);
  const [musicVol, setMusicVol] = useState(0.65);
  const [padVol, setPadVol] = useState(0.45);

  const [statusUI, setStatusUI] = useState({
    connectedCount: 0,
    totalRequired: 8,
    awakened: false,
    canUndo: false,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simRef = useRef({
    stars: [] as Array<{
      id: number;
      normX: number;
      normY: number;
      x: number;
      y: number;
      note: number;
      hue: string;
      pulse: number;
      bloom: number;
    }>,
    connections: [] as Array<{
      a: number;
      b: number;
      pluckAmp: number;
      pluckPhase: number;
      shimmer: number;
    }>,
    ripples: [] as Array<{ x: number; y: number; r: number; maxR: number; alpha: number; color: string }>,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; size: number; life: number; maxLife: number; color: string }>,
    bgStars: [] as Array<{ nx: number; ny: number; size: number; phase: number; speed: number; tint: string }>,
    shootingStars: [] as Array<{ x: number; y: number; vx: number; vy: number; life: number; maxLife: number }>,
    dragFromId: null as number | null,
    pointer: { x: null as number | null, y: null as number | null, down: false },
    hoveredStarId: null as number | null,
    lastStrumEdge: null as string | null,
    awakened: false,
    awakeningProgress: 0,
  });

  useEffect(() => {
    return () => {
      luminaAudio.suspend();
    };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          unlockedIds?: string[];
          savedFreeform?: SavedFreeformConstellation[];
        };
        if (Array.isArray(parsed.unlockedIds)) setUnlockedIds(parsed.unlockedIds);
        if (Array.isArray(parsed.savedFreeform)) setSavedFreeform(parsed.savedFreeform);
      }
    } catch {
      // ignore
    }
  }, []);

  const persistAtlas = useCallback(
    (nextUnlocked: string[], nextFreeform: SavedFreeformConstellation[]) => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ unlockedIds: nextUnlocked, savedFreeform: nextFreeform })
        );
      } catch {
        // ignore
      }
    },
    []
  );

  const loadPattern = useCallback((targetMode: "guided" | "freeform", idx: number) => {
    const sim = simRef.current;
    sim.connections = [];
    sim.ripples = [];
    sim.dragFromId = null;
    sim.awakened = false;
    sim.awakeningProgress = 0;

    if (targetMode === "guided") {
      const blueprint = CONSTELLATIONS[idx % CONSTELLATIONS.length];
      sim.stars = blueprint.stars.map((s) => ({
        id: s.id,
        normX: s.x,
        normY: s.y,
        x: 0,
        y: 0,
        note: s.note,
        hue: s.hue,
        pulse: Math.random() * Math.PI * 2,
        bloom: 0,
      }));
      setStatusUI({
        connectedCount: 0,
        totalRequired: blueprint.edges.length,
        awakened: false,
        canUndo: false,
      });
    } else {
      const starter = [
        { id: 0, normX: -0.22, normY: -0.18, note: 4, hue: "rose" },
        { id: 1, normX: 0.22, normY: -0.18, note: 6, hue: "sapphire" },
        { id: 2, normX: 0.3, normY: 0.2, note: 8, hue: "amber" },
        { id: 3, normX: 0, normY: 0.36, note: 5, hue: "pearl" },
        { id: 4, normX: -0.3, normY: 0.2, note: 2, hue: "rose" },
      ];
      sim.stars = starter.map((s) => ({
        ...s,
        x: 0,
        y: 0,
        pulse: Math.random() * Math.PI * 2,
        bloom: 0.4,
      }));
      setStatusUI({
        connectedCount: 0,
        totalRequired: 0,
        awakened: false,
        canUndo: false,
      });
    }
  }, []);

  useEffect(() => {
    loadPattern(mode, constellationIdx);
  }, [mode, constellationIdx, loadPattern]);

  const toggleMute = useCallback(() => {
    luminaAudio.init();
    setMuted((prev) => {
      const next = !prev;
      luminaAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleVolumeUpdate = (nextMusic: number, nextPad: number) => {
    luminaAudio.init();
    setMusicVol(nextMusic);
    setPadVol(nextPad);
    luminaAudio.setVolumes(nextMusic, nextPad);
  };

  const handleUndo = useCallback(() => {
    const sim = simRef.current;
    if (sim.connections.length > 0) {
      sim.connections.pop();
      sim.awakened = false;
      sim.awakeningProgress = 0;
      luminaAudio.pluckNote(2, 0.4);
      const blueprint = CONSTELLATIONS[constellationIdx];
      setStatusUI({
        connectedCount: sim.connections.length,
        totalRequired: mode === "guided" ? blueprint.edges.length : 0,
        awakened: false,
        canUndo: sim.connections.length > 0 || (mode === "freeform" && sim.stars.length > 0),
      });
    } else if (mode === "freeform" && sim.stars.length > 0) {
      sim.stars.pop();
      luminaAudio.pluckNote(0, 0.35);
      setStatusUI((prev) => ({ ...prev, canUndo: sim.stars.length > 0 }));
    }
  }, [constellationIdx, mode]);

  const handleResetPattern = useCallback(() => {
    luminaAudio.init();
    luminaAudio.pluckNote(1, 0.45);
    if (mode === "guided") {
      loadPattern("guided", constellationIdx);
    } else {
      simRef.current.stars = [];
      simRef.current.connections = [];
      simRef.current.awakened = false;
      simRef.current.awakeningProgress = 0;
      setStatusUI({ connectedCount: 0, totalRequired: 0, awakened: false, canUndo: false });
    }
  }, [mode, constellationIdx, loadPattern]);

  const handleSaveFreeformConstellation = () => {
    const sim = simRef.current;
    if (sim.stars.length < 2) return;
    const title = freeformTitle.trim() || `Custom Starlight #${savedFreeform.length + 1}`;
    const entry: SavedFreeformConstellation = {
      id: `custom_${Date.now()}`,
      name: title,
      stars: sim.stars.map((s) => ({
        id: s.id,
        x: s.normX,
        y: s.normY,
        note: s.note,
        hue: s.hue,
      })),
      edges: sim.connections.map((c) => [c.a, c.b]),
      date: new Date().toLocaleDateString(),
    };
    const nextList = [entry, ...savedFreeform].slice(0, 12);
    setSavedFreeform(nextList);
    persistAtlas(unlockedIds, nextList);
    setFreeformTitle("");
    sim.awakened = true;
    luminaAudio.playAwakeningArpeggio();
  };

  const emitStarBloom = useCallback((x: number, y: number, color: string, count = 14) => {
    const sim = simRef.current;
    sim.ripples.push({ x, y, r: 6, maxR: 110, alpha: 0.75, color });
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 25 + Math.random() * 65;
      sim.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.5 + Math.random() * 2.5,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2,
        color,
      });
    }
  }, []);

  const tryConnectStars = useCallback(
    (idA: number | null, idB: number | null) => {
      if (idA === null || idB === null || idA === idB) return false;
      const sim = simRef.current;
      const key = edgeKey(idA, idB);

      const existing = sim.connections.find((c) => edgeKey(c.a, c.b) === key);
      if (existing) {
        existing.pluckAmp = 14;
        existing.pluckPhase = 0;
        const starB = sim.stars.find((s) => s.id === idB);
        if (starB) luminaAudio.pluckNote(starB.note, 0.55);
        return false;
      }

      const starA = sim.stars.find((s) => s.id === idA);
      const starB = sim.stars.find((s) => s.id === idB);
      if (!starA || !starB) return false;

      if (mode === "guided") {
        const blueprint = CONSTELLATIONS[constellationIdx];
        const validEdge = blueprint.edges.some(([ea, eb]) => edgeKey(ea, eb) === key);
        if (!validEdge) {
          luminaAudio.pluckNote(0, 0.25);
          return false;
        }

        sim.connections.push({ a: idA, b: idB, pluckAmp: 18, pluckPhase: 0, shimmer: 1.0 });
        starA.bloom = 1.0;
        starB.bloom = 1.0;
        luminaAudio.pluckNote(starB.note, 0.85);
        emitStarBloom(starB.x, starB.y, SKY_THEMES[themeId].threadHighlight, 16);

        const isComplete = sim.connections.length >= blueprint.edges.length;
        if (isComplete && !sim.awakened) {
          sim.awakened = true;
          luminaAudio.playAwakeningArpeggio();
          sim.stars.forEach((st) => {
            st.bloom = 1.2;
            emitStarBloom(st.x, st.y, SKY_THEMES[themeId].threadPrimary, 10);
          });

          setUnlockedIds((prev) => {
            if (prev.includes(blueprint.id)) return prev;
            const updated = [...prev, blueprint.id];
            persistAtlas(updated, savedFreeform);
            return updated;
          });
        }

        setStatusUI({
          connectedCount: sim.connections.length,
          totalRequired: blueprint.edges.length,
          awakened: isComplete,
          canUndo: sim.connections.length > 0,
        });
        return true;
      } else {
        sim.connections.push({ a: idA, b: idB, pluckAmp: 18, pluckPhase: 0, shimmer: 1.0 });
        starA.bloom = 1.0;
        starB.bloom = 1.0;
        luminaAudio.pluckNote(starB.note, 0.8);
        emitStarBloom(starB.x, starB.y, SKY_THEMES[themeId].threadHighlight, 14);
        setStatusUI({
          connectedCount: sim.connections.length,
          totalRequired: 0,
          awakened: false,
          canUndo: true,
        });
        return true;
      }
    },
    [mode, constellationIdx, themeId, emitStarBloom, persistAtlas, savedFreeform]
  );

  useEffect(() => {
    let animId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const timeSec = now / 1000;

      const canvas = canvasRef.current;
      const sim = simRef.current;
      const theme = SKY_THEMES[themeId];

      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const rect = canvas.getBoundingClientRect();
          const width = Math.max(320, rect.width);
          const height = Math.max(420, rect.height);

          if (
            canvas.width !== Math.round(width * dpr) ||
            canvas.height !== Math.round(height * dpr)
          ) {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
          }

          if (sim.bgStars.length === 0) {
            for (let i = 0; i < 160; i++) {
              sim.bgStars.push({
                nx: Math.random(),
                ny: Math.random(),
                size: 0.6 + Math.random() * 1.8,
                phase: Math.random() * Math.PI * 2,
                speed: 0.8 + Math.random() * 2.2,
                tint: i % 5 === 0 ? "#fce7f3" : i % 7 === 0 ? "#d3e5fd" : "#ffffff",
              });
            }
          }

          if (Math.random() < dt * 0.22 && sim.shootingStars.length < 2) {
            sim.shootingStars.push({
              x: width * (0.15 + Math.random() * 0.7),
              y: height * (0.06 + Math.random() * 0.28),
              vx: (Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 140),
              vy: 90 + Math.random() * 75,
              life: 0.85,
              maxLife: 0.85,
            });
          }

          const stageRadius = Math.min(width * 0.42, height * 0.34);
          const centerX = width * 0.5;
          const centerY = height * 0.49;

          sim.stars.forEach((s) => {
            s.x = centerX + s.normX * stageRadius;
            s.y = centerY + s.normY * stageRadius;
            s.pulse += dt * 2.4;
            if (s.bloom > 0) s.bloom = Math.max(0, s.bloom - dt * 0.85);
          });

          sim.connections.forEach((c) => {
            if (c.pluckAmp > 0.05) {
              c.pluckPhase += dt * 28;
              c.pluckAmp *= Math.pow(0.06, dt);
            } else {
              c.pluckAmp = 0;
            }
            if (c.shimmer > 0) c.shimmer = Math.max(0, c.shimmer - dt * 0.9);
          });

          if (sim.awakened && sim.awakeningProgress < 1) {
            sim.awakeningProgress = Math.min(1, sim.awakeningProgress + dt * 0.65);
          }

          sim.ripples.forEach((r) => {
            r.r += 75 * dt;
            r.alpha = Math.max(0, 0.72 * (1 - r.r / r.maxR));
          });
          sim.ripples = sim.ripples.filter((r) => r.r < r.maxR);

          sim.particles.forEach((p) => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= Math.pow(0.25, dt);
            p.vy *= Math.pow(0.25, dt);
            p.life -= dt;
          });
          sim.particles = sim.particles.filter((p) => p.life > 0);

          sim.shootingStars.forEach((ss) => {
            ss.x += ss.vx * dt;
            ss.y += ss.vy * dt;
            ss.life -= dt;
          });
          sim.shootingStars = sim.shootingStars.filter((ss) => ss.life > 0);

          ctx.save();
          ctx.scale(dpr, dpr);

          const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
          skyGrad.addColorStop(0, theme.bgTop);
          skyGrad.addColorStop(0.55, theme.bgMid);
          skyGrad.addColorStop(1, theme.bgBottom);
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, width, height);

          const neb1 = ctx.createRadialGradient(
            width * 0.32 + Math.sin(timeSec * 0.15) * 35,
            height * 0.38,
            20,
            width * 0.32,
            height * 0.38,
            Math.max(width, height) * 0.45
          );
          neb1.addColorStop(0, theme.nebula1);
          neb1.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = neb1;
          ctx.fillRect(0, 0, width, height);

          const neb2 = ctx.createRadialGradient(
            width * 0.7 + Math.cos(timeSec * 0.12) * 35,
            height * 0.62,
            20,
            width * 0.7,
            height * 0.62,
            Math.max(width, height) * 0.42
          );
          neb2.addColorStop(0, theme.nebula2);
          neb2.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = neb2;
          ctx.fillRect(0, 0, width, height);

          sim.bgStars.forEach((bs) => {
            const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * bs.speed + bs.phase));
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = bs.tint;
            ctx.beginPath();
            ctx.arc(bs.nx * width, bs.ny * height, bs.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          });

          sim.shootingStars.forEach((ss) => {
            const ratio = ss.life / ss.maxLife;
            ctx.save();
            ctx.globalAlpha = Math.sin(ratio * Math.PI) * 0.75;
            const tailGrad = ctx.createLinearGradient(
              ss.x,
              ss.y,
              ss.x - ss.vx * 0.22,
              ss.y - ss.vy * 0.22
            );
            tailGrad.addColorStop(0, "#ffffff");
            tailGrad.addColorStop(1, "rgba(255,255,255,0)");
            ctx.strokeStyle = tailGrad;
            ctx.lineWidth = 2;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(ss.x, ss.y);
            ctx.lineTo(ss.x - ss.vx * 0.22, ss.y - ss.vy * 0.22);
            ctx.stroke();
            ctx.restore();
          });

          if (mode === "guided" && sim.awakeningProgress > 0) {
            const blueprint = CONSTELLATIONS[constellationIdx];
            if (blueprint && blueprint.silhouette) {
              ctx.save();
              ctx.globalAlpha = sim.awakeningProgress;
              ctx.fillStyle = theme.silhouetteFill;
              ctx.strokeStyle = theme.silhouetteStroke;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              blueprint.silhouette.forEach(([nx, ny], idx) => {
                const sx = centerX + nx * stageRadius;
                const sy = centerY + ny * stageRadius;
                if (idx === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
              });
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
          }

          if (mode === "guided" && showGuides && !sim.awakened) {
            const blueprint = CONSTELLATIONS[constellationIdx];
            ctx.save();
            ctx.strokeStyle = theme.guideColor;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 7]);
            blueprint.edges.forEach(([ea, eb]) => {
              const alreadyConnected = sim.connections.some(
                (c) => edgeKey(c.a, c.b) === edgeKey(ea, eb)
              );
              if (alreadyConnected) return;
              const sa = sim.stars.find((s) => s.id === ea);
              const sb = sim.stars.find((s) => s.id === eb);
              if (!sa || !sb) return;
              ctx.beginPath();
              ctx.moveTo(sa.x, sa.y);
              ctx.lineTo(sb.x, sb.y);
              ctx.stroke();
            });
            ctx.restore();
          }

          sim.connections.forEach((c) => {
            const sa = sim.stars.find((s) => s.id === c.a);
            const sb = sim.stars.find((s) => s.id === c.b);
            if (!sa || !sb) return;

            const mx = (sa.x + sb.x) * 0.5;
            const my = (sa.y + sb.y) * 0.5;
            const dx = sb.x - sa.x;
            const dy = sb.y - sa.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const nx = -dy / len;
            const ny = dx / len;
            const offset = Math.sin(c.pluckPhase) * c.pluckAmp;
            const ctrlX = mx + nx * offset;
            const ctrlY = my + ny * offset;

            ctx.save();
            ctx.strokeStyle = theme.threadGlow;
            ctx.lineWidth = sim.awakened ? 7 : 5 + c.shimmer * 3;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(sa.x, sa.y);
            ctx.quadraticCurveTo(ctrlX, ctrlY, sb.x, sb.y);
            ctx.stroke();

            ctx.strokeStyle = sim.awakened ? "#ffffff" : theme.threadHighlight;
            ctx.lineWidth = sim.awakened ? 2.6 : 2.0;
            ctx.beginPath();
            ctx.moveTo(sa.x, sa.y);
            ctx.quadraticCurveTo(ctrlX, ctrlY, sb.x, sb.y);
            ctx.stroke();
            ctx.restore();
          });

          if (sim.dragFromId !== null && sim.pointer.x !== null && sim.pointer.y !== null) {
            const fromStar = sim.stars.find((s) => s.id === sim.dragFromId);
            if (fromStar) {
              const snapStar =
                sim.hoveredStarId !== null && sim.hoveredStarId !== sim.dragFromId
                  ? sim.stars.find((s) => s.id === sim.hoveredStarId)
                  : null;
              const targetX = snapStar ? snapStar.x : sim.pointer.x;
              const targetY = snapStar ? snapStar.y : sim.pointer.y;

              ctx.save();
              ctx.strokeStyle = theme.threadGlow;
              ctx.lineWidth = 5;
              ctx.beginPath();
              ctx.moveTo(fromStar.x, fromStar.y);
              ctx.lineTo(targetX, targetY);
              ctx.stroke();

              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 2;
              ctx.setLineDash([4, 4]);
              ctx.beginPath();
              ctx.moveTo(fromStar.x, fromStar.y);
              ctx.lineTo(targetX, targetY);
              ctx.stroke();
              ctx.restore();
            }
          }

          sim.ripples.forEach((r) => {
            ctx.save();
            ctx.strokeStyle = r.color;
            ctx.globalAlpha = r.alpha;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          });

          sim.particles.forEach((p) => {
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          });

          sim.stars.forEach((s) => {
            const hueObj = STAR_HUES.find((h) => h.id === s.hue) || STAR_HUES[0];
            const isHovered = sim.hoveredStarId === s.id;
            const isSelected = sim.dragFromId === s.id;
            const pulseScale = 1 + Math.sin(s.pulse) * 0.14 + s.bloom * 0.45;
            const baseR = (isHovered || isSelected ? 8.5 : 6.5) * pulseScale;

            ctx.save();
            ctx.translate(s.x, s.y);

            const auraR = baseR * (isHovered || isSelected ? 4.4 : 3.2);
            const aura = ctx.createRadialGradient(0, 0, 1, 0, 0, auraR);
            aura.addColorStop(0, hueObj.glow);
            aura.addColorStop(1, "rgba(0,0,0,0)");
            ctx.globalAlpha = isHovered || isSelected ? 0.78 : 0.45;
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(0, 0, auraR, 0, Math.PI * 2);
            ctx.fill();

            if (isSelected || isHovered) {
              ctx.globalAlpha = 0.85;
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(0, 0, baseR * 2.1, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.globalAlpha = 0.95;
            ctx.fillStyle = hueObj.core;
            const spikeLong = baseR * 2.4;
            const spikeShort = baseR * 0.42;
            ctx.beginPath();
            ctx.moveTo(0, -spikeLong);
            ctx.quadraticCurveTo(0, 0, spikeLong, 0);
            ctx.quadraticCurveTo(0, 0, 0, spikeLong);
            ctx.quadraticCurveTo(0, 0, -spikeLong, 0);
            ctx.quadraticCurveTo(0, 0, 0, -spikeLong);
            ctx.fill();

            ctx.rotate(Math.PI / 4);
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.moveTo(0, -spikeLong * 0.55);
            ctx.quadraticCurveTo(0, 0, spikeLong * 0.55, 0);
            ctx.quadraticCurveTo(0, 0, 0, spikeLong * 0.55);
            ctx.quadraticCurveTo(0, 0, -spikeLong * 0.55, 0);
            ctx.quadraticCurveTo(0, 0, 0, -spikeLong * 0.55);
            ctx.fill();

            ctx.globalAlpha = 1;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(0, 0, spikeShort * 1.35, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
          });

          ctx.restore();
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [themeId, mode, constellationIdx, showGuides]);

  const findStarNear = (x: number, y: number, radius = 34) => {
    const sim = simRef.current;
    let closest: (typeof sim.stars)[number] | null = null;
    let bestDist = radius;
    for (const s of sim.stars) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestDist) {
        bestDist = d;
        closest = s;
      }
    }
    return closest;
  };

  const distToSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    if (l2 === 0) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (showAtlas || !canvasRef.current) return;
    luminaAudio.init();
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    sim.pointer = { x, y, down: true };
    const hitStar = findStarNear(x, y, 36);

    if (hitStar) {
      if (sim.dragFromId !== null && sim.dragFromId !== hitStar.id) {
        tryConnectStars(sim.dragFromId, hitStar.id);
        sim.dragFromId = hitStar.id;
      } else {
        sim.dragFromId = hitStar.id;
        hitStar.bloom = 0.7;
        luminaAudio.pluckNote(hitStar.note, 0.55);
      }
    } else if (mode === "freeform") {
      const width = rect.width;
      const height = rect.height;
      const stageRadius = Math.min(width * 0.42, height * 0.34);
      const normX = (x - width * 0.5) / stageRadius;
      const normY = (y - height * 0.49) / stageRadius;
      const nextId = sim.stars.length > 0 ? Math.max(...sim.stars.map((s) => s.id)) + 1 : 0;
      const note = Math.floor((1 - Math.max(-1, Math.min(1, normY))) * 6) + (nextId % 5);

      const newStar = {
        id: nextId,
        normX,
        normY,
        x,
        y,
        note,
        hue: activeHueId,
        pulse: 0,
        bloom: 1.0,
      };
      sim.stars.push(newStar);
      sim.dragFromId = newStar.id;
      luminaAudio.pluckNote(note, 0.75);
      const hueObj = STAR_HUES.find((h) => h.id === activeHueId) || STAR_HUES[0];
      emitStarBloom(x, y, hueObj.glow, 14);
      setStatusUI((prev) => ({ ...prev, canUndo: true }));
    } else {
      sim.dragFromId = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    sim.pointer.x = x;
    sim.pointer.y = y;

    const hoverStar = findStarNear(x, y, 34);
    sim.hoveredStarId = hoverStar ? hoverStar.id : null;

    if (sim.pointer.down && sim.dragFromId !== null && hoverStar && hoverStar.id !== sim.dragFromId) {
      const connected = tryConnectStars(sim.dragFromId, hoverStar.id);
      if (connected) sim.dragFromId = hoverStar.id;
    }

    if (!sim.pointer.down) {
      for (const c of sim.connections) {
        const key = edgeKey(c.a, c.b);
        const sa = sim.stars.find((s) => s.id === c.a);
        const sb = sim.stars.find((s) => s.id === c.b);
        if (!sa || !sb) continue;
        const d = distToSegment(x, y, sa.x, sa.y, sb.x, sb.y);
        if (d < 10 && sim.lastStrumEdge !== key) {
          sim.lastStrumEdge = key;
          c.pluckAmp = 11;
          c.pluckPhase = 0;
          luminaAudio.pluckNote(sb.note, 0.35);
          break;
        } else if (d >= 16 && sim.lastStrumEdge === key) {
          sim.lastStrumEdge = null;
        }
      }
    }
  };

  const handlePointerUp = () => {
    const sim = simRef.current;
    if (
      sim.pointer.down &&
      sim.dragFromId !== null &&
      sim.hoveredStarId !== null &&
      sim.hoveredStarId !== sim.dragFromId
    ) {
      tryConnectStars(sim.dragFromId, sim.hoveredStarId);
    }
    sim.pointer.down = false;
    sim.dragFromId = null;
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === "m") {
        toggleMute();
      } else if (e.key.toLowerCase() === "h") {
        setZenHideUI((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, toggleMute]);

  const currentBlueprint = CONSTELLATIONS[constellationIdx];

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-[#09050d] text-slate-100 ${
        isFullscreen
          ? "h-full"
          : "h-[600px] sm:h-[650px] rounded-2xl border border-slate-200/80 shadow-xs"
      }`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block w-full h-full cursor-crosshair touch-none"
      />

      {zenHideUI && (
        <button
          type="button"
          onClick={() => setZenHideUI(false)}
          className="absolute top-4 right-4 z-30 flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-xs font-medium text-white/85 transition cursor-pointer"
        >
          <Eye className="w-4 h-4" />
          <span>Show Loom HUD (H)</span>
        </button>
      )}

      {!zenHideUI && (
        <>
          <div className="absolute top-0 left-0 right-0 z-20 p-3 sm:p-4 flex flex-wrap items-start justify-between gap-3 pointer-events-none">
            <div className="flex flex-col gap-2 pointer-events-auto">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg">
                  <Sparkles className="w-5 h-5 text-pink-300" />
                </div>
                <div>
                  <h2 className="text-base font-semibold tracking-wide text-white/95 leading-tight">
                    Lumina Loom
                  </h2>
                  <p className="text-[11px] text-white/60 tracking-wide">
                    Celestial Constellation Weaver
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-black/35 backdrop-blur-md p-1 rounded-2xl border border-white/15 w-fit">
                <button
                  type="button"
                  onClick={() => setMode("guided")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    mode === "guided"
                      ? "bg-white/20 text-white shadow-sm border border-white/25"
                      : "text-white/65 hover:text-white"
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Guided Sky</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("freeform")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    mode === "freeform"
                      ? "bg-white/20 text-white shadow-sm border border-white/25"
                      : "text-white/65 hover:text-white"
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Freeform</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => setShowAtlas(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-black/35 hover:bg-white/15 backdrop-blur-md border border-white/15 text-xs font-medium text-white/90 transition cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-pink-300" />
                <span>Sky Atlas ({unlockedIds.length}/{CONSTELLATIONS.length})</span>
              </button>

              <div className="flex items-center gap-1 p-1 rounded-2xl bg-black/35 backdrop-blur-md border border-white/15">
                {Object.values(SKY_THEMES).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    title={t.name}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium transition cursor-pointer ${
                      themeId === t.id ? "bg-white/20 text-white" : "text-white/60 hover:text-white"
                    }`}
                  >
                    {t.name.split(" ")[1]}
                  </button>
                ))}
              </div>

              <div className="relative flex items-center gap-1 bg-black/35 backdrop-blur-md p-1 rounded-2xl border border-white/15">
                <button
                  type="button"
                  onClick={toggleMute}
                  title={muted ? "Unmute Harp & Sky (M)" : "Mute Audio (M)"}
                  className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-pink-200" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAudioPanel((v) => !v)}
                  title="Harmonic Audio Balance"
                  className={`p-2 rounded-xl transition cursor-pointer ${
                    showAudioPanel ? "bg-white/20 text-white" : "text-white/70 hover:text-white"
                  }`}
                >
                  <Sliders className="w-4 h-4" />
                </button>

                {showAudioPanel && (
                  <div className="absolute top-12 right-0 w-60 p-4 rounded-2xl bg-[#140b1d]/95 backdrop-blur-xl border border-white/20 shadow-2xl space-y-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-white/90">
                      <span>Harmonic Soundscape</span>
                      <button
                        type="button"
                        onClick={() => setShowAudioPanel(false)}
                        className="text-white/50 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-white/75">
                        <span>Lydian Celesta & Harp</span>
                        <span className="font-mono tabular-nums">{Math.round(musicVol * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={musicVol}
                        onChange={(e) => handleVolumeUpdate(parseFloat(e.target.value), padVol)}
                        className="w-full accent-pink-300 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-white/75">
                        <span>Cosmic Ambient Drone</span>
                        <span className="font-mono tabular-nums">{Math.round(padVol * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={padVol}
                        onChange={(e) => handleVolumeUpdate(musicVol, parseFloat(e.target.value))}
                        className="w-full accent-sky-300 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setZenHideUI(true)}
                title="Pure Meditation View (H)"
                className="p-2.5 rounded-2xl bg-black/35 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white/80 hover:text-white transition cursor-pointer"
              >
                <EyeOff className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col md:flex-row items-center justify-between gap-2.5 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!statusUI.canUndo}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl backdrop-blur-md border text-xs font-medium transition cursor-pointer ${
                  statusUI.canUndo
                    ? "bg-black/40 hover:bg-white/15 border-white/20 text-white/90"
                    : "bg-black/20 border-white/10 text-white/30 cursor-not-allowed"
                }`}
              >
                <Undo2 className="w-4 h-4" />
                <span>Undo</span>
              </button>

              <button
                type="button"
                onClick={handleResetPattern}
                className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-black/40 hover:bg-white/15 backdrop-blur-md border border-white/20 text-xs font-medium text-white/90 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Clear</span>
              </button>

              {mode === "guided" && (
                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl backdrop-blur-md border text-xs font-medium transition cursor-pointer ${
                    showGuides
                      ? "bg-white/15 border-white/25 text-white"
                      : "bg-black/35 border-white/15 text-white/60 hover:text-white"
                  }`}
                >
                  <Palette className="w-4 h-4" />
                  <span className="hidden sm:inline">{showGuides ? "Guides On" : "Guides Off"}</span>
                </button>
              )}
            </div>

            {mode === "guided" ? (
              <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-3xl bg-black/45 backdrop-blur-xl border border-white/20 shadow-2xl max-w-md w-full md:w-auto justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setConstellationIdx((i) => (i - 1 + CONSTELLATIONS.length) % CONSTELLATIONS.length)
                  }
                  aria-label="Previous Constellation"
                  className="p-1.5 rounded-xl hover:bg-white/15 text-white/75 hover:text-white transition cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="text-center px-1">
                  <div className="flex items-center justify-center gap-2 text-xs text-white/60">
                    <span className="font-mono tabular-nums">
                      {constellationIdx + 1}/{CONSTELLATIONS.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-pink-200">
                      {statusUI.awakened
                        ? "Awakened"
                        : `${statusUI.connectedCount}/${statusUI.totalRequired} threads`}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-white">{currentBlueprint.name}</h3>
                  <p className="text-[11px] text-white/65 line-clamp-1">
                    {statusUI.awakened
                      ? currentBlueprint.lore
                      : "Drag between stars to weave silk starlight"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setConstellationIdx((i) => (i + 1) % CONSTELLATIONS.length)}
                  aria-label="Next Constellation"
                  className={`p-1.5 rounded-xl transition cursor-pointer ${
                    statusUI.awakened
                      ? "bg-pink-400/30 text-white hover:bg-pink-400/45"
                      : "hover:bg-white/15 text-white/75 hover:text-white"
                  }`}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-3xl bg-black/45 backdrop-blur-xl border border-white/20 shadow-2xl">
                <div className="flex items-center gap-1.5">
                  {STAR_HUES.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setActiveHueId(h.id)}
                      title={h.name}
                      className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                        activeHueId === h.id ? "scale-110 border-white" : "border-transparent opacity-75"
                      }`}
                      style={{ backgroundColor: h.glow }}
                    />
                  ))}
                </div>
                <input
                  type="text"
                  value={freeformTitle}
                  onChange={(e) => setFreeformTitle(e.target.value)}
                  placeholder="Name constellation..."
                  maxLength={26}
                  className="px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-white/45 focus:outline-none focus:border-pink-300/60 w-36 sm:w-44"
                />
                <button
                  type="button"
                  onClick={handleSaveFreeformConstellation}
                  className="flex items-center gap-1 px-3 py-1 rounded-xl bg-pink-400/25 hover:bg-pink-400/40 border border-pink-300/35 text-xs font-medium text-pink-100 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            )}

            <div className="hidden xl:flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 text-[11px] text-white/65">
              <Star className="w-3.5 h-3.5 text-amber-200" />
              <span>
                {mode === "guided"
                  ? "Glide across threads to strum harp notes"
                  : "Click sky to plant stars · Drag to weave"}
              </span>
            </div>
          </div>
        </>
      )}

      {showAtlas && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md">
          <div className="w-full max-w-2xl max-h-[85%] overflow-y-auto rounded-3xl bg-[#160b21]/95 border border-white/20 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-white/15 pb-4">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-6 h-6 text-pink-300" />
                <div>
                  <h3 className="text-xl font-semibold text-white">Celestial Sky Atlas</h3>
                  <p className="text-xs text-white/60">
                    {unlockedIds.length} of {CONSTELLATIONS.length} Constellations Awakened
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAtlas(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CONSTELLATIONS.map((c, idx) => {
                const isUnlocked = unlockedIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setMode("guided");
                      setConstellationIdx(idx);
                      setShowAtlas(false);
                    }}
                    className={`p-4 rounded-2xl border text-left transition flex items-start justify-between gap-3 cursor-pointer ${
                      isUnlocked
                        ? "bg-pink-500/15 border-pink-300/35 hover:bg-pink-500/25"
                        : "bg-white/5 border-white/10 hover:bg-white/10"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white">{c.name}</span>
                        {isUnlocked && <Check className="w-4 h-4 text-emerald-300" />}
                      </div>
                      <p className="text-[11px] text-pink-200/80 mt-0.5">{c.subtitle}</p>
                      <p className="text-xs text-white/60 mt-1.5 leading-relaxed">{c.lore}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {savedFreeform.length > 0 && (
              <div className="pt-2 border-t border-white/15 space-y-2.5">
                <h4 className="text-xs font-semibold text-white/60">
                  Your Custom Stargazer Constellations
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {savedFreeform.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMode("freeform");
                        const sim = simRef.current;
                        sim.stars = item.stars.map((s) => ({
                          id: s.id,
                          normX: s.x,
                          normY: s.y,
                          x: 0,
                          y: 0,
                          note: s.note,
                          hue: s.hue,
                          pulse: 0,
                          bloom: 0.6,
                        }));
                        sim.connections = item.edges.map(([a, b]) => ({
                          a,
                          b,
                          pluckAmp: 10,
                          pluckPhase: 0,
                          shimmer: 0.8,
                        }));
                        sim.awakened = true;
                        sim.awakeningProgress = 1;
                        setStatusUI({
                          connectedCount: sim.connections.length,
                          totalRequired: 0,
                          awakened: true,
                          canUndo: true,
                        });
                        setShowAtlas(false);
                      }}
                      className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 text-left transition cursor-pointer"
                    >
                      <div className="font-semibold text-xs text-white">{item.name}</div>
                      <div className="text-[11px] text-white/55 mt-0.5">
                        {item.stars.length} stars · {item.edges.length} threads · {item.date}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
