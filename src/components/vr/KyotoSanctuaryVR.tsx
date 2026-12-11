import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { XRControllerModelFactory } from "three/examples/jsm/webxr/XRControllerModelFactory.js";
import {
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Glasses,
  SlidersHorizontal,
  Crosshair,
} from "lucide-react";
import {
  createConfiguredRenderer,
  disposeThreeScene,
  getMaxAnisotropy,
  getWebAudioContext,
  isTypingInInput,
  VirtualJoystick,
} from "./vrUtils";
import type { VRRoomComponentProps } from "./SunlitSanctuaryVR";

type KyotoMood = "dawn" | "day" | "twilight";
type KyotoViewKey = "tatami" | "engawa" | "bridge" | "garden" | "bamboo";

const MOOD_LABELS: Record<KyotoMood, string> = {
  dawn: "Sakura Dawn",
  day: "Zen Afternoon",
  twilight: "Lantern Twilight",
};

const VIEWPOINTS: { key: KyotoViewKey; label: string }[] = [
  { key: "tatami", label: "Tatami Room" },
  { key: "engawa", label: "Engawa Deck" },
  { key: "bridge", label: "Koi Bridge" },
  { key: "garden", label: "Sakura Garden" },
  { key: "bamboo", label: "Bamboo Grove" },
];

