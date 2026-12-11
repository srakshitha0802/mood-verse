import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Play,
  Maximize2,
  Minimize2,
  Heart,
  Sparkles,
  Loader2,
  CheckCircle2,
  Award,
} from "lucide-react";
import { EmotionLabel, GameId } from "../types";
import { GAME_SESSION_POINTS } from "../utils/rewardsEngine";
import { playGentleDullThud, playSoftChime } from "../utils/soundEngine";
import { loadNumber, saveNumber } from "../utils/storage";
import {
  GAME_CATALOG,
  GameCategory,
  getMoodRecommendedGames,
} from "../utils/gameCatalog";

const MochiCloudCafe = lazy(() =>
  import("./games/MochiCloudCafe").then((m) => ({ default: m.MochiCloudCafe }))
);
const LuminaLoom = lazy(() =>
  import("./games/LuminaLoom").then((m) => ({ default: m.LuminaLoom }))
);
const StrawberryAdventure = lazy(() =>
  import("./games/StrawberryAdventure").then((m) => ({
    default: m.StrawberryAdventure,
  }))
);
const EmbeddedGameFrame = lazy(() =>
  import("./games/EmbeddedGameFrame").then((m) => ({
    default: m.EmbeddedGameFrame,
  }))
);

type FilterTab = "all" | GameCategory | "favorites";

interface ReliefGamesProps {
  latestMood?: EmotionLabel;
  initialGameId?: GameId | null;
  onConsumeInitialGame?: () => void;
  gamesClaimedToday?: GameId[];
  onClaimGameReward?: (gameId: GameId, gameLabel: string) => Promise<boolean> | void;
}

const CHIME_SCALE = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

