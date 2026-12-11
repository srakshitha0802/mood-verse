import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Volume2,
  VolumeX,
  Store,
  BookOpen,
  Trash2,
  Send,
  Cloud,
  Check,
  X,
  Sliders,
  Eye,
  EyeOff,
  Star,
} from "lucide-react";

const STORAGE_KEY = "mochi_cloud_cafe_progress_v1";

const KALIMBA_NOTES = [
  261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0,
];

interface SyrupItem {
  id: string;
  name: string;
  color: string;
  light: string;
  foam: string;
  note: number;
}

interface ToppingItem {
  id: string;
  name: string;
  color: string;
  accent: string;
  note: number;
}

interface RecipeItem {
  id: string;
  name: string;
  unlockStars: number;
  vessel: "glass" | "plate";
  syrup: string;
  boba: boolean;
  foam: boolean;
  topping: string;
  starsReward: number;
}

interface DecorItem {
  id: string;
  name: string;
  desc: string;
  cost: number;
  defaultUnlocked: boolean;
}

interface SkyGuest {
  id: string;
  name: string;
  species: string;
  bodyColor: string;
  cheekColor: string;
  accentColor: string;
}

interface CraftState {
  vessel: "glass" | "plate";
  syrup: string | null;
  bobaCount: number;
  foam: boolean;
  topping: string | null;
}

const VESSEL_TYPES: Array<{ id: "glass" | "plate"; name: string; emoji: string; color: string }> = [
  { id: "glass", name: "Cloud Boba Cup", emoji: "🧋", color: "#e0f2fe" },
  { id: "plate", name: "Mochi Cloud Dish", emoji: "🍡", color: "#fce7f3" },
];

const SYRUPS: SyrupItem[] = [
  { id: "strawberry", name: "Sakura Berry", color: "#ff7597", light: "#ffc2d1", foam: "#fff0f3", note: 5 },
  { id: "matcha", name: "Cloud Matcha", color: "#74c69d", light: "#b7e4c7", foam: "#d8f3dc", note: 3 },
  { id: "mango", name: "Sunbeam Mango", color: "#ffb703", light: "#ffe082", foam: "#fff8e1", note: 7 },
];

const TOPPINGS: ToppingItem[] = [
  { id: "sakura", name: "Sakura Blossom", color: "#ff8fab", accent: "#ffe5ec", note: 8 },
  { id: "stars", name: "Star Sprinkles", color: "#ffd166", accent: "#ffffff", note: 9 },
];

const RECIPES: RecipeItem[] = [
  { id: "berry_boba", name: "Pink Cloud Boba", unlockStars: 0, vessel: "glass", syrup: "strawberry", boba: true, foam: true, topping: "sakura", starsReward: 3 },
  { id: "matcha_cloud", name: "Matcha Mist Latte", unlockStars: 0, vessel: "glass", syrup: "matcha", boba: true, foam: true, topping: "stars", starsReward: 3 },
  { id: "mango_mochi", name: "Sunbeam Mochi Puff", unlockStars: 0, vessel: "plate", syrup: "mango", boba: false, foam: true, topping: "stars", starsReward: 3 },
  { id: "sakura_mochi", name: "Blossom Mochi Platter", unlockStars: 6, vessel: "plate", syrup: "strawberry", boba: true, foam: true, topping: "sakura", starsReward: 4 },
  { id: "mango_boba", name: "Golden Sky Boba", unlockStars: 12, vessel: "glass", syrup: "mango", boba: true, foam: true, topping: "sakura", starsReward: 4 },
  { id: "matcha_mochi", name: "Forest Dew Mochi", unlockStars: 18, vessel: "plate", syrup: "matcha", boba: false, foam: true, topping: "sakura", starsReward: 5 },
];

const DECORATIONS: DecorItem[] = [
  { id: "fairy_lights", name: "Starlight Fairy Garlands", desc: "Warm glowing pastel bulbs draped across the sky awning.", cost: 4, defaultUnlocked: true },
  { id: "cat_teapot", name: "Purring Cat Teapot", desc: "A sleepy calico teapot puffing heart-shaped steam on the counter.", cost: 6, defaultUnlocked: false },
  { id: "terrarium", name: "Hanging Cloud Terrariums", desc: "Floating glass orbs cradling tiny moss islands and blossoms.", cost: 10, defaultUnlocked: false },
  { id: "rainbow_awning", name: "Pastel Rainbow Awning", desc: "Upgrades the café canopy into dreamy sherbet rainbow stripes.", cost: 15, defaultUnlocked: false },
];

const SKY_GUESTS: SkyGuest[] = [
  { id: "cloud_puff", name: "Mallow Puff", species: "Fluffy Cloud Spirit", bodyColor: "#ffffff", cheekColor: "#ff9ebb", accentColor: "#bae6fd" },
  { id: "star_bunny", name: "Pip the Star-Bunny", species: "Celestial Lop Bunny", bodyColor: "#fff5f7", cheekColor: "#ff7597", accentColor: "#fde047" },
  { id: "sun_bear", name: "Barnaby Sun-Bear", species: "Sleepy Honey Cub", bodyColor: "#fde68a", cheekColor: "#fb923c", accentColor: "#fef3c7" },
  { id: "sakura_cat", name: "Mimi Blossom-Cat", species: "Sky Calico Kitten", bodyColor: "#fdf2f8", cheekColor: "#f472b6", accentColor: "#fbcfe8" },
];

class CozyCafeAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private sfxVol = 0.65;
  private breezeVol = 0.35;
  private breezeGain: GainNode | null = null;
  private initialized = false;

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.updateMix();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      const bufferSize = this.ctx.sampleRate * 3;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.025;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 380;

      this.breezeGain = this.ctx.createGain();
      this.breezeGain.gain.value = this.muted ? 0 : this.breezeVol * 0.22;

      src.connect(filter);
      filter.connect(this.breezeGain);
      this.breezeGain.connect(this.ctx.destination);
      src.start();
      this.initialized = true;
    } catch {
      // Ignore restricted audio contexts
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === "running") {
      this.ctx.suspend().catch(() => {});
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.updateMix();
  }

  setVolumes(sfxVol: number, breezeVol: number) {
    this.sfxVol = sfxVol;
    this.breezeVol = breezeVol;
    this.updateMix();
  }

  updateMix() {
    if (!this.initialized || !this.ctx || !this.breezeGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0.0001 : Math.max(0.0001, this.breezeVol * 0.22);
    this.breezeGain.gain.setTargetAtTime(target, now, 0.2);
  }

  playKalimba(noteIdx = 0, velocity = 0.75) {
    if (this.muted || this.sfxVol <= 0.01) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const freq = KALIMBA_NOTES[Math.abs(noteIdx) % KALIMBA_NOTES.length];
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const overEnv = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freq * 4.0, now);
      overEnv.gain.setValueAtTime(0.14, now);
      overEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      const peak = this.sfxVol * 0.16 * Math.max(0.25, Math.min(1, velocity));
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

      osc.connect(env);
      overtone.connect(overEnv);
      overEnv.connect(env);
      env.connect(this.ctx.destination);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 1.2);
      overtone.stop(now + 1.2);
    } catch {
      // ignore
    }
  }

  playMochiBoing(pitchBoost = 0) {
    if (this.muted || this.sfxVol <= 0.01) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      const base = 210 + pitchBoost * 35;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.55, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(base * 0.95, now + 0.24);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(this.sfxVol * 0.15, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } catch {
      // ignore
    }
  }

  playBubblePop(noteIdx = 4) {
    if (this.muted || this.sfxVol <= 0.01) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.07);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(this.sfxVol * 0.12, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
      this.playKalimba(noteIdx, 0.55);
    } catch {
      // ignore
    }
  }

  playFoamPuff() {
    if (this.muted || this.sfxVol <= 0.01) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.28);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(650, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.25);
      filter.Q.value = 1.4;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(this.sfxVol * 0.14, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      src.connect(filter);
      filter.connect(env);
      env.connect(this.ctx.destination);
      src.start(now);
      this.playKalimba(6, 0.5);
    } catch {
      // ignore
    }
  }

  playServeSuccess() {
    if (this.muted || this.sfxVol <= 0.01) return;
    this.init();
    const melody = [2, 4, 5, 7, 9];
    melody.forEach((n, i) => {
      window.setTimeout(() => {
        this.playKalimba(n, 0.85);
      }, i * 95);
    });
  }
}

const cafeAudio = new CozyCafeAudioEngine();

