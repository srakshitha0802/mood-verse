import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Maximize2,
  Minimize2,
  MoveHorizontal,
  Volume2,
  VolumeX,
  Eye,
  Play,
  Pause,
  Box,
  Compass,
} from "lucide-react";
import { soundscapeEngine } from "../utils/soundEngine";
import { KyotoSanctuaryVR } from "./vr/KyotoSanctuaryVR";
import { SunlitSanctuaryVR } from "./vr/SunlitSanctuaryVR";
import { KyotoTeaPavilionVR } from "./vr/KyotoTeaPavilionVR";

type ThreeDSceneId = "kyoto-sanctuary" | "sunlit-sanctuary" | "kyoto-tea-pavilion";
type PanoramaSceneId = "starlight" | "forest" | "ocean" | "clouds";
type SceneId = ThreeDSceneId | PanoramaSceneId;

interface ThreeDRoomMeta {
  id: ThreeDSceneId;
  title: string;
  subtitle: string;
  vibe: string;
  highlights: string;
}

interface PanoramaSceneConfig {
  id: PanoramaSceneId;
  title: string;
  subtitle: string;
  vibe: string;
  soundPreset: { rain: number; ocean: number; alpha: number; chimes: number };
}

const THREE_D_ROOMS: ThreeDRoomMeta[] = [
  {
    id: "kyoto-sanctuary",
    title: "Kyoto Sanctuary Villa & Courtyard",
    subtitle:
      "Walkable tatami pavilion, sliding shoji doors, koi pond, vermilion arch bridge, singing bowl & bamboo grove",
    vibe: "3D Walkable · WebXR · Interactive",
    highlights: "3 moods · 5 viewpoints · Spatial Koto & Brook audio",
  },
  {
    id: "sunlit-sanctuary",
    title: "Sunlit Sanctuary Lounge",
    subtitle:
      "Warm honey-oak Scandinavian lounge with billowing linen curtains, flickering candle & panoramic lake balcony",
    vibe: "3D Walkable · WebXR · Biophilic",
    highlights: "Golden Hour, Morning Dew & Sunset · Floor teleport rings",
  },
  {
    id: "kyoto-tea-pavilion",
    title: "Kyoto Sakura & Koi Tea Pavilion",
    subtitle:
      "6-mat tatami tea room overlooking a GLSL-rippled koi pond, cherry blossoms, lanterns & optional moss rain",
    vibe: "3D Walkable · WebXR · Zen Garden",
    highlights: "Sakura Breeze, Lantern Dusk & Moss Rain · Yo-scale audio",
  },
];

const PANORAMA_SCENES: PanoramaSceneConfig[] = [
  {
    id: "starlight",
    title: "Starlight Lake at Night",
    subtitle: "Still alpine waters under gentle aurora ribbons and drifting fireflies",
    vibe: "Deep calm · Sleep prep",
    soundPreset: { rain: 0.1, ocean: 0.25, alpha: 0.4, chimes: 0.35 },
  },
  {
    id: "forest",
    title: "Misty Pine Forest",
    subtitle: "Layered twilight conifers veiled in drifting silver mountain mist",
    vibe: "Grounding · Mental clarity",
    soundPreset: { rain: 0.55, ocean: 0, alpha: 0.25, chimes: 0.2 },
  },
  {
    id: "ocean",
    title: "Ocean Sunset Waves",
    subtitle: "Slow twilight tides reflecting soft indigo and horizon peach glow",
    vibe: "Stress release · Unwinding",
    soundPreset: { rain: 0, ocean: 0.72, alpha: 0.2, chimes: 0.15 },
  },
  {
    id: "clouds",
    title: "Floating Cloud Sanctuary",
    subtitle: "Weightless ice-blue and lavender clouds drifting above the quiet sky",
    vibe: "Anxious thoughts · Perspective",
    soundPreset: { rain: 0, ocean: 0.18, alpha: 0.45, chimes: 0.4 },
  },
];