const ZenBubblePop: React.FC<{ soundOn: boolean; onPlayMilestone?: () => void }> = ({
  soundOn,
  onPlayMilestone,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const soundRef = useRef(soundOn);
  const [sessionPopped, setSessionPopped] = useState(0);
  const [lifetimePopped, setLifetimePopped] = useState(() =>
    loadNumber("BUBBLES_POPPED", 0)
  );

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  interface Bubble {
    x: number;
    y: number;
    r: number;
    vy: number;
    driftPhase: number;
    hue: number;
  }

  interface Ripple {
    x: number;
    y: number;
    r: number;
    maxR: number;
    alpha: number;
    hue: number;
  }

  const bubblesRef = useRef<Bubble[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const hues = [215, 228, 245, 260, 198];

    const spawnBubble = (w: number, h: number, randomY = false): Bubble => ({
      x: 40 + Math.random() * Math.max(80, w - 80),
      y: randomY ? Math.random() * h : h + 40 + Math.random() * 60,
      r: 22 + Math.random() * 24,
      vy: 0.45 + Math.random() * 0.65,
      driftPhase: Math.random() * Math.PI * 2,
      hue: hues[Math.floor(Math.random() * hues.length)],
    });

    let rafId = 0;
    let tick = 0;

    const loop = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      tick += 0.016;

      if (bubblesRef.current.length < 15) {
        bubblesRef.current.push(
          spawnBubble(w, h, bubblesRef.current.length < 10)
        );
      }

      // Soft twilight ice-blue background
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#eef3ff");
      bg.addColorStop(0.55, "#e5ecfc");
      bg.addColorStop(1, "#ede9fe");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Update & draw bubbles
      const kept: Bubble[] = [];
      for (const b of bubblesRef.current) {
        b.y -= b.vy * dpr;
        b.x += Math.sin(tick * 1.4 + b.driftPhase) * 0.35 * dpr;

        if (b.y + b.r * dpr > -20) {
          kept.push(b);
          const rad = b.r * dpr;
          const grad = ctx.createRadialGradient(
            b.x - rad * 0.3,
            b.y - rad * 0.3,
            rad * 0.1,
            b.x,
            b.y,
            rad
          );
          grad.addColorStop(0, `hsla(${b.hue}, 85%, 97%, 0.92)`);
          grad.addColorStop(0.55, `hsla(${b.hue}, 75%, 82%, 0.55)`);
          grad.addColorStop(1, `hsla(${b.hue}, 70%, 66%, 0.42)`);

          ctx.beginPath();
          ctx.arc(b.x, b.y, rad, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = `hsla(${b.hue}, 70%, 60%, 0.38)`;
          ctx.lineWidth = 1.5 * dpr;
          ctx.stroke();

          // Soft specular crescent
          ctx.beginPath();
          ctx.arc(b.x - rad * 0.32, b.y - rad * 0.32, rad * 0.2, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
          ctx.fill();
        }
      }
      bubblesRef.current = kept;

      // Update & draw gentle ripple pops
      const nextRipples: Ripple[] = [];
      for (const r of ripplesRef.current) {
        r.r += 2.2 * dpr;
        r.alpha -= 0.025;
        if (r.alpha > 0.01) {
          nextRipples.push(r);
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
          ctx.strokeStyle = `hsla(${r.hue}, 72%, 58%, ${r.alpha.toFixed(2)})`;
          ctx.lineWidth = 2.2 * dpr;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r * 0.62, 0, Math.PI * 2);
          ctx.strokeStyle = `hsla(${r.hue}, 80%, 72%, ${(r.alpha * 0.65).toFixed(2)})`;
          ctx.lineWidth = 1.2 * dpr;
          ctx.stroke();
        }
      }
      ripplesRef.current = nextRipples;

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / rect.width;
    const px = (e.clientX - rect.left) * dpr;
    const py = (e.clientY - rect.top) * dpr;

    let poppedIdx = -1;
    for (let i = bubblesRef.current.length - 1; i >= 0; i--) {
      const b = bubblesRef.current[i];
      const dist = Math.hypot(px - b.x, py - b.y);
      if (dist <= b.r * dpr * 1.15) {
        poppedIdx = i;
        break;
      }
    }

    if (poppedIdx !== -1) {
      const b = bubblesRef.current[poppedIdx];
      bubblesRef.current.splice(poppedIdx, 1);
      ripplesRef.current.push({
        x: b.x,
        y: b.y,
        r: b.r * dpr * 0.65,
        maxR: b.r * dpr * 2.4,
        alpha: 0.9,
        hue: b.hue,
      });

      if (soundRef.current) {
        const note = CHIME_SCALE[Math.floor(Math.random() * CHIME_SCALE.length)];
        playSoftChime(note, 0.95, 0.13);
      }

      setSessionPopped((c) => {
        const next = c + 1;
        if (next === 5) onPlayMilestone?.();
        return next;
      });
      setLifetimePopped((prev) => {
        const next = prev + 1;
        saveNumber("BUBBLES_POPPED", next);
        return next;
      });
    } else {
      // Gentle ambient water ripple even on empty canvas tap
      ripplesRef.current.push({
        x: px,
        y: py,
        r: 6 * dpr,
        maxR: 48 * dpr,
        alpha: 0.45,
        hue: 225,
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
        <span>
          Tap or click rising bubbles for soothing ripples and pentatonic chimes. Zero timer, zero pressure.
        </span>
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span>
            Session:{" "}
            <strong className="text-indigo-700 dark:text-indigo-300">
              {sessionPopped}
            </strong>
          </span>
          <span>
            Total popped:{" "}
            <strong className="text-slate-900 dark:text-white">
              {lifetimePopped}
            </strong>
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs">
        <canvas
          ref={canvasRef}
          onPointerDown={handleTap}
          className="h-[420px] w-full cursor-pointer touch-none block"
          aria-label="Zen Bubble Pop interactive canvas"
        />
      </div>
    </div>
  );
};

const StarlightCatcher: React.FC<{ soundOn: boolean; onPlayMilestone?: () => void }> = ({
  soundOn,
  onPlayMilestone,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const soundRef = useRef(soundOn);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => loadNumber("STARLIGHT_HIGH", 0));
  const [calmHearts, setCalmHearts] = useState(3);
  const [status, setStatus] = useState<"ready" | "playing" | "ended">("ready");

  const gameRef = useRef({
    status: "ready" as "ready" | "playing" | "ended",
    orbX: 0.5, // normalized 0..1
    score: 0,
    hearts: 3,
    items: [] as Array<{
      x: number;
      y: number;
      vy: number;
      type: "star" | "cloud";
      r: number;
      rot: number;
    }>,
    sparkles: [] as Array<{ x: number; y: number; vx: number; vy: number; alpha: number }>,
    spawnCounter: 0,
  });

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  const startGame = () => {
    gameRef.current = {
      status: "playing",
      orbX: 0.5,
      score: 0,
      hearts: 3,
      items: [],
      sparkles: [],
      spawnCounter: 0,
    };
    setScore(0);
    setCalmHearts(3);
    setStatus("playing");
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameRef.current.status !== "playing") return;
      if (e.key === "ArrowLeft" || e.key === "a") {
        gameRef.current.orbX = Math.max(0.08, gameRef.current.orbX - 0.06);
      } else if (e.key === "ArrowRight" || e.key === "d") {
        gameRef.current.orbX = Math.min(0.92, gameRef.current.orbX + 0.06);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bgStars = Array.from({ length: 50 }, (_, i) => ({
      x: ((i * 53.7) % 100) / 100,
      y: ((i * 29.1) % 100) / 100,
      r: 0.8 + (i % 3) * 0.5,
    }));

    const drawStarShape = (
      cx: number,
      cy: number,
      outerR: number,
      innerR: number,
      rot: number
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = "#fde68a";
      ctx.fill();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    };

    let rafId = 0;

    const loop = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      const g = gameRef.current;

      // Twilight night sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#131c3d");
      sky.addColorStop(0.6, "#1f2b5c");
      sky.addColorStop(1, "#312e6e");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const s of bgStars) {
        ctx.fillStyle = "rgba(224, 231, 255, 0.35)";
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r * dpr, 0, Math.PI * 2);
        ctx.fill();
      }

      const orbCenterX = g.orbX * w;
      const orbCenterY = h - 46 * dpr;
      const orbRadius = 26 * dpr;

      if (g.status === "playing") {
        g.spawnCounter += 1;
        const spawnInterval = Math.max(24, 44 - Math.floor(g.score / 50));
        if (g.spawnCounter >= spawnInterval) {
          g.spawnCounter = 0;
          const isCloud = Math.random() < 0.28;
          g.items.push({
            x: 0.08 + Math.random() * 0.84,
            y: -0.05,
            vy: (0.0038 + Math.random() * 0.0024 + Math.min(0.002, g.score * 0.000008)),
            type: isCloud ? "cloud" : "star",
            r: isCloud ? 22 : 16,
            rot: Math.random() * Math.PI,
          });
        }

        const remaining: typeof g.items = [];
        for (const item of g.items) {
          item.y += item.vy;
          item.rot += 0.02;

          const ix = item.x * w;
          const iy = item.y * h;
          const dist = Math.hypot(ix - orbCenterX, iy - orbCenterY);

          if (dist < orbRadius + item.r * dpr * 0.85) {
            if (item.type === "star") {
              g.score += 10;
              setScore(g.score);
              if (g.score === 30) onPlayMilestone?.();
              setHighScore((prev) => {
                if (g.score > prev) {
                  saveNumber("STARLIGHT_HIGH", g.score);
                  return g.score;
                }
                return prev;
              });
              if (soundRef.current) {
                const note = CHIME_SCALE[(g.score / 10) % CHIME_SCALE.length];
                playSoftChime(note, 0.65, 0.13);
              }
              for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                g.sparkles.push({
                  x: ix,
                  y: iy,
                  vx: Math.cos(ang) * 2.2 * dpr,
                  vy: Math.sin(ang) * 2.2 * dpr,
                  alpha: 1,
                });
              }
            } else {
              // Dark stress cloud touched
              g.hearts -= 1;
              setCalmHearts(g.hearts);
              if (soundRef.current) playGentleDullThud();
              if (g.hearts <= 0) {
                g.status = "ended";
                setStatus("ended");
              }
            }
          } else if (item.y < 1.12) {
            remaining.push(item);
          }
        }
        g.items = remaining;
      }

      // Draw falling items
      for (const item of g.items) {
        const ix = item.x * w;
        const iy = item.y * h;
        if (item.type === "star") {
          const glow = ctx.createRadialGradient(ix, iy, 2, ix, iy, 28 * dpr);
          glow.addColorStop(0, "rgba(253, 230, 138, 0.55)");
          glow.addColorStop(1, "rgba(253, 230, 138, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(ix, iy, 28 * dpr, 0, Math.PI * 2);
          ctx.fill();
          drawStarShape(ix, iy, 14 * dpr, 6.5 * dpr, item.rot);
        } else {
          // Soft dark stress cloud
          ctx.fillStyle = "rgba(51, 65, 85, 0.92)";
          ctx.beginPath();
          ctx.arc(ix, iy, 15 * dpr, 0, Math.PI * 2);
          ctx.arc(ix - 13 * dpr, iy + 4 * dpr, 11 * dpr, 0, Math.PI * 2);
          ctx.arc(ix + 13 * dpr, iy + 4 * dpr, 11 * dpr, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
          ctx.lineWidth = 1.2 * dpr;
          ctx.stroke();
        }
      }

      // Draw sparkles
      const keptSparkles: typeof g.sparkles = [];
      for (const sp of g.sparkles) {
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.alpha -= 0.035;
        if (sp.alpha > 0.02) {
          keptSparkles.push(sp);
          ctx.fillStyle = `rgba(254, 240, 138, ${sp.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 2.5 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      g.sparkles = keptSparkles;

      // Draw glowing catcher orb
      const orbGlow = ctx.createRadialGradient(
        orbCenterX,
        orbCenterY,
        4 * dpr,
        orbCenterX,
        orbCenterY,
        48 * dpr
      );
      orbGlow.addColorStop(0, "rgba(165, 180, 252, 0.85)");
      orbGlow.addColorStop(0.5, "rgba(99, 102, 241, 0.35)");
      orbGlow.addColorStop(1, "rgba(99, 102, 241, 0)");
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(orbCenterX, orbCenterY, 48 * dpr, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(orbCenterX, orbCenterY, orbRadius, 0, Math.PI * 2);
      const core = ctx.createLinearGradient(
        orbCenterX - orbRadius,
        orbCenterY - orbRadius,
        orbCenterX + orbRadius,
        orbCenterY + orbRadius
      );
      core.addColorStop(0, "#e0e7ff");
      core.addColorStop(0.55, "#818cf8");
      core.addColorStop(1, "#4f46e5");
      ctx.fillStyle = core;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = 2 * dpr;
      ctx.stroke();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const updatePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameRef.current.status !== "playing") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = (e.clientX - rect.left) / rect.width;
    gameRef.current.orbX = Math.max(0.06, Math.min(0.94, norm));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
        <span>
          Glide your luminous orb with mouse, touch, or arrow keys to catch golden stars and drift past dark stress clouds.
        </span>
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span>
            Score:{" "}
            <strong className="text-indigo-700 dark:text-indigo-300">
              {score}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            Best:{" "}
            <strong className="text-slate-900 dark:text-white">
              {highScore}
            </strong>
          </span>
          <span>
            Shields:{" "}
            <strong className="text-violet-700 dark:text-violet-300">
              {calmHearts}/3
            </strong>
          </span>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs">
        <canvas
          ref={canvasRef}
          onPointerMove={updatePointer}
          onPointerDown={updatePointer}
          className="h-[420px] w-full cursor-none touch-none block"
          aria-label="Starlight Catcher interactive canvas"
        />

        {status !== "playing" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 backdrop-blur-xs px-6 text-center text-white">
            <h3 className="text-2xl font-bold tracking-tight">
              {status === "ready" ? "Starlight Catcher" : "Peaceful Run Complete"}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-indigo-100">
              {status === "ready"
                ? "Catch falling golden stars to build calm momentum while steering softly around dark clouds."
                : `You gathered ${score} starlight points. Your personal best is ${highScore}.`}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-400 cursor-pointer"
            >
              {status === "ready" ? (
                <>
                  <Play className="h-4 w-4" />
                  Start Catching Stars
                </>
              ) : (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Play Again
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const FAV_STORAGE_KEY = "moodverse_favorite_games_v1";

function loadFavoriteGames(): GameId[] {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GameId[]) : [];
  } catch {
    return [];
  }
}

const GameStageLoader: React.FC = () => (
  <div className="flex h-[560px] w-full flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-950/90 text-slate-200">
    <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
    <p className="text-xs font-medium">Loading interactive game stage...</p>
  </div>
);

export const ReliefGames: React.FC<ReliefGamesProps> = ({
  latestMood = "Calm",
  initialGameId = null,
  onConsumeInitialGame,
  gamesClaimedToday = [],
  onClaimGameReward,
}) => {
  const [activeGame, setActiveGame] = useState<GameId>(
    initialGameId ?? "meadow"
  );
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [favorites, setFavorites] = useState<GameId[]>(loadFavoriteGames);
  const [soundOn, setSoundOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playSeconds, setPlaySeconds] = useState(0);
  const [claimingGame, setClaimingGame] = useState(false);
  const autoClaimedRef = useRef<Set<GameId>>(new Set());

  useEffect(() => {
    if (initialGameId) {
      setActiveGame(initialGameId);
      setFilterTab("all");
      onConsumeInitialGame?.();
    }
  }, [initialGameId, onConsumeInitialGame]);

  const activeMetaForReward =
    GAME_CATALOG.find((g) => g.id === activeGame) ?? GAME_CATALOG[0];
  const isCurrentGameClaimed = gamesClaimedToday.includes(activeGame);

  // Reset play timer when switching games
  useEffect(() => {
    setPlaySeconds(0);
  }, [activeGame]);

  // Automatically award +5 pts once per game per day after 12s of mindful play
  useEffect(() => {
    if (!onClaimGameReward || isCurrentGameClaimed) return;
    const interval = window.setInterval(() => {
      setPlaySeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeGame, isCurrentGameClaimed, onClaimGameReward]);

  useEffect(() => {
    if (
      !onClaimGameReward ||
      isCurrentGameClaimed ||
      playSeconds < 12 ||
      autoClaimedRef.current.has(activeGame)
    ) {
      return;
    }
    autoClaimedRef.current.add(activeGame);
    void onClaimGameReward(activeGame, activeMetaForReward.label);
  }, [
    playSeconds,
    activeGame,
    activeMetaForReward.label,
    isCurrentGameClaimed,
    onClaimGameReward,
  ]);

  const triggerManualOrMilestoneClaim = async () => {
    if (!onClaimGameReward || isCurrentGameClaimed || claimingGame) return;
    autoClaimedRef.current.add(activeGame);
    setClaimingGame(true);
    try {
      await onClaimGameReward(activeGame, activeMetaForReward.label);
    } finally {
      setClaimingGame(false);
    }
  };

  const toggleFavorite = (id: GameId, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const activeMeta =
    GAME_CATALOG.find((g) => g.id === activeGame) ?? GAME_CATALOG[0];

  const moodRecommendations = useMemo(
    () => getMoodRecommendedGames(latestMood),
    [latestMood]
  );

  const visibleGames = useMemo(() => {
    if (filterTab === "all") return GAME_CATALOG;
    if (filterTab === "favorites") {
      return GAME_CATALOG.filter((g) => favorites.includes(g.id));
    }
    return GAME_CATALOG.filter((g) => g.category === filterTab);
  }, [filterTab, favorites]);

  const FILTER_OPTIONS: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "all", label: "All Games", count: GAME_CATALOG.length },
    {
      id: "cozy",
      label: "Cozy & Calm",
      count: GAME_CATALOG.filter((g) => g.category === "cozy").length,
    },
    {
      id: "studio3d",
      label: "3D & Arcade",
      count: GAME_CATALOG.filter((g) => g.category === "studio3d").length,
    },
    {
      id: "puzzle",
      label: "Puzzle & Art",
      count: GAME_CATALOG.filter((g) => g.category === "puzzle").length,
    },
    {
      id: "favorites",
      label: "Favorites",
      count: favorites.length,
    },
  ];

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeGame !== "strawberry") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen, activeGame]);

  const renderActiveGame = (fullscreen: boolean) => {
    if (activeMeta.embedSrc) {
      return (
        <EmbeddedGameFrame
          src={activeMeta.embedSrc}
          title={activeMeta.label}
          controlsHint={
            activeMeta.controlsHint ?? "Click inside the stage to begin playing"
          }
          isFullscreen={fullscreen}
        />
      );
    }

    switch (activeGame) {
      case "mochi":
        return <MochiCloudCafe isFullscreen={fullscreen} />;
      case "lumina":
        return <LuminaLoom isFullscreen={fullscreen} />;
      case "strawberry":
        return <StrawberryAdventure isFullscreen={fullscreen} />;
      case "bubbles":
        return (
          <ZenBubblePop
            soundOn={soundOn}
            onPlayMilestone={() => void triggerManualOrMilestoneClaim()}
          />
        );
      case "starlight":
        return (
          <StarlightCatcher
            soundOn={soundOn}
            onPlayMilestone={() => void triggerManualOrMilestoneClaim()}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Mindful Play Sanctuary · {GAME_CATALOG.length} Interactive 2D &amp; 3D
            Experiences
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Stress-Releasing Games
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {activeMeta.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeMeta.hasExternalSoundToggle && (
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/85 dark:bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {soundOn ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Chimes On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  Muted
                </>
              )}
            </button>
          )}

          {!activeMeta.hasExternalSoundToggle && (
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/90 dark:bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200 transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-500/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Fullscreen Play
            </button>
          )}
        </div>
      </div>

      {/* Mood-Matched Quick Recommendation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 bg-white/75 dark:bg-slate-900/70 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>
            Suggested for{" "}
            <strong className="text-slate-900 dark:text-white">{latestMood}</strong>:
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {moodRecommendations.map((rec) => {
            const isCurrent = activeGame === rec.id;
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => setActiveGame(rec.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isCurrent
                    ? "bg-indigo-600 text-white"
                    : "bg-indigo-50/90 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-500/25"
                }`}
              >
                {rec.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* +5 Game Points Status Strip */}
      {onClaimGameReward && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/75 dark:bg-emerald-950/35 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-emerald-950 dark:text-emerald-100">
            {isCurrentGameClaimed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            ) : (
              <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isCurrentGameClaimed ? (
                <>
                  <strong>+{GAME_SESSION_POINTS} pts earned today</strong> for{" "}
                  {activeMeta.label} ·{" "}
                  <span className="font-mono tabular-nums">
                    {gamesClaimedToday.length * GAME_SESSION_POINTS} game pts today
                  </span>
                </>
              ) : (
                <>
                  Playing <strong>{activeMeta.label}</strong> earns{" "}
                  <strong className="font-mono tabular-nums">
                    +{GAME_SESSION_POINTS} pts
                  </strong>{" "}
                  · Auto-awarding in{" "}
                  <span className="font-mono tabular-nums font-semibold">
                    {Math.max(0, 12 - playSeconds)}s
                  </span>
                </>
              )}
            </span>
          </div>

          {!isCurrentGameClaimed && playSeconds >= 4 && (
            <button
              type="button"
              disabled={claimingGame}
              onClick={() => void triggerManualOrMilestoneClaim()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {claimingGame ? "Awarding..." : `Claim +${GAME_SESSION_POINTS} pts`}
            </button>
          )}
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {FILTER_OPTIONS.map((tab) => {
          const active = filterTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-2xs"
                  : "border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/75 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-500/60 hover:bg-white dark:hover:bg-slate-800"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? "text-indigo-100" : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Game Selector Grid */}
      {visibleGames.length === 0 ? (
        <div className="glass-panel rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No favorite games saved yet. Tap the heart icon on any game card to pin
          it here.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleGames.map((game) => {
            const active = activeGame === game.id;
            const isFav = favorites.includes(game.id);
            return (
              <div
                key={game.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveGame(game.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveGame(game.id);
                  }
                }}
                className={`group rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                  active
                    ? "border-indigo-500 bg-indigo-600 text-white shadow-sm"
                    : "border-slate-200/80 dark:border-slate-700/80 bg-white/82 dark:bg-slate-900/75 text-slate-800 dark:text-slate-100 hover:border-indigo-300 dark:hover:border-indigo-500/60 hover:bg-white dark:hover:bg-slate-800/90"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug truncate">
                      {game.label}
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] font-medium ${
                        active
                          ? "text-indigo-100"
                          : "text-indigo-700 dark:text-indigo-300"
                      }`}
                    >
                      {game.formatNote}
                      {gamesClaimedToday.includes(game.id)
                        ? ` · +${GAME_SESSION_POINTS} earned`
                        : ` · +${GAME_SESSION_POINTS} pts`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => toggleFavorite(game.id, e)}
                    aria-label={
                      isFav
                        ? `Remove ${game.label} from favorites`
                        : `Pin ${game.label} to favorites`
                    }
                    className={`rounded-lg p-1.5 transition-colors shrink-0 cursor-pointer ${
                      active
                        ? "text-white/85 hover:bg-white/15"
                        : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-500"
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        isFav
                          ? active
                            ? "fill-white text-white"
                            : "fill-rose-500 text-rose-500"
                          : ""
                      }`}
                    />
                  </button>
                </div>
                <p
                  className={`mt-1.5 text-xs leading-relaxed line-clamp-2 ${
                    active ? "text-indigo-50" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {game.subtitle}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Game Stage */}
      {isFullscreen ? (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
          <div className="flex items-center justify-between gap-3 bg-slate-900/95 border-b border-white/10 px-4 py-2.5 text-white shrink-0">
            <div className="min-w-0">
              <span className="text-sm font-semibold">{activeMeta.label}</span>
              <span className="ml-2 hidden sm:inline text-xs text-slate-400">
                {activeMeta.formatNote}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Exit Fullscreen
            </button>
          </div>
          <div className="flex-1 min-h-0 relative">
            <Suspense fallback={<GameStageLoader />}>
              {renderActiveGame(true)}
            </Suspense>
          </div>
        </div>
      ) : (
        <div
          className={
            activeMeta.hasExternalSoundToggle
              ? "glass-panel rounded-2xl p-5 sm:p-6"
              : ""
          }
        >
          <Suspense fallback={<GameStageLoader />}>
            {renderActiveGame(false)}
          </Suspense>
        </div>
      )}
    </div>
  );
};