export const KyotoSanctuaryVR: React.FC<VRRoomComponentProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onSpatialAudioStart,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mood, setMood] = useState<KyotoMood>("dawn");
  const [zoneInfo, setZoneInfo] = useState({ label: "Tatami Tea Pavilion", dotClass: "bg-rose-300" });
  const [audioOn, setAudioOn] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [vrPresenting, setVrPresenting] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const joyVecRef = useRef({ x: 0, y: 0 });
  const actionsRef = useRef<{
    applyMood: (m: KyotoMood) => void;
    teleportTo: (v: KyotoViewKey) => void;
    toggleAudio: () => void;
    toggleLock: () => void;
    toggleVR: () => Promise<void>;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { renderer, pmremGenerator, envTexture, isSoftwareGl } = createConfiguredRenderer(
      container,
      1.1
    );
    const maxAniso = getMaxAnisotropy(renderer, 8);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf9d5dc);
    scene.fog = new THREE.FogExp2(0xf5cfd8, 0.011);
    scene.environment = envTexture;
    scene.environmentIntensity = 0.42;

    const playerRig = new THREE.Group();
    const HUMAN_EYE_HEIGHT = 1.65;
    const HUMAN_RADIUS = 0.34;
    playerRig.position.set(0.0, 0.0, 1.9);

    const camera = new THREE.PerspectiveCamera(
      64,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      220
    );
    camera.position.set(0, HUMAN_EYE_HEIGHT, 0);
    playerRig.add(camera);
    scene.add(playerRig);

    // --- State ---
    let shojiOpenState = true;
    let shojiTargetOffset = 1.65;
    let shojiCurrentOffset = 1.65;
    let shojiLeftDoor: THREE.Group | null = null;
    let shojiRightDoor: THREE.Group | null = null;
    let bambooFountainArm: THREE.Mesh | null = null;
    let lanternsLit = true;

    const koiFishList: {
      group: THREE.Group;
      tail: THREE.Mesh;
      rx: number;
      rz: number;
      speed: number;
      phase: number;
    }[] = [];
    const swayingBamboo: { mesh: THREE.Object3D; phase: number; amp: number }[] = [];
    const interactiveObjects: THREE.Object3D[] = [];
    const toroLanternLights: { light: THREE.PointLight; mat: THREE.MeshStandardMaterial }[] = [];
    const worldColliders: { x: number; z: number; r: number }[] = [];

    const velocity = new THREE.Vector3();
    let verticalVelocity = 0;
    let isGrounded = true;
    let yaw = 0.0;
    let pitch = -0.04;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let walkCycleTimer = 0;
    let currentZone = "tatami";

    let glideActive = false;
    const glideTargetPos = new THREE.Vector3();
    let glideTargetYaw = 0;
    let glideTargetPitch = 0;

    const keys = { w: false, a: false, s: false, d: false, shift: false };
    let isDragging = false;
    let dragMoved = false;
    const prevPointer = { x: 0, y: 0 };

    let activeTeleportController: THREE.Group | null = null;
    let teleportValid = false;
    const teleportDestination = new THREE.Vector3();
    let snapTurnCooldown = 0;

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2(0, 0);
    let hoveredInteractive: THREE.Object3D | null = null;
    let lastHoverText: string | null = null;

    // --- Spatial Zen Web Audio Engine ---
    let audioCtx: AudioContext | null = null;
    let audioPlaying = false;
    let masterGain: GainNode | null = null;
    let indoorGain: GainNode | null = null;
    let gardenGain: GainNode | null = null;
    let pondGain: GainNode | null = null;
    let kotoTimer: number | null = null;

    const initZenAudio = () => {
      if (audioCtx) return;
      audioCtx = getWebAudioContext();
      if (!audioCtx) return;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.0;
      masterGain.connect(audioCtx.destination);

      indoorGain = audioCtx.createGain();
      indoorGain.gain.value = 0.85;
      indoorGain.connect(masterGain);

      gardenGain = audioCtx.createGain();
      gardenGain.gain.value = 0.35;
      gardenGain.connect(masterGain);

      pondGain = audioCtx.createGain();
      pondGain.gain.value = 0.15;
      pondGain.connect(masterGain);

      const bufferSize = 2 * audioCtx.sampleRate;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.022 * white) / 1.022;
        lastOut = output[i];
        output[i] *= 2.6;
      }

      const bambooSrc = audioCtx.createBufferSource();
      bambooSrc.buffer = noiseBuffer;
      bambooSrc.loop = true;
      const bambooFilter = audioCtx.createBiquadFilter();
      bambooFilter.type = "bandpass";
      bambooFilter.frequency.value = 540;
      bambooFilter.Q.value = 0.9;
      const bambooGain = audioCtx.createGain();
      bambooGain.gain.value = 0.24;
      bambooSrc.connect(bambooFilter);
      bambooFilter.connect(bambooGain);
      bambooGain.connect(gardenGain);
      bambooSrc.start(0);

      const waterSrc = audioCtx.createBufferSource();
      waterSrc.buffer = noiseBuffer;
      waterSrc.loop = true;
      const waterFilter = audioCtx.createBiquadFilter();
      waterFilter.type = "bandpass";
      waterFilter.frequency.value = 880;
      waterFilter.Q.value = 1.4;
      const waterGain = audioCtx.createGain();
      waterGain.gain.value = 0.42;
      waterSrc.connect(waterFilter);
      waterFilter.connect(waterGain);
      waterGain.connect(pondGain);
      waterSrc.start(0);

      const kotoScale = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25];
      const pluckKoto = () => {
        if (!audioPlaying || !audioCtx || !indoorGain) return;
        const now = audioCtx.currentTime;
        const notesCount = 1 + Math.floor(Math.random() * 2);
        for (let n = 0; n < notesCount; n++) {
          const t = now + n * 0.42;
          const freq = kotoScale[Math.floor(Math.random() * kotoScale.length)];
          const osc = audioCtx.createOscillator();
          const harmonic = audioCtx.createOscillator();
          const gain = audioCtx.createGain();

          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, t);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.015, t + 0.08);
          osc.frequency.exponentialRampToValueAtTime(freq, t + 0.35);

          harmonic.type = "sine";
          harmonic.frequency.setValueAtTime(freq * 2, t);

          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(0.055, t + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);

          osc.connect(gain);
          harmonic.connect(gain);
          gain.connect(indoorGain);

          osc.start(t);
          harmonic.start(t);
          osc.stop(t + 3.5);
          harmonic.stop(t + 3.5);
        }
      };

      kotoTimer = window.setInterval(pluckKoto, 3800);
      pluckKoto();
    };

    const playTempleBowl = () => {
      if (!audioCtx) initZenAudio();
      if (!audioCtx || !masterGain) return;
      if (audioCtx.state === "suspended") void audioCtx.resume();
      const now = audioCtx.currentTime;
      if (!audioPlaying) {
        masterGain.gain.setValueAtTime(0.6, now);
      }
      [220.0, 608.5, 1142.0].forEach((freq, idx) => {
        if (!audioCtx || !masterGain) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        const peak = idx === 0 ? 0.11 : idx === 1 ? 0.045 : 0.018;
        const decay = idx === 0 ? 5.2 : idx === 1 ? 3.2 : 1.6;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + decay + 0.1);
      });
    };

    const playBambooClack = () => {
      if (!audioCtx || !audioPlaying || !pondGain) return;
      const now = audioCtx.currentTime;
      [460, 740].forEach((freq, idx) => {
        if (!audioCtx || !pondGain) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.11);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.14 : 0.07, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(gain);
        gain.connect(pondGain);
        osc.start(now);
        osc.stop(now + 0.16);
      });
    };

    const updateSpatialMix = (playerPos: THREE.Vector3) => {
      if (!audioCtx || !audioPlaying || !indoorGain || !gardenGain || !pondGain) return;
      const now = audioCtx.currentTime;
      const outdoorBlend = THREE.MathUtils.clamp((-playerPos.z - 2.8) / 5.5, 0.22, 1.0);
      const indoorBlend = THREE.MathUtils.clamp(1.0 - (-playerPos.z - 3.5) / 14.0, 0.3, 1.0);
      const distToPond = Math.hypot(playerPos.x, playerPos.z - -13.5);
      const pondBlend = THREE.MathUtils.clamp(1.0 - distToPond / 15.0, 0.1, 1.0);

      indoorGain.gain.setTargetAtTime(indoorBlend * 0.85, now, 0.35);
      gardenGain.gain.setTargetAtTime(outdoorBlend * 0.95, now, 0.35);
      pondGain.gain.setTargetAtTime(pondBlend * 0.8, now, 0.35);
    };

    const toggleAudio = () => {
      if (!audioPlaying) onSpatialAudioStart?.();
      if (!audioCtx) initZenAudio();
      if (!audioCtx || !masterGain) return;
      if (audioCtx.state === "suspended") void audioCtx.resume();
      audioPlaying = !audioPlaying;
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      if (audioPlaying) {
        masterGain.gain.setTargetAtTime(0.75, now, 0.5);
        playTempleBowl();
      } else {
        masterGain.gain.setTargetAtTime(0.0, now, 0.35);
      }
      setAudioOn(audioPlaying);
    };

    // --- Walkable Heightmap ---
    const getCourtyardGroundHeight = (x: number, z: number) => {
      const distToSteps = Math.hypot(x, z - -6.8);
      const landingBlend = THREE.MathUtils.smoothstep(distToSteps, 2.2, 6.5);
      let h =
        -0.45 +
        Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.38 +
        Math.sin(x * 0.28 + z * 0.22) * 0.12;

      const pondDx = x / 7.8;
      const pondDz = (z - -13.8) / 4.2;
      const pondDist = Math.hypot(pondDx, pondDz);
      if (pondDist < 1.25) {
        const dip = Math.cos(Math.min(pondDist / 1.25, 1.0) * (Math.PI / 2));
        h -= dip * 0.85;
      }

      if (z < -20.0) {
        const hillFactor = THREE.MathUtils.smoothstep(-z, 20.0, 32.0);
        h += hillFactor * 0.55;
      }

      return THREE.MathUtils.lerp(-0.45, h, landingBlend);
    };

    const getWalkableFloorHeight = (x: number, z: number) => {
      if (x >= -4.55 && x <= 4.55 && z >= -3.85 && z <= 3.85) return 0.0;
      if (x >= -6.15 && x <= 6.15 && z >= -5.45 && z <= 5.45) return -0.04;
      if (x >= -2.0 && x <= 2.0 && z >= -6.8 && z < -5.4) {
        const t = (-5.4 - z) / 1.4;
        return THREE.MathUtils.lerp(-0.04, -0.45, THREE.MathUtils.clamp(t, 0, 1));
      }
      if (x >= -1.35 && x <= 1.35 && z >= -18.2 && z <= -9.4) {
        const bridgeT = (z - -13.8) / 4.4;
        const arch = Math.cos(bridgeT * (Math.PI / 2)) * 0.72;
        return -0.42 + arch;
      }
      return getCourtyardGroundHeight(x, z);
    };

    // --- Procedural PBR Canvas Textures ---
    const createTatamiTexture = () => {
      const w = 1024;
      const h = 1024;
      const diff = document.createElement("canvas");
      diff.width = w;
      diff.height = h;
      const ctx = diff.getContext("2d")!;
      const bump = document.createElement("canvas");
      bump.width = w;
      bump.height = h;
      const bCtx = bump.getContext("2d")!;

      ctx.fillStyle = "#b8ba78";
      ctx.fillRect(0, 0, w, h);
      bCtx.fillStyle = "#808080";
      bCtx.fillRect(0, 0, w, h);

      for (let y = 0; y < h; y += 3) {
        const shade = Math.sin(y * 0.7) * 10 + (Math.random() - 0.5) * 8;
        ctx.fillStyle = `rgb(${182 + shade}, ${185 + shade}, ${118 + shade * 0.7})`;
        ctx.fillRect(0, y, w, 2);
        bCtx.fillStyle = y % 6 === 0 ? "#a8a8a8" : "#5e5e5e";
        bCtx.fillRect(0, y, w, 2);
      }
      ctx.fillStyle = "rgba(110, 115, 65, 0.16)";
      for (let x = 0; x < w; x += 8) ctx.fillRect(x, 0, 1, h);

      const borderW = 46;
      ctx.fillStyle = "#233329";
      ctx.fillRect(0, 0, borderW, h);
      ctx.fillRect(w - borderW, 0, borderW, h);

      ctx.strokeStyle = "rgba(212, 175, 95, 0.45)";
      ctx.lineWidth = 2;
      for (let y = 16; y < h; y += 32) {
        [borderW / 2, w - borderW / 2].forEach((bx) => {
          ctx.beginPath();
          ctx.moveTo(bx, y - 8);
          ctx.lineTo(bx + 8, y);
          ctx.lineTo(bx, y + 8);
          ctx.lineTo(bx - 8, y);
          ctx.closePath();
          ctx.stroke();
        });
      }

      const map = new THREE.CanvasTexture(diff);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = maxAniso;
      const bumpMap = new THREE.CanvasTexture(bump);
      return { map, bumpMap };
    };

    const createHinokiWoodTextures = (
      baseRGB: [number, number, number] = [212, 172, 124],
      repeatX = 3,
      repeatY = 3
    ) => {
      const size = 1024;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      const bumpCanvas = document.createElement("canvas");
      bumpCanvas.width = bumpCanvas.height = size;
      const bCtx = bumpCanvas.getContext("2d")!;

      ctx.fillStyle = `rgb(${baseRGB[0]}, ${baseRGB[1]}, ${baseRGB[2]})`;
      ctx.fillRect(0, 0, size, size);
      bCtx.fillStyle = "#808080";
      bCtx.fillRect(0, 0, size, size);

      const planks = 8;
      const pH = size / planks;
      for (let p = 0; p < planks; p++) {
        const y0 = p * pH;
        const tint = (Math.random() - 0.5) * 16;
        ctx.fillStyle = `rgb(${baseRGB[0] + tint}, ${baseRGB[1] + tint * 0.8}, ${baseRGB[2] + tint * 0.6})`;
        ctx.fillRect(0, y0, size, pH);

        for (let g = 0; g < 160; g++) {
          const gy = y0 + Math.random() * pH;
          ctx.strokeStyle =
            Math.random() > 0.45 ? "rgba(120, 82, 46, 0.09)" : "rgba(248, 224, 190, 0.12)";
          ctx.lineWidth = 1 + Math.random() * 1.8;
          ctx.beginPath();
          ctx.moveTo(0, gy);
          for (let x = 0; x <= size; x += 64) {
            ctx.lineTo(x, gy + Math.sin(x * 0.012 + p) * 2.2);
          }
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(72, 46, 24, 0.55)";
        ctx.fillRect(0, y0, size, 3);
        bCtx.fillStyle = "#383838";
        bCtx.fillRect(0, y0, size, 3);
      }

      const map = new THREE.CanvasTexture(canvas);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(repeatX, repeatY);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = maxAniso;

      const bumpMap = new THREE.CanvasTexture(bumpCanvas);
      bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.repeat.set(repeatX, repeatY);
      return { map, bumpMap };
    };

    const createRakedZenGravelTexture = () => {
      const size = 1024;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#e7e4de";
      ctx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y += 16) {
        const grad = ctx.createLinearGradient(0, y, 0, y + 16);
        grad.addColorStop(0.0, "#cfcbc2");
        grad.addColorStop(0.5, "#f5f3ef");
        grad.addColorStop(1.0, "#c7c2b8");
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, size, 16);
      }
      for (let i = 0; i < 14000; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        ctx.fillStyle =
          Math.random() > 0.5 ? "rgba(90, 88, 84, 0.25)" : "rgba(255, 255, 255, 0.45)";
        ctx.fillRect(x, y, 2, 2);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(6, 6);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      return tex;
    };

    const createVelvetMossTexture = () => {
      const size = 1024;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#3e6934";
      ctx.fillRect(0, 0, size, size);

      const mossShades = ["#4d7d3e", "#2f5427", "#5e9149", "#6d9c52", "#385e2e"];
      for (let i = 0; i < 12000; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = 1.5 + Math.random() * 9;
        ctx.fillStyle = mossShades[Math.floor(Math.random() * mossShades.length)];
        ctx.globalAlpha = 0.35 + Math.random() * 0.45;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.85;
      for (let p = 0; p < 340; p++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        ctx.fillStyle = Math.random() > 0.4 ? "#fbcfe8" : "#f9a8d4";
        ctx.beginPath();
        ctx.ellipse(x, y, 3, 1.8, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(16, 16);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const createCalligraphyScrollTexture = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#d6cbb8";
      ctx.fillRect(0, 0, 512, 1024);
      ctx.fillStyle = "#faf6ee";
      ctx.fillRect(48, 96, 416, 832);

      ctx.fillStyle = "rgba(45, 48, 52, 0.14)";
      ctx.beginPath();
      ctx.moveTo(48, 860);
      ctx.quadraticCurveTo(190, 680, 310, 790);
      ctx.quadraticCurveTo(390, 710, 464, 830);
      ctx.lineTo(464, 928);
      ctx.lineTo(48, 928);
      ctx.fill();

      ctx.strokeStyle = "#1c1917";
      ctx.lineWidth = 22;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(256, 360, 118, 0.25, Math.PI * 1.92);
      ctx.stroke();

      ctx.lineWidth = 10;
      [550, 625, 700].forEach((ky, idx) => {
        ctx.beginPath();
        ctx.moveTo(215, ky);
        ctx.lineTo(295, ky - 8);
        ctx.moveTo(255, ky - 24);
        ctx.lineTo(252, ky + 28);
        if (idx === 1) {
          ctx.moveTo(222, ky + 18);
          ctx.lineTo(288, ky + 15);
        }
        ctx.stroke();
      });
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(340, 760, 42, 42);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const createBambooTexture = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 512;
      const ctx = canvas.getContext("2d")!;
      const grad = ctx.createLinearGradient(0, 0, 256, 0);
      grad.addColorStop(0, "#4a7838");
      grad.addColorStop(0.5, "#6ca34f");
      grad.addColorStop(1, "#436e32");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 512);
      [128, 256, 384, 508].forEach((ny) => {
        ctx.fillStyle = "#2d4d21";
        ctx.fillRect(0, ny - 4, 256, 5);
        ctx.fillStyle = "rgba(225, 245, 200, 0.45)";
        ctx.fillRect(0, ny + 1, 256, 4);
      });
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 3);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const createStoneLanternTexture = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#8b8780";
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 8000; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const v = 105 + Math.floor(Math.random() * 65);
        ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 6})`;
        ctx.fillRect(x, y, 3, 3);
      }
      ctx.fillStyle = "rgba(78, 118, 62, 0.28)";
      for (let m = 0; m < 45; m++) {
        ctx.beginPath();
        ctx.arc(Math.random() * 512, Math.random() * 512, 12 + Math.random() * 24, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    // --- Collision Resolver ---
    const resolveWorldCollisions = (pos: THREE.Vector3) => {
      pos.x = THREE.MathUtils.clamp(pos.x, -26.0, 26.0);
      pos.z = THREE.MathUtils.clamp(pos.z, -32.0, 4.9);

      const inPavilionZ = pos.z <= 3.6 && pos.z >= -3.95;
      if (inPavilionZ) {
        if (pos.x > -4.85 && pos.x < -4.15) pos.x = pos.x < -4.5 ? -4.85 : -4.15;
        if (pos.x > 4.15 && pos.x < 4.85) pos.x = pos.x > 4.5 ? 4.85 : 4.15;
      }
      if (pos.x >= -4.6 && pos.x <= 4.6 && pos.z > 3.35) pos.z = 3.35;

      if (Math.abs(pos.z - -3.8) < 0.38) {
        const openingHalfWidth = shojiOpenState ? 2.15 : 0.0;
        if (Math.abs(pos.x) > openingHalfWidth) {
          pos.z = pos.z > -3.8 ? -3.42 : -4.18;
        }
      }

      if (pos.x > -0.68 && pos.x < 1.28 && pos.z > -0.85 && pos.z < 0.45) {
        const dL = Math.abs(pos.x - -0.68);
        const dR = Math.abs(1.28 - pos.x);
        const dT = Math.abs(pos.z - -0.85);
        const dB = Math.abs(0.45 - pos.z);
        const minD = Math.min(dL, dR, dT, dB);
        if (minD === dL) pos.x = -0.68;
        else if (minD === dR) pos.x = 1.28;
        else if (minD === dT) pos.z = -0.85;
        else pos.z = 0.45;
      }

      const onBridgeX = Math.abs(pos.x) <= 1.25;
      if (!onBridgeX) {
        const pondNormX = pos.x / 7.35;
        const pondNormZ = (pos.z - -13.8) / 3.95;
        const pondDist = Math.hypot(pondNormX, pondNormZ);
        if (pondDist < 1.0 && pondDist > 0.001) {
          pos.x = (pondNormX / pondDist) * 7.35;
          pos.z = -13.8 + (pondNormZ / pondDist) * 3.95;
        }
      }

      for (let i = 0; i < worldColliders.length; i++) {
        const col = worldColliders[i];
        const dx = pos.x - col.x;
        const dz = pos.z - col.z;
        const distSq = dx * dx + dz * dz;
        const minR = HUMAN_RADIUS + col.r;
        if (distSq < minR * minR && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = minR - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        }
      }
    };

    // --- WebXR Controllers & Parabolic Teleport Arc ---
    const controllerModelFactory = new XRControllerModelFactory();
    const buildLaserPointer = () => {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -4.5),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xfda4af,
        transparent: true,
        opacity: 0.78,
      });
      return new THREE.Line(lineGeo, lineMat);
    };

    const controller0 = renderer.xr.getController(0);
    controller0.add(buildLaserPointer());
    playerRig.add(controller0);

    const controller1 = renderer.xr.getController(1);
    controller1.add(buildLaserPointer());
    playerRig.add(controller1);

    const controllerGrip0 = renderer.xr.getControllerGrip(0);
    controllerGrip0.add(controllerModelFactory.createControllerModel(controllerGrip0));
    playerRig.add(controllerGrip0);

    const controllerGrip1 = renderer.xr.getControllerGrip(1);
    controllerGrip1.add(controllerModelFactory.createControllerModel(controllerGrip1));
    playerRig.add(controllerGrip1);

    const arcPoints: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) arcPoints.push(new THREE.Vector3());
    const teleportArcLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(arcPoints),
      new THREE.LineBasicMaterial({ color: 0xfde047 })
    );
    teleportArcLine.visible = false;
    teleportArcLine.frustumCulled = false;
    scene.add(teleportArcLine);

    const teleportRingGeo = new THREE.RingGeometry(0.24, 0.36, 32);
    teleportRingGeo.rotateX(-Math.PI / 2);
    const teleportTargetRing = new THREE.Mesh(
      teleportRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    teleportTargetRing.visible = false;
    scene.add(teleportTargetRing);

    [controller0, controller1].forEach((ctrl) => {
      ctrl.addEventListener("selectstart", () => {
        const tempMatrix = new THREE.Matrix4().identity().extractRotation(ctrl.matrixWorld);
        const vrRay = new THREE.Raycaster();
        vrRay.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
        vrRay.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
        const hits = vrRay.intersectObjects(interactiveObjects, true);
        if (hits.length > 0 && hits[0].distance < 7.0) {
          let target: THREE.Object3D | null = hits[0].object;
          while (target && !target.userData?.interactive) target = target.parent;
          if (target && typeof target.userData?.onClick === "function") {
            (target.userData.onClick as () => void)();
            return;
          }
        }
        activeTeleportController = ctrl;
      });

      ctrl.addEventListener("selectend", () => {
        if (activeTeleportController === ctrl) {
          if (teleportValid) {
            playerRig.position.copy(teleportDestination);
            resolveWorldCollisions(playerRig.position);
            playerRig.position.y = getWalkableFloorHeight(
              playerRig.position.x,
              playerRig.position.z
            );
          }
          activeTeleportController = null;
          teleportArcLine.visible = false;
          teleportTargetRing.visible = false;
        }
      });
    });

    const updateVRControllersAndTeleport = (dt: number) => {
      if (!renderer.xr.isPresenting) return;
      const session = renderer.xr.getSession();
      if (!session) return;

      const headQuat = new THREE.Quaternion();
      camera.getWorldQuaternion(headQuat);
      const headEuler = new THREE.Euler().setFromQuaternion(headQuat, "YXZ");
      const headYaw = headEuler.y;

      const forward = new THREE.Vector3(-Math.sin(headYaw), 0, -Math.cos(headYaw));
      const right = new THREE.Vector3(Math.cos(headYaw), 0, -Math.sin(headYaw));

      let moveX = 0;
      let moveZ = 0;
      let turnX = 0;
      for (const source of session.inputSources) {
        if (!source.gamepad) continue;
        const axes = source.gamepad.axes;
        if (source.handedness === "left" && axes.length >= 4) {
          moveX = axes[2];
          moveZ = axes[3];
        } else if (source.handedness === "right" && axes.length >= 4) {
          turnX = axes[2];
          if (Math.abs(moveX) < 0.05 && Math.abs(moveZ) < 0.05 && Math.abs(axes[3]) > 0.15) {
            moveZ = axes[3];
          }
        }
      }

      if (Math.abs(moveX) > 0.12 || Math.abs(moveZ) > 0.12) {
        const walkDir = new THREE.Vector3()
          .addScaledVector(forward, -moveZ)
          .addScaledVector(right, moveX);
        if (walkDir.lengthSq() > 1) walkDir.normalize();
        playerRig.position.addScaledVector(walkDir, 2.8 * dt);
        resolveWorldCollisions(playerRig.position);
      }

      snapTurnCooldown = Math.max(0, snapTurnCooldown - dt);
      if (Math.abs(turnX) > 0.65 && snapTurnCooldown === 0) {
        playerRig.rotation.y -= Math.sign(turnX) * (Math.PI / 6);
        snapTurnCooldown = 0.28;
      }

      const groundY = getWalkableFloorHeight(playerRig.position.x, playerRig.position.z);
      playerRig.position.y += (groundY - playerRig.position.y) * 14 * dt;

      if (activeTeleportController) {
        const origin = new THREE.Vector3().setFromMatrixPosition(
          activeTeleportController.matrixWorld
        );
        const rotMat = new THREE.Matrix4().extractRotation(activeTeleportController.matrixWorld);
        const dir = new THREE.Vector3(0, 0, -1).applyMatrix4(rotMat).normalize();

        const v0 = dir.clone().multiplyScalar(8.5);
        const g = -9.8;
        const posAttr = teleportArcLine.geometry.attributes.position as THREE.BufferAttribute;
        teleportValid = false;

        for (let i = 0; i <= 24; i++) {
          const t = i * 0.065;
          const px = origin.x + v0.x * t;
          const py = origin.y + v0.y * t + 0.5 * g * t * t;
          const pz = origin.z + v0.z * t;
          posAttr.setXYZ(i, px, py, pz);

          const floorH = getWalkableFloorHeight(px, pz);
          const inDeepPond =
            Math.hypot(px / 7.2, (pz - -13.8) / 3.8) < 1.0 && !(px >= -1.35 && px <= 1.35);

          if (py <= floorH && !inDeepPond && Math.abs(px) < 34 && pz > -34 && pz < 4.5) {
            teleportValid = true;
            teleportDestination.set(px, floorH, pz);
            for (let j = i; j <= 24; j++) posAttr.setXYZ(j, px, floorH + 0.02, pz);
            break;
          }
        }
        posAttr.needsUpdate = true;
        teleportArcLine.visible = true;
        if (teleportValid) {
          teleportTargetRing.position.set(
            teleportDestination.x,
            teleportDestination.y + 0.03,
            teleportDestination.z
          );
          teleportTargetRing.visible = true;
        } else {
          teleportTargetRing.visible = false;
        }
      }
    };

    // --- Sky, Sunlight, Mountains & Clouds ---
    const skyUniforms = {
      topColor: { value: new THREE.Color(0x5c7cfa) },
      midColor: { value: new THREE.Color(0xf9a8d4) },
      horizonColor: { value: new THREE.Color(0xfde68a) },
    };
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(180, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: skyUniforms,
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          varying vec3 vWorldPos;
          void main() {
            float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
            vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
            col = mix(col, topColor, smoothstep(0.25, 0.85, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    scene.add(skyDome);

    const sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xfff7ed, fog: false });
    const sunDiscMesh = new THREE.Mesh(new THREE.CircleGeometry(8.5, 32), sunDiscMat);
    sunDiscMesh.position.set(28, 22, -98);
    sunDiscMesh.lookAt(0, 2, 0);
    scene.add(sunDiscMesh);

    const hemiLight = new THREE.HemisphereLight(0xffe4ec, 0x5f7a52, 0.95);
    scene.add(hemiLight);

    const ambientFillLight = new THREE.AmbientLight(0xffe8ee, 0.36);
    scene.add(ambientFillLight);

    const sunLight = new THREE.DirectionalLight(0xffd2b3, 2.3);
    sunLight.position.set(18, 16, -26);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    const d = 26;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const mtColors = [0x8e7c96, 0x796a85, 0x9e8ba3];
    [
      { x: -52, z: -108, r: 38, h: 25 },
      { x: 5, z: -118, r: 46, h: 32 },
      { x: 58, z: -106, r: 36, h: 24 },
    ].forEach((m, idx) => {
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(m.r, m.h, 9),
        new THREE.MeshStandardMaterial({ color: mtColors[idx], roughness: 0.95 })
      );
      peak.position.set(m.x, m.h / 2 - 3.5, m.z);
      scene.add(peak);
    });

    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff1f5,
      emissive: 0xf9a8d4,
      emissiveIntensity: 0.25,
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
    });
    for (let c = 0; c < 10; c++) {
      const cluster = new THREE.Group();
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(2.2 + Math.random() * 1.5, 12, 10),
          cloudMat
        );
        puff.scale.set(2.0, 0.45, 1.1);
        puff.position.set(p * 2.4, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.2);
        cluster.add(puff);
      }
      cluster.position.set(-60 + c * 13, 20 + (c % 3) * 3.0, -78 - (c % 2) * 12);
      cloudsGroup.add(cluster);
    }
    scene.add(cloudsGroup);

    // --- Tatami Pavilion, Sliding Shoji Doors & Engawa ---
    const pavilionGroup = new THREE.Group();
    const tatamiTex = createTatamiTexture();
    const hinokiTex = createHinokiWoodTextures([214, 174, 126], 4, 4);
    const stoneTex = createStoneLanternTexture();
    const bambooTex = createBambooTexture();

    const yakisugiMat = new THREE.MeshStandardMaterial({
      color: 0x2b211b,
      roughness: 0.58,
      metalness: 0.08,
    });
    const hinokiMat = new THREE.MeshStandardMaterial({
      map: hinokiTex.map,
      bumpMap: hinokiTex.bumpMap,
      bumpScale: 0.015,
      roughness: 0.44,
    });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.88 });
    const tatamiMat = new THREE.MeshStandardMaterial({
      map: tatamiTex.map,
      bumpMap: tatamiTex.bumpMap,
      bumpScale: 0.02,
      roughness: 0.82,
    });

    [
      { x: -2.25, z: -1.9, w: 4.48, d: 1.88 },
      { x: -2.25, z: 0.0, w: 4.48, d: 1.88 },
      { x: -2.25, z: 1.9, w: 4.48, d: 1.88 },
      { x: 2.25, z: -1.9, w: 4.48, d: 1.88 },
      { x: 2.25, z: 0.0, w: 4.48, d: 1.88 },
      { x: 2.25, z: 1.9, w: 4.48, d: 1.88 },
      { x: -2.25, z: 3.32, w: 4.48, d: 0.94 },
      { x: 2.25, z: 3.32, w: 4.48, d: 0.94 },
      { x: -2.25, z: -3.32, w: 4.48, d: 0.94 },
      { x: 2.25, z: -3.32, w: 4.48, d: 0.94 },
    ].forEach((m) => {
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(m.w, 0.06, m.d), tatamiMat);
      matMesh.position.set(m.x, -0.03, m.z);
      matMesh.receiveShadow = true;
      pavilionGroup.add(matMesh);
    });

    const engawaFloor = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.16, 10.8), hinokiMat);
    engawaFloor.position.set(0, -0.12, 0);
    engawaFloor.receiveShadow = true;
    engawaFloor.castShadow = true;
    pavilionGroup.add(engawaFloor);

    const stoneSub = new THREE.Mesh(
      new THREE.BoxGeometry(11.8, 0.45, 10.4),
      new THREE.MeshStandardMaterial({ color: 0x3f3b37, roughness: 0.9 })
    );
    stoneSub.position.set(0, -0.38, 0);
    pavilionGroup.add(stoneSub);

    const graniteMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.78 });
    for (let s = 0; s < 3; s++) {
      const t = (s + 0.5) / 3;
      const stepZ = -5.4 - t * 1.4;
      const stepY = THREE.MathUtils.lerp(-0.08, -0.42, t);
      const step = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.14, 0.52), graniteMat);
      step.position.set(0, stepY, stepZ);
      step.castShadow = true;
      step.receiveShadow = true;
      pavilionGroup.add(step);
    }

    [
      [-4.5, -3.8],
      [0.0, -3.8],
      [4.5, -3.8],
      [-4.5, 0.0],
      [4.5, 0.0],
      [-4.5, 3.8],
      [4.5, 3.8],
      [-5.9, -5.2],
      [5.9, -5.2],
      [-5.9, 5.2],
      [5.9, 5.2],
    ].forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.65, 0.18), yakisugiMat);
      pillar.position.set(px, 1.8, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      pavilionGroup.add(pillar);
    });

    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.15, 7.8), hinokiMat);
    ceiling.position.set(0, 3.55, 0);
    pavilionGroup.add(ceiling);

    for (let bz = -3.8; bz <= 3.8; bz += 1.9) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 0.16), yakisugiMat);
      beam.position.set(0, 3.44, bz);
      beam.castShadow = true;
      pavilionGroup.add(beam);
    }

    const roofBase = new THREE.Mesh(
      new THREE.BoxGeometry(13.6, 0.28, 12.2),
      new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.65 })
    );
    roofBase.position.set(0, 3.74, 0);
    roofBase.castShadow = true;
    pavilionGroup.add(roofBase);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.1, 3.55, 0.18), plasterMat);
    backWall.position.set(0, 1.77, 3.8);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    pavilionGroup.add(backWall);

    const washiPaperMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffaf0,
      emissive: 0xffd6a5,
      emissiveIntensity: 0.35,
      roughness: 0.9,
      transparent: true,
      opacity: 0.88,
    });

    [-4.5, 4.5].forEach((wx) => {
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 7.6), hinokiMat);
      lowerWall.position.set(wx, 0.47, 0);
      lowerWall.castShadow = true;
      pavilionGroup.add(lowerWall);

      const shojiWindow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.45, 7.4), washiPaperMat);
      shojiWindow.position.set(wx, 2.18, 0);
      pavilionGroup.add(shojiWindow);

      for (let lz = -3.4; lz <= 3.4; lz += 0.68) {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.45, 0.03), yakisugiMat);
        vBar.position.set(wx, 2.18, lz);
        pavilionGroup.add(vBar);
      }
      [1.4, 2.0, 2.6, 3.2].forEach((ly) => {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 7.4), yakisugiMat);
        hBar.position.set(wx, ly, 0);
        pavilionGroup.add(hBar);
      });
    });

    const toggleShojiDoors = () => {
      shojiOpenState = !shojiOpenState;
      shojiTargetOffset = shojiOpenState ? 1.65 : 0.0;
      showToast(
        shojiOpenState
          ? "Sliding Shoji doors open to the Sakura garden"
          : "Sliding Shoji doors closed for quiet tea meditation"
      );
    };

    const buildShojiSlidingPanel = () => {
      const panel = new THREE.Group();
      const w = 2.25;
      const h = 3.38;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.07), yakisugiMat);
      top.position.y = h - 0.045;
      const bot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.07), yakisugiMat);
      bot.position.y = 0.07;
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.07), yakisugiMat);
      left.position.set(-w / 2 + 0.04, h / 2, 0);
      const right = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.07), yakisugiMat);
      right.position.set(w / 2 - 0.04, h / 2, 0);
      panel.add(top, bot, left, right);

      const paper = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, h - 0.2), washiPaperMat);
      paper.position.y = h / 2;
      panel.add(paper);

      for (let gx = -0.7; gx <= 0.7; gx += 0.46) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, h - 0.2, 0.03), yakisugiMat);
        bar.position.set(gx, h / 2, 0);
        panel.add(bar);
      }
      for (let gy = 0.55; gy <= 3.0; gy += 0.48) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.022, 0.03), yakisugiMat);
        bar.position.set(0, gy, 0);
        panel.add(bar);
      }
      return panel;
    };

    const fixedLeft = buildShojiSlidingPanel();
    fixedLeft.position.set(-3.35, 0, -3.8);
    pavilionGroup.add(fixedLeft);

    const fixedRight = buildShojiSlidingPanel();
    fixedRight.position.set(3.35, 0, -3.8);
    pavilionGroup.add(fixedRight);

    shojiLeftDoor = buildShojiSlidingPanel();
    shojiLeftDoor.position.set(-1.12 - shojiCurrentOffset, 0, -3.73);
    shojiLeftDoor.userData = {
      interactive: true,
      label: "Shoji Rice-Paper Door — Click to slide open or close",
      onClick: toggleShojiDoors,
    };
    interactiveObjects.push(shojiLeftDoor);
    pavilionGroup.add(shojiLeftDoor);

    shojiRightDoor = buildShojiSlidingPanel();
    shojiRightDoor.position.set(1.12 + shojiCurrentOffset, 0, -3.73);
    shojiRightDoor.userData = {
      interactive: true,
      label: "Shoji Rice-Paper Door — Click to slide open or close",
      onClick: toggleShojiDoors,
    };
    interactiveObjects.push(shojiRightDoor);
    pavilionGroup.add(shojiRightDoor);

    const andonGroup = new THREE.Group();
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 8), yakisugiMat);
    cord.position.y = 3.1;
    andonGroup.add(cord);

    const andonShade = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.52, 0.42),
      new THREE.MeshStandardMaterial({
        color: 0xfff8eb,
        emissive: 0xffb76b,
        emissiveIntensity: 0.95,
        roughness: 0.85,
      })
    );
    andonShade.position.y = 2.48;
    andonGroup.add(andonShade);

    const teaRoomLanternLight = new THREE.PointLight(0xffbe73, 1.35, 9.5, 1.5);
    teaRoomLanternLight.position.set(0, 2.45, 0);
    andonGroup.add(teaRoomLanternLight);
    pavilionGroup.add(andonGroup);
    scene.add(pavilionGroup);

    // --- Tokonoma, Singing Bowl & Chabudai Tea Set ---
    const rosewoodMat = new THREE.MeshStandardMaterial({
      color: 0x3b1d14,
      roughness: 0.24,
      metalness: 0.12,
    });
    const silkCushionMat = new THREE.MeshStandardMaterial({ color: 0x6b2737, roughness: 0.78 });
    const goldCushionMat = new THREE.MeshStandardMaterial({ color: 0x9c6f34, roughness: 0.78 });

    const tokonoma = new THREE.Group();
    const tokonomaPlatform = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.65), rosewoodMat);
    tokonomaPlatform.position.y = 0.06;
    tokonomaPlatform.castShadow = true;
    tokonomaPlatform.receiveShadow = true;
    tokonoma.add(tokonomaPlatform);

    const scrollMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.88, 1.76),
      new THREE.MeshStandardMaterial({ map: createCalligraphyScrollTexture(), roughness: 0.82 })
    );
    scrollMesh.position.set(0, 1.95, 0.14);
    scrollMesh.rotation.y = Math.PI;
    tokonoma.add(scrollMesh);

    const vase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, 0.28, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x263832, roughness: 0.2, clearcoat: 0.8 })
    );
    vase.position.set(0.55, 0.26, -0.05);
    vase.castShadow = true;
    tokonoma.add(vase);

    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.022, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.8 })
    );
    branch.position.set(0.52, 0.56, -0.05);
    branch.rotation.z = 0.28;
    tokonoma.add(branch);

    const blossomMat = new THREE.MeshStandardMaterial({
      color: 0xfbcfe8,
      emissive: 0xf472b6,
      emissiveIntensity: 0.15,
    });
    for (let b = 0; b < 14; b++) {
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), blossomMat);
      petal.position.set(
        0.42 + Math.sin(b * 1.3) * 0.14,
        0.48 + b * 0.032,
        -0.05 + Math.cos(b * 1.7) * 0.12
      );
      tokonoma.add(petal);
    }

    const bowlGroup = new THREE.Group();
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.88,
      roughness: 0.22,
    });
    const bowlMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 24, 16, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      bronzeMat
    );
    bowlMesh.position.y = 0.14;
    bowlGroup.add(bowlMesh);

    const striker = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 10), rosewoodMat);
    striker.rotation.z = Math.PI / 2.2;
    striker.position.set(0.16, 0.04, 0.05);
    bowlGroup.add(striker);

    bowlGroup.position.set(-0.55, 0.12, -0.05);
    bowlGroup.userData = {
      interactive: true,
      label: "Bronze Temple Singing Bowl — Click for harmonic resonance",
      onClick: () => {
        playTempleBowl();
        showToast("Deep bronze singing bowl resonance fills the pavilion...");
      },
    };
    interactiveObjects.push(bowlGroup);
    tokonoma.add(bowlGroup);
    tokonoma.position.set(-2.1, 0, 3.45);
    scene.add(tokonoma);

    const teaSetGroup = new THREE.Group();
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.055, 1.05), rosewoodMat);
    tableTop.position.y = 0.34;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    teaSetGroup.add(tableTop);

    [
      [-0.72, -0.42],
      [0.72, -0.42],
      [-0.72, 0.42],
      [0.72, 0.42],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.07), rosewoodMat);
      leg.position.set(lx, 0.17, lz);
      leg.castShadow = true;
      teaSetGroup.add(leg);
    });

    const tetsubinMat = new THREE.MeshStandardMaterial({
      color: 0x1f2226,
      roughness: 0.48,
      metalness: 0.65,
    });
    const potBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), tetsubinMat);
    potBody.scale.set(1.15, 0.78, 1.15);
    potBody.position.set(-0.18, 0.44, -0.05);
    potBody.castShadow = true;
    teaSetGroup.add(potBody);

    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.01, 8, 20, Math.PI),
      tetsubinMat
    );
    handle.position.set(-0.18, 0.51, -0.05);
    teaSetGroup.add(handle);

    const matchaBowlGroup = new THREE.Group();
    const chawanMat = new THREE.MeshPhysicalMaterial({
      color: 0xebe3d5,
      roughness: 0.3,
      clearcoat: 0.5,
    });
    const matchaGreenMat = new THREE.MeshStandardMaterial({ color: 0x4d8c3a, roughness: 0.2 });

    [
      { x: 0.22, z: -0.18 },
      { x: 0.28, z: 0.18 },
    ].forEach((pos) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.048, 0.085, 20), chawanMat);
      cup.position.set(pos.x, 0.41, pos.z);
      cup.castShadow = true;
      matchaBowlGroup.add(cup);

      const tea = new THREE.Mesh(new THREE.CircleGeometry(0.06, 18), matchaGreenMat);
      tea.rotation.x = -Math.PI / 2;
      tea.position.set(pos.x, 0.445, pos.z);
      matchaBowlGroup.add(tea);
    });
    matchaBowlGroup.userData = {
      interactive: true,
      label: "Ceremonial Uji Matcha — Click to enjoy warm tea",
      onClick: () => {
        playTempleBowl();
        showToast("Sipping ceremonial Uji matcha overlooking the koi pond...");
      },
    };
    interactiveObjects.push(matchaBowlGroup);
    teaSetGroup.add(matchaBowlGroup);

    [
      { x: 0, z: 0.85, mat: silkCushionMat },
      { x: 0, z: -0.85, mat: goldCushionMat },
      { x: -1.15, z: 0, mat: goldCushionMat },
      { x: 1.15, z: 0, mat: silkCushionMat },
    ].forEach((c) => {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), c.mat);
      cushion.position.set(c.x, 0.04, c.z);
      cushion.castShadow = true;
      cushion.receiveShadow = true;
      teaSetGroup.add(cushion);
    });
    teaSetGroup.position.set(0.3, 0, -0.2);
    scene.add(teaSetGroup);

    // --- Courtyard, Karesansui, Koi Pond, Taiko Bridge, Lanterns & Fountain ---
    const courtyardGroup = new THREE.Group();
    const mossTex = createVelvetMossTexture();
    const rakedGravelTex = createRakedZenGravelTexture();

    const groundGeo = new THREE.PlaneGeometry(110, 110, 110, 110);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gPos.count; i++) {
      gPos.setY(i, getCourtyardGroundHeight(gPos.getX(i), gPos.getZ(i)));
    }
    groundGeo.computeVertexNormals();
    const groundMesh = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.92, metalness: 0.02 })
    );
    groundMesh.receiveShadow = true;
    courtyardGroup.add(groundMesh);

    const gravelMat = new THREE.MeshStandardMaterial({
      map: rakedGravelTex,
      bumpMap: rakedGravelTex,
      bumpScale: 0.018,
      roughness: 0.88,
    });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.84 });

    [
      { x: -10.5, z: -7.5, w: 6.8, d: 9.5 },
      { x: 10.5, z: -7.5, w: 6.8, d: 9.5 },
    ].forEach((zone) => {
      const gy = getCourtyardGroundHeight(zone.x, zone.z);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(zone.w, 0.08, zone.d), gravelMat);
      bed.position.set(zone.x, gy + 0.05, zone.z);
      bed.receiveShadow = true;
      courtyardGroup.add(bed);

      (
        [
          { dx: -0.9, dz: -1.4, s: [0.95, 1.35, 0.85] },
          { dx: 0.8, dz: 0.9, s: [0.75, 0.65, 0.82] },
          { dx: -0.2, dz: 1.8, s: [0.55, 0.45, 0.6] },
        ] as { dx: number; dz: number; s: [number, number, number] }[]
      ).forEach((rock) => {
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), stoneMat);
        boulder.scale.set(...rock.s);
        boulder.position.set(zone.x + rock.dx, gy + 0.35, zone.z + rock.dz);
        boulder.castShadow = true;
        boulder.receiveShadow = true;
        courtyardGroup.add(boulder);
        worldColliders.push({ x: zone.x + rock.dx, z: zone.z + rock.dz, r: 0.65 });
      });
    });

    const pondGeo = new THREE.CircleGeometry(1.0, 48);
    pondGeo.rotateX(-Math.PI / 2);
    pondGeo.scale(7.6, 1.0, 4.1);
    const koiPondWaterMesh = new THREE.Mesh(
      pondGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0x3b8ea5,
        emissive: 0x16425b,
        emissiveIntensity: 0.22,
        roughness: 0.06,
        metalness: 0.72,
        transparent: true,
        opacity: 0.88,
        clearcoat: 1.0,
      })
    );
    koiPondWaterMesh.position.set(0, -0.68, -13.8);
    courtyardGroup.add(koiPondWaterMesh);

    for (let b = 0; b < 32; b++) {
      const ang = (b / 32) * Math.PI * 2;
      const bx = Math.cos(ang) * 7.65;
      const bz = -13.8 + Math.sin(ang) * 4.15;
      if (Math.abs(bx) < 1.55) continue;
      const by = getCourtyardGroundHeight(bx, bz);
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.45 + (b % 3) * 0.14, 1),
        stoneMat
      );
      rock.scale.set(1.3, 0.72, 1.1);
      rock.position.set(bx, by + 0.08, bz);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.castShadow = true;
      rock.receiveShadow = true;
      courtyardGroup.add(rock);
    }

    const koiColors = [0xf97316, 0xffffff, 0xef4444, 0xfbbf24];
    for (let k = 0; k < 10; k++) {
      const koiGroup = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: koiColors[k % koiColors.length],
        roughness: 0.28,
      });
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 10), bodyMat);
      body.rotation.x = Math.PI / 2;
      koiGroup.add(body);
      const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.16), bodyMat);
      tail.position.z = -0.22;
      koiGroup.add(tail);

      const orbitRx = 2.2 + (k % 4) * 1.15;
      const orbitRz = 1.2 + (k % 3) * 0.75;
      const phase = (k / 10) * Math.PI * 2;
      koiGroup.position.set(Math.cos(phase) * orbitRx, -0.74, -13.8 + Math.sin(phase) * orbitRz);
      courtyardGroup.add(koiGroup);
      koiFishList.push({
        group: koiGroup,
        tail,
        rx: orbitRx,
        rz: orbitRz,
        speed: (k % 2 === 0 ? 1 : -1) * (0.28 + (k % 3) * 0.08),
        phase,
      });
    }

    const lilyMat = new THREE.MeshStandardMaterial({
      color: 0x3b7a3e,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    [
      [-3.4, -12.6],
      [-4.1, -13.1],
      [3.6, -14.8],
      [4.2, -14.2],
      [-2.8, -15.2],
      [2.9, -12.4],
    ].forEach(([lx, lz]) => {
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16, 0.2, Math.PI * 1.85), lilyMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(lx, -0.665, lz);
      courtyardGroup.add(pad);
    });

    // Vermilion Taiko Arch Bridge
    const bridgeGroup = new THREE.Group();
    const vermilionMat = new THREE.MeshStandardMaterial({
      color: 0xb92b27,
      roughness: 0.38,
      metalness: 0.1,
    });
    const bridgeDeckMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.55 });
    const brassCapMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.85,
      roughness: 0.22,
    });

    const planks = 28;
    for (let p = 0; p < planks; p++) {
      const t = (p / (planks - 1)) * 2 - 1;
      const pz = t * 4.4;
      const py = -0.44 + Math.cos(t * (Math.PI / 2)) * 0.72;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.29), bridgeDeckMat);
      plank.position.set(0, py, pz);
      plank.rotation.x = Math.sin(t * (Math.PI / 2)) * 0.26;
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridgeGroup.add(plank);
    }

    [-1.24, 1.24].forEach((rx) => {
      [-4.2, -2.1, 0, 2.1, 4.2].forEach((rz) => {
        const t = rz / 4.4;
        const py = -0.44 + Math.cos(t * (Math.PI / 2)) * 0.72;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.12), vermilionMat);
        post.position.set(rx, py + 0.44, rz);
        post.castShadow = true;
        bridgeGroup.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), brassCapMat);
        cap.position.set(rx, py + 0.92, rz);
        bridgeGroup.add(cap);
      });

      const railPts: THREE.Vector3[] = [];
      for (let s = 0; s <= 20; s++) {
        const t = (s / 20) * 2 - 1;
        railPts.push(
          new THREE.Vector3(rx, -0.44 + Math.cos(t * (Math.PI / 2)) * 0.72 + 0.82, t * 4.4)
        );
      }
      const railCurve = new THREE.CatmullRomCurve3(railPts);
      const railMesh = new THREE.Mesh(
        new THREE.TubeGeometry(railCurve, 24, 0.055, 8, false),
        vermilionMat
      );
      railMesh.castShadow = true;
      bridgeGroup.add(railMesh);
    });
    bridgeGroup.position.set(0, 0, -13.8);
    courtyardGroup.add(bridgeGroup);

    // Stepping Stones
    [
      [0.0, -7.2],
      [0.25, -8.1],
      [-0.15, -8.9],
      [0.1, -18.8],
      [-0.35, -19.8],
      [0.2, -20.8],
      [-0.2, -21.8],
      [0.15, -22.9],
      [-0.1, -24.0],
    ].forEach(([sx, sz]) => {
      const sy = getCourtyardGroundHeight(sx, sz);
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.09, 10), stoneMat);
      stone.position.set(sx, sy + 0.03, sz);
      stone.rotation.y = Math.random() * Math.PI;
      stone.receiveShadow = true;
      courtyardGroup.add(stone);
    });

    // Interactive Stone Toro Lanterns
    [
      [-2.4, -7.2],
      [2.4, -7.2],
      [-2.2, -18.6],
      [2.2, -18.6],
      [-3.2, -23.5],
      [3.2, -23.5],
    ].forEach(([lx, lz]) => {
      const ly = getCourtyardGroundHeight(lx, lz);
      const toro = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.25, 6), stoneMat);
      base.position.y = 0.125;
      toro.add(base);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.65, 8), stoneMat);
      shaft.position.y = 0.55;
      shaft.castShadow = true;
      toro.add(shaft);
      const fireBoxMat = new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xff9e2c,
        emissiveIntensity: 1.35,
      });
      const fireBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), fireBoxMat);
      fireBox.position.y = 1.02;
      toro.add(fireBox);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 6), stoneMat);
      roof.position.y = 1.3;
      roof.castShadow = true;
      toro.add(roof);
      const pLight = new THREE.PointLight(0xffa94d, 1.15, 7.5, 1.6);
      pLight.position.set(0, 1.02, 0);
      toro.add(pLight);

      toroLanternLights.push({ light: pLight, mat: fireBoxMat });
      toro.position.set(lx, ly, lz);
      toro.userData = {
        interactive: true,
        label: "Stone Toro Lantern — Click to toggle garden lantern light",
        onClick: () => {
          lanternsLit = !lanternsLit;
          toroLanternLights.forEach((item) => {
            item.light.intensity = lanternsLit ? 1.15 : 0;
            item.mat.emissiveIntensity = lanternsLit ? 1.35 : 0.05;
          });
          showToast(lanternsLit ? "Stone Toro garden lanterns lit" : "Stone Toro lanterns dimmed");
        },
      };
      interactiveObjects.push(toro);
      worldColliders.push({ x: lx, z: lz, r: 0.38 });
      courtyardGroup.add(toro);
    });

    // Interactive Shishi-Odoshi Bamboo Fountain
    const fountainY = getCourtyardGroundHeight(5.4, -11.4);
    const fountainGroup = new THREE.Group();
    const bambooMat = new THREE.MeshStandardMaterial({ map: bambooTex, roughness: 0.45 });

    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.46, 0.32, 16), stoneMat);
    basin.position.y = 0.16;
    fountainGroup.add(basin);
    const spoutPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.72, 10), bambooMat);
    spoutPost.position.set(0.28, 0.36, 0);
    fountainGroup.add(spoutPost);

    bambooFountainArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 0.56, 10),
      bambooMat
    );
    bambooFountainArm.rotation.z = Math.PI / 2.4;
    bambooFountainArm.position.set(0.02, 0.48, 0);
    bambooFountainArm.userData = { tipTimer: 0, clacked: false };
    fountainGroup.add(bambooFountainArm);

    fountainGroup.position.set(5.4, fountainY, -11.4);
    fountainGroup.userData = {
      interactive: true,
      label: "Shishi-Odoshi Bamboo Fountain — Click to tip & clack",
      onClick: () => {
        playBambooClack();
        if (bambooFountainArm) bambooFountainArm.userData.tipTimer = 0.75;
        showToast("Shishi-Odoshi bamboo fountain tips with a resonant clack");
      },
    };
    interactiveObjects.push(fountainGroup);
    courtyardGroup.add(fountainGroup);
    scene.add(courtyardGroup);

    // --- Sakura, Momiji Maples & Arashiyama Bamboo Grove ---
    const groveGroup = new THREE.Group();
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3d2c26, roughness: 0.88 });
    const sakuraLightMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.65 });
    const sakuraDeepMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.68 });
    const momijiRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
    const bambooLeafMat = new THREE.MeshStandardMaterial({
      color: 0x4d7c38,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });

    [
      { x: -6.8, z: -11.2, type: "sakura", scale: 1.15 },
      { x: 6.8, z: -11.8, type: "sakura", scale: 1.2 },
      { x: -7.5, z: -17.4, type: "momiji", scale: 1.05 },
      { x: 7.4, z: -17.2, type: "sakura", scale: 1.12 },
      { x: -8.6, z: -3.2, type: "sakura", scale: 1.0 },
      { x: 8.6, z: -3.2, type: "momiji", scale: 1.0 },
    ].forEach((spec, idx) => {
      const ty = getCourtyardGroundHeight(spec.x, spec.z);
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.8, 10), barkMat);
      trunk.position.y = 1.4;
      trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
      trunk.castShadow = true;
      tree.add(trunk);

      const canopy = new THREE.Group();
      for (let c = 0; c < 7; c++) {
        const ang = (c / 7) * Math.PI * 2;
        const puffMat =
          spec.type === "momiji" ? momijiRedMat : c % 2 === 0 ? sakuraLightMat : sakuraDeepMat;
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.35 - (c % 3) * 0.18, 1),
          puffMat
        );
        puff.scale.set(1.25, 0.72, 1.25);
        puff.position.set(Math.cos(ang) * 1.15, 2.85 + (c % 3) * 0.55, Math.sin(ang) * 1.15);
        puff.castShadow = true;
        canopy.add(puff);
      }
      tree.add(canopy);
      swayingBamboo.push({ mesh: canopy, phase: idx * 1.1, amp: 0.015 });
      tree.position.set(spec.x, ty, spec.z);
      tree.scale.setScalar(spec.scale);
      groveGroup.add(tree);
      worldColliders.push({ x: spec.x, z: spec.z, r: 0.42 * spec.scale });
    });

    for (let b = 0; b < 130; b++) {
      let bx: number;
      let bz: number;
      if (b < 80) {
        bx = (Math.random() - 0.5) * 44;
        bz = -21.0 - Math.random() * 14.0;
        if (Math.abs(bx) < 2.2) continue;
      } else {
        bx = (b % 2 === 0 ? -1 : 1) * (14.5 + Math.random() * 7.5);
        bz = 6.0 - Math.random() * 34.0;
      }
      const by = getCourtyardGroundHeight(bx, bz);
      const stalkGroup = new THREE.Group();
      const height = 7.5 + Math.random() * 4.5;
      const radius = 0.065 + Math.random() * 0.035;
      const stalk = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.75, radius, height, 8),
        bambooMat
      );
      stalk.position.y = height / 2;
      stalk.castShadow = true;
      stalkGroup.add(stalk);

      for (let l = 0; l < 4; l++) {
        const leafSpray = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.24), bambooLeafMat);
        const ang = l * 1.6 + b;
        leafSpray.position.set(
          Math.cos(ang) * 0.35,
          height * (0.65 + l * 0.08),
          Math.sin(ang) * 0.35
        );
        leafSpray.rotation.set(0.4, ang, 0.3);
        stalkGroup.add(leafSpray);
      }
      stalkGroup.position.set(bx, by, bz);
      groveGroup.add(stalkGroup);
      swayingBamboo.push({ mesh: stalkGroup, phase: Math.random() * 6.28, amp: 0.024 });
      worldColliders.push({ x: bx, z: bz, r: radius + 0.12 });
    }

    const benchY = getCourtyardGroundHeight(0, -26.5);
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.55), bridgeDeckMat);
    benchTop.position.set(0, benchY + 0.44, -26.5);
    benchTop.castShadow = true;
    groveGroup.add(benchTop);
    [-0.7, 0.7].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.48), bridgeDeckMat);
      leg.position.set(lx, benchY + 0.22, -26.5);
      groveGroup.add(leg);
    });
    scene.add(groveGroup);

    // --- Particles ---
    const petalCount = 360;
    const petalGeo = new THREE.BufferGeometry();
    const petalPos = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      petalPos[i * 3] = (Math.random() - 0.5) * 32;
      petalPos[i * 3 + 1] = 0.2 + Math.random() * 7.5;
      petalPos[i * 3 + 2] = -3.5 - Math.random() * 24;
    }
    petalGeo.setAttribute("position", new THREE.BufferAttribute(petalPos, 3));
    const sakuraPetalsPoints = new THREE.Points(
      petalGeo,
      new THREE.PointsMaterial({
        color: 0xffb7d5,
        size: 0.085,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      })
    );
    scene.add(sakuraPetalsPoints);

    const dustCount = 180;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 8.4;
      dustPos[i * 3 + 1] = 0.25 + Math.random() * 3.0;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 7.0;
    }
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMotesPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xffe4b5,
        size: 0.028,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(dustMotesPoints);

    const smokeCount = 28;
    const smokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      smokePos[i * 3] = 0.52 + (Math.random() - 0.5) * 0.04;
      smokePos[i * 3 + 1] = 0.48 + (i / smokeCount) * 0.45;
      smokePos[i * 3 + 2] = -0.38 + (Math.random() - 0.5) * 0.04;
    }
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
    const incenseSmokePoints = new THREE.Points(
      smokeGeo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.04,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    scene.add(incenseSmokePoints);

    // --- Mood Presets & Viewpoints ---
    const applyAtmosphereMood = (m: KyotoMood) => {
      setMood(m);
      if (m === "dawn") {
        skyUniforms.topColor.value.setHex(0x5c7cfa);
        skyUniforms.midColor.value.setHex(0xf9a8d4);
        skyUniforms.horizonColor.value.setHex(0xfde68a);
        if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(0xf5cfd8);
        sunLight.color.setHex(0xffd2b3);
        sunLight.intensity = 2.3;
        sunLight.position.set(18, 16, -26);
        hemiLight.color.setHex(0xffe4ec);
        hemiLight.groundColor.setHex(0x5f7a52);
        hemiLight.intensity = 0.95;
        sunDiscMesh.position.set(28, 22, -98);
        sunDiscMat.color.setHex(0xfff7ed);
      } else if (m === "day") {
        skyUniforms.topColor.value.setHex(0x2563eb);
        skyUniforms.midColor.value.setHex(0x93c5fd);
        skyUniforms.horizonColor.value.setHex(0xe0f2fe);
        if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(0xdbeafe);
        sunLight.color.setHex(0xfffbeb);
        sunLight.intensity = 2.65;
        sunLight.position.set(-14, 32, -22);
        hemiLight.color.setHex(0xf0f9ff);
        hemiLight.groundColor.setHex(0x557848);
        hemiLight.intensity = 1.1;
        sunDiscMesh.position.set(-22, 52, -98);
        sunDiscMat.color.setHex(0xffffff);
      } else {
        skyUniforms.topColor.value.setHex(0x1e1b4b);
        skyUniforms.midColor.value.setHex(0x6d28d9);
        skyUniforms.horizonColor.value.setHex(0xf97316);
        if (scene.fog instanceof THREE.FogExp2) scene.fog.color.setHex(0x3b2645);
        sunLight.color.setHex(0xfb923c);
        sunLight.intensity = 1.35;
        sunLight.position.set(26, 9, -32);
        hemiLight.color.setHex(0xc4b5fd);
        hemiLight.groundColor.setHex(0x27272a);
        hemiLight.intensity = 0.65;
        sunDiscMesh.position.set(42, 12, -98);
        sunDiscMat.color.setHex(0xfdba74);
      }
    };

    const teleportToViewpoint = (viewKey: KyotoViewKey) => {
      const views: Record<
        KyotoViewKey,
        { pos: THREE.Vector3; yaw: number; pitch: number; name: string }
      > = {
        tatami: { pos: new THREE.Vector3(0.0, 0.0, 1.9), yaw: 0.0, pitch: -0.04, name: "Tatami Tea Pavilion" },
        engawa: { pos: new THREE.Vector3(0.0, -0.04, -4.6), yaw: 0.0, pitch: -0.06, name: "Hinoki Engawa Veranda" },
        bridge: { pos: new THREE.Vector3(0.0, getWalkableFloorHeight(0.0, -13.8), -13.8), yaw: 0.35, pitch: -0.14, name: "Vermilion Koi Pond Bridge" },
        garden: { pos: new THREE.Vector3(-4.2, getWalkableFloorHeight(-4.2, -9.2), -9.2), yaw: -0.55, pitch: -0.03, name: "Sakura & Moss Courtyard" },
        bamboo: { pos: new THREE.Vector3(0.0, getWalkableFloorHeight(0.0, -24.5), -24.5), yaw: 0.0, pitch: 0.05, name: "Arashiyama Bamboo Grove" },
      };
      const target = views[viewKey];
      glideTargetPos.copy(target.pos);
      glideTargetYaw = target.yaw;
      glideTargetPitch = target.pitch;
      glideActive = true;
      showToast(`Walking to ${target.name}`);
    };

    const canvas = renderer.domElement;

    const toggleLock = () => {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      } else if (canvas.requestPointerLock) {
        canvas.requestPointerLock();
      }
    };

    const toggleVR = async () => {
      if (!("xr" in navigator) || !navigator.xr) {
        showToast("WebXR requires a VR headset browser (Quest / Vision / SteamVR)");
        return;
      }
      try {
        if (renderer.xr.isPresenting) {
          const session = renderer.xr.getSession();
          if (session) await session.end();
          return;
        }
        const supported = await navigator.xr.isSessionSupported("immersive-vr");
        if (!supported) {
          showToast("Connect VR glasses in a WebXR browser to enter 3D VR");
          return;
        }
        const session = await navigator.xr.requestSession("immersive-vr", {
          optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
        });
        await renderer.xr.setSession(session);
        setVrPresenting(true);
        if (!audioPlaying) toggleAudio();
        session.addEventListener("end", () => setVrPresenting(false));
      } catch {
        showToast("VR headset not connected — explore in 360° walk mode!");
      }
    };

    actionsRef.current = {
      applyMood: applyAtmosphereMood,
      teleportTo: teleportToViewpoint,
      toggleAudio,
      toggleLock,
      toggleVR,
    };

    // --- Input Listeners ---
    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === canvas;
      setPointerLocked(locked);
      if (locked) {
        pointerNDC.set(0, 0);
        showToast("Free Look enabled — Press ESC to exit");
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e.target)) return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === "KeyW" || e.key === "ArrowUp") {
        keys.w = true;
        glideActive = false;
      }
      if (e.code === "KeyS" || e.key === "ArrowDown") {
        keys.s = true;
        glideActive = false;
      }
      if (e.code === "KeyA" || e.key === "ArrowLeft") {
        keys.a = true;
        glideActive = false;
      }
      if (e.code === "KeyD" || e.key === "ArrowRight") {
        keys.d = true;
        glideActive = false;
      }
      if (e.key === "Shift") keys.shift = true;
      if (e.code === "Space" && isGrounded) {
        verticalVelocity = 4.0;
        isGrounded = false;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "KeyW" || e.key === "ArrowUp") keys.w = false;
      if (e.code === "KeyS" || e.key === "ArrowDown") keys.s = false;
      if (e.code === "KeyA" || e.key === "ArrowLeft") keys.a = false;
      if (e.code === "KeyD" || e.key === "ArrowRight") keys.d = false;
      if (e.key === "Shift") keys.shift = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) return;
      isDragging = true;
      dragMoved = false;
      prevPointer.x = e.clientX;
      prevPointer.y = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (document.pointerLockElement === canvas) {
        pointerNDC.set(0, 0);
        targetYaw -= e.movementX * 0.0024;
        targetPitch = Math.max(
          -Math.PI / 2.2,
          Math.min(Math.PI / 2.2, targetPitch - e.movementY * 0.0024)
        );
        glideActive = false;
        return;
      }

      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }

      if (!isDragging) return;
      const dx = e.clientX - prevPointer.x;
      const dy = e.clientY - prevPointer.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragMoved = true;
        glideActive = false;
      }
      prevPointer.x = e.clientX;
      prevPointer.y = e.clientY;
      targetYaw -= dx * 0.0036;
      targetPitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, targetPitch - dy * 0.0036));
    };

    const onPointerUp = (e: PointerEvent) => {
      if ((isDragging && !dragMoved && e.target === canvas) || document.pointerLockElement === canvas) {
        if (hoveredInteractive && typeof hoveredInteractive.userData?.onClick === "function") {
          (hoveredInteractive.userData.onClick as () => void)();
        }
      }
      isDragging = false;
    };

    document.addEventListener("pointerlockchange", onPointerLockChange);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const updateZoneIndicator = (pos: THREE.Vector3) => {
      let zone = "tatami";
      let label = "Tatami Tea Pavilion";
      let dotClass = "bg-rose-300";

      if (pos.z < -19.2) {
        zone = "bamboo";
        label = "Arashiyama Bamboo Grove";
        dotClass = "bg-emerald-300";
      } else if (pos.z < -8.8 && pos.z >= -19.2 && Math.abs(pos.x) < 1.6) {
        zone = "bridge";
        label = "Vermilion Koi Pond Bridge";
        dotClass = "bg-red-400";
      } else if (pos.z < -5.5) {
        zone = "garden";
        label = "Sakura & Moss Courtyard";
        dotClass = "bg-pink-300";
      } else if (pos.z < -3.8 || Math.abs(pos.x) > 4.5) {
        zone = "engawa";
        label = "Hinoki Engawa Veranda";
        dotClass = "bg-amber-300";
      }

      if (zone !== currentZone) {
        currentZone = zone;
        setZoneInfo({ label, dotClass });
      }
    };

    const updateInteractiveHover = () => {
      if (renderer.xr.isPresenting) return;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(interactiveObjects, true);
      if (hits.length > 0 && hits[0].distance < 8.5) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.interactive) obj = obj.parent;
        if (obj && obj.userData?.interactive) {
          hoveredInteractive = obj;
          const nextLabel = String(obj.userData.label || "Click to interact");
          if (nextLabel !== lastHoverText) {
            lastHoverText = nextLabel;
            setHoverLabel(nextLabel);
          }
          canvas.style.cursor = "pointer";
          return;
        }
      }
      hoveredInteractive = null;
      if (lastHoverText !== null) {
        lastHoverText = null;
        setHoverLabel(null);
      }
      canvas.style.cursor = isDragging ? "grabbing" : "grab";
    };

    // --- Main Animation Loop ---
    const clock = new THREE.Clock();
    const worldCamPos = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const moveInput = new THREE.Vector3();

    const animateLoop = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (renderer.xr.isPresenting) {
        updateVRControllersAndTeleport(dt);
        camera.getWorldPosition(worldCamPos);
        updateZoneIndicator(worldCamPos);
        updateSpatialMix(worldCamPos);
      } else {
        if (glideActive) {
          playerRig.position.lerp(glideTargetPos, 4.0 * dt);
          yaw += (glideTargetYaw - yaw) * 4.0 * dt;
          pitch += (glideTargetPitch - pitch) * 4.0 * dt;
          targetYaw = yaw;
          targetPitch = pitch;
          if (playerRig.position.distanceTo(glideTargetPos) < 0.04) glideActive = false;
        } else {
          yaw += (targetYaw - yaw) * 10 * dt;
          pitch += (targetPitch - pitch) * 10 * dt;
        }

        camera.rotation.order = "YXZ";
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, -Math.sin(yaw));

        moveInput.set(0, 0, 0);
        if (keys.w) moveInput.add(forward);
        if (keys.s) moveInput.sub(forward);
        if (keys.d) moveInput.add(right);
        if (keys.a) moveInput.sub(right);

        if (Math.abs(joyVecRef.current.x) > 0.05 || Math.abs(joyVecRef.current.y) > 0.05) {
          glideActive = false;
          moveInput.addScaledVector(forward, -joyVecRef.current.y);
          moveInput.addScaledVector(right, joyVecRef.current.x);
        }
        if (moveInput.lengthSq() > 0) moveInput.normalize();

        const walkSpeed = keys.shift ? 5.2 : 3.2;
        velocity.lerp(moveInput.multiplyScalar(walkSpeed), 8.5 * dt);
        playerRig.position.addScaledVector(velocity, dt);
        resolveWorldCollisions(playerRig.position);

        const floorY = getWalkableFloorHeight(playerRig.position.x, playerRig.position.z);
        if (!isGrounded) {
          verticalVelocity -= 12.0 * dt;
          playerRig.position.y += verticalVelocity * dt;
          if (playerRig.position.y <= floorY) {
            playerRig.position.y = floorY;
            verticalVelocity = 0;
            isGrounded = true;
          }
        } else {
          playerRig.position.y += (floorY - playerRig.position.y) * 12 * dt;
        }

        const speedMag = velocity.length();
        if (isGrounded && speedMag > 0.2) {
          walkCycleTimer += dt * speedMag * 3.0;
          camera.position.y = HUMAN_EYE_HEIGHT + Math.sin(walkCycleTimer) * 0.025;
        } else {
          camera.position.y += (HUMAN_EYE_HEIGHT - camera.position.y) * 6 * dt;
        }

        updateZoneIndicator(playerRig.position);
        updateSpatialMix(playerRig.position);
      }

      shojiCurrentOffset += (shojiTargetOffset - shojiCurrentOffset) * 5.0 * dt;
      if (shojiLeftDoor && shojiRightDoor) {
        shojiLeftDoor.position.x = -1.12 - shojiCurrentOffset;
        shojiRightDoor.position.x = 1.12 + shojiCurrentOffset;
      }

      for (let i = 0; i < koiFishList.length; i++) {
        const k = koiFishList[i];
        const t = elapsed * k.speed + k.phase;
        const nx = Math.cos(t) * k.rx;
        const nz = -13.8 + Math.sin(t) * k.rz;
        const nextT = t + (k.speed > 0 ? 0.05 : -0.05);
        k.group.position.set(nx, -0.74, nz);
        k.group.lookAt(Math.cos(nextT) * k.rx, -0.74, -13.8 + Math.sin(nextT) * k.rz);
        k.tail.rotation.y = Math.sin(elapsed * 9 + k.phase) * 0.42;
      }

      if (bambooFountainArm) {
        const cycle = elapsed % 9.5;
        if ((bambooFountainArm.userData.tipTimer as number) > 0) {
          bambooFountainArm.userData.tipTimer =
            (bambooFountainArm.userData.tipTimer as number) - dt;
          bambooFountainArm.rotation.z = Math.PI / 6;
        } else if (cycle > 8.6) {
          bambooFountainArm.rotation.z = THREE.MathUtils.lerp(
            Math.PI / 2.4,
            Math.PI / 6,
            (cycle - 8.6) / 0.4
          );
          if (!bambooFountainArm.userData.clacked) {
            bambooFountainArm.userData.clacked = true;
            playBambooClack();
          }
        } else {
          bambooFountainArm.rotation.z = Math.PI / 2.4;
          bambooFountainArm.userData.clacked = false;
        }
      }

      const pAttr = sakuraPetalsPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pAttr.count; i++) {
        let py = pAttr.getY(i) - dt * (0.45 + (i % 4) * 0.12);
        let px = pAttr.getX(i) + Math.sin(elapsed * 1.1 + i) * dt * 0.35;
        let pz = pAttr.getZ(i) + Math.cos(elapsed * 0.9 + i * 0.5) * dt * 0.25;
        if (py < -0.55) {
          py = 6.8 + Math.random() * 1.5;
          px = (Math.random() - 0.5) * 30;
          pz = -4.0 - Math.random() * 22;
        }
        pAttr.setXYZ(i, px, py, pz);
      }
      pAttr.needsUpdate = true;

      const dAttr = dustMotesPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dAttr.count; i++) {
        let y = dAttr.getY(i) + Math.sin(elapsed * 0.6 + i) * 0.0016;
        if (y > 3.2) y = 0.25;
        dAttr.setY(i, y);
      }
      dAttr.needsUpdate = true;

      const sAttr = incenseSmokePoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sAttr.count; i++) {
        let sy = sAttr.getY(i) + dt * 0.14;
        const sx = 0.52 + Math.sin(elapsed * 1.8 + i) * 0.025;
        if (sy > 0.95) sy = 0.48;
        sAttr.setY(i, sy);
        sAttr.setX(i, sx);
      }
      sAttr.needsUpdate = true;

      for (let i = 0; i < swayingBamboo.length; i++) {
        const item = swayingBamboo[i];
        item.mesh.rotation.z = Math.sin(elapsed * 1.1 + item.phase) * item.amp;
        item.mesh.rotation.x = Math.cos(elapsed * 0.8 + item.phase) * item.amp * 0.6;
      }

      cloudsGroup.children.forEach((cloud, idx) => {
        cloud.position.x += dt * (0.2 + (idx % 3) * 0.07);
        if (cloud.position.x > 70) cloud.position.x = -70;
      });

      updateInteractiveHover();
      renderer.render(scene, camera);
    };

    applyAtmosphereMood("dawn");
    renderer.setAnimationLoop(animateLoop);

    return () => {
      resizeObserver.disconnect();
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      if (kotoTimer) window.clearInterval(kotoTimer);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      disposeThreeScene(scene, renderer, pmremGenerator, envTexture);
    };
  }, [onSpatialAudioStart]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#141210] select-none">
      <div ref={mountRef} className="h-full w-full" />

      {/* Center Gaze Reticle & Hover Prompt */}
      <div
        className={`pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border transition-transform duration-150 ${
          hoverLabel
            ? "h-4 w-4 scale-125 border-amber-300 bg-amber-400/30"
            : "h-2.5 w-2.5 border-rose-100/70 bg-white/20"
        }`}
      />
      {hoverLabel && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 translate-y-5 whitespace-nowrap rounded-full border border-rose-200/25 bg-stone-950/90 px-3.5 py-1.5 text-xs font-medium text-rose-50 shadow-lg">
          {hoverLabel}
        </div>
      )}

      {/* Toast Message */}
      {toast && (
        <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-rose-200/30 bg-stone-950/90 px-4 py-1.5 text-xs font-medium text-rose-100 shadow-lg">
          {toast}
        </div>
      )}

      {hudHidden ? (
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          className="absolute top-3 right-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-rose-200/25 bg-stone-950/85 px-3 py-1.5 text-xs font-medium text-rose-50 hover:bg-stone-900 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          Show Controls
        </button>
      ) : (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          {/* Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-rose-200/20 bg-stone-950/82 px-3.5 py-2 text-rose-50 shadow-lg">
              <div className={`h-2.5 w-2.5 rounded-full ${zoneInfo.dotClass}`} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold leading-tight sm:text-sm">
                    Kyoto Sanctuary
                  </span>
                  <span className="rounded border border-rose-200/20 bg-rose-300/15 px-1.5 py-0.5 text-[10px] text-rose-200">
                    京都禅庭
                  </span>
                </div>
                <div className="text-[11px] text-rose-200/80">
                  {zoneInfo.label} · {MOOD_LABELS[mood]}
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void actionsRef.current?.toggleVR()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/50 bg-rose-500/30 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-rose-500/40 cursor-pointer"
              >
                <Glasses className="h-3.5 w-3.5" />
                {vrPresenting ? "Exit VR" : "Enter VR Glasses"}
              </button>

              <button
                type="button"
                onClick={() => actionsRef.current?.toggleAudio()}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  audioOn
                    ? "border-rose-300/60 bg-rose-500/25 text-rose-50"
                    : "border-white/15 bg-stone-950/82 text-stone-200 hover:bg-stone-900"
                }`}
              >
                {audioOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{audioOn ? "Sound On" : "Sound Off"}</span>
              </button>

              <button
                type="button"
                onClick={() => actionsRef.current?.toggleLock()}
                className={`hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium md:inline-flex cursor-pointer ${
                  pointerLocked
                    ? "border-amber-300/60 bg-amber-500/25 text-amber-100"
                    : "border-white/15 bg-stone-950/82 text-stone-200 hover:bg-stone-900"
                }`}
                title="Lock cursor for 360° Free Look"
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>Free Look</span>
              </button>

              <button
                type="button"
                onClick={() => setControlsOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-stone-950/82 px-2.5 py-1.5 text-xs text-stone-200 hover:bg-stone-900 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{controlsOpen ? "Dock" : "Controls"}</span>
              </button>

              <button
                type="button"
                onClick={() => setHudHidden(true)}
                className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-stone-950/82 p-1.5 text-stone-200 hover:bg-stone-900 cursor-pointer"
                title="Hide Controls"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleFullscreen}
                className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-stone-950/82 p-1.5 text-stone-200 hover:bg-stone-900 cursor-pointer"
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Bottom Controls */}
          <div className="flex items-end justify-between gap-3">
            <div className="md:hidden">
              <VirtualJoystick
                onChange={(x, y) => {
                  joyVecRef.current.x = x;
                  joyVecRef.current.y = y;
                }}
                accentClass="bg-rose-200/80 border-white/60"
              />
            </div>

            {controlsOpen && (
              <div className="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-rose-200/20 bg-stone-950/84 px-3 py-2 text-xs text-rose-50 shadow-xl">
                <div className="flex items-center gap-1">
                  {(["dawn", "day", "twilight"] as KyotoMood[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => actionsRef.current?.applyMood(m)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        mood === m
                          ? "border-rose-300/70 bg-rose-400/25 text-rose-50"
                          : "border-white/10 bg-white/5 text-stone-200 hover:bg-white/15"
                      }`}
                    >
                      {MOOD_LABELS[m]}
                    </button>
                  ))}
                </div>

                <div className="hidden h-4 w-px bg-white/15 md:block" />

                <div className="flex flex-wrap items-center gap-1">
                  {VIEWPOINTS.map((vp) => (
                    <button
                      key={vp.key}
                      type="button"
                      onClick={() => actionsRef.current?.teleportTo(vp.key)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-stone-100 hover:bg-white/15 cursor-pointer"
                    >
                      {vp.label}
                    </button>
                  ))}
                </div>

                <span className="hidden text-[11px] text-rose-200/70 xl:inline">
                  WASD Walk · Shift Brisk · Space Hop · Click Shoji, Bowl &amp; Lanterns
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
