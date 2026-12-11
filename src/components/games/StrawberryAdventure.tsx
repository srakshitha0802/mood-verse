import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Heart,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  Award,
  Home,
  Zap,
  Shield,
  Gamepad2,
} from "lucide-react";

type CharacterId = "classic" | "choco" | "golden";
type GameScreen = "title" | "playing" | "paused" | "level_clear" | "gameover";
type BerryAnimState =
  | "idle"
  | "running"
  | "jumping"
  | "falling"
  | "collecting"
  | "hurt"
  | "winning"
  | "losing";

interface CharacterConfig {
  id: CharacterId;
  name: string;
  subtitle: string;
  suitColor: string;
  suitShade: string;
  dripColor?: string;
  seedColor: string;
  leafColor: string;
  leafDark: string;
  furColor: string;
  furShade: string;
  earInner: string;
  accentBadge: string;
  stats: { speed: number; jump: number; magnet: number };
  physics: {
    maxSpeed: number;
    accel: number;
    friction: number;
    jumpVelocity: number;
    gravity: number;
    magnetRadius: number;
  };
}

interface LevelTheme {
  level: number;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  hillFar: string;
  hillNear: string;
  grassTop: string;
  grassEdge: string;
  dirtColor: string;
  dirtDark: string;
  length: number;
  speedFactor: number;
}

interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  type: "wood" | "moving" | "bouncy";
  moveRange?: number;
  moveSpeed?: number;
  baseX?: number;
  phase?: number;
  dx?: number;
  bounceAnim?: number;
}

interface Collectible {
  id: string;
  type: "strawberry" | "cherry" | "star" | "heart";
  x: number;
  y: number;
  collected: boolean;
  bobPhase: number;
}

interface Obstacle {
  id: string;
  type: "rock" | "bomb" | "mushroom";
  x: number;
  y: number;
  vx: number;
  minX?: number;
  maxX?: number;
  rot?: number;
  phase: number;
  exploded?: boolean;
}

interface SceneryFlower {
  x: number;
  type: number;
  color: string;
  height: number;
  phase: number;
}

interface Butterfly {
  x: number;
  y: number;
  baseY: number;
  vx: number;
  color: string;
  wingPhase: number;
  size: number;
}

interface LevelData {
  config: LevelTheme;
  groundY: number;
  goalX: number;
  platforms: Platform[];
  collectibles: Collectible[];
  obstacles: Obstacle[];
  sceneryFlowers: SceneryFlower[];
  butterflies: Butterfly[];
}

interface BerryState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: number;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  state: BerryAnimState;
  animTimer: number;
  stateLockTimer: number;
  invulnTimer: number;
  squashX: number;
  squashY: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ScorePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface HighScoreEntry {
  id: number;
  score: number;
  level: number;
  charId: CharacterId;
  date: string;
}

interface GameEngineState {
  charId: CharacterId;
  charCfg: CharacterConfig;
  levelNum: number;
  levelData: LevelData;
  cameraX: number;
  shakeTimer: number;
  shakeIntensity: number;
  score: number;
  lives: number;
  combo: number;
  comboTimer: number;
  starTimer: number;
  berry: BerryState;
  particles: Particle[];
  popups: ScorePopup[];
  hudSyncAccum: number;
}

const STORAGE_KEY = "strawberry_adventure_highscores_v1";

const CHARACTERS: Record<CharacterId, CharacterConfig> = {
  classic: {
    id: "classic",
    name: "Classic Berry",
    subtitle: "Balanced & Agile",
    suitColor: "#ff3b5c",
    suitShade: "#d91e42",
    seedColor: "#ffe66d",
    leafColor: "#38b000",
    leafDark: "#207500",
    furColor: "#fffdf9",
    furShade: "#f2e8df",
    earInner: "#ffb3c1",
    accentBadge: "bg-rose-500",
    stats: { speed: 4, jump: 4, magnet: 2 },
    physics: {
      maxSpeed: 340,
      accel: 2400,
      friction: 2100,
      jumpVelocity: -630,
      gravity: 1650,
      magnetRadius: 42,
    },
  },
  choco: {
    id: "choco",
    name: "Choco-Berry",
    subtitle: "High Jump & Floaty",
    suitColor: "#6b3e26",
    suitShade: "#4a2816",
    dripColor: "#ff4d6d",
    seedColor: "#ffd166",
    leafColor: "#52b788",
    leafDark: "#2d6a4f",
    furColor: "#fff8f0",
    furShade: "#ead8c8",
    earInner: "#f4a261",
    accentBadge: "bg-amber-800",
    stats: { speed: 3, jump: 5, magnet: 3 },
    physics: {
      maxSpeed: 315,
      accel: 2150,
      friction: 1850,
      jumpVelocity: -700,
      gravity: 1480,
      magnetRadius: 52,
    },
  },
  golden: {
    id: "golden",
    name: "Golden Berry",
    subtitle: "Swift & Fruit Magnet",
    suitColor: "#ffb703",
    suitShade: "#fb8500",
    seedColor: "#ffffff",
    leafColor: "#2ec4b6",
    leafDark: "#1b7a71",
    furColor: "#fffef5",
    furShade: "#f5eccd",
    earInner: "#ffd166",
    accentBadge: "bg-amber-500",
    stats: { speed: 5, jump: 4, magnet: 5 },
    physics: {
      maxSpeed: 405,
      accel: 2800,
      friction: 2400,
      jumpVelocity: -645,
      gravity: 1680,
      magnetRadius: 115,
    },
  },
};

const LEVEL_THEMES: LevelTheme[] = [
  {
    level: 1,
    name: "Sunny Meadow",
    skyTop: "#7bdff2",
    skyMid: "#b2f7ef",
    skyBottom: "#eff7f6",
    sunColor: "#fff3b0",
    hillFar: "#b8e0d2",
    hillNear: "#95d5b2",
    grassTop: "#52b788",
    grassEdge: "#40916c",
    dirtColor: "#bc8a5f",
    dirtDark: "#8b5e34",
    length: 3400,
    speedFactor: 1.0,
  },
  {
    level: 2,
    name: "Blossom Bridges",
    skyTop: "#ffccd5",
    skyMid: "#ffe5ec",
    skyBottom: "#fff0f3",
    sunColor: "#ffe5d9",
    hillFar: "#e2afff",
    hillNear: "#c8b6ff",
    grassTop: "#74c69d",
    grassEdge: "#52b788",
    dirtColor: "#a47148",
    dirtDark: "#6f4518",
    length: 4200,
    speedFactor: 1.18,
  },
  {
    level: 3,
    name: "Twilight Berry Woods",
    skyTop: "#3c096c",
    skyMid: "#9d4edd",
    skyBottom: "#ff9e00",
    sunColor: "#ffbd00",
    hillFar: "#5a189a",
    hillNear: "#3c096c",
    grassTop: "#2d6a4f",
    grassEdge: "#1b4332",
    dirtColor: "#582f0e",
    dirtDark: "#331a05",
    length: 5000,
    speedFactor: 1.35,
  },
  {
    level: 4,
    name: "Royal Starlight Garden",
    skyTop: "#10002b",
    skyMid: "#240046",
    skyBottom: "#7b2cbf",
    sunColor: "#ffd166",
    hillFar: "#3c096c",
    hillNear: "#240046",
    grassTop: "#40916c",
    grassEdge: "#1b4332",
    dirtColor: "#432818",
    dirtDark: "#26140b",
    length: 5800,
    speedFactor: 1.5,
  },
];

function getLevelConfig(levelNum: number): LevelTheme {
  if (levelNum <= LEVEL_THEMES.length) {
    return LEVEL_THEMES[levelNum - 1];
  }
  const base = LEVEL_THEMES[(levelNum - 1) % LEVEL_THEMES.length];
  return {
    ...base,
    level: levelNum,
    name: `Overdrive Garden ${levelNum}`,
    length: 5800 + (levelNum - 4) * 700,
    speedFactor: 1.5 + (levelNum - 4) * 0.14,
  };
}

class BerrySoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  init(): void {
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  playTone({
    freq = 440,
    endFreq = null,
    type = "sine",
    duration = 0.15,
    gain = 0.15,
    delay = 0,
  }: {
    freq?: number;
    endFreq?: number | null;
    type?: OscillatorType;
    duration?: number;
    gain?: number;
    delay?: number;
  }): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const vol = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, endFreq),
          now + duration
        );
      }

      vol.gain.setValueAtTime(0.001, now);
      vol.gain.linearRampToValueAtTime(gain, now + 0.015);
      vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(vol);
      vol.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors on restricted contexts
    }
  }

  jump(): void {
    this.playTone({ freq: 290, endFreq: 640, type: "sine", duration: 0.16, gain: 0.14 });
  }

  bounce(): void {
    this.playTone({ freq: 220, endFreq: 780, type: "triangle", duration: 0.24, gain: 0.18 });
  }

  collectBerry(combo = 1): void {
    const pitchBoost = Math.min(combo * 28, 340);
    this.playTone({
      freq: 520 + pitchBoost,
      endFreq: 780 + pitchBoost,
      type: "sine",
      duration: 0.11,
      gain: 0.14,
    });
    this.playTone({
      freq: 780 + pitchBoost,
      endFreq: 1040 + pitchBoost,
      type: "triangle",
      duration: 0.12,
      gain: 0.1,
      delay: 0.05,
    });
  }

  collectStar(): void {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: "triangle", duration: 0.16, gain: 0.14, delay: idx * 0.055 });
    });
  }

  collectHeart(): void {
    this.playTone({ freq: 440, type: "sine", duration: 0.12, gain: 0.15, delay: 0 });
    this.playTone({ freq: 554.37, type: "sine", duration: 0.12, gain: 0.15, delay: 0.08 });
    this.playTone({ freq: 659.25, type: "sine", duration: 0.22, gain: 0.17, delay: 0.16 });
  }

  hurt(): void {
    this.playTone({ freq: 240, endFreq: 75, type: "sawtooth", duration: 0.28, gain: 0.18 });
    this.playTone({ freq: 180, endFreq: 55, type: "square", duration: 0.25, gain: 0.12, delay: 0.04 });
  }

  explosion(): void {
    this.playTone({ freq: 140, endFreq: 32, type: "sawtooth", duration: 0.42, gain: 0.24 });
    this.playTone({ freq: 95, endFreq: 28, type: "square", duration: 0.38, gain: 0.2, delay: 0.03 });
  }

  levelWin(): void {
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.1, 0.2, 0.32, 0.48, 0.6];
    melody.forEach((freq, i) => {
      this.playTone({ freq, type: "triangle", duration: 0.22, gain: 0.16, delay: times[i] });
    });
  }

  gameOver(): void {
    const melody = [440, 392, 349.23, 293.66];
    melody.forEach((freq, i) => {
      this.playTone({ freq, type: "sawtooth", duration: 0.28, gain: 0.13, delay: i * 0.18 });
    });
  }
}