function isThreeDScene(id: SceneId): id is ThreeDSceneId {
  return (
    id === "kyoto-sanctuary" || id === "sunlit-sanctuary" || id === "kyoto-tea-pavilion"
  );
}

export const VRRooms: React.FC = () => {
  const [activeScene, setActiveScene] = useState<SceneId>("kyoto-sanctuary");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [autoDrift, setAutoDrift] = useState(true);
  const [showFocusAnchor, setShowFocusAnchor] = useState(false);
  const [ambientAudioOn, setAmbientAudioOn] = useState(() => soundscapeEngine.isRunning());

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const is3D = isThreeDScene(activeScene);

  // Interactive 360 / parallax pan state via refs for 60fps smooth canvas loop
  const panRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0, dragging: false, lastX: 0, lastY: 0 });
  const autoDriftRef = useRef(autoDrift);
  const sceneRef = useRef<PanoramaSceneId>("starlight");

  useEffect(() => {
    autoDriftRef.current = autoDrift;
  }, [autoDrift]);

  useEffect(() => {
    return soundscapeEngine.subscribe(() => {
      setAmbientAudioOn(soundscapeEngine.isRunning());
    });
  }, []);

  useEffect(() => {
    if (!isThreeDScene(activeScene)) {
      sceneRef.current = activeScene;
      if (ambientAudioOn) {
        const cfg = PANORAMA_SCENES.find((s) => s.id === activeScene);
        if (cfg) {
          soundscapeEngine.setLayerVolume("rain", cfg.soundPreset.rain);
          soundscapeEngine.setLayerVolume("ocean", cfg.soundPreset.ocean);
          soundscapeEngine.setLayerVolume("alpha", cfg.soundPreset.alpha);
          soundscapeEngine.setLayerVolume("chimes", cfg.soundPreset.chimes);
        }
      }
    }
  }, [activeScene, ambientAudioOn]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (containerRef.current && containerRef.current.requestFullscreen) {
          await containerRef.current.requestFullscreen();
        }
      } catch {
        // Fallback to CSS fixed fullscreen overlay seamlessly
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }
  }, [isFullscreen]);

  const handleSpatialAudioStart = useCallback(() => {
    if (soundscapeEngine.isRunning()) {
      soundscapeEngine.stop();
      setAmbientAudioOn(false);
    }
  }, []);

  const toggleAmbientSound = async () => {
    if (ambientAudioOn) {
      soundscapeEngine.stop();
      setAmbientAudioOn(false);
    } else {
      const cfg = !isThreeDScene(activeScene)
        ? PANORAMA_SCENES.find((s) => s.id === activeScene)
        : PANORAMA_SCENES[0];
      if (cfg) {
        soundscapeEngine.setLayerVolume("rain", cfg.soundPreset.rain);
        soundscapeEngine.setLayerVolume("ocean", cfg.soundPreset.ocean);
        soundscapeEngine.setLayerVolume("alpha", cfg.soundPreset.alpha);
        soundscapeEngine.setLayerVolume("chimes", cfg.soundPreset.chimes);
      }
      await soundscapeEngine.start();
      setAmbientAudioOn(true);
    }
  };

  // HTML5 Canvas 360-degree / parallax scenic renderer (only runs when a 360° panorama is active)
  useEffect(() => {
    if (is3D) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Pre-seed deterministic stars, fireflies, trees, and clouds
    const stars = Array.from({ length: 140 }, (_, i) => ({
      x: ((i * 73.13) % 100) / 100,
      y: ((i * 39.71) % 58) / 100,
      r: 0.7 + ((i * 17) % 14) / 10,
      twinkle: (i * 1.7) % (Math.PI * 2),
      depth: 0.25 + ((i % 5) * 0.12),
    }));

    const particles = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 47.3) % 100) / 100,
      y: ((i * 83.1) % 100) / 100,
      vx: Math.sin(i * 1.9) * 0.00018,
      vy: -0.00012 - (i % 5) * 0.00004,
      r: 1.5 + (i % 4) * 1.1,
      phase: i * 0.9,
    }));

    const clouds = Array.from({ length: 18 }, (_, i) => ({
      x: ((i * 61.7) % 140) / 100 - 0.2,
      y: 0.14 + ((i * 23.3) % 66) / 100,
      scale: 0.65 + (i % 5) * 0.28,
      speed: 0.00008 + (i % 4) * 0.00005,
      depth: 0.3 + (i % 4) * 0.22,
    }));

    let t = 0;
    let rafId = 0;

    const wrap = (val: number, max: number) => ((val % max) + max) % max;

    const draw = () => {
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
      t += 0.012;

      if (autoDriftRef.current && !panRef.current.dragging) {
        panRef.current.targetX += 0.22;
      }
      panRef.current.x += (panRef.current.targetX - panRef.current.x) * 0.06;
      panRef.current.y += (panRef.current.targetY - panRef.current.y) * 0.06;

      const px = panRef.current.x * dpr;
      const py = Math.max(-45 * dpr, Math.min(45 * dpr, panRef.current.y * dpr));
      const scene = sceneRef.current;

      if (scene === "starlight") {
        // Deep royal twilight sky
        const sky = ctx.createLinearGradient(0, 0, 0, h * 0.64);
        sky.addColorStop(0, "#0b132b");
        sky.addColorStop(0.5, "#1c2541");
        sky.addColorStop(1, "#2d3a68");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Soft twilight aurora ribbon
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let b = 0; b < 2; b++) {
          ctx.beginPath();
          const baseY = h * (0.24 + b * 0.09) + py * 0.2;
          ctx.moveTo(0, baseY);
          for (let x = 0; x <= w; x += 28 * dpr) {
            const wave =
              Math.sin((x + px * 0.35) * 0.003 + t * 0.7 + b * 2) * 34 * dpr +
              Math.cos((x - px * 0.2) * 0.006 - t * 0.5) * 16 * dpr;
            ctx.lineTo(x, baseY + wave);
          }
          ctx.lineTo(w, baseY + 120 * dpr);
          ctx.lineTo(0, baseY + 120 * dpr);
          ctx.closePath();
          const aurora = ctx.createLinearGradient(0, baseY - 30 * dpr, 0, baseY + 110 * dpr);
          aurora.addColorStop(0, b === 0 ? "rgba(129, 140, 248, 0.24)" : "rgba(167, 139, 250, 0.18)");
          aurora.addColorStop(1, "rgba(15, 23, 42, 0)");
          ctx.fillStyle = aurora;
          ctx.fill();
        }
        ctx.restore();

        // Twinkling stars with 360 horizontal wrap
        for (const s of stars) {
          const sx = wrap(s.x * w - px * s.depth, w);
          const sy = s.y * h + py * s.depth * 0.4;
          const alpha = 0.4 + 0.55 * Math.sin(t * 2.1 + s.twinkle);
          ctx.fillStyle = `rgba(226, 238, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, s.r * dpr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Moon with soft halo
        const moonX = wrap(w * 0.72 - px * 0.28, w + 160 * dpr) - 80 * dpr;
        const moonY = h * 0.22 + py * 0.25;
        const moonGlow = ctx.createRadialGradient(moonX, moonY, 8 * dpr, moonX, moonY, 96 * dpr);
        moonGlow.addColorStop(0, "rgba(224, 231, 255, 0.42)");
        moonGlow.addColorStop(1, "rgba(224, 231, 255, 0)");
        ctx.fillStyle = moonGlow;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 96 * dpr, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#eef2ff";
        ctx.beginPath();
        ctx.arc(moonX, moonY, 22 * dpr, 0, Math.PI * 2);
        ctx.fill();

        // Distant mountain ridge
        const horizon = h * 0.62 + py * 0.3;
        ctx.beginPath();
        ctx.moveTo(0, horizon);
        for (let x = 0; x <= w; x += 16 * dpr) {
          const ridge =
            Math.sin((x + px * 0.55) * 0.0045) * 34 * dpr +
            Math.cos((x + px * 0.55) * 0.011) * 18 * dpr;
          ctx.lineTo(x, horizon - 26 * dpr - Math.abs(ridge));
        }
        ctx.lineTo(w, horizon + 10 * dpr);
        ctx.lineTo(0, horizon + 10 * dpr);
        ctx.closePath();
        ctx.fillStyle = "#121b38";
        ctx.fill();

        // Lake surface
        const lake = ctx.createLinearGradient(0, horizon, 0, h);
        lake.addColorStop(0, "#172244");
        lake.addColorStop(0.55, "#101935");
        lake.addColorStop(1, "#090f24");
        ctx.fillStyle = lake;
        ctx.fillRect(0, horizon, w, h - horizon);

        // Shimmering moonlight reflections on water
        for (let i = 0; i < 24; i++) {
          const ry = horizon + 10 * dpr + i * ((h - horizon) / 24);
          const rw = (58 - i * 1.4 + Math.sin(t * 2.5 + i) * 14) * dpr;
          const rx = moonX + Math.sin(t * 1.8 + i * 0.7) * 12 * dpr;
          ctx.fillStyle = `rgba(199, 210, 254, ${(0.22 - i * 0.006).toFixed(3)})`;
          ctx.fillRect(rx - rw / 2, ry, Math.max(8 * dpr, rw), 2 * dpr);
        }

        // Gentle fireflies
        for (const p of particles) {
          p.x = wrap(p.x + p.vx, 1);
          p.y = wrap(p.y + p.vy, 1);
          const fx = wrap(p.x * w - px * 0.9, w);
          const fy = horizon - 40 * dpr + p.y * (h * 0.42);
          const glow = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3 + p.phase));
          ctx.fillStyle = `rgba(196, 181, 253, ${glow.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(fx, fy, p.r * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (scene === "forest") {
        // Misty Pine Forest twilight blue-green atmosphere
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#1a2a47");
        sky.addColorStop(0.45, "#334d6e");
        sky.addColorStop(0.8, "#5d7a99");
        sky.addColorStop(1, "#1c2c3d");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Soft diffused moon-mist glow
        const glowX = wrap(w * 0.48 - px * 0.2, w);
        const glowY = h * 0.28 + py * 0.2;
        const glow = ctx.createRadialGradient(glowX, glowY, 12 * dpr, glowX, glowY, 240 * dpr);
        glow.addColorStop(0, "rgba(224, 242, 254, 0.36)");
        glow.addColorStop(1, "rgba(224, 242, 254, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        // 4 parallax pine ridge layers with mist bands between them
        const layers = [
          { y: 0.54, depth: 0.3, color: "#2b425c", treeH: 62, spacing: 34 },
          { y: 0.65, depth: 0.52, color: "#1e3248", treeH: 88, spacing: 44 },
          { y: 0.77, depth: 0.78, color: "#132234", treeH: 118, spacing: 54 },
          { y: 0.9, depth: 1.05, color: "#0b1523", treeH: 145, spacing: 66 },
        ];

        for (let l = 0; l < layers.length; l++) {
          const lay = layers[l];
          const baseY = h * lay.y + py * lay.depth * 0.35;
          const step = lay.spacing * dpr;
          const shift = wrap(px * lay.depth, step);

          ctx.fillStyle = lay.color;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = -step; x <= w + step; x += step) {
            const worldIdx = Math.floor((x + px * lay.depth) / step);
            const variance = 0.72 + Math.abs(Math.sin(worldIdx * 12.9898 + l)) * 0.55;
            const th = lay.treeH * dpr * variance;
            const tx = x - shift;
            ctx.lineTo(tx, baseY);
            ctx.lineTo(tx + step * 0.5, baseY - th);
            ctx.lineTo(tx + step, baseY);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();

          // Drifting silver mist band
          const mistGrad = ctx.createLinearGradient(0, baseY - 22 * dpr, 0, baseY + 46 * dpr);
          mistGrad.addColorStop(0, "rgba(226, 238, 252, 0)");
          mistGrad.addColorStop(0.5, `rgba(219, 234, 254, ${(0.16 - l * 0.025).toFixed(3)})`);
          mistGrad.addColorStop(1, "rgba(226, 238, 252, 0)");
          ctx.fillStyle = mistGrad;
          ctx.fillRect(0, baseY - 22 * dpr, w, 68 * dpr);
        }

        // Floating forest motes
        for (const p of particles) {
          p.x = wrap(p.x + p.vx * 1.4, 1);
          p.y = wrap(p.y + p.vy * 0.9, 1);
          const fx = wrap(p.x * w - px * 0.85, w);
          const fy = p.y * h;
          const alpha = 0.2 + 0.45 * Math.sin(t * 2 + p.phase);
          ctx.fillStyle = `rgba(224, 242, 254, ${Math.max(0.08, alpha).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(fx, fy, p.r * 0.9 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (scene === "ocean") {
        // Twilight-Lavender to Soft Peach Sunset Sky
        const horizon = h * 0.54 + py * 0.28;
        const sky = ctx.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, "#1e2952");
        sky.addColorStop(0.45, "#4c5194");
        sky.addColorStop(0.78, "#9381c9");
        sky.addColorStop(1, "#f2c1b6");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, horizon + 4 * dpr);

        // Low setting sun
        const sunX = wrap(w * 0.52 - px * 0.22, w + 180 * dpr) - 90 * dpr;
        const sunY = horizon - 12 * dpr;
        const sunGlow = ctx.createRadialGradient(sunX, sunY, 10 * dpr, sunX, sunY, 180 * dpr);
        sunGlow.addColorStop(0, "rgba(255, 240, 224, 0.9)");
        sunGlow.addColorStop(0.35, "rgba(248, 195, 178, 0.35)");
        sunGlow.addColorStop(1, "rgba(248, 195, 178, 0)");
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 180 * dpr, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fff5eb";
        ctx.beginPath();
        ctx.arc(sunX, sunY, 34 * dpr, 0, Math.PI * 2);
        ctx.fill();

        // Ocean body
        const sea = ctx.createLinearGradient(0, horizon, 0, h);
        sea.addColorStop(0, "#3d467c");
        sea.addColorStop(0.45, "#23305e");
        sea.addColorStop(1, "#101b3d");
        ctx.fillStyle = sea;
        ctx.fillRect(0, horizon, w, h - horizon);

        // Sun reflection shimmer on ocean
        for (let i = 0; i < 18; i++) {
          const ry = horizon + 8 * dpr + i * ((h - horizon) / 18);
          const rw = (90 - i * 2.2 + Math.sin(t * 2.3 + i) * 20) * dpr;
          const rx = sunX + Math.sin(t * 1.4 + i) * 14 * dpr;
          ctx.fillStyle = `rgba(254, 226, 210, ${(0.34 - i * 0.015).toFixed(3)})`;
          ctx.fillRect(rx - rw / 2, ry, Math.max(14 * dpr, rw), 2.5 * dpr);
        }

        // Layered undulating translucent waves
        for (let waveIdx = 0; waveIdx < 6; waveIdx++) {
          const wy = horizon + (waveIdx + 0.6) * ((h - horizon) / 6.2);
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 20 * dpr) {
            const offset =
              Math.sin((x + px * (0.4 + waveIdx * 0.14)) * 0.006 + t * (1.2 + waveIdx * 0.15) + waveIdx) *
                (7 + waveIdx * 2) *
                dpr;
            ctx.lineTo(x, wy + offset);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fillStyle = `rgba(26, 40, 82, ${(0.22 + waveIdx * 0.08).toFixed(2)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(199, 210, 254, ${(0.18 + waveIdx * 0.03).toFixed(2)})`;
          ctx.lineWidth = 1.2 * dpr;
          ctx.stroke();
        }
      } else {
        // Floating Cloud Sanctuary
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#243b80");
        sky.addColorStop(0.45, "#4c6ef5");
        sky.addColorStop(0.8, "#9fb8f7");
        sky.addColorStop(1, "#e0e7ff");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Soft upper stars / stardust
        for (const s of stars.slice(0, 55)) {
          const sx = wrap(s.x * w - px * s.depth * 0.6, w);
          const sy = s.y * h * 0.7 + py * 0.15;
          const alpha = 0.25 + 0.45 * Math.sin(t * 1.8 + s.twinkle);
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, s.r * dpr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Soft drifting cloud puffs
        for (const c of clouds) {
          c.x += c.speed;
          const cx = wrap(c.x * w - px * c.depth, w + 320 * dpr) - 160 * dpr;
          const cy = c.y * h + py * c.depth * 0.45 + Math.sin(t + c.scale * 4) * 5 * dpr;
          const r = 56 * c.scale * dpr;

          const puffs = [
            { dx: 0, dy: 0, rad: r },
            { dx: -r * 0.72, dy: r * 0.16, rad: r * 0.76 },
            { dx: r * 0.78, dy: r * 0.18, rad: r * 0.8 },
            { dx: r * 0.25, dy: -r * 0.28, rad: r * 0.72 },
          ];
          for (const pf of puffs) {
            const cg = ctx.createRadialGradient(
              cx + pf.dx,
              cy + pf.dy - pf.rad * 0.2,
              pf.rad * 0.1,
              cx + pf.dx,
              cy + pf.dy,
              pf.rad
            );
            cg.addColorStop(0, "rgba(255, 255, 255, 0.72)");
            cg.addColorStop(0.55, "rgba(232, 236, 255, 0.42)");
            cg.addColorStop(1, "rgba(224, 231, 255, 0)");
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(cx + pf.dx, cy + pf.dy, pf.rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [is3D]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    panRef.current.dragging = true;
    panRef.current.lastX = e.clientX;
    panRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!panRef.current.dragging) return;
    const dx = e.clientX - panRef.current.lastX;
    const dy = e.clientY - panRef.current.lastY;
    panRef.current.targetX -= dx * 1.1;
    panRef.current.targetY += dy * 0.45;
    panRef.current.lastX = e.clientX;
    panRef.current.lastY = e.clientY;
  };

  const handlePointerUp = () => {
    panRef.current.dragging = false;
  };

  const currentPanoramaObj =
    PANORAMA_SCENES.find((s) => s.id === activeScene) ?? PANORAMA_SCENES[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Interactive 3D WebXR Worlds &amp; 360° Horizon Sanctuaries
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            VR Relaxation Rooms
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Walk through interactive 3D sanctuaries with WebXR headset support, spatial audio, and
            live atmosphere moods—or unwind inside 360° horizon panoramas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!is3D && (
            <button
              type="button"
              onClick={() => void toggleAmbientSound()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                ambientAudioOn
                  ? "border-indigo-300 dark:border-indigo-500/50 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-800 dark:text-indigo-200"
                  : "border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              }`}
            >
              {ambientAudioOn ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Ambient Sound On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  Pair Ambient Sound
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            {is3D ? "Fullscreen VR" : "Fullscreen Ambient"}
          </button>
        </div>
      </div>

      {/* Main Interactive VR Viewport */}
      <div
        ref={containerRef}
        className={
          isFullscreen
            ? "fixed inset-0 z-50 bg-slate-950 flex flex-col"
            : "relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-md bg-slate-950 h-[480px] sm:h-[580px]"
        }
      >
        {is3D ? (
          <>
            {activeScene === "kyoto-sanctuary" && (
              <KyotoSanctuaryVR
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => void toggleFullscreen()}
                onSpatialAudioStart={handleSpatialAudioStart}
              />
            )}
            {activeScene === "sunlit-sanctuary" && (
              <SunlitSanctuaryVR
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => void toggleFullscreen()}
                onSpatialAudioStart={handleSpatialAudioStart}
              />
            )}
            {activeScene === "kyoto-tea-pavilion" && (
              <KyotoTeaPavilionVR
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => void toggleFullscreen()}
                onSpatialAudioStart={handleSpatialAudioStart}
              />
            )}
          </>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-full w-full cursor-grab active:cursor-grabbing touch-none block"
              aria-label={`Interactive scenic environment: ${currentPanoramaObj.title}`}
            />

            {/* Optional Calming Visual Focus Point */}
            {showFocusAnchor && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-14 w-14 rounded-full border border-white/45 bg-white/15 backdrop-blur-xs animate-pulse" />
              </div>
            )}

            {/* Top Measured Scrim Overlay */}
            <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-slate-950/75 via-slate-950/30 to-transparent px-5 py-4 flex items-center justify-between gap-4">
              <div className="text-white">
                <p className="text-xs font-medium text-indigo-200">{currentPanoramaObj.vibe}</p>
                <h2 className="text-lg font-bold tracking-tight">{currentPanoramaObj.title}</h2>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoDrift((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900/65 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md border border-white/15 transition-colors hover:bg-slate-900/85 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {autoDrift ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {autoDrift ? "Pause Drift" : "Auto Drift"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowFocusAnchor((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium backdrop-blur-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showFocusAnchor
                      ? "bg-indigo-600/85 text-white border-indigo-400/50"
                      : "bg-slate-900/65 text-white border-white/15 hover:bg-slate-900/85"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Focus Point
                </button>
                {isFullscreen && (
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    Exit
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Drag Hint & Scene Description */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent px-5 py-4 flex flex-wrap items-end justify-between gap-3">
              <p className="max-w-lg text-xs leading-relaxed text-slate-200">
                {currentPanoramaObj.subtitle}
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-200">
                <MoveHorizontal className="h-3.5 w-3.5" />
                Drag to pan 360° horizon
              </span>
            </div>
          </>
        )}
      </div>

      {/* Interactive 3D & WebXR Walkable Worlds */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Box className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Interactive 3D &amp; WebXR Rooms</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {THREE_D_ROOMS.map((room) => {
            const active = room.id === activeScene;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => setActiveScene(room.id)}
                className={`rounded-2xl p-4 text-left transition-all border cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                    : "glass-panel text-slate-800 dark:text-slate-100 hover:border-indigo-300 dark:hover:border-indigo-500/60"
                }`}
              >
                <p
                  className={`text-xs font-medium ${
                    active ? "text-indigo-200" : "text-indigo-600 dark:text-indigo-400"
                  }`}
                >
                  {room.vibe}
                </p>
                <h3 className="mt-1 text-sm font-bold">{room.title}</h3>
                <p
                  className={`mt-1.5 text-xs leading-relaxed ${
                    active ? "text-indigo-100" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {room.subtitle}
                </p>
                <p
                  className={`mt-2.5 text-[11px] font-medium ${
                    active ? "text-indigo-200" : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {room.highlights}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Classic 360° Horizon Panoramas */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Compass className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>360° Horizon Panoramas</span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PANORAMA_SCENES.map((scene) => {
            const active = scene.id === activeScene;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => setActiveScene(scene.id)}
                className={`rounded-2xl p-4 text-left transition-all border cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                    : "glass-panel text-slate-800 dark:text-slate-100 hover:border-indigo-300 dark:hover:border-indigo-500/60"
                }`}
              >
                <p
                  className={`text-xs ${
                    active ? "text-indigo-200" : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {scene.vibe}
                </p>
                <h3 className="mt-1 text-sm font-bold">{scene.title}</h3>
                <p
                  className={`mt-1.5 text-xs leading-relaxed ${
                    active ? "text-indigo-100" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {scene.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