function drawSkyCreature(
  ctx: CanvasRenderingContext2D,
  guest: SkyGuest,
  x: number,
  y: number,
  time: number,
  happyTimer: number,
  bobPhase: number
) {
  const isDancing = happyTimer > 0;
  const bobY = isDancing
    ? -Math.abs(Math.sin(time * 11)) * 18
    : Math.sin(time * 2.5 + bobPhase) * 7;
  const wiggleRot = isDancing
    ? Math.sin(time * 14) * 0.14
    : Math.sin(time * 1.4 + bobPhase) * 0.03;
  const squashX = isDancing
    ? 1 + Math.sin(time * 22) * 0.08
    : 1 + Math.sin(time * 2.5 + bobPhase) * 0.025;
  const squashY = isDancing
    ? 1 - Math.sin(time * 22) * 0.08
    : 1 - Math.sin(time * 2.5 + bobPhase) * 0.025;

  ctx.save();
  ctx.translate(x, y + bobY);
  ctx.rotate(wiggleRot);
  ctx.scale(squashX, squashY);

  const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 68);
  aura.addColorStop(0, "rgba(255, 255, 255, 0.45)");
  aura.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#5c3c4c";
  ctx.lineWidth = 2.4;

  if (guest.id === "cloud_puff") {
    ctx.fillStyle = guest.bodyColor;
    ctx.beginPath();
    ctx.arc(-22, 6, 22, 0, Math.PI * 2);
    ctx.arc(22, 6, 22, 0, Math.PI * 2);
    ctx.arc(-12, -14, 24, 0, Math.PI * 2);
    ctx.arc(14, -14, 23, 0, Math.PI * 2);
    ctx.arc(0, 10, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = guest.bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = guest.accentColor;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(-9, 17);
    ctx.lineTo(-9, 27);
    ctx.closePath();
    ctx.moveTo(0, 22);
    ctx.lineTo(9, 17);
    ctx.lineTo(9, 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (guest.id === "star_bunny") {
    ctx.fillStyle = guest.bodyColor;
    ctx.beginPath();
    ctx.ellipse(-28, -4, 9, 22, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(28, -4, 9, 22, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 2, 33, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = guest.accentColor;
    ctx.beginPath();
    ctx.arc(18, -22, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (guest.id === "sun_bear") {
    ctx.fillStyle = guest.bodyColor;
    ctx.beginPath();
    ctx.arc(-24, -22, 11, 0, Math.PI * 2);
    ctx.arc(24, -22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 3, 35, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = guest.accentColor;
    ctx.beginPath();
    ctx.ellipse(0, 9, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = guest.bodyColor;
    ctx.beginPath();
    ctx.moveTo(-29, -12);
    ctx.lineTo(-22, -36);
    ctx.lineTo(-7, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(29, -12);
    ctx.lineTo(22, -36);
    ctx.lineTo(7, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ff8fab";
    ctx.beginPath();
    ctx.arc(0, -16, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = guest.cheekColor;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(-16, 7, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(16, 7, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "#4a2c38";
  ctx.fillStyle = "#4a2c38";
  ctx.lineWidth = 2.3;

  if (isDancing) {
    ctx.beginPath();
    ctx.arc(-11, 1, 4.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(11, 1, 4.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.fillStyle = "#ff7597";
    ctx.beginPath();
    ctx.arc(0, 8, 5, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-11, 0, 3.6, 0, Math.PI * 2);
    ctx.arc(11, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-9.8, -1.3, 1.4, 0, Math.PI * 2);
    ctx.arc(12.2, -1.3, 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-2.5, 6.5, 2.5, 0, Math.PI);
    ctx.arc(2.5, 6.5, 2.5, 0, Math.PI);
    ctx.stroke();
  }

  ctx.restore();
}

function drawDessertCreation(
  ctx: CanvasRenderingContext2D,
  craft: CraftState,
  x: number,
  y: number,
  scale: number,
  time: number,
  wobble: number
) {
  const syrupObj = SYRUPS.find((s) => s.id === craft.syrup) || SYRUPS[0];

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * (1 + wobble * 0.08), scale * (1 - wobble * 0.08));

  ctx.fillStyle = "rgba(92, 60, 76, 0.16)";
  ctx.beginPath();
  ctx.ellipse(0, 44, 46, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  if (craft.vessel === "glass") {
    ctx.save();
    ctx.translate(14, -48);
    ctx.rotate(0.22);
    ctx.fillStyle = "#ff8fab";
    ctx.strokeStyle = "#5c3c4c";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-6, -24, 12, 65, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
    ctx.strokeStyle = "#5c3c4c";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-34, -34);
    ctx.lineTo(-26, 34);
    ctx.quadraticCurveTo(0, 44, 26, 34);
    ctx.lineTo(34, -34);
    ctx.closePath();
    ctx.fill();

    if (craft.syrup) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-31, -18);
      ctx.lineTo(-24, 32);
      ctx.quadraticCurveTo(0, 41, 24, 32);
      ctx.lineTo(31, -18);
      ctx.closePath();
      ctx.clip();

      const grad = ctx.createLinearGradient(0, -18, 0, 38);
      grad.addColorStop(0, "#fffdf9");
      grad.addColorStop(0.45, syrupObj.light);
      grad.addColorStop(1, syrupObj.color);
      ctx.fillStyle = grad;
      ctx.fillRect(-35, -20, 70, 65);

      ctx.strokeStyle = syrupObj.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-30, 4);
      ctx.quadraticCurveTo(-10, 16, 5, 2);
      ctx.quadraticCurveTo(18, -8, 30, 6);
      ctx.stroke();
      ctx.restore();
    }

    if (craft.bobaCount > 0) {
      const pearls: Array<[number, number]> = [
        [-14, 27], [0, 29], [14, 27],
        [-19, 17], [-6, 19], [8, 19], [19, 16],
        [-11, 9], [4, 10],
      ];
      const count = Math.min(pearls.length, craft.bobaCount);
      for (let i = 0; i < count; i++) {
        const [px, py] = pearls[i];
        const bounce = Math.sin(time * 5 + i) * 1.2;
        ctx.fillStyle = "#4a2c38";
        ctx.beginPath();
        ctx.arc(px, py + bounce, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath();
        ctx.arc(px - 1.6, py - 1.6 + bounce, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = "#5c3c4c";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-34, -34);
    ctx.lineTo(-26, 34);
    ctx.quadraticCurveTo(0, 44, 26, 34);
    ctx.lineTo(34, -34);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.ellipse(0, -34, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (craft.foam) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#5c3c4c";
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.arc(-20, -36, 14, 0, Math.PI * 2);
      ctx.arc(20, -36, 14, 0, Math.PI * 2);
      ctx.arc(-9, -46, 16, 0, Math.PI * 2);
      ctx.arc(10, -46, 15, 0, Math.PI * 2);
      ctx.arc(0, -37, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(0, -39, 25, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = "#fff5f8";
    ctx.strokeStyle = "#5c3c4c";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 26, 48, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 22, 36, 10, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#f9a8d4";
    ctx.stroke();

    const mochiColor = craft.syrup ? syrupObj.light : "#fffdf9";
    const mochiShade = craft.syrup ? syrupObj.color : "#fce7f3";
    ctx.fillStyle = mochiColor;
    ctx.strokeStyle = "#5c3c4c";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-34, 20);
    ctx.bezierCurveTo(-36, -18, 36, -18, 34, 20);
    ctx.quadraticCurveTo(0, 28, -34, 20);
    ctx.fill();
    ctx.stroke();

    if (craft.syrup) {
      ctx.fillStyle = mochiShade;
      ctx.beginPath();
      ctx.moveTo(-22, -2);
      ctx.quadraticCurveTo(-12, 10, -5, 1);
      ctx.quadraticCurveTo(2, 12, 9, 1);
      ctx.quadraticCurveTo(16, 9, 22, -2);
      ctx.quadraticCurveTo(0, -14, -22, -2);
      ctx.fill();
    }

    if (craft.bobaCount > 0) {
      const spots: Array<[number, number]> = [[-26, 24], [-14, 28], [14, 28], [26, 24], [0, 30]];
      for (let i = 0; i < Math.min(spots.length, craft.bobaCount); i++) {
        ctx.fillStyle = "#4a2c38";
        ctx.beginPath();
        ctx.arc(spots[i][0], spots[i][1], 4.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (craft.foam) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#5c3c4c";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(-10, -12, 10, 0, Math.PI * 2);
      ctx.arc(10, -12, 10, 0, Math.PI * 2);
      ctx.arc(0, -18, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, -13, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const topY =
    craft.vessel === "glass" ? (craft.foam ? -56 : -36) : craft.foam ? -26 : -8;
  if (craft.topping === "sakura") {
    ctx.save();
    ctx.translate(0, topY);
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = "#ff8fab";
      ctx.strokeStyle = "#5c3c4c";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, -7, 4.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (craft.topping === "stars") {
    const starOffsets: Array<[number, number, number]> = [
      [-12, topY + 2, 6],
      [2, topY - 4, 7.5],
      [14, topY + 3, 5.5],
    ];
    starOffsets.forEach(([sx, sy, sr], idx) => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(idx * 0.4);
      ctx.fillStyle = idx === 1 ? "#ffd166" : "#ff9ebb";
      ctx.strokeStyle = "#5c3c4c";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? sr : sr * 0.45;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  ctx.restore();
}

export const MochiCloudCafe: React.FC<{ isFullscreen?: boolean }> = ({
  isFullscreen = false,
}) => {
  const [joyStars, setJoyStars] = useState(4);
  const [servedCount, setServedCount] = useState(0);
  const [unlockedDecor, setUnlockedDecor] = useState<string[]>(["fairy_lights"]);

  const [craft, setCraft] = useState<CraftState>({
    vessel: "glass",
    syrup: "strawberry",
    bobaCount: 0,
    foam: false,
    topping: null,
  });

  const [guestOrder, setGuestOrder] = useState<{ guest: SkyGuest; recipe: RecipeItem }>({
    guest: SKY_GUESTS[0],
    recipe: RECIPES[0],
  });

  const [showDecorShop, setShowDecorShop] = useState(false);
  const [showRecipeBook, setShowRecipeBook] = useState(false);
  const [showAudioPanel, setShowAudioPanel] = useState(false);
  const [zenHideUI, setZenHideUI] = useState(false);
  const [muted, setMuted] = useState(false);
  const [sfxVol, setSfxVol] = useState(0.65);
  const [breezeVol, setBreezeVol] = useState(0.35);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simRef = useRef({
    mochi: { scaleX: 1, scaleY: 1, velX: 0, velY: 0, blush: 0, pokeCount: 0 },
    chime: { angle: 0, vel: 0, noteIdx: 0 },
    teapotPurr: 0,
    dessertWobble: 0,
    guestHappyTimer: 0,
    guestBobPhase: 0,
    bubbles: [] as Array<{ x: number; y: number; vy: number; wobblePhase: number; r: number; note: number }>,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; size: number; color: string; life: number; maxLife: number; isHeart: boolean }>,
    popups: [] as Array<{ x: number; y: number; vy: number; text: string; color: string; life: number; maxLife: number }>,
    bgClouds: [] as Array<{ x: number; y: number; speed: number; scale: number }>,
  });

  // Cleanly suspend ambient breeze audio when navigating away from the game
  useEffect(() => {
    return () => {
      cafeAudio.suspend();
    };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          joyStars?: number;
          servedCount?: number;
          unlockedDecor?: string[];
        };
        if (typeof parsed.joyStars === "number") setJoyStars(parsed.joyStars);
        if (typeof parsed.servedCount === "number") setServedCount(parsed.servedCount);
        if (Array.isArray(parsed.unlockedDecor)) setUnlockedDecor(parsed.unlockedDecor);
      }
    } catch {
      // ignore
    }
  }, []);

  const persistProgress = useCallback(
    (nextStars: number, nextServed: number, nextDecor: string[]) => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            joyStars: nextStars,
            servedCount: nextServed,
            unlockedDecor: nextDecor,
          })
        );
      } catch {
        // ignore
      }
    },
    []
  );

  const spawnParticles = useCallback(
    (x: number, y: number, colors: string[], count = 14, heartMode = false) => {
      const sim = simRef.current;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 30 + Math.random() * 110;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          size: heartMode ? 7 + Math.random() * 4 : 3 + Math.random() * 4,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 0.7 + Math.random() * 0.45,
          maxLife: 1.15,
          isHeart: heartMode,
        });
      }
    },
    []
  );

  const spawnPopup = useCallback((x: number, y: number, text: string, color = "#ff5d8f") => {
    simRef.current.popups.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 1.0,
      maxLife: 1.0,
    });
  }, []);

  const pickNextGuest = useCallback((currentStars: number, currentGuestId: string) => {
    const availableRecipes = RECIPES.filter((r) => r.unlockStars <= currentStars);
    const nextRecipe =
      availableRecipes[Math.floor(Math.random() * availableRecipes.length)] || RECIPES[0];
    const otherGuests = SKY_GUESTS.filter((g) => g.id !== currentGuestId);
    const nextGuest =
      otherGuests[Math.floor(Math.random() * otherGuests.length)] || SKY_GUESTS[0];
    setGuestOrder({ guest: nextGuest, recipe: nextRecipe });
  }, []);

  const handleSelectVessel = (vesselId: "glass" | "plate") => {
    cafeAudio.init();
    cafeAudio.playKalimba(1, 0.55);
    simRef.current.dessertWobble = 1.0;
    setCraft((prev) => ({ ...prev, vessel: vesselId }));
  };

  const handlePourSyrup = (syrupObj: SyrupItem) => {
    cafeAudio.init();
    cafeAudio.playKalimba(syrupObj.note, 0.7);
    simRef.current.dessertWobble = 1.1;
    const canvas = canvasRef.current;
    if (canvas) {
      const r = canvas.getBoundingClientRect();
      spawnParticles(r.width * 0.5, r.height * 0.62, [syrupObj.color, syrupObj.light, "#ffffff"], 12);
    }
    setCraft((prev) => ({ ...prev, syrup: syrupObj.id }));
  };

  const handleDropBoba = () => {
    cafeAudio.init();
    cafeAudio.playKalimba(2 + (craft.bobaCount % 4), 0.7);
    simRef.current.dessertWobble = 0.9;
    const canvas = canvasRef.current;
    if (canvas) {
      const r = canvas.getBoundingClientRect();
      spawnParticles(r.width * 0.5, r.height * 0.63, ["#5c3c4c", "#ff8fab", "#ffffff"], 8);
    }
    setCraft((prev) => ({ ...prev, bobaCount: Math.min(9, prev.bobaCount + 3) }));
  };

  const handlePuffFoam = () => {
    cafeAudio.init();
    cafeAudio.playFoamPuff();
    simRef.current.dessertWobble = 1.2;
    const canvas = canvasRef.current;
    if (canvas) {
      const r = canvas.getBoundingClientRect();
      spawnParticles(r.width * 0.5, r.height * 0.56, ["#ffffff", "#fce7f3", "#e0f2fe"], 16);
    }
    setCraft((prev) => ({ ...prev, foam: true }));
  };

  const handleAddTopping = (topObj: ToppingItem) => {
    cafeAudio.init();
    cafeAudio.playKalimba(topObj.note, 0.8);
    simRef.current.dessertWobble = 1.0;
    const canvas = canvasRef.current;
    if (canvas) {
      const r = canvas.getBoundingClientRect();
      spawnParticles(r.width * 0.5, r.height * 0.54, [topObj.color, topObj.accent, "#ffd166"], 14);
    }
    setCraft((prev) => ({ ...prev, topping: topObj.id }));
  };

  const handleClearPlate = () => {
    cafeAudio.init();
    cafeAudio.playKalimba(0, 0.4);
    simRef.current.dessertWobble = 0.6;
    setCraft((prev) => ({
      vessel: prev.vessel,
      syrup: null,
      bobaCount: 0,
      foam: false,
      topping: null,
    }));
  };

  const handleServeGuest = () => {
    cafeAudio.init();
    cafeAudio.playServeSuccess();

    const target = guestOrder.recipe;
    const isExactMatch =
      craft.vessel === target.vessel &&
      craft.syrup === target.syrup &&
      (!target.foam || craft.foam) &&
      (!target.boba || craft.bobaCount > 0) &&
      (!target.topping || craft.topping === target.topping);

    const earnedStars = isExactMatch ? target.starsReward : 2;
    const nextStars = joyStars + earnedStars;
    const nextServed = servedCount + 1;
    setJoyStars(nextStars);
    setServedCount(nextServed);
    persistProgress(nextStars, nextServed, unlockedDecor);

    const sim = simRef.current;
    sim.guestHappyTimer = 2.4;

    const canvas = canvasRef.current;
    if (canvas) {
      const r = canvas.getBoundingClientRect();
      spawnParticles(r.width * 0.5, r.height * 0.34, ["#ff7597", "#ffd166", "#ff8fab", "#ffffff"], 24, true);
      spawnPopup(
        r.width * 0.5,
        r.height * 0.25,
        isExactMatch ? `Dreamy Match! +${earnedStars} ★` : `Yummy Treat! +${earnedStars} ★`,
        "#ff4d79"
      );
    }

    setCraft((prev) => ({
      vessel: prev.vessel,
      syrup: null,
      bobaCount: 0,
      foam: false,
      topping: null,
    }));

    window.setTimeout(() => {
      pickNextGuest(nextStars, guestOrder.guest.id);
    }, 1100);
  };

  const handleUnlockDecor = (decor: DecorItem) => {
    if (unlockedDecor.includes(decor.id) || joyStars < decor.cost) return;
    cafeAudio.init();
    cafeAudio.playServeSuccess();
    const nextStars = joyStars - decor.cost;
    const nextDecor = [...unlockedDecor, decor.id];
    setJoyStars(nextStars);
    setUnlockedDecor(nextDecor);
    persistProgress(nextStars, servedCount, nextDecor);
  };

  const toggleMute = useCallback(() => {
    cafeAudio.init();
    setMuted((prev) => {
      const next = !prev;
      cafeAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleVolumeChange = (nextSfx: number, nextBreeze: number) => {
    cafeAudio.init();
    setSfxVol(nextSfx);
    setBreezeVol(nextBreeze);
    cafeAudio.setVolumes(nextSfx, nextBreeze);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "m") toggleMute();
      if (e.key.toLowerCase() === "h") setZenHideUI((v) => !v);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleMute]);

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

      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const rect = canvas.getBoundingClientRect();
          const width = Math.max(320, rect.width);
          const height = Math.max(460, rect.height);

          if (
            canvas.width !== Math.round(width * dpr) ||
            canvas.height !== Math.round(height * dpr)
          ) {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
          }

          if (sim.bgClouds.length === 0) {
            for (let i = 0; i < 7; i++) {
              sim.bgClouds.push({
                x: (i / 7) * width,
                y: height * (0.14 + (i % 3) * 0.14),
                speed: 10 + (i % 3) * 6,
                scale: 0.75 + (i % 3) * 0.25,
              });
            }
          }

          if (sim.bubbles.length < 7 && Math.random() < dt * 0.85) {
            sim.bubbles.push({
              x: width * (0.15 + Math.random() * 0.7),
              y: height * 0.68,
              vy: -(22 + Math.random() * 18),
              wobblePhase: Math.random() * Math.PI * 2,
              r: 14 + Math.random() * 10,
              note: Math.floor(Math.random() * KALIMBA_NOTES.length),
            });
          }

          const m = sim.mochi;
          const stiffness = 140;
          const damping = 8.5;
          m.velX = (m.velX + (1 - m.scaleX) * stiffness * dt) * Math.exp(-damping * dt);
          m.velY = (m.velY + (1 - m.scaleY) * stiffness * dt) * Math.exp(-damping * dt);
          m.scaleX += m.velX * dt;
          m.scaleY += m.velY * dt;
          if (m.blush > 0) m.blush = Math.max(0, m.blush - dt * 0.8);

          const ch = sim.chime;
          const chimeAccel = -18 * Math.sin(ch.angle) + Math.sin(timeSec * 1.3) * 0.25;
          ch.vel = (ch.vel + chimeAccel * dt) * Math.exp(-1.8 * dt);
          ch.angle += ch.vel * dt;

          if (sim.teapotPurr > 0) sim.teapotPurr = Math.max(0, sim.teapotPurr - dt);
          if (sim.dessertWobble > 0) sim.dessertWobble = Math.max(0, sim.dessertWobble - dt * 2.5);
          if (sim.guestHappyTimer > 0) sim.guestHappyTimer = Math.max(0, sim.guestHappyTimer - dt);

          sim.bubbles.forEach((b) => {
            b.y += b.vy * dt;
            b.x += Math.sin(timeSec * 2 + b.wobblePhase) * 14 * dt;
          });
          sim.bubbles = sim.bubbles.filter((b) => b.y > -40);

          sim.particles.forEach((p) => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += (p.isHeart ? -25 : 140) * dt;
            p.life -= dt;
          });
          sim.particles = sim.particles.filter((p) => p.life > 0);

          sim.popups.forEach((pop) => {
            pop.y += pop.vy * dt;
            pop.life -= dt;
          });
          sim.popups = sim.popups.filter((pop) => pop.life > 0);

          ctx.save();
          ctx.scale(dpr, dpr);

          const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
          skyGrad.addColorStop(0, "#c8e7ff");
          skyGrad.addColorStop(0.42, "#fce7f3");
          skyGrad.addColorStop(0.78, "#fff7ed");
          skyGrad.addColorStop(1, "#fde8ef");
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, width, height);

          const sunGrad = ctx.createRadialGradient(
            width * 0.5,
            height * 0.28,
            10,
            width * 0.5,
            height * 0.28,
            width * 0.45
          );
          sunGrad.addColorStop(0, "rgba(255, 251, 235, 0.75)");
          sunGrad.addColorStop(1, "rgba(255, 251, 235, 0)");
          ctx.fillStyle = sunGrad;
          ctx.fillRect(0, 0, width, height);

          sim.bgClouds.forEach((c) => {
            c.x += c.speed * dt;
            if (c.x > width + 140) c.x = -140;
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.scale(c.scale, c.scale);
            ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
            ctx.beginPath();
            ctx.arc(-26, 4, 22, 0, Math.PI * 2);
            ctx.arc(26, 4, 22, 0, Math.PI * 2);
            ctx.arc(-10, -10, 26, 0, Math.PI * 2);
            ctx.arc(14, -8, 24, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          });

          if (unlockedDecor.includes("terrarium")) {
            [width * 0.16, width * 0.84].forEach((tx, idx) => {
              const swing = Math.sin(timeSec * 1.4 + idx) * 6;
              const ty = height * 0.25;
              ctx.save();
              ctx.strokeStyle = "#9d7589";
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(tx, 0);
              ctx.lineTo(tx + swing, ty - 28);
              ctx.stroke();

              ctx.translate(tx + swing, ty);
              ctx.fillStyle = "rgba(224, 242, 254, 0.55)";
              ctx.strokeStyle = "#7dd3fc";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(0, 0, 28, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = "#86efac";
              ctx.beginPath();
              ctx.arc(0, 12, 18, Math.PI, 0);
              ctx.fill();
              ctx.fillStyle = "#ff8fab";
              ctx.beginPath();
              ctx.arc(-4, -2, 5, 0, Math.PI * 2);
              ctx.arc(6, 1, 4, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            });
          }

          const isRainbow = unlockedDecor.includes("rainbow_awning");
          const scallopW = 54;
          const numScallops = Math.ceil(width / scallopW) + 1;
          const rainbowColors = [
            "#ffadad", "#ffd6a5", "#fdffb6", "#caffbf", "#9bf6ff", "#bdb2ff", "#ffc6ff",
          ];

          for (let i = 0; i < numScallops; i++) {
            const sx = i * scallopW;
            ctx.fillStyle = isRainbow
              ? rainbowColors[i % rainbowColors.length]
              : i % 2 === 0
                ? "#ffb3c6"
                : "#fff5f8";
            ctx.strokeStyle = "#7a4b60";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.rect(sx, 0, scallopW, 34);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(sx + scallopW * 0.5, 34, scallopW * 0.5, 0, Math.PI);
            ctx.fill();
            ctx.stroke();
          }

          if (unlockedDecor.includes("fairy_lights")) {
            ctx.save();
            ctx.strokeStyle = "rgba(122, 75, 96, 0.45)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(0, 52);
            ctx.quadraticCurveTo(width * 0.25, 86, width * 0.5, 56);
            ctx.quadraticCurveTo(width * 0.75, 86, width, 52);
            ctx.stroke();

            for (let i = 1; i < 16; i++) {
              const t = i / 16;
              const bx = t * width;
              const sag = Math.sin(t * Math.PI * 2) * 16 + 56;
              const glow = 0.55 + 0.45 * Math.sin(timeSec * 3.5 + i);
              ctx.fillStyle = i % 2 === 0 ? "#fde047" : "#ff8fab";
              ctx.globalAlpha = glow;
              ctx.beginPath();
              ctx.arc(bx, sag, 5, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          const guestX = width * 0.5;
          const guestY = height * 0.34;
          drawSkyCreature(
            ctx,
            guestOrder.guest,
            guestX,
            guestY,
            timeSec,
            sim.guestHappyTimer,
            sim.guestBobPhase
          );

          const bubbleX = Math.min(width - 95, guestX + Math.min(135, width * 0.24));
          const bubbleY = guestY - 22 + Math.sin(timeSec * 2.2) * 4;
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
          ctx.strokeStyle = "#7a4b60";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(guestX + 46, guestY - 6, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(guestX + 60, guestY - 14, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.roundRect(bubbleX - 46, bubbleY - 46, 92, 92, 26);
          ctx.fill();
          ctx.stroke();

          const targetRec = guestOrder.recipe;
          drawDessertCreation(
            ctx,
            {
              vessel: targetRec.vessel,
              syrup: targetRec.syrup,
              bobaCount: targetRec.boba ? 5 : 0,
              foam: targetRec.foam,
              topping: targetRec.topping,
            },
            bubbleX,
            bubbleY + 4,
            0.54,
            timeSec,
            0
          );
          ctx.restore();

          const chimeX = width * 0.84;
          const chimeY = 58;
          ctx.save();
          ctx.translate(chimeX, chimeY);
          ctx.strokeStyle = "#7a4b60";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -18);
          ctx.lineTo(0, 8);
          ctx.stroke();

          ctx.rotate(sim.chime.angle);
          ctx.fillStyle = "rgba(186, 230, 253, 0.78)";
          ctx.beginPath();
          ctx.arc(0, 22, 18, Math.PI, 0);
          ctx.lineTo(20, 32);
          ctx.lineTo(-20, 32);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#ff8fab";
          ctx.fillRect(-5, 34, 10, 26);
          ctx.strokeRect(-5, 34, 10, 26);
          ctx.restore();

          const counterTopY = height * 0.65;
          const counterGrad = ctx.createLinearGradient(0, counterTopY, 0, height);
          counterGrad.addColorStop(0, "#fff5f7");
          counterGrad.addColorStop(0.18, "#ffe3ec");
          counterGrad.addColorStop(1, "#f8c8dc");
          ctx.fillStyle = counterGrad;
          ctx.fillRect(0, counterTopY, width, height - counterTopY);

          ctx.fillStyle = "#ffb3c6";
          ctx.strokeStyle = "#7a4b60";
          ctx.lineWidth = 2.5;
          ctx.fillRect(0, counterTopY - 8, width, 16);
          ctx.strokeRect(-4, counterTopY - 8, width + 8, 16);

          const mochiX = width * 0.21;
          const mochiY = counterTopY + 18;
          ctx.save();
          ctx.translate(mochiX, mochiY);
          ctx.scale(sim.mochi.scaleX, sim.mochi.scaleY);

          ctx.fillStyle = "rgba(122, 75, 96, 0.16)";
          ctx.beginPath();
          ctx.ellipse(0, 12, 42, 10, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#fff0f5";
          ctx.strokeStyle = "#7a4b60";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(-38, 8);
          ctx.bezierCurveTo(-40, -30, 40, -30, 38, 8);
          ctx.quadraticCurveTo(0, 16, -38, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#ff7597";
          ctx.globalAlpha = 0.45 + sim.mochi.blush * 0.45;
          ctx.beginPath();
          ctx.ellipse(-16, -2, 6, 3.5, 0, 0, Math.PI * 2);
          ctx.ellipse(16, -2, 6, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.strokeStyle = "#5c3c4c";
          ctx.lineWidth = 2.2;
          if (sim.mochi.blush > 0.2) {
            ctx.beginPath();
            ctx.moveTo(-14, -8);
            ctx.lineTo(-9, -5);
            ctx.lineTo(-14, -2);
            ctx.moveTo(14, -8);
            ctx.lineTo(9, -5);
            ctx.lineTo(14, -2);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(-11, -5, 3.5, 0, Math.PI);
            ctx.arc(11, -5, 3.5, 0, Math.PI);
            ctx.stroke();
          }
          ctx.restore();

          if (unlockedDecor.includes("cat_teapot")) {
            const potX = width * 0.79;
            const potY = counterTopY + 14;
            const purrBounce = sim.teapotPurr > 0 ? Math.sin(timeSec * 30) * 2.5 : 0;

            ctx.save();
            ctx.translate(potX, potY + purrBounce);
            ctx.fillStyle = "#fffdf9";
            ctx.strokeStyle = "#7a4b60";
            ctx.lineWidth = 2.3;

            ctx.beginPath();
            ctx.moveTo(-24, -4);
            ctx.quadraticCurveTo(-38, -14, -36, -22);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(24, -6, 11, -Math.PI * 0.5, Math.PI * 0.5);
            ctx.stroke();

            ctx.beginPath();
            ctx.ellipse(0, -2, 26, 20, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ffb3c6";
            ctx.beginPath();
            ctx.moveTo(-14, -18);
            ctx.lineTo(-10, -29);
            ctx.lineTo(-3, -20);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(14, -18);
            ctx.lineTo(10, -29);
            ctx.lineTo(3, -20);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(-8, -3, 3, 0, Math.PI);
            ctx.arc(8, -3, 3, 0, Math.PI);
            ctx.stroke();
            ctx.restore();
          }

          drawDessertCreation(
            ctx,
            craft,
            width * 0.5,
            counterTopY - 6,
            1.12,
            timeSec,
            sim.dessertWobble
          );

          sim.bubbles.forEach((b) => {
            ctx.save();
            ctx.translate(b.x, b.y);
            const grad = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, 2, 0, 0, b.r);
            grad.addColorStop(0, "rgba(255, 255, 255, 0.75)");
            grad.addColorStop(0.7, "rgba(255, 194, 209, 0.25)");
            grad.addColorStop(1, "rgba(186, 230, 253, 0.55)");
            ctx.fillStyle = grad;
            ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
            ctx.beginPath();
            ctx.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.22, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          });

          sim.particles.forEach((p) => {
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.translate(p.x, p.y);
            if (p.isHeart) {
              const s = p.size * 0.65;
              ctx.beginPath();
              ctx.moveTo(0, s);
              ctx.bezierCurveTo(-s * 1.4, 0, -s * 1.2, -s * 1.2, 0, -s * 0.4);
              ctx.bezierCurveTo(s * 1.2, -s * 1.2, s * 1.4, 0, 0, s);
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(0, 0, p.size, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          });

          sim.popups.forEach((pop) => {
            ctx.save();
            ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
            ctx.font = "800 17px sans-serif";
            ctx.textAlign = "center";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 4;
            ctx.strokeText(pop.text, pop.x, pop.y);
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, pop.x, pop.y);
            ctx.restore();
          });

          ctx.restore();
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [craft, guestOrder, unlockedDecor]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (showDecorShop || showRecipeBook || !canvasRef.current) return;
    cafeAudio.init();
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const width = rect.width;
    const height = rect.height;
    const sim = simRef.current;

    for (let i = sim.bubbles.length - 1; i >= 0; i--) {
      const b = sim.bubbles[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 12) {
        sim.bubbles.splice(i, 1);
        cafeAudio.playBubblePop(b.note);
        spawnParticles(b.x, b.y, ["#ffffff", "#ffc2d1", "#bae6fd"], 10);
        return;
      }
    }

    const counterTopY = height * 0.65;
    const mochiX = width * 0.21;
    const mochiY = counterTopY + 14;
    if (Math.hypot(x - mochiX, y - mochiY) < 48) {
      sim.mochi.velX = 6.2;
      sim.mochi.velY = -6.8;
      sim.mochi.blush = 1.0;
      sim.mochi.pokeCount += 1;
      cafeAudio.playMochiBoing(sim.mochi.pokeCount % 5);
      spawnParticles(mochiX, mochiY - 12, ["#ff8fab", "#ffffff", "#ffd166"], 8, true);
      return;
    }

    const chimeX = width * 0.84;
    const chimeY = 78;
    if (Math.hypot(x - chimeX, y - chimeY) < 44) {
      sim.chime.vel += (Math.random() > 0.5 ? 1 : -1) * 4.5;
      sim.chime.noteIdx = (sim.chime.noteIdx + 2) % KALIMBA_NOTES.length;
      cafeAudio.playKalimba(sim.chime.noteIdx, 0.85);
      spawnParticles(chimeX, chimeY, ["#bae6fd", "#ff8fab", "#fde047"], 10);
      return;
    }

    if (unlockedDecor.includes("cat_teapot")) {
      const potX = width * 0.79;
      const potY = counterTopY + 12;
      if (Math.hypot(x - potX, y - potY) < 44) {
        sim.teapotPurr = 1.2;
        cafeAudio.playFoamPuff();
        spawnParticles(potX - 24, potY - 22, ["#ff8fab", "#ffffff"], 8, true);
        return;
      }
    }

    const guestX = width * 0.5;
    const guestY = height * 0.34;
    if (Math.hypot(x - guestX, y - guestY) < 52) {
      sim.guestHappyTimer = 1.2;
      cafeAudio.playKalimba(7, 0.75);
      spawnParticles(guestX, guestY - 10, ["#ff7597", "#ffd166", "#ffffff"], 10, true);
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-pink-50 text-rose-950 ${
        isFullscreen
          ? "h-full"
          : "h-[600px] sm:h-[650px] rounded-2xl border border-slate-200/80 shadow-xs"
      }`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        className="block w-full h-full cursor-pointer touch-none"
      />

      {zenHideUI && (
        <button
          type="button"
          onClick={() => setZenHideUI(false)}
          className="absolute top-4 right-4 z-30 flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/85 hover:bg-white backdrop-blur-md border border-pink-200 shadow-md text-xs font-bold text-rose-900 transition cursor-pointer"
        >
          <Eye className="w-4 h-4 text-pink-500" />
          <span>Show Bakery Controls (H)</span>
        </button>
      )}

      {!zenHideUI && (
        <>
          <div className="absolute top-0 left-0 right-0 z-20 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto">
              <div className="flex items-center gap-2 bg-white/85 backdrop-blur-md px-3.5 py-2 rounded-2xl shadow-sm border border-pink-200/80">
                <Cloud className="w-5 h-5 text-pink-500 fill-pink-200" />
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-rose-950 leading-none">
                    Mochi Cloud Café
                  </h2>
                  <span className="text-[11px] font-semibold text-rose-500">
                    {guestOrder.guest.name} · {guestOrder.recipe.name}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-white/85 backdrop-blur-md px-3.5 py-2 rounded-2xl shadow-sm border border-amber-200">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                <span className="font-mono font-bold tabular-nums text-sm sm:text-base text-amber-900">
                  {joyStars}
                </span>
                <span className="hidden sm:inline text-xs font-bold text-amber-700/80">
                  Joy Stars
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => setShowRecipeBook(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/85 hover:bg-white backdrop-blur-md border border-pink-200 shadow-sm text-xs font-extrabold text-rose-900 transition active:scale-95 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-pink-500" />
                <span className="hidden sm:inline">Menu</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDecorShop(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/85 hover:bg-white backdrop-blur-md border border-pink-200 shadow-sm text-xs font-extrabold text-rose-900 transition active:scale-95 cursor-pointer"
              >
                <Store className="w-4 h-4 text-rose-500" />
                <span>Décor ({unlockedDecor.length}/{DECORATIONS.length})</span>
              </button>

              <div className="relative flex items-center gap-0.5 bg-white/85 backdrop-blur-md p-1 rounded-2xl border border-pink-200 shadow-sm">
                <button
                  type="button"
                  onClick={toggleMute}
                  title={muted ? "Unmute Kalimba & Breeze (M)" : "Mute Audio (M)"}
                  className="p-1.5 rounded-xl hover:bg-pink-50 text-rose-800 transition cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-rose-500" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-600" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAudioPanel((v) => !v)}
                  title="Soundscape Mixer"
                  className="p-1.5 rounded-xl hover:bg-pink-50 text-rose-700 transition cursor-pointer"
                >
                  <Sliders className="w-4 h-4" />
                </button>

                {showAudioPanel && (
                  <div className="absolute top-11 right-0 w-56 p-3.5 rounded-2xl bg-white/95 backdrop-blur-xl border border-pink-200 shadow-xl space-y-3 text-xs">
                    <div className="flex items-center justify-between font-extrabold text-rose-950">
                      <span>Cozy Soundscape</span>
                      <button
                        type="button"
                        onClick={() => setShowAudioPanel(false)}
                        className="text-rose-400 hover:text-rose-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between font-semibold text-rose-700">
                        <span>Kalimba & Bubbles</span>
                        <span className="font-mono tabular-nums">{Math.round(sfxVol * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={sfxVol}
                        onChange={(e) => handleVolumeChange(parseFloat(e.target.value), breezeVol)}
                        className="w-full accent-pink-500 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between font-semibold text-rose-700">
                        <span>Pastel Sky Breeze</span>
                        <span className="font-mono tabular-nums">{Math.round(breezeVol * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={breezeVol}
                        onChange={(e) => handleVolumeChange(sfxVol, parseFloat(e.target.value))}
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setZenHideUI(true)}
                title="Hide Controls (H)"
                className="p-2 rounded-2xl bg-white/85 hover:bg-white backdrop-blur-md border border-pink-200 shadow-sm text-rose-800 transition cursor-pointer"
              >
                <EyeOff className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col items-center pointer-events-none">
            <div className="pointer-events-auto w-full max-w-3xl bg-white/88 backdrop-blur-xl rounded-3xl p-2.5 sm:p-3 shadow-xl border-2 border-pink-200/90 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
              <div className="flex items-center gap-1 bg-pink-50/90 p-1 rounded-2xl border border-pink-200">
                {VESSEL_TYPES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelectVessel(v.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition active:scale-95 cursor-pointer ${
                      craft.vessel === v.id
                        ? "bg-pink-500 text-white shadow-sm"
                        : "text-rose-800 hover:bg-pink-100"
                    }`}
                  >
                    {v.emoji} {v.id === "glass" ? "Cup" : "Mochi"}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {SYRUPS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handlePourSyrup(s)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl text-xs font-extrabold border transition active:scale-95 cursor-pointer ${
                      craft.syrup === s.id
                        ? "border-rose-500 bg-rose-50 text-rose-950 shadow-xs"
                        : "border-pink-200 bg-white/80 text-rose-800 hover:bg-pink-50"
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-rose-900/20"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="hidden sm:inline">{s.name.split(" ")[1]}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDropBoba}
                  className="px-3 py-1.5 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-extrabold text-amber-950 transition active:scale-95 cursor-pointer"
                >
                  ● Boba {craft.bobaCount > 0 ? `(${craft.bobaCount})` : ""}
                </button>

                <button
                  type="button"
                  onClick={handlePuffFoam}
                  className={`px-3 py-1.5 rounded-2xl border text-xs font-extrabold transition active:scale-95 cursor-pointer ${
                    craft.foam
                      ? "bg-sky-100 border-sky-400 text-sky-950"
                      : "bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900"
                  }`}
                >
                  ☁️ Cloud Foam
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {TOPPINGS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleAddTopping(t)}
                    className={`px-2.5 py-1.5 rounded-2xl border text-xs font-extrabold transition active:scale-95 cursor-pointer ${
                      craft.topping === t.id
                        ? "bg-pink-100 border-pink-400 text-rose-950"
                        : "bg-white/80 hover:bg-pink-50 border-pink-200 text-rose-800"
                    }`}
                  >
                    {t.id === "sakura" ? "🌸 Sakura" : "✨ Stars"}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClearPlate}
                  title="Clear Treat"
                  className="p-2 rounded-2xl bg-rose-100/80 hover:bg-rose-200 text-rose-700 transition active:scale-95 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleServeGuest}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-black text-xs sm:text-sm shadow-md shadow-pink-500/25 transition active:scale-95 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Serve Guest</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {showDecorShop && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-rose-950/40 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white/95 border-4 border-pink-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-pink-100 pb-3">
              <div className="flex items-center gap-2">
                <Store className="w-6 h-6 text-pink-500" />
                <div>
                  <h3 className="text-xl font-black text-rose-950">Sky Café Decorations</h3>
                  <p className="text-xs font-semibold text-rose-500">
                    Spend Joy Stars to decorate your floating bakery
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDecorShop(false)}
                className="p-2 rounded-xl bg-pink-50 hover:bg-pink-100 text-rose-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {DECORATIONS.map((d) => {
                const owned = unlockedDecor.includes(d.id);
                const canAfford = joyStars >= d.cost;
                return (
                  <div
                    key={d.id}
                    className={`p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3 ${
                      owned ? "bg-emerald-50/70 border-emerald-200" : "bg-pink-50/50 border-pink-200"
                    }`}
                  >
                    <div>
                      <div className="font-extrabold text-sm text-rose-950">{d.name}</div>
                      <p className="text-xs text-rose-700/80 mt-0.5">{d.desc}</p>
                    </div>
                    {owned ? (
                      <span className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 font-extrabold text-xs shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        Placed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUnlockDecor(d)}
                        disabled={!canAfford}
                        className={`flex items-center gap-1 px-3.5 py-2 rounded-xl font-extrabold text-xs shrink-0 transition cursor-pointer ${
                          canAfford
                            ? "bg-amber-400 hover:bg-amber-500 text-amber-950 shadow-sm active:scale-95"
                            : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span>{d.cost}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showRecipeBook && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-rose-950/40 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white/95 border-4 border-pink-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-pink-100 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-6 h-6 text-pink-500" />
                <div>
                  <h3 className="text-xl font-black text-rose-950">Cloud Bakery Menu</h3>
                  <p className="text-xs font-semibold text-rose-500">
                    New recipes unlock automatically as you collect Joy Stars
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRecipeBook(false)}
                className="p-2 rounded-xl bg-pink-50 hover:bg-pink-100 text-rose-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {RECIPES.map((rec) => {
                const unlocked = joyStars >= rec.unlockStars;
                const syrupObj = SYRUPS.find((s) => s.id === rec.syrup);
                return (
                  <div
                    key={rec.id}
                    className={`p-3.5 rounded-2xl border-2 ${
                      unlocked
                        ? "bg-pink-50/70 border-pink-200"
                        : "bg-slate-100/80 border-slate-200 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-rose-950">{rec.name}</span>
                      <span className="text-xs font-black text-amber-600">+{rec.starsReward} ★</span>
                    </div>
                    {unlocked ? (
                      <p className="text-[11px] font-semibold text-rose-700 mt-1">
                        {rec.vessel === "glass" ? "🧋 Cup" : "🍡 Mochi"} · {syrupObj?.name}
                        {rec.boba ? " · Boba" : ""} · Cloud Foam ·{" "}
                        {rec.topping === "sakura" ? "🌸 Sakura" : "✨ Stars"}
                      </p>
                    ) : (
                      <p className="text-[11px] font-bold text-slate-500 mt-1">
                        Unlocks at {rec.unlockStars} Joy Stars
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