const sfx = new BerrySoundEngine();

function generateLevelData(levelNum: number): LevelData {
  const cfg = getLevelConfig(levelNum);
  const platforms: Platform[] = [];
  const collectibles: Collectible[] = [];
  const obstacles: Obstacle[] = [];
  const sceneryFlowers: SceneryFlower[] = [];
  const butterflies: Butterfly[] = [];

  const GROUND_Y = 455;

  for (let x = 60; x < cfg.length + 500; x += 65 + Math.random() * 65) {
    sceneryFlowers.push({
      x,
      type: Math.floor(Math.random() * 3),
      color: ["#ff4d6d", "#ffbe0b", "#ff758f", "#c77dff", "#4cc9f0"][
        Math.floor(Math.random() * 5)
      ],
      height: 16 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
    });
  }

  for (let i = 0; i < 18 + levelNum * 3; i++) {
    const baseY = 160 + Math.random() * 230;
    butterflies.push({
      x: 200 + Math.random() * cfg.length,
      y: baseY,
      baseY,
      vx: (Math.random() > 0.5 ? 1 : -1) * (25 + Math.random() * 35),
      color: ["#ff70a6", "#ffd670", "#70d6ff", "#e9ff70", "#ff9770"][
        Math.floor(Math.random() * 5)
      ],
      wingPhase: Math.random() * Math.PI * 2,
      size: 6 + Math.random() * 4,
    });
  }

  for (let i = 0; i < 4; i++) {
    collectibles.push({
      id: `start_berry_${i}`,
      type: "strawberry",
      x: 260 + i * 58,
      y: GROUND_Y - 38 - Math.sin((i / 3) * Math.PI) * 35,
      collected: false,
      bobPhase: i * 0.6,
    });
  }

  let cursorX = 560;
  let segIndex = 0;

  while (cursorX < cfg.length - 420) {
    segIndex++;
    const pattern = segIndex % 5;

    if (pattern === 1) {
      const platW = 150 + Math.random() * 50;
      const platY = GROUND_Y - 115;
      platforms.push({
        id: `plat_${segIndex}`,
        x: cursorX,
        y: platY,
        w: platW,
        h: 22,
        type: levelNum >= 3 && segIndex % 2 === 0 ? "moving" : "wood",
        moveRange: 55,
        moveSpeed: 1.6 + levelNum * 0.15,
        baseX: cursorX,
        phase: segIndex,
      });

      const count = 3;
      for (let i = 0; i < count; i++) {
        collectibles.push({
          id: `c_${segIndex}_${i}`,
          type: i === 1 && segIndex % 2 === 0 ? "cherry" : "strawberry",
          x: cursorX + 28 + i * ((platW - 56) / (count - 1)),
          y: platY - 34,
          collected: false,
          bobPhase: i * 0.8,
        });
      }

      obstacles.push({
        id: `obs_${segIndex}`,
        type: levelNum >= 2 && segIndex % 3 === 0 ? "bomb" : "mushroom",
        x: cursorX + platW * 0.5,
        y: GROUND_Y,
        vx: 0,
        phase: Math.random() * Math.PI * 2,
        exploded: false,
      });

      cursorX += platW + 165;
    } else if (pattern === 2) {
      const mushX = cursorX + 40;
      platforms.push({
        id: `bounce_${segIndex}`,
        x: mushX,
        y: GROUND_Y - 28,
        w: 68,
        h: 28,
        type: "bouncy",
        bounceAnim: 0,
      });

      collectibles.push({
        id: `star_${segIndex}`,
        type: "star",
        x: mushX + 125,
        y: GROUND_Y - 235,
        collected: false,
        bobPhase: 0,
      });

      collectibles.push({
        id: `arc1_${segIndex}`,
        type: "strawberry",
        x: mushX + 65,
        y: GROUND_Y - 175,
        collected: false,
        bobPhase: 0.4,
      });

      collectibles.push({
        id: `arc2_${segIndex}`,
        type: "cherry",
        x: mushX + 185,
        y: GROUND_Y - 175,
        collected: false,
        bobPhase: 0.9,
      });

      obstacles.push({
        id: `rock_${segIndex}`,
        type: "rock",
        x: mushX + 135,
        y: GROUND_Y,
        vx: levelNum >= 2 ? -(55 + levelNum * 14) : 0,
        minX: mushX + 80,
        maxX: mushX + 250,
        rot: 0,
        phase: segIndex,
      });

      cursorX += 330;
    } else if (pattern === 3) {
      const p1X = cursorX;
      const p1Y = GROUND_Y - 105;
      const p2X = cursorX + 175;
      const p2Y = GROUND_Y - 195;

      platforms.push({
        id: `tier1_${segIndex}`,
        x: p1X,
        y: p1Y,
        w: 130,
        h: 22,
        type: "wood",
      });

      platforms.push({
        id: `tier2_${segIndex}`,
        x: p2X,
        y: p2Y,
        w: 135,
        h: 22,
        type: "wood",
      });

      collectibles.push({
        id: `t1_f_${segIndex}`,
        type: "strawberry",
        x: p1X + 65,
        y: p1Y - 34,
        collected: false,
        bobPhase: 0.2,
      });

      const giveHeart = segIndex % 6 === 3;
      collectibles.push({
        id: `t2_f_${segIndex}`,
        type: giveHeart ? "heart" : "star",
        x: p2X + 68,
        y: p2Y - 38,
        collected: false,
        bobPhase: 0.7,
      });

      obstacles.push({
        id: `g_obs_${segIndex}`,
        type: segIndex % 2 === 0 ? "bomb" : "mushroom",
        x: p2X + 45,
        y: GROUND_Y,
        vx: 0,
        phase: segIndex * 0.5,
        exploded: false,
      });

      cursorX += 380;
    } else if (pattern === 4) {
      const count = 2 + (levelNum > 2 ? 1 : 0);
      for (let k = 0; k < count; k++) {
        const ox = cursorX + k * 175;
        const obsType: Obstacle["type"] =
          (k + levelNum) % 3 === 0 ? "bomb" : k % 2 === 0 ? "rock" : "mushroom";
        obstacles.push({
          id: `dash_obs_${segIndex}_${k}`,
          type: obsType,
          x: ox,
          y: GROUND_Y,
          vx: obsType === "rock" && levelNum >= 2 ? -(65 + levelNum * 12) : 0,
          minX: ox - 60,
          maxX: ox + 90,
          rot: 0,
          phase: k,
          exploded: false,
        });

        collectibles.push({
          id: `dash_fruit_${segIndex}_${k}`,
          type: k === count - 1 ? "cherry" : "strawberry",
          x: ox,
          y: GROUND_Y - 122,
          collected: false,
          bobPhase: k * 0.5,
        });
      }
      cursorX += count * 185 + 70;
    } else {
      for (let i = 0; i < 4; i++) {
        collectibles.push({
          id: `trail_${segIndex}_${i}`,
          type: i === 3 ? "cherry" : "strawberry",
          x: cursorX + i * 54,
          y: GROUND_Y - 38 - (i % 2) * 26,
          collected: false,
          bobPhase: i * 0.4,
        });
      }
      if (levelNum >= 2) {
        obstacles.push({
          id: `trail_bomb_${segIndex}`,
          type: "bomb",
          x: cursorX + 245,
          y: GROUND_Y,
          vx: 0,
          phase: 0.3,
          exploded: false,
        });
      }
      cursorX += 320;
    }
  }

  return {
    config: cfg,
    groundY: GROUND_Y,
    goalX: cfg.length,
    platforms,
    collectibles,
    obstacles,
    sceneryFlowers,
    butterflies,
  };
}

function drawBerryCharacter(
  ctx: CanvasRenderingContext2D,
  berry: BerryState,
  charCfg: CharacterConfig,
  time: number
): void {
  const {
    x,
    y,
    facing,
    state,
    animTimer,
    invulnTimer,
    squashX,
    squashY,
  } = berry;

  if (invulnTimer > 0 && state !== "hurt" && Math.floor(invulnTimer * 18) % 2 === 0) {
    return;
  }

  ctx.save();
  ctx.translate(x, y);

  ctx.save();
  ctx.fillStyle = "rgba(20, 40, 30, 0.22)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 20 * squashX, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  let tilt = 0;
  let bobY = 0;
  let extraSquashX = squashX;
  let extraSquashY = squashY;

  if (state === "idle") {
    const breathe = Math.sin(time * 3.4);
    extraSquashX *= 1 + breathe * 0.035;
    extraSquashY *= 1 - breathe * 0.035;
  } else if (state === "running") {
    const stride = Math.sin(animTimer * 16);
    bobY = -Math.abs(stride) * 5.5;
    tilt = 0.14 * facing;
    extraSquashX *= 1 + Math.abs(stride) * 0.04;
    extraSquashY *= 1 - Math.abs(stride) * 0.04;
  } else if (state === "jumping") {
    tilt = 0.08 * facing;
  } else if (state === "falling") {
    tilt = -0.06 * facing;
  } else if (state === "collecting") {
    const pop = Math.sin(Math.min(1, animTimer * 4) * Math.PI);
    bobY = -pop * 8;
    extraSquashX *= 1 + pop * 0.08;
    extraSquashY *= 1 + pop * 0.08;
  } else if (state === "hurt") {
    tilt = -0.28 * facing;
    bobY = -4;
  } else if (state === "winning") {
    const jumpDance = Math.abs(Math.sin(time * 7.5));
    bobY = -jumpDance * 22;
    tilt = Math.sin(time * 7.5) * 0.15;
    extraSquashX *= 1 - jumpDance * 0.07;
    extraSquashY *= 1 + jumpDance * 0.08;
  } else if (state === "losing") {
    bobY = 5;
    extraSquashX *= 1.16;
    extraSquashY *= 0.82;
    tilt = 0.12 * facing;
  }

  ctx.translate(0, bobY);
  ctx.rotate(tilt);
  ctx.scale(facing * extraSquashX, extraSquashY);

  // Fluffy Bunny Tail
  ctx.fillStyle = charCfg.furColor;
  ctx.strokeStyle = "#4a3531";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-16, -15, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const runCycle = state === "running" ? Math.sin(animTimer * 16) : 0;
  const winWave = state === "winning" ? Math.sin(time * 12) : 0;

  // Back Leg
  ctx.fillStyle = charCfg.furShade;
  ctx.beginPath();
  ctx.ellipse(
    -5 - runCycle * 8,
    -5 - Math.max(0, -runCycle) * 5,
    7,
    5,
    -runCycle * 0.4,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.stroke();

  // Back Arm
  ctx.save();
  ctx.translate(-6, -23);
  ctx.rotate(state === "winning" ? -2.3 + winWave * 0.3 : -runCycle * 0.65);
  ctx.fillStyle = charCfg.furShade;
  ctx.beginPath();
  ctx.ellipse(0, 6, 4.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Strawberry Outfit Torso
  ctx.fillStyle = charCfg.suitColor;
  ctx.beginPath();
  ctx.moveTo(-15, -31);
  ctx.bezierCurveTo(-19, -18, -14, -6, 0, -6);
  ctx.bezierCurveTo(14, -6, 19, -18, 15, -31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (charCfg.dripColor) {
    ctx.fillStyle = charCfg.dripColor;
    ctx.beginPath();
    ctx.moveTo(-14, -29);
    ctx.quadraticCurveTo(-9, -22, -4, -27);
    ctx.quadraticCurveTo(0, -21, 5, -27);
    ctx.quadraticCurveTo(10, -22, 14, -29);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = charCfg.seedColor;
  const seeds: Array<[number, number]> = [
    [-7, -21],
    [0, -19],
    [7, -21],
    [-4, -13],
    [4, -13],
  ];
  seeds.forEach(([sx, sy]) => {
    ctx.beginPath();
    ctx.ellipse(sx, sy, 1.5, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Leafy Strawberry Collar
  ctx.fillStyle = charCfg.leafColor;
  ctx.beginPath();
  ctx.moveTo(-15, -30);
  ctx.lineTo(-9, -24);
  ctx.lineTo(-3, -29);
  ctx.lineTo(3, -23);
  ctx.lineTo(9, -29);
  ctx.lineTo(15, -30);
  ctx.lineTo(12, -33);
  ctx.lineTo(-12, -33);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Front Leg
  ctx.fillStyle = charCfg.furColor;
  ctx.beginPath();
  ctx.ellipse(
    6 + runCycle * 8,
    -5 - Math.max(0, runCycle) * 5,
    7.5,
    5.2,
    runCycle * 0.4,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.stroke();

  // Bunny Head
  ctx.fillStyle = charCfg.furColor;
  ctx.beginPath();
  ctx.ellipse(1, -44, 17, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Floppy Bunny Ears
  let earAngleBack = -0.25 + Math.sin(time * 2.5) * 0.05;
  let earAngleFront = -0.1 + Math.cos(time * 2.8) * 0.05;

  if (state === "running") {
    earAngleBack = -0.75 + Math.sin(animTimer * 16) * 0.16;
    earAngleFront = -0.55 + Math.cos(animTimer * 16) * 0.16;
  } else if (state === "jumping") {
    earAngleBack = -0.05;
    earAngleFront = 0.08;
  } else if (state === "falling") {
    earAngleBack = -0.95;
    earAngleFront = -0.8;
  } else if (state === "hurt") {
    earAngleBack = -1.1;
    earAngleFront = 0.35;
  } else if (state === "winning") {
    earAngleBack = -0.15 + Math.sin(time * 14) * 0.2;
    earAngleFront = 0.15 - Math.sin(time * 14) * 0.2;
  } else if (state === "losing") {
    earAngleBack = -1.35;
    earAngleFront = 1.25;
  }

  ctx.save();
  ctx.translate(-5, -56);
  ctx.rotate(earAngleBack);
  ctx.fillStyle = charCfg.furShade;
  ctx.beginPath();
  ctx.ellipse(0, -13, 5.2, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(4, -56);
  ctx.rotate(earAngleFront);
  ctx.fillStyle = charCfg.furColor;
  ctx.beginPath();
  ctx.ellipse(0, -14, 5.5, 14.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = charCfg.earInner;
  ctx.beginPath();
  ctx.ellipse(0.5, -14, 2.6, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Strawberry Leaf Beret
  ctx.save();
  ctx.translate(2, -58);
  if (state === "losing") ctx.rotate(0.25);
  ctx.fillStyle = charCfg.leafColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = charCfg.leafDark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.quadraticCurveTo(2, -8, 6, -7);
  ctx.stroke();
  ctx.restore();

  // Face
  const isBlinking = state === "idle" && Math.sin(time * 1.7) > 0.96;

  ctx.fillStyle = "rgba(255, 107, 139, 0.45)";
  ctx.beginPath();
  ctx.ellipse(11, -40, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-6, -40, 3.2, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#3b2322";
  ctx.fillStyle = "#3b2322";
  ctx.lineWidth = 2.2;

  if (state === "collecting" || state === "winning") {
    ctx.beginPath();
    ctx.arc(8, -44, 3.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-3, -44, 3.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else if (state === "losing") {
    const drawX = (ex: number, ey: number) => {
      ctx.beginPath();
      ctx.moveTo(ex - 2.5, ey - 2.5);
      ctx.lineTo(ex + 2.5, ey + 2.5);
      ctx.moveTo(ex + 2.5, ey - 2.5);
      ctx.lineTo(ex - 2.5, ey + 2.5);
      ctx.stroke();
    };
    drawX(8, -44);
    drawX(-3, -44);
  } else if (state === "hurt") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(8, -44, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-3, -44, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#3b2322";
    ctx.beginPath();
    ctx.arc(9, -44, 1.8, 0, Math.PI * 2);
    ctx.arc(-2, -44, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (isBlinking) {
    ctx.beginPath();
    ctx.moveTo(5, -44);
    ctx.lineTo(11, -44);
    ctx.moveTo(-6, -44);
    ctx.lineTo(0, -44);
    ctx.stroke();
  } else {
    const eyeR = state === "jumping" ? 3.8 : 3.3;
    ctx.beginPath();
    ctx.arc(8, -44.5, eyeR, 0, Math.PI * 2);
    ctx.arc(-3, -44.5, eyeR - 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(9.2, -45.8, 1.4, 0, Math.PI * 2);
    ctx.arc(-1.8, -45.8, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#ff6b8b";
  ctx.beginPath();
  ctx.arc(3.5, -40.5, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#3b2322";
  ctx.lineWidth = 1.7;
  if (state === "hurt" || state === "losing") {
    ctx.beginPath();
    ctx.arc(3.5, -36.5, 2.5, Math.PI, 0);
    ctx.stroke();
  } else if (state === "collecting" || state === "winning" || state === "jumping") {
    ctx.fillStyle = "#ff758f";
    ctx.beginPath();
    ctx.arc(3.5, -38.5, 3.2, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(1.8, -38.5, 1.8, 0, Math.PI);
    ctx.arc(5.2, -38.5, 1.8, 0, Math.PI);
    ctx.stroke();
  }

  // Front Arm
  ctx.save();
  ctx.translate(4, -23);
  ctx.rotate(state === "winning" ? -2.4 - winWave * 0.3 : runCycle * 0.65);
  ctx.fillStyle = charCfg.furColor;
  ctx.strokeStyle = "#4a3531";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 6, 4.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawParallaxBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cameraX: number,
  theme: LevelTheme,
  time: number,
  flowers: SceneryFlower[],
  butterflies: Butterfly[]
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, theme.skyTop);
  skyGrad.addColorStop(0.55, theme.skyMid);
  skyGrad.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  if (theme.level >= 3) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
    for (let i = 0; i < 36; i++) {
      const sx =
        (((i * 197 - cameraX * 0.04) % (width + 100)) + (width + 100)) %
          (width + 100) -
        50;
      const sy = 25 + ((i * 53) % 210);
      const twinkle = 0.4 + 0.6 * Math.sin(time * 3 + i);
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 3 === 0 ? 2.2 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const sunX = width * 0.78 - ((cameraX * 0.02) % 120);
  const sunY = 95;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 85);
  sunGlow.addColorStop(0, theme.sunColor);
  sunGlow.addColorStop(0.45, "rgba(255, 243, 176, 0.45)");
  sunGlow.addColorStop(1, "rgba(255, 243, 176, 0)");
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 32, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle =
    theme.level >= 3 ? "rgba(255, 230, 250, 0.25)" : "rgba(255, 255, 255, 0.85)";
  for (let i = 0; i < 8; i++) {
    const span = width + 320;
    const cx =
      (((i * 260 + time * 14 - cameraX * 0.12) % span) + span) % span - 160;
    const cy = 55 + (i % 3) * 44;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy - 8, 28, 0, Math.PI * 2);
    ctx.arc(cx + 48, cy, 23, 0, Math.PI * 2);
    ctx.arc(cx + 24, cy + 8, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = theme.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let sx = 0; sx <= width + 40; sx += 40) {
    const worldX = sx + cameraX * 0.22;
    const hy =
      310 + Math.sin(worldX * 0.0045) * 42 + Math.cos(worldX * 0.009) * 20;
    ctx.lineTo(sx, hy);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 10; i++) {
    const span = 2200;
    const mx = (((i * 240 - cameraX * 0.28) % span) + span) % span - 120;
    const my = 365 + (i % 2) * 18;
    ctx.save();
    ctx.translate(mx, my);
    ctx.fillStyle = "rgba(255, 248, 240, 0.55)";
    ctx.fillRect(-7, -38, 14, 42);
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(255, 117, 143, 0.55)" : "rgba(199, 125, 255, 0.55)";
    ctx.beginPath();
    ctx.arc(0, -38, 26, Math.PI, 0);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = theme.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let sx = 0; sx <= width + 30; sx += 30) {
    const worldX = sx + cameraX * 0.45;
    const hy = 365 + Math.sin(worldX * 0.007 + 1.4) * 28;
    ctx.lineTo(sx, hy);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  const groundY = 455;
  ctx.fillStyle = theme.dirtColor;
  ctx.fillRect(0, groundY, width, height - groundY);

  ctx.fillStyle = theme.dirtDark;
  for (let sx = -((cameraX * 1.0) % 90); sx < width + 90; sx += 90) {
    ctx.beginPath();
    ctx.ellipse(sx + 25, groundY + 34, 14, 6, 0.1, 0, Math.PI * 2);
    ctx.ellipse(sx + 68, groundY + 56, 10, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = theme.grassTop;
  ctx.fillRect(0, groundY - 6, width, 18);

  ctx.fillStyle = theme.grassEdge;
  const bladeStep = 24;
  const startBlade = -(cameraX % bladeStep) - bladeStep;
  for (let bx = startBlade; bx < width + bladeStep; bx += bladeStep) {
    ctx.beginPath();
    ctx.arc(bx + bladeStep * 0.5, groundY + 11, bladeStep * 0.52, 0, Math.PI);
    ctx.fill();
  }

  flowers.forEach((f) => {
    const sx = f.x - cameraX;
    if (sx < -30 || sx > width + 30) return;

    const sway = Math.sin(time * 2.6 + f.phase) * 4;
    ctx.save();
    ctx.translate(sx, groundY - 4);
    ctx.strokeStyle = "#2d6a4f";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 0.5, -f.height * 0.5, sway, -f.height);
    ctx.stroke();

    ctx.translate(sway, -f.height);
    ctx.fillStyle = f.color;
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2 + time * 0.4;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * 4.5, Math.sin(ang) * 4.5, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  butterflies.forEach((b) => {
    const sx = b.x - cameraX;
    if (sx < -40 || sx > width + 40) return;

    const flap = Math.abs(Math.sin(time * 13 + b.wingPhase));
    ctx.save();
    ctx.translate(sx, b.y);
    ctx.fillStyle = b.color;
    ctx.strokeStyle = "rgba(40,20,30,0.45)";
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.ellipse(
      -b.size * 0.5 * flap,
      -2,
      b.size * flap,
      b.size * 0.75,
      -0.3,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(
      b.size * 0.5 * flap,
      2,
      b.size * 0.85 * flap,
      b.size * 0.65,
      0.3,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

function drawPlatformsAndGoal(
  ctx: CanvasRenderingContext2D,
  platforms: Platform[],
  goalX: number,
  groundY: number,
  cameraX: number,
  width: number,
  time: number
): void {
  platforms.forEach((p) => {
    const sx = p.x - cameraX;
    if (sx + p.w < -40 || sx > width + 40) return;

    if (p.type === "bouncy") {
      const bounceScaleY = 1 - (p.bounceAnim || 0) * 0.32;
      const bounceScaleX = 1 + (p.bounceAnim || 0) * 0.22;
      ctx.save();
      ctx.translate(sx + p.w * 0.5, p.y + p.h);
      ctx.scale(bounceScaleX, bounceScaleY);

      ctx.fillStyle = "#fff3e0";
      ctx.strokeStyle = "#5c3a21";
      ctx.lineWidth = 2.2;
      ctx.fillRect(-12, -22, 24, 22);
      ctx.strokeRect(-12, -22, 24, 22);

      ctx.fillStyle = "#ff4d8d";
      ctx.beginPath();
      ctx.ellipse(0, -22, p.w * 0.52, 13, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-14, -27, 3.5, 0, Math.PI * 2);
      ctx.arc(0, -30, 4.2, 0, Math.PI * 2);
      ctx.arc(14, -27, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(sx, p.y);

      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.beginPath();
      ctx.roundRect(3, 5, p.w, p.h, 8);
      ctx.fill();

      ctx.fillStyle = p.type === "moving" ? "#b56576" : "#a47148";
      ctx.strokeStyle = "#4a2c11";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(0, 0, p.w, p.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#52b788";
      ctx.beginPath();
      ctx.roundRect(2, -2, p.w - 4, 8, 6);
      ctx.fill();

      ctx.fillStyle = "#ffe66d";
      ctx.beginPath();
      ctx.arc(10, 13, 2.5, 0, Math.PI * 2);
      ctx.arc(p.w - 10, 13, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  });

  const gx = goalX - cameraX;
  if (gx > -160 && gx < width + 160) {
    ctx.save();
    ctx.translate(gx, groundY);

    ctx.fillStyle = "#ffccd5";
    ctx.strokeStyle = "#800f2f";
    ctx.lineWidth = 3;
    ctx.fillRect(-52, -165, 16, 165);
    ctx.strokeRect(-52, -165, 16, 165);
    ctx.fillRect(36, -165, 16, 165);
    ctx.strokeRect(36, -165, 16, 165);

    ctx.fillStyle = "#ff4d6d";
    ctx.beginPath();
    ctx.arc(0, -165, 52, Math.PI, 0);
    ctx.lineWidth = 14;
    ctx.strokeStyle = "#ff4d6d";
    ctx.stroke();

    const bob = Math.sin(time * 3.5) * 6;
    ctx.translate(0, -215 + bob);
    ctx.fillStyle = "#ff2a55";
    ctx.strokeStyle = "#590d22";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.bezierCurveTo(-22, 8, -20, -16, 0, -14);
    ctx.bezierCurveTo(20, -16, 22, 8, 0, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#38b000";
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(0, -6);
    ctx.lineTo(14, -14);
    ctx.lineTo(6, -20);
    ctx.lineTo(0, -14);
    ctx.lineTo(-6, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffe66d";
    ctx.strokeStyle = "#590d22";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-30, 26, 60, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#590d22";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("GOAL!", 0, 40);

    ctx.restore();
  }
}

function drawCollectibles(
  ctx: CanvasRenderingContext2D,
  collectibles: Collectible[],
  cameraX: number,
  width: number,
  time: number
): void {
  collectibles.forEach((item) => {
    if (item.collected) return;
    const sx = item.x - cameraX;
    if (sx < -40 || sx > width + 40) return;

    const bob = Math.sin(time * 4 + item.bobPhase) * 5;
    ctx.save();
    ctx.translate(sx, item.y + bob);

    if (item.type === "strawberry") {
      ctx.fillStyle = "rgba(255, 77, 109, 0.18)";
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ff2a55";
      ctx.strokeStyle = "#590d22";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 13);
      ctx.bezierCurveTo(-13, 5, -12, -10, 0, -8);
      ctx.bezierCurveTo(12, -10, 13, 5, 0, 13);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffe66d";
      [
        [-4, -2],
        [4, -2],
        [0, 3],
        [-3, 6],
        [3, 6],
      ].forEach(([px, py]) => {
        ctx.beginPath();
        ctx.arc(px, py, 1.2, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = "#38b000";
      ctx.beginPath();
      ctx.moveTo(-8, -8);
      ctx.lineTo(0, -4);
      ctx.lineTo(8, -8);
      ctx.lineTo(0, -13);
      ctx.closePath();
      ctx.fill();
    } else if (item.type === "cherry") {
      ctx.strokeStyle = "#2d6a4f";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.quadraticCurveTo(-2, -10, 4, -14);
      ctx.quadraticCurveTo(7, -6, 7, 6);
      ctx.stroke();

      ctx.fillStyle = "#52b788";
      ctx.beginPath();
      ctx.ellipse(9, -13, 6, 3, -0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#d90429";
      ctx.strokeStyle = "#4a0410";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-6, 6, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(7, 8, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-8, 4, 1.8, 0, Math.PI * 2);
      ctx.arc(5, 6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.type === "star") {
      const pulse = 1 + Math.sin(time * 6) * 0.1;
      ctx.scale(pulse, pulse);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
      glow.addColorStop(0, "rgba(255, 230, 109, 0.85)");
      glow.addColorStop(1, "rgba(255, 230, 109, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(Math.sin(time * 2.5) * 0.25);
      ctx.fillStyle = "#ffd166";
      ctx.strokeStyle = "#b5651d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 14 : 6.5;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (item.type === "heart") {
      const pulse = 1 + Math.sin(time * 7) * 0.12;
      ctx.scale(pulse, pulse);
      ctx.fillStyle = "#ff4d6d";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.bezierCurveTo(-15, 0, -14, -13, 0, -5);
      ctx.bezierCurveTo(14, -13, 15, 0, 0, 11);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  });
}

function drawObstacles(
  ctx: CanvasRenderingContext2D,
  obstacles: Obstacle[],
  cameraX: number,
  width: number,
  time: number
): void {
  obstacles.forEach((obs) => {
    if (obs.exploded) return;
    const sx = obs.x - cameraX;
    if (sx < -50 || sx > width + 50) return;

    ctx.save();
    ctx.translate(sx, obs.y);

    if (obs.type === "rock") {
      ctx.translate(0, -16);
      ctx.rotate(obs.rot || 0);
      ctx.fillStyle = "#5c677d";
      ctx.strokeStyle = "#2b2d42";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-18, 12);
      ctx.lineTo(-20, -4);
      ctx.lineTo(-9, -17);
      ctx.lineTo(4, -19);
      ctx.lineTo(18, -9);
      ctx.lineTo(19, 10);
      ctx.lineTo(6, 16);
      ctx.lineTo(-10, 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#33415c";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, -12);
      ctx.lineTo(0, -2);
      ctx.lineTo(8, -5);
      ctx.stroke();
    } else if (obs.type === "bomb") {
      const pulse = 1 + Math.sin(time * 12 + obs.phase) * 0.06;
      ctx.scale(pulse, pulse);

      ctx.fillStyle = "#2b2d42";
      ctx.strokeStyle = "#11111a";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -16, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ef233c";
      ctx.beginPath();
      ctx.arc(0, -15, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#6c757d";
      ctx.fillRect(-5, -35, 10, 5);
      ctx.strokeStyle = "#d4a373";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -35);
      ctx.quadraticCurveTo(6, -44, 12, -41);
      ctx.stroke();

      const sparkR = 4 + Math.sin(time * 25) * 2.5;
      ctx.fillStyle = "#ffbe0b";
      ctx.beginPath();
      ctx.arc(12, -41, sparkR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff006e";
      ctx.beginPath();
      ctx.arc(12, -41, sparkR * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.type === "mushroom") {
      const squish = Math.sin(time * 5 + obs.phase) * 0.08;
      ctx.scale(1 + squish, 1 - squish);

      ctx.fillStyle = "rgba(157, 78, 221, 0.2)";
      ctx.beginPath();
      ctx.arc(0, -16, 23, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#e0aaff";
      ctx.strokeStyle = "#3c096c";
      ctx.lineWidth = 2;
      ctx.fillRect(-8, -16, 16, 16);
      ctx.strokeRect(-8, -16, 16, 16);

      ctx.fillStyle = "#7b2cbf";
      ctx.beginPath();
      ctx.ellipse(0, -16, 20, 14, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#c77dff";
      ctx.beginPath();
      ctx.arc(-9, -22, 3.2, 0, Math.PI * 2);
      ctx.arc(0, -25, 3.8, 0, Math.PI * 2);
      ctx.arc(9, -22, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffbe0b";
      ctx.beginPath();
      ctx.arc(-4, -10, 1.8, 0, Math.PI * 2);
      ctx.arc(4, -10, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  });
}

function drawParticlesAndPopups(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  popups: ScorePopup[],
  cameraX: number
): void {
  particles.forEach((p) => {
    const sx = p.x - cameraX;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  popups.forEach((pop) => {
    const sx = pop.x - cameraX;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.font = "900 16px sans-serif";
    ctx.textAlign = "center";
    ctx.strokeStyle = "#3b1d2a";
    ctx.lineWidth = 4;
    ctx.strokeText(pop.text, sx, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, sx, pop.y);
    ctx.restore();
  });
}

export const StrawberryAdventure: React.FC<{ isFullscreen?: boolean }> = ({
  isFullscreen = false,
}) => {
  const [screen, setScreen] = useState<GameScreen>("title");
  const screenRef = useRef<GameScreen>("title");
  const [selectedCharId, setSelectedCharId] = useState<CharacterId>("classic");
  const [muted, setMuted] = useState(false);
  const [showHighScores, setShowHighScores] = useState(false);
  const [highScores, setHighScores] = useState<HighScoreEntry[]>([]);
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(false);

  const [hud, setHud] = useState({
    score: 0,
    lives: 3,
    level: 1,
    levelName: "Sunny Meadow",
    progress: 0,
    combo: 0,
    starShieldTimer: 0,
    levelBonus: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef({
    left: false,
    right: false,
    jump: false,
    jumpPressedThisFrame: false,
  });
  const gameRef = useRef<GameEngineState | null>(null);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setHighScores(parsed);
      }
    } catch {
      setHighScores([]);
    }

    if (
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0)
    ) {
      setShowTouchControls(true);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sfx.setMuted(next);
      return next;
    });
  }, []);

  const saveHighScore = useCallback(
    (finalScore: number, levelReached: number, charId: CharacterId) => {
      if (finalScore <= 0) {
        setIsNewHighScore(false);
        return;
      }
      setHighScores((prev) => {
        const entry: HighScoreEntry = {
          id: Date.now(),
          score: finalScore,
          level: levelReached,
          charId,
          date: new Date().toLocaleDateString(),
        };
        const updated = [...prev, entry]
          .sort((a, b) => b.score - a.score)
          .slice(0, 5);
        setIsNewHighScore(updated[0]?.id === entry.id);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        return updated;
      });
    },
    []
  );

  const initLevel = useCallback(
    (
      levelNum: number,
      keepScore = 0,
      keepLives = 3,
      charId: CharacterId = selectedCharId
    ) => {
      const levelData = generateLevelData(levelNum);
      const charCfg = CHARACTERS[charId];

      gameRef.current = {
        charId,
        charCfg,
        levelNum,
        levelData,
        cameraX: 0,
        shakeTimer: 0,
        shakeIntensity: 0,
        score: keepScore,
        lives: keepLives,
        combo: 0,
        comboTimer: 0,
        starTimer: 0,
        berry: {
          x: 110,
          y: levelData.groundY,
          vx: 0,
          vy: 0,
          w: 30,
          h: 52,
          facing: 1,
          onGround: true,
          coyoteTimer: 0,
          jumpBufferTimer: 0,
          state: "idle",
          animTimer: 0,
          stateLockTimer: 0,
          invulnTimer: 0,
          squashX: 1,
          squashY: 1,
        },
        particles: [],
        popups: [],
        hudSyncAccum: 0,
      };

      setHud({
        score: keepScore,
        lives: keepLives,
        level: levelNum,
        levelName: levelData.config.name,
        progress: 0,
        combo: 0,
        starShieldTimer: 0,
        levelBonus: 0,
      });
    },
    [selectedCharId]
  );

  const startNewGame = useCallback(
    (overrideCharId: CharacterId | null = null) => {
      const activeChar = overrideCharId || selectedCharId;
      if (overrideCharId) setSelectedCharId(overrideCharId);
      sfx.init();
      setIsNewHighScore(false);
      initLevel(1, 0, 3, activeChar);
      setScreen("playing");
    },
    [initLevel, selectedCharId]
  );

  const startNextLevel = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    initLevel(g.levelNum + 1, g.score, g.lives, g.charId);
    setScreen("playing");
  }, [initLevel]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const activeScreen = screenRef.current;
      if (
        (activeScreen === "playing" || activeScreen === "paused") &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "Space", " "].includes(e.key)
      ) {
        e.preventDefault();
      }
      const code = e.code;
      if (code === "ArrowLeft" || code === "KeyA") keysRef.current.left = true;
      if (code === "ArrowRight" || code === "KeyD") keysRef.current.right = true;
      if (code === "Space" || code === "ArrowUp" || code === "KeyW") {
        if (!keysRef.current.jump) {
          keysRef.current.jumpPressedThisFrame = true;
        }
        keysRef.current.jump = true;
      }
      if (code === "KeyP" || code === "Escape") {
        setScreen((prev) => {
          if (prev === "playing") return "paused";
          if (prev === "paused") return "playing";
          return prev;
        });
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === "ArrowLeft" || code === "KeyA") keysRef.current.left = false;
      if (code === "ArrowRight" || code === "KeyD") keysRef.current.right = false;
      if (code === "Space" || code === "ArrowUp" || code === "KeyW") {
        keysRef.current.jump = false;
      }
    };

    window.addEventListener("keydown", handleKeyDown, { passive: false });
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  useEffect(() => {
    if (!gameRef.current) {
      initLevel(1, 0, 3, selectedCharId);
    } else if (screen === "title") {
      gameRef.current.charId = selectedCharId;
      gameRef.current.charCfg = CHARACTERS[selectedCharId];
      gameRef.current.berry.state = "idle";
    }
  }, [screen, selectedCharId, initLevel]);

  useEffect(() => {
    let animId = 0;
    let lastTime = performance.now();

    const spawnParticles = (
      g: GameEngineState,
      x: number,
      y: number,
      count: number,
      colors: string[],
      speed = 150
    ) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 35 + Math.random() * speed;
        g.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          size: 2.5 + Math.random() * 3.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
        });
      }
    };

    const spawnPopup = (
      g: GameEngineState,
      x: number,
      y: number,
      text: string,
      color = "#ffe66d"
    ) => {
      g.popups.push({
        x,
        y,
        vy: -55,
        text,
        color,
        life: 0.85,
        maxLife: 0.85,
      });
    };

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const timeSec = now / 1000;

      const canvas = canvasRef.current;
      const g = gameRef.current;

      if (canvas && g) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const rect = canvas.getBoundingClientRect();

          const VIRTUAL_H = 540;
          const aspect =
            rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 16 / 9;
          const virtualW = Math.max(480, Math.round(VIRTUAL_H * aspect));

          if (
            canvas.width !== Math.round(virtualW * dpr) ||
            canvas.height !== Math.round(VIRTUAL_H * dpr)
          ) {
            canvas.width = Math.round(virtualW * dpr);
            canvas.height = Math.round(VIRTUAL_H * dpr);
          }

          ctx.save();
          ctx.scale(dpr, dpr);

          const { berry, charCfg, levelData } = g;
          const phys = charCfg.physics;
          const speedScale = 1 + (levelData.config.speedFactor - 1) * 0.32;

          levelData.butterflies.forEach((b, idx) => {
            b.x += b.vx * dt;
            b.y = b.baseY + Math.sin(timeSec * 2.4 + idx) * 18;
            if (b.x < 40) b.vx = Math.abs(b.vx);
            if (b.x > levelData.goalX + 200) b.vx = -Math.abs(b.vx);
          });

          if (screen === "playing") {
            if (g.shakeTimer > 0) g.shakeTimer = Math.max(0, g.shakeTimer - dt);
            if (g.comboTimer > 0) {
              g.comboTimer -= dt;
              if (g.comboTimer <= 0) g.combo = 0;
            }
            if (g.starTimer > 0) g.starTimer = Math.max(0, g.starTimer - dt);
            if (berry.invulnTimer > 0)
              berry.invulnTimer = Math.max(0, berry.invulnTimer - dt);
            if (berry.stateLockTimer > 0)
              berry.stateLockTimer = Math.max(0, berry.stateLockTimer - dt);

            berry.squashX += (1 - berry.squashX) * Math.min(1, dt * 14);
            berry.squashY += (1 - berry.squashY) * Math.min(1, dt * 14);

            const keys = keysRef.current;
            const starBoost = g.starTimer > 0 ? 1.18 : 1.0;
            const maxSpd = phys.maxSpeed * speedScale * starBoost;

            if (keys.left && !keys.right) {
              berry.vx -= phys.accel * dt;
              if (berry.vx < -maxSpd) berry.vx = -maxSpd;
              berry.facing = -1;
            } else if (keys.right && !keys.left) {
              berry.vx += phys.accel * dt;
              if (berry.vx > maxSpd) berry.vx = maxSpd;
              berry.facing = 1;
            } else {
              if (Math.abs(berry.vx) <= phys.friction * dt) {
                berry.vx = 0;
              } else {
                berry.vx -= Math.sign(berry.vx) * phys.friction * dt;
              }
            }

            if (berry.onGround) {
              berry.coyoteTimer = 0.11;
            } else {
              berry.coyoteTimer = Math.max(0, berry.coyoteTimer - dt);
            }

            if (keys.jumpPressedThisFrame) {
              berry.jumpBufferTimer = 0.13;
              keys.jumpPressedThisFrame = false;
            } else {
              berry.jumpBufferTimer = Math.max(0, berry.jumpBufferTimer - dt);
            }

            if (berry.jumpBufferTimer > 0 && berry.coyoteTimer > 0) {
              berry.vy = phys.jumpVelocity;
              berry.onGround = false;
              berry.coyoteTimer = 0;
              berry.jumpBufferTimer = 0;
              berry.squashX = 0.78;
              berry.squashY = 1.26;
              sfx.jump();
              spawnParticles(g, berry.x, berry.y, 6, ["#ffffff", "#d8f3dc"], 70);
            }

            if (!keys.jump && berry.vy < -220) {
              berry.vy += phys.gravity * 1.45 * dt;
            }

            berry.vy += phys.gravity * dt;
            if (berry.vy > 980) berry.vy = 980;

            levelData.platforms.forEach((p) => {
              if (
                p.type === "moving" &&
                p.baseX !== undefined &&
                p.moveSpeed !== undefined &&
                p.moveRange !== undefined
              ) {
                const prevX = p.x;
                p.x =
                  p.baseX +
                  Math.sin(timeSec * p.moveSpeed + (p.phase ?? 0)) * p.moveRange;
                p.dx = p.x - prevX;
              }
              if (p.type === "bouncy" && (p.bounceAnim ?? 0) > 0) {
                p.bounceAnim = Math.max(0, (p.bounceAnim ?? 0) - dt * 4);
              }
            });

            const prevY = berry.y;
            berry.x += berry.vx * dt;
            berry.y += berry.vy * dt;

            if (berry.x < 32) {
              berry.x = 32;
              if (berry.vx < 0) berry.vx = 0;
            }

            let landedOnPlatform = false;
            if (berry.vy >= 0) {
              for (const p of levelData.platforms) {
                const withinX = berry.x + 12 >= p.x && berry.x - 12 <= p.x + p.w;
                const crossedTop = prevY <= p.y + 8 && berry.y >= p.y;
                if (withinX && crossedTop) {
                  if (p.type === "bouncy") {
                    berry.y = p.y;
                    berry.vy = phys.jumpVelocity * 1.42;
                    berry.onGround = false;
                    berry.squashX = 0.72;
                    berry.squashY = 1.35;
                    p.bounceAnim = 1;
                    sfx.bounce();
                    spawnParticles(
                      g,
                      berry.x,
                      p.y,
                      10,
                      ["#ff70a6", "#ffe66d", "#ffffff"],
                      130
                    );
                  } else {
                    if (!berry.onGround && berry.vy > 180) {
                      berry.squashX = 1.24;
                      berry.squashY = 0.78;
                    }
                    berry.y = p.y;
                    berry.vy = 0;
                    berry.onGround = true;
                    landedOnPlatform = true;
                    if (p.type === "moving" && p.dx) {
                      berry.x += p.dx;
                    }
                  }
                  break;
                }
              }
            }

            if (!landedOnPlatform) {
              if (berry.y >= levelData.groundY) {
                if (!berry.onGround && berry.vy > 180) {
                  berry.squashX = 1.25;
                  berry.squashY = 0.77;
                  spawnParticles(
                    g,
                    berry.x,
                    levelData.groundY,
                    5,
                    ["#95d5b2", "#ffffff"],
                    55
                  );
                }
                berry.y = levelData.groundY;
                berry.vy = 0;
                berry.onGround = true;
              } else {
                berry.onGround = false;
              }
            }

            berry.animTimer += dt;
            if (berry.stateLockTimer <= 0) {
              if (!berry.onGround) {
                berry.state = berry.vy < 0 ? "jumping" : "falling";
              } else if (Math.abs(berry.vx) > 22) {
                berry.state = "running";
                if (Math.random() < dt * 11) {
                  spawnParticles(
                    g,
                    berry.x - berry.facing * 10,
                    berry.y - 2,
                    1,
                    ["#d8f3dc", "#ffffff"],
                    30
                  );
                }
              } else {
                berry.state = "idle";
              }
            }

            const magnetR = phys.magnetRadius * (g.starTimer > 0 ? 1.5 : 1.0);
            levelData.collectibles.forEach((item) => {
              if (item.collected) return;
              const dx = berry.x - item.x;
              const dy = berry.y - 26 - item.y;
              const dist = Math.hypot(dx, dy);

              if (dist < magnetR && dist > 1) {
                item.x += (dx / dist) * 290 * dt;
                item.y += (dy / dist) * 290 * dt;
              }

              if (dist < 30) {
                item.collected = true;
                g.combo += 1;
                g.comboTimer = 2.6;
                const mult = 1 + Math.floor((g.combo - 1) / 4) * 0.5;

                if (item.type === "strawberry") {
                  const pts = Math.round(10 * mult);
                  g.score += pts;
                  sfx.collectBerry(g.combo);
                  spawnParticles(
                    g,
                    item.x,
                    item.y,
                    8,
                    ["#ff4d6d", "#ffe66d", "#ffffff"],
                    110
                  );
                  spawnPopup(g, item.x, item.y - 10, `+${pts}`, "#ffccd5");
                } else if (item.type === "cherry") {
                  const pts = Math.round(25 * mult);
                  g.score += pts;
                  sfx.collectBerry(g.combo + 2);
                  spawnParticles(
                    g,
                    item.x,
                    item.y,
                    10,
                    ["#ff0a54", "#ffbe0b", "#ffffff"],
                    130
                  );
                  spawnPopup(g, item.x, item.y - 10, `+${pts}`, "#ffd166");
                } else if (item.type === "star") {
                  const pts = Math.round(50 * mult);
                  g.score += pts;
                  g.starTimer = 5.0;
                  sfx.collectStar();
                  spawnParticles(
                    g,
                    item.x,
                    item.y,
                    18,
                    ["#ffd166", "#ffffff", "#4cc9f0"],
                    180
                  );
                  spawnPopup(g, item.x, item.y - 14, `STAR +${pts}!`, "#ffe66d");
                } else if (item.type === "heart") {
                  if (g.lives < 3) {
                    g.lives += 1;
                    spawnPopup(g, item.x, item.y - 14, "1UP HEART!", "#ff758f");
                  } else {
                    g.score += 100;
                    spawnPopup(g, item.x, item.y - 14, "MAX +100!", "#ff758f");
                  }
                  sfx.collectHeart();
                  spawnParticles(
                    g,
                    item.x,
                    item.y,
                    14,
                    ["#ff4d6d", "#ffb3c1", "#ffffff"],
                    150
                  );
                }

                if (berry.stateLockTimer <= 0) {
                  berry.state = "collecting";
                  berry.stateLockTimer = 0.28;
                  berry.animTimer = 0;
                }
              }
            });

            for (const obs of levelData.obstacles) {
              if (obs.exploded) continue;

              if (obs.type === "rock" && obs.vx !== 0) {
                obs.x += obs.vx * dt;
                obs.rot = (obs.rot || 0) + (obs.vx * dt) / 16;
                if (obs.minX !== undefined && obs.x < obs.minX) {
                  obs.x = obs.minX;
                  obs.vx = Math.abs(obs.vx);
                } else if (obs.maxX !== undefined && obs.x > obs.maxX) {
                  obs.x = obs.maxX;
                  obs.vx = -Math.abs(obs.vx);
                }
              }

              const hitDx = Math.abs(berry.x - obs.x);
              const hitDy = Math.abs(berry.y - 22 - (obs.y - 16));

              if (hitDx < 24 && hitDy < 24) {
                if (g.starTimer > 0) {
                  obs.exploded = true;
                  g.score += 30;
                  sfx.bounce();
                  spawnParticles(
                    g,
                    obs.x,
                    obs.y - 16,
                    14,
                    ["#ffd166", "#ff70a6", "#ffffff"],
                    160
                  );
                  spawnPopup(g, obs.x, obs.y - 24, "+30 SMASH!", "#ffd166");
                } else if (berry.invulnTimer <= 0) {
                  g.lives -= 1;
                  g.combo = 0;
                  berry.invulnTimer = 1.6;
                  berry.state = "hurt";
                  berry.stateLockTimer = 0.52;
                  berry.vy = -340;
                  berry.vx = -berry.facing * 190;
                  berry.onGround = false;

                  if (obs.type === "bomb") {
                    obs.exploded = true;
                    g.shakeTimer = 0.42;
                    g.shakeIntensity = 9;
                    sfx.explosion();
                    spawnParticles(
                      g,
                      obs.x,
                      obs.y - 16,
                      26,
                      ["#ff5400", "#ffbd00", "#2b2d42", "#ffffff"],
                      240
                    );
                    spawnPopup(g, obs.x, obs.y - 26, "BOOM! -1 LIFE", "#ff5400");
                  } else {
                    g.shakeTimer = 0.25;
                    g.shakeIntensity = 6;
                    sfx.hurt();
                    spawnParticles(
                      g,
                      berry.x,
                      berry.y - 24,
                      14,
                      ["#c77dff", "#ff758f", "#ffffff"],
                      150
                    );
                    spawnPopup(g, berry.x, berry.y - 45, "OUCH! -1 LIFE", "#ff758f");
                  }

                  if (g.lives <= 0) {
                    berry.state = "losing";
                    sfx.gameOver();
                    saveHighScore(g.score, g.levelNum, g.charId);
                    setHud({
                      score: g.score,
                      lives: 0,
                      level: g.levelNum,
                      levelName: levelData.config.name,
                      progress: Math.min(
                        100,
                        Math.round((berry.x / levelData.goalX) * 100)
                      ),
                      combo: 0,
                      starShieldTimer: 0,
                      levelBonus: 0,
                    });
                    setScreen("gameover");
                    break;
                  }
                }
              }
            }

            if (berry.x >= levelData.goalX - 18 && g.lives > 0) {
              const levelBonus = g.levelNum * 100 + g.lives * 50;
              g.score += levelBonus;
              berry.state = "winning";
              berry.vx = 0;
              sfx.levelWin();
              spawnParticles(
                g,
                levelData.goalX,
                levelData.groundY - 90,
                35,
                ["#ff4d6d", "#ffe66d", "#4cc9f0", "#52b788"],
                240
              );

              setHud({
                score: g.score,
                lives: g.lives,
                level: g.levelNum,
                levelName: levelData.config.name,
                progress: 100,
                combo: g.combo,
                starShieldTimer: 0,
                levelBonus,
              });
              setScreen("level_clear");
            }

            const targetCamX = Math.max(
              0,
              Math.min(levelData.goalX - virtualW * 0.68, berry.x - virtualW * 0.34)
            );
            g.cameraX += (targetCamX - g.cameraX) * Math.min(1, dt * 8.5);
          } else if (screen === "level_clear") {
            berry.state = "winning";
          } else if (screen === "gameover") {
            berry.state = "losing";
          } else if (screen === "title") {
            berry.state = "idle";
          }

          g.particles.forEach((p) => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 260 * dt;
            p.life -= dt;
          });
          g.particles = g.particles.filter((p) => p.life > 0);

          g.popups.forEach((pop) => {
            pop.y += pop.vy * dt;
            pop.life -= dt;
          });
          g.popups = g.popups.filter((pop) => pop.life > 0);

          if (screen === "playing") {
            g.hudSyncAccum += dt;
            if (g.hudSyncAccum >= 0.065) {
              g.hudSyncAccum = 0;
              setHud({
                score: g.score,
                lives: g.lives,
                level: g.levelNum,
                levelName: levelData.config.name,
                progress: Math.min(
                  100,
                  Math.max(0, Math.round((berry.x / levelData.goalX) * 100))
                ),
                combo: g.combo,
                starShieldTimer: Math.ceil(g.starTimer),
                levelBonus: 0,
              });
            }
          }

          ctx.save();
          if (g.shakeTimer > 0) {
            const sx = (Math.random() - 0.5) * g.shakeIntensity * 2;
            const sy = (Math.random() - 0.5) * g.shakeIntensity * 2;
            ctx.translate(sx, sy);
          }

          drawParallaxBackground(
            ctx,
            virtualW,
            VIRTUAL_H,
            g.cameraX,
            levelData.config,
            timeSec,
            levelData.sceneryFlowers,
            levelData.butterflies
          );

          drawPlatformsAndGoal(
            ctx,
            levelData.platforms,
            levelData.goalX,
            levelData.groundY,
            g.cameraX,
            virtualW,
            timeSec
          );

          drawCollectibles(ctx, levelData.collectibles, g.cameraX, virtualW, timeSec);
          drawObstacles(ctx, levelData.obstacles, g.cameraX, virtualW, timeSec);

          if (g.starTimer > 0 && screen === "playing") {
            ctx.save();
            ctx.translate(berry.x - g.cameraX, berry.y - 28);
            const auraGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 44);
            auraGrad.addColorStop(0, "rgba(255, 230, 109, 0.35)");
            auraGrad.addColorStop(1, "rgba(255, 230, 109, 0)");
            ctx.fillStyle = auraGrad;
            ctx.beginPath();
            ctx.arc(0, 0, 44, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          drawBerryCharacter(
            ctx,
            { ...berry, x: berry.x - g.cameraX },
            charCfg,
            timeSec
          );

          drawParticlesAndPopups(ctx, g.particles, g.popups, g.cameraX);

          ctx.restore();
          ctx.restore();
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [screen, saveHighScore]);

  const bindTouchControl = (controlName: "left" | "right" | "jump") => ({
    onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (controlName === "jump" && !keysRef.current.jump) {
        keysRef.current.jumpPressedThisFrame = true;
      }
      keysRef.current[controlName] = true;
    },
    onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      keysRef.current[controlName] = false;
    },
    onMouseDown: () => {
      if (controlName === "jump" && !keysRef.current.jump) {
        keysRef.current.jumpPressedThisFrame = true;
      }
      keysRef.current[controlName] = true;
    },
    onMouseUp: () => {
      keysRef.current[controlName] = false;
    },
    onMouseLeave: () => {
      keysRef.current[controlName] = false;
    },
  });

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-rose-950 font-sans ${
        isFullscreen
          ? "h-full"
          : "h-[600px] sm:h-[650px] rounded-2xl border border-rose-200/80 shadow-xs"
      }`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {screen !== "title" && (
        <div className="absolute top-0 left-0 right-0 z-20 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto">
            <div className="flex items-center gap-1 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-2xl shadow-md border-2 border-rose-200">
              {[0, 1, 2].map((idx) => (
                <Heart
                  key={idx}
                  className={`w-5 h-5 sm:w-6 sm:h-6 transition-transform duration-300 ${
                    idx < hud.lives
                      ? "text-rose-500 fill-rose-500 scale-100"
                      : "text-rose-200 fill-rose-100 scale-90"
                  }`}
                />
              ))}
            </div>

            <div className="bg-white/90 backdrop-blur-md px-3.5 py-1.5 rounded-2xl shadow-md border-2 border-amber-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500 fill-amber-400" />
              <span className="font-black text-rose-950 text-base sm:text-lg tracking-tight">
                {hud.score.toLocaleString()}
              </span>
              {hud.combo > 1 && (
                <span className="ml-1 px-2 py-0.5 text-xs font-extrabold rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white animate-bounce">
                  {hud.combo}x
                </span>
              )}
            </div>

            {hud.starShieldTimer > 0 && (
              <div className="hidden sm:flex items-center gap-1.5 bg-amber-400/95 text-amber-950 font-black text-xs px-3 py-1.5 rounded-2xl shadow-md animate-pulse">
                <Shield className="w-4 h-4 fill-amber-950" />
                STAR BOOST {hud.starShieldTimer}s
              </div>
            )}
          </div>

          <div className="hidden md:flex flex-col items-center bg-white/85 backdrop-blur-md px-4 py-1.5 rounded-2xl shadow-md border-2 border-emerald-200 min-w-[230px]">
            <div className="w-full flex items-center justify-between text-xs font-extrabold text-emerald-900 mb-1">
              <span>
                LVL {hud.level}: {hud.levelName}
              </span>
              <span>{hud.progress}%</span>
            </div>
            <div className="w-full h-2.5 bg-emerald-100 rounded-full overflow-hidden border border-emerald-300">
              <div
                className="h-full bg-gradient-to-r from-rose-500 via-pink-500 to-emerald-500 transition-all duration-150 rounded-full"
                style={{ width: `${hud.progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => setShowTouchControls((v) => !v)}
              title="Toggle On-Screen Touch Pad"
              className={`p-2 sm:p-2.5 rounded-2xl shadow-md border-2 transition active:scale-95 cursor-pointer ${
                showTouchControls
                  ? "bg-rose-500 text-white border-rose-600"
                  : "bg-white/90 text-rose-900 border-rose-200 hover:bg-rose-50"
              }`}
            >
              <Gamepad2 className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title={muted ? "Unmute Audio" : "Mute Audio"}
              className="p-2 sm:p-2.5 rounded-2xl bg-white/90 hover:bg-rose-50 text-rose-900 shadow-md border-2 border-rose-200 transition active:scale-95 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-5 h-5 text-rose-500" />
              ) : (
                <Volume2 className="w-5 h-5 text-emerald-600" />
              )}
            </button>

            {(screen === "playing" || screen === "paused") && (
              <button
                type="button"
                onClick={() =>
                  setScreen((s) => (s === "playing" ? "paused" : "playing"))
                }
                title="Pause / Resume (P)"
                className="p-2 sm:p-2.5 rounded-2xl bg-white/90 hover:bg-rose-50 text-rose-900 shadow-md border-2 border-rose-200 transition active:scale-95 cursor-pointer"
              >
                {screen === "paused" ? (
                  <Play className="w-5 h-5 text-emerald-600 fill-emerald-600" />
                ) : (
                  <Pause className="w-5 h-5" />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {screen === "title" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-gradient-to-b from-rose-950/35 via-transparent to-rose-950/55 overflow-y-auto">
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHighScores((v) => !v)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/95 hover:bg-amber-50 text-amber-900 font-extrabold text-sm shadow-lg border-2 border-amber-300 transition active:scale-95 cursor-pointer"
            >
              <Trophy className="w-4 h-4 text-amber-500 fill-amber-400" />
              <span>Top Scores</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="p-2.5 rounded-2xl bg-white/95 hover:bg-rose-50 text-rose-900 shadow-lg border-2 border-rose-200 transition active:scale-95 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-5 h-5 text-rose-500" />
              ) : (
                <Volume2 className="w-5 h-5 text-emerald-600" />
              )}
            </button>
          </div>

          {showHighScores ? (
            <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-2xl border-4 border-amber-300">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Trophy className="w-7 h-7 text-amber-500 fill-amber-400" />
                  <h2 className="text-2xl font-black text-rose-950">
                    Garden Hall of Fame
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHighScores(false)}
                  className="px-3 py-1 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-bold text-sm cursor-pointer"
                >
                  Back
                </button>
              </div>

              {highScores.length === 0 ? (
                <p className="text-center py-8 text-rose-700 font-semibold">
                  No scores recorded yet! Help Berry collect strawberries to set the
                  first record.
                </p>
              ) : (
                <div className="space-y-2.5 mb-5">
                  {highScores.map((entry, idx) => {
                    const c = CHARACTERS[entry.charId] || CHARACTERS.classic;
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-rose-50/90 border border-rose-200"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-sm text-white ${
                              idx === 0
                                ? "bg-amber-500"
                                : idx === 1
                                  ? "bg-slate-400"
                                  : idx === 2
                                    ? "bg-amber-700"
                                    : "bg-rose-400"
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="font-extrabold text-rose-950 text-sm">
                              {c.name}
                            </div>
                            <div className="text-xs text-rose-600 font-semibold">
                              Level {entry.level} • {entry.date}
                            </div>
                          </div>
                        </div>
                        <span className="font-black text-lg text-rose-600">
                          {entry.score.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowHighScores(false);
                  startNewGame();
                }}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-black text-lg shadow-lg transition transform active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-white" />
                Play Now
              </button>
            </div>
          ) : (
            <div className="w-full max-w-2xl bg-white/92 backdrop-blur-md rounded-3xl p-5 sm:p-6 shadow-2xl border-4 border-rose-300 text-center">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-rose-100 text-rose-700 font-extrabold text-xs uppercase tracking-wider mb-2">
                <Sparkles className="w-3.5 h-3.5 text-rose-500" />
                Fantasy Garden Arcade
              </div>

              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-rose-600 via-pink-500 to-amber-500 drop-shadow-sm mb-1">
                Strawberry Adventure
              </h2>
              <p className="text-rose-800/90 font-semibold text-sm mb-4">
                Guide Berry through enchanted gardens, collect sweet fruits &amp; dodge
                tricky hazards!
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 text-left">
                {Object.values(CHARACTERS).map((char) => {
                  const active = selectedCharId === char.id;
                  return (
                    <button
                      type="button"
                      key={char.id}
                      onClick={() => setSelectedCharId(char.id)}
                      className={`p-3 rounded-2xl border-2 transition-all cursor-pointer ${
                        active
                          ? "bg-rose-50 border-rose-500 shadow-md scale-[1.02]"
                          : "bg-white/80 border-rose-200 hover:border-rose-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-black text-rose-950 text-sm">
                          {char.name}
                        </span>
                        <span className={`w-3.5 h-3.5 rounded-full ${char.accentBadge}`} />
                      </div>
                      <p className="text-xs font-bold text-rose-600 mb-2">
                        {char.subtitle}
                      </p>

                      <div className="space-y-1 text-[11px] font-bold text-rose-900">
                        <div className="flex items-center justify-between">
                          <span>Speed</span>
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <span
                                key={n}
                                className={`w-2.5 h-1.5 rounded-full ${
                                  n <= char.stats.speed
                                    ? "bg-rose-500"
                                    : "bg-rose-200"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Jump</span>
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <span
                                key={n}
                                className={`w-2.5 h-1.5 rounded-full ${
                                  n <= char.stats.jump
                                    ? "bg-emerald-500"
                                    : "bg-emerald-200"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Magnet</span>
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <span
                                key={n}
                                className={`w-2.5 h-1.5 rounded-full ${
                                  n <= char.stats.magnet
                                    ? "bg-amber-500"
                                    : "bg-amber-200"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => startNewGame()}
                className="w-full sm:w-auto sm:px-12 py-3 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600 hover:from-rose-600 hover:to-pink-600 text-white font-black text-lg shadow-xl shadow-rose-500/30 border-b-4 border-rose-800 transition transform active:translate-y-0.5 flex items-center justify-center gap-2.5 mx-auto cursor-pointer"
              >
                <Play className="w-5 h-5 fill-white" />
                Start Adventure
              </button>

              <div className="mt-3.5 pt-3 border-t border-rose-200/80 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-bold text-rose-800">
                <span>
                  Move:{" "}
                  <kbd className="px-1.5 py-0.5 bg-rose-100 rounded border border-rose-300">
                    ← →
                  </kbd>{" "}
                  or{" "}
                  <kbd className="px-1.5 py-0.5 bg-rose-100 rounded border border-rose-300">
                    A D
                  </kbd>
                </span>
                <span>
                  Jump:{" "}
                  <kbd className="px-1.5 py-0.5 bg-rose-100 rounded border border-rose-300">
                    Space
                  </kbd>{" "}
                  /{" "}
                  <kbd className="px-1.5 py-0.5 bg-rose-100 rounded border border-rose-300">
                    ↑
                  </kbd>
                </span>
                <span>
                  Pause:{" "}
                  <kbd className="px-1.5 py-0.5 bg-rose-100 rounded border border-rose-300">
                    P
                  </kbd>
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {screen === "paused" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-rose-950/45 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white/95 rounded-3xl p-6 shadow-2xl border-4 border-rose-300 text-center">
            <h2 className="text-3xl font-black text-rose-950 mb-1">Game Paused</h2>
            <p className="text-sm font-bold text-rose-600 mb-6">
              Level {hud.level}: {hud.levelName} • Score {hud.score.toLocaleString()}
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setScreen("playing")}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-lg shadow-md flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-white" />
                Resume Game
              </button>

              <button
                type="button"
                onClick={() => startNewGame()}
                className="w-full py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-extrabold text-base border-2 border-amber-300 flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                Restart Run
              </button>

              <button
                type="button"
                onClick={() => setScreen("title")}
                className="w-full py-3 rounded-2xl bg-rose-100 hover:bg-rose-200 text-rose-950 font-extrabold text-base border-2 border-rose-300 flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
              >
                <Home className="w-5 h-5" />
                Character Select / Title
              </button>
            </div>
          </div>
        </div>
      )}

      {screen === "level_clear" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-rose-950/30 pointer-events-auto">
          <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-2xl border-4 border-emerald-400 text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-black text-xs uppercase mb-2">
              <Award className="w-4 h-4 text-emerald-600" />
              Stage Cleared!
            </div>

            <h2 className="text-3xl font-black text-rose-950 mb-1">
              Level {hud.level} Complete!
            </h2>
            <p className="text-sm font-bold text-emerald-700 mb-4">
              {hud.levelName}
            </p>

            <div className="bg-emerald-50/90 rounded-2xl p-4 border-2 border-emerald-200 space-y-2 mb-5 text-sm font-extrabold">
              <div className="flex justify-between text-emerald-900">
                <span>Stage &amp; Lives Bonus</span>
                <span className="text-emerald-600">+{hud.levelBonus} pts</span>
              </div>
              <div className="flex justify-between text-lg text-rose-950 pt-2 border-t border-emerald-200">
                <span>Total Score</span>
                <span className="text-rose-600">{hud.score.toLocaleString()}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={startNextLevel}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-lg shadow-lg border-b-4 border-emerald-800 flex items-center justify-center gap-2 transition active:translate-y-0.5 cursor-pointer"
            >
              <Zap className="w-5 h-5 fill-white" />
              Next Level ({hud.level + 1})
            </button>
          </div>
        </div>
      )}

      {screen === "gameover" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-rose-950/45 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-2xl border-4 border-rose-400 text-center">
            {isNewHighScore && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-xs uppercase mb-2 animate-bounce">
                <Trophy className="w-4 h-4 fill-amber-950" />
                New Garden High Score!
              </div>
            )}

            <h2 className="text-3xl font-black text-rose-950 mb-1">Oh no, Berry!</h2>
            <p className="text-sm font-bold text-rose-600 mb-4">
              Reached Level {hud.level} ({hud.levelName})
            </p>

            <div className="bg-rose-50 rounded-2xl p-4 border-2 border-rose-200 mb-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-rose-500">
                Final Score
              </div>
              <div className="text-4xl font-black text-rose-600">
                {hud.score.toLocaleString()}
              </div>
            </div>

            {highScores.length > 0 && (
              <div className="mb-5 text-left">
                <div className="text-xs font-black uppercase tracking-wider text-rose-900 mb-1.5 flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  Top Scores
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {highScores.slice(0, 3).map((entry, idx) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200"
                    >
                      <span className="text-rose-950">
                        #{idx + 1}{" "}
                        {(CHARACTERS[entry.charId] || CHARACTERS.classic).name} (Lvl{" "}
                        {entry.level})
                      </span>
                      <span className="font-black text-amber-700">
                        {entry.score.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setScreen("title")}
                className="flex-1 py-3 rounded-2xl bg-rose-100 hover:bg-rose-200 text-rose-950 font-extrabold text-base border-2 border-rose-300 flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
              >
                <Home className="w-5 h-5" />
                Title
              </button>

              <button
                type="button"
                onClick={() => startNewGame()}
                className="flex-[2] py-3 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-black text-lg shadow-lg border-b-4 border-rose-800 flex items-center justify-center gap-2 transition active:translate-y-0.5 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}

      {screen === "playing" && showTouchControls && (
        <div className="absolute bottom-4 left-4 right-4 z-20 flex items-end justify-between pointer-events-none">
          <div className="flex items-center gap-3 pointer-events-auto">
            <button
              type="button"
              {...bindTouchControl("left")}
              aria-label="Move Left"
              className="w-16 h-16 sm:w-18 sm:h-18 rounded-3xl bg-white/75 active:bg-rose-500 active:text-white backdrop-blur-md border-2 border-rose-300 shadow-lg flex items-center justify-center text-rose-950 touch-none"
            >
              <ChevronLeft className="w-9 h-9" />
            </button>

            <button
              type="button"
              {...bindTouchControl("right")}
              aria-label="Move Right"
              className="w-16 h-16 sm:w-18 sm:h-18 rounded-3xl bg-white/75 active:bg-rose-500 active:text-white backdrop-blur-md border-2 border-rose-300 shadow-lg flex items-center justify-center text-rose-950 touch-none"
            >
              <ChevronRight className="w-9 h-9" />
            </button>
          </div>

          <div className="pointer-events-auto">
            <button
              type="button"
              {...bindTouchControl("jump")}
              aria-label="Jump"
              className="w-20 h-20 rounded-full bg-gradient-to-b from-rose-400 to-rose-600 active:scale-95 backdrop-blur-md border-4 border-white/90 shadow-xl flex flex-col items-center justify-center text-white font-black text-xs tracking-wider touch-none"
            >
              <ArrowUp className="w-8 h-8" />
              JUMP
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
