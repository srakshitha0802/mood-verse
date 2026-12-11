import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Glasses,
  SlidersHorizontal,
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

type PavilionMoodKey = "sakura" | "dusk" | "rain";
type PavilionSpotId = "tatami" | "engawa" | "pond" | "garden";

interface PavilionMoodConfig {
  label: string;
  buttonLabel: string;
  topSky: string;
  midSky: string;
  botSky: string;
  sunCol: string;
  sunInt: number;
  hemiSky: string;
  hemiGround: string;
  fogCol: string;
  fogDens: number;
  lanternInt: number;
  shojiEmissive: number;
  rainOpacity: number;
  rainRipple: number;
  exposure: number;
}

const PAVILION_MOODS: Record<PavilionMoodKey, PavilionMoodConfig> = {
  sakura: {
    label: "Spring Sakura Breeze",
    buttonLabel: "Sakura Breeze",
    topSky: "#7ca6d6",
    midSky: "#f7d6df",
    botSky: "#fff1eb",
    sunCol: "#ffe4d6",
    sunInt: 2.9,
    hemiSky: "#fff3f6",
    hemiGround: "#6b7d5c",
    fogCol: "#f5dce2",
    fogDens: 0.014,
    lanternInt: 1.4,
    shojiEmissive: 0.24,
    rainOpacity: 0.0,
    rainRipple: 0.15,
    exposure: 1.1,
  },
  dusk: {
    label: "Warm Lantern Dusk",
    buttonLabel: "Lantern Dusk",
    topSky: "#242e4d",
    midSky: "#9c5a6c",
    botSky: "#f2a47e",
    sunCol: "#ff9666",
    sunInt: 1.35,
    hemiSky: "#a8849c",
    hemiGround: "#3d332c",
    fogCol: "#694a58",
    fogDens: 0.017,
    lanternInt: 4.4,
    shojiEmissive: 0.55,
    rainOpacity: 0.0,
    rainRipple: 0.12,
    exposure: 1.06,
  },
  rain: {
    label: "Gentle Moss Rain",
    buttonLabel: "Moss Rain",
    topSky: "#586975",
    midSky: "#8fa1ab",
    botSky: "#c4d1d6",
    sunCol: "#cfe0eb",
    sunInt: 1.45,
    hemiSky: "#cbe0eb",
    hemiGround: "#445945",
    fogCol: "#9eb0b8",
    fogDens: 0.022,
    lanternInt: 3.4,
    shojiEmissive: 0.42,
    rainOpacity: 0.52,
    rainRipple: 0.85,
    exposure: 1.04,
  },
};

const PAVILION_SPOTS: {
  id: PavilionSpotId;
  label: string;
  buttonLabel: string;
  pos: [number, number, number];
  yaw: number;
}[] = [
  { id: "tatami", label: "Tatami Tea Room", buttonLabel: "Tatami Tea Table", pos: [0.2, 0, 1.85], yaw: 0.12 },
  { id: "engawa", label: "Engawa Veranda", buttonLabel: "Engawa Veranda", pos: [0.0, 0, -3.55], yaw: 0.04 },
  { id: "pond", label: "Koi Pond Stepping Stone", buttonLabel: "Koi Pond Stone", pos: [-0.25, -0.34, -5.95], yaw: -0.12 },
  { id: "garden", label: "Lantern Garden Corner", buttonLabel: "Lantern Corner", pos: [2.45, -0.34, -5.45], yaw: 0.45 },
];

export const KyotoTeaPavilionVR: React.FC<VRRoomComponentProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onSpatialAudioStart,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mood, setMood] = useState<PavilionMoodKey>("sakura");
  const [zoneName, setZoneName] = useState("Tatami Tea Room");
  const [audioOn, setAudioOn] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [vrPresenting, setVrPresenting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const joyVecRef = useRef({ x: 0, y: 0 });
  const actionsRef = useRef<{
    applyMood: (key: PavilionMoodKey) => void;
    glideTo: (id: PavilionSpotId) => void;
    toggleAudio: () => void;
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
    scene.fog = new THREE.FogExp2("#f5dce2", 0.015);
    scene.environment = envTexture;
    scene.environmentIntensity = 0.48;

    const playerRig = new THREE.Group();
    playerRig.position.set(0.2, 0, 1.85);
    scene.add(playerRig);

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      220
    );
    camera.position.set(0, 1.58, 0);
    playerRig.add(camera);

    const lookState = {
      yaw: 0.14,
      pitch: -0.04,
      targetYaw: 0.14,
      targetPitch: -0.04,
    };

    // --- Procedural PBR Textures ---
    const createHinokiWoodTextures = () => {
      const w = 1024;
      const h = 1024;
      const cCan = document.createElement("canvas");
      const bCan = document.createElement("canvas");
      const rCan = document.createElement("canvas");
      cCan.width = bCan.width = rCan.width = w;
      cCan.height = bCan.height = rCan.height = h;
      const cCtx = cCan.getContext("2d")!;
      const bCtx = bCan.getContext("2d")!;
      const rCtx = rCan.getContext("2d")!;

      const planks = 10;
      const pH = h / planks;
      for (let row = 0; row < planks; row++) {
        const y = row * pH;
        const shift = Math.sin(row * 9.3) * 0.5 + 0.5;
        const r = Math.floor(194 + shift * 22);
        const g = Math.floor(150 + shift * 18);
        const b = Math.floor(102 + shift * 14);
        cCtx.fillStyle = `rgb(${r},${g},${b})`;
        cCtx.fillRect(0, y, w, pH);

        const roughVal = Math.floor(85 + shift * 30);
        rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
        rCtx.fillRect(0, y, w, pH);

        bCtx.fillStyle = "rgb(135,135,135)";
        bCtx.fillRect(0, y, w, pH);

        for (let gy = 2; gy < pH - 2; gy += 2) {
          const wave = Math.sin((gy + row * 19) * 0.16) * 5;
          const alpha = 0.05 + (Math.sin(gy * 0.4 + row) * 0.5 + 0.5) * 0.07;
          cCtx.strokeStyle = `rgba(110, 72, 36, ${alpha})`;
          cCtx.lineWidth = 1.3;
          cCtx.beginPath();
          cCtx.moveTo(0, y + gy);
          cCtx.bezierCurveTo(w * 0.33, y + gy + wave, w * 0.66, y + gy - wave, w, y + gy);
          cCtx.stroke();

          bCtx.strokeStyle = `rgba(105,105,105,${alpha * 1.5})`;
          bCtx.beginPath();
          bCtx.moveTo(0, y + gy);
          bCtx.lineTo(w, y + gy + wave * 0.2);
          bCtx.stroke();
        }
        cCtx.strokeStyle = "rgba(84, 54, 28, 0.55)";
        cCtx.lineWidth = 2;
        cCtx.strokeRect(0, y, w, pH);
        bCtx.strokeStyle = "rgb(35,35,35)";
        bCtx.strokeRect(0, y, w, pH);
      }

      const map = new THREE.CanvasTexture(cCan);
      const bumpMap = new THREE.CanvasTexture(bCan);
      const roughnessMap = new THREE.CanvasTexture(rCan);
      [map, bumpMap, roughnessMap].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(3, 3);
        t.anisotropy = maxAniso;
      });
      map.colorSpace = THREE.SRGBColorSpace;
      return { map, bumpMap, roughnessMap };
    };

    const createTatamiMatTextures = () => {
      const w = 512;
      const h = 1024;
      const cCan = document.createElement("canvas");
      const bCan = document.createElement("canvas");
      cCan.width = bCan.width = w;
      cCan.height = bCan.height = h;
      const cCtx = cCan.getContext("2d")!;
      const bCtx = bCan.getContext("2d")!;

      cCtx.fillStyle = "#b9bf88";
      cCtx.fillRect(0, 0, w, h);
      bCtx.fillStyle = "#808080";
      bCtx.fillRect(0, 0, w, h);

      for (let y = 0; y < h; y += 3) {
        const shade = Math.sin(y * 0.85) * 10;
        cCtx.fillStyle = shade > 0 ? "rgba(225, 232, 175, 0.28)" : "rgba(128, 138, 86, 0.26)";
        cCtx.fillRect(0, y, w, 2);
        const bv = Math.floor(128 + shade * 4);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(0, y, w, 2);
      }
      for (let x = 0; x < w; x += 8) {
        cCtx.fillStyle = "rgba(95, 105, 62, 0.14)";
        cCtx.fillRect(x, 0, 2, h);
      }

      const borderW = 28;
      cCtx.fillStyle = "#24352c";
      cCtx.fillRect(0, 0, borderW, h);
      cCtx.fillRect(w - borderW, 0, borderW, h);

      cCtx.fillStyle = "rgba(212, 184, 122, 0.35)";
      for (let y = 12; y < h; y += 24) {
        cCtx.fillRect(10, y, 8, 8);
        cCtx.fillRect(w - 18, y, 8, 8);
      }

      const map = new THREE.CanvasTexture(cCan);
      const bumpMap = new THREE.CanvasTexture(bCan);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = maxAniso;
      return { map, bumpMap };
    };

    const createWashiPaperTexture = () => {
      const size = 512;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fbf6eb";
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = "rgba(215, 200, 176, 0.35)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 420; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const ang = Math.random() * Math.PI * 2;
        const len = 10 + Math.random() * 28;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(
          x + Math.cos(ang + 0.4) * len * 0.5,
          y + Math.sin(ang + 0.4) * len * 0.5,
          x + Math.cos(ang) * len,
          y + Math.sin(ang) * len
        );
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const createMossGardenTexture = () => {
      const size = 1024;
      const cCan = document.createElement("canvas");
      const bCan = document.createElement("canvas");
      cCan.width = bCan.width = size;
      cCan.height = bCan.height = size;
      const ctx = cCan.getContext("2d")!;
      const bCtx = bCan.getContext("2d")!;

      ctx.fillStyle = "#3f5e36";
      ctx.fillRect(0, 0, size, size);
      bCtx.fillStyle = "#777";
      bCtx.fillRect(0, 0, size, size);

      for (let i = 0; i < 14000; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = 1.5 + Math.random() * 5.5;
        const pick = Math.random();
        if (pick < 0.45) ctx.fillStyle = "rgba(84, 126, 62, 0.35)";
        else if (pick < 0.85) ctx.fillStyle = "rgba(48, 78, 40, 0.35)";
        else ctx.fillStyle = "rgba(130, 152, 86, 0.28)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();

        const bv = Math.floor(100 + Math.random() * 90);
        bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
        bCtx.beginPath();
        bCtx.arc(x, y, r * 0.8, 0, Math.PI * 2);
        bCtx.fill();
      }

      const map = new THREE.CanvasTexture(cCan);
      const bumpMap = new THREE.CanvasTexture(bCan);
      [map, bumpMap].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(8, 8);
        t.anisotropy = maxAniso;
      });
      map.colorSpace = THREE.SRGBColorSpace;
      return { map, bumpMap };
    };

    const createScrollCalligraphyTexture = () => {
      const w = 512;
      const h = 1024;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;

      ctx.fillStyle = "#d8ccb8";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#f8f2e4";
      ctx.fillRect(46, 85, w - 92, h - 170);
      ctx.fillStyle = "#c84b3c";
      ctx.fillRect(w - 135, h - 220, 36, 36);

      ctx.strokeStyle = "#242220";
      ctx.lineWidth = 18;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.42, 112, 0.25, Math.PI * 2 - 0.12);
      ctx.stroke();

      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(110, 680);
      ctx.quadraticCurveTo(230, 620, 360, 645);
      ctx.stroke();

      ctx.fillStyle = "#f2a4b8";
      [
        [220, 632],
        [275, 618],
        [325, 642],
        [185, 658],
      ].forEach(([bx, by]) => {
        ctx.beginPath();
        ctx.arc(bx, by, 11, 0, Math.PI * 2);
        ctx.fill();
      });

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const createSakuraPetalTexture = () => {
      const size = 128;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, size, size);
      const grad = ctx.createRadialGradient(size * 0.5, size * 0.55, 6, size * 0.5, size * 0.5, 54);
      grad.addColorStop(0, "#ffdbe6");
      grad.addColorStop(0.7, "#f9a8c0");
      grad.addColorStop(1, "#f282a4");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.88);
      ctx.bezierCurveTo(size * 0.12, size * 0.65, size * 0.16, size * 0.2, size * 0.42, size * 0.16);
      ctx.lineTo(size * 0.5, size * 0.28);
      ctx.lineTo(size * 0.58, size * 0.16);
      ctx.bezierCurveTo(size * 0.84, size * 0.2, size * 0.88, size * 0.65, size * 0.5, size * 0.88);
      ctx.fill();

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    // --- Atmospheric Lighting & Sky Dome ---
    const hemiLight = new THREE.HemisphereLight("#fff3f6", "#6b7d5c", 0.9);
    hemiLight.position.set(0, 9, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight("#ffe4d6", 2.9);
    sunLight.position.set(8, 9.5, -13);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 42;
    const d = 11;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const roomWarmLight = new THREE.PointLight("#ffcf96", 1.45, 11, 1.5);
    roomWarmLight.position.set(0, 2.35, 0.4);
    scene.add(roomWarmLight);

    const lanternLight1 = new THREE.PointLight("#ffad5c", 2.2, 9, 1.6);
    lanternLight1.position.set(-2.6, 1.25, -4.6);
    scene.add(lanternLight1);

    const lanternLight2 = new THREE.PointLight("#ffad5c", 2.2, 9, 1.6);
    lanternLight2.position.set(3.2, 1.35, -6.2);
    scene.add(lanternLight2);

    const skyUniforms = {
      topColor: { value: new THREE.Color("#7ca6d6") },
      midColor: { value: new THREE.Color("#f7d6df") },
      bottomColor: { value: new THREE.Color("#fff1eb") },
      sunDir: { value: new THREE.Vector3(8, 9.5, -13).normalize() },
    };
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(135, 32, 24),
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
          uniform vec3 bottomColor;
          uniform vec3 sunDir;
          varying vec3 vWorldPos;
          void main() {
            vec3 dir = normalize(vWorldPos);
            float h = clamp(dir.y, 0.0, 1.0);
            vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.28, h));
            col = mix(col, topColor, smoothstep(0.28, 0.88, h));
            float sunAmt = max(dot(dir, sunDir), 0.0);
            col += vec3(1.0, 0.88, 0.82) * pow(sunAmt, 14.0) * 0.45;
            col += vec3(1.0, 0.97, 0.94) * pow(sunAmt, 160.0) * 1.1;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    scene.add(skyDome);

    // --- Tea Pavilion Architecture ---
    const hinokiTex = createHinokiWoodTextures();
    const tatamiTex = createTatamiMatTextures();
    const washiTex = createWashiPaperTexture();

    const hinokiMat = new THREE.MeshStandardMaterial({
      map: hinokiTex.map,
      bumpMap: hinokiTex.bumpMap,
      bumpScale: 0.012,
      roughnessMap: hinokiTex.roughnessMap,
      roughness: 0.55,
      metalness: 0.03,
    });
    const darkCedarMat = new THREE.MeshStandardMaterial({
      color: "#4a3525",
      bumpMap: hinokiTex.bumpMap,
      bumpScale: 0.01,
      roughness: 0.62,
    });
    const tatamiMat = new THREE.MeshStandardMaterial({
      map: tatamiTex.map,
      bumpMap: tatamiTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.92,
    });
    const shojiPaperMat = new THREE.MeshStandardMaterial({
      map: washiTex,
      color: "#fff9ed",
      emissive: "#ffdfba",
      emissiveIntensity: 0.24,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });

    const pavW = 7.2;
    const pavD = 6.0;
    const pavH = 3.15;

    const subFloor = new THREE.Mesh(
      new THREE.BoxGeometry(pavW + 0.3, 0.45, pavD + 0.3),
      darkCedarMat
    );
    subFloor.position.set(0, -0.24, 0);
    subFloor.receiveShadow = true;
    scene.add(subFloor);

    [
      { x: -1.8, z: -1.2 },
      { x: 0.0, z: -1.2 },
      { x: 1.8, z: -1.2 },
      { x: -1.8, z: 1.5 },
      { x: 0.0, z: 1.5 },
      { x: 1.8, z: 1.5 },
    ].forEach((t) => {
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.04, 2.68), tatamiMat);
      matMesh.position.set(t.x, 0.01, t.z);
      matMesh.receiveShadow = true;
      scene.add(matMesh);
    });

    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(pavW + 1.6, 0.16, pavD + 2.4),
      hinokiMat
    );
    ceiling.position.set(0, pavH + 0.08, -0.5);
    ceiling.castShadow = true;
    scene.add(ceiling);

    for (let x = -3.6; x <= 3.6; x += 0.9) {
      const rafter = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.14, pavD + 2.3),
        darkCedarMat
      );
      rafter.position.set(x, pavH - 0.06, -0.5);
      rafter.castShadow = true;
      scene.add(rafter);
    }

    [
      [-3.52, -2.92],
      [3.52, -2.92],
      [-3.52, 2.92],
      [3.52, 2.92],
      [-1.4, -2.92],
      [1.4, -2.92],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, pavH, 0.16), hinokiMat);
      post.position.set(px, pavH / 2, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      scene.add(post);
    });

    const createShojiScreen = (
      width: number,
      height: number,
      x: number,
      y: number,
      z: number,
      rotY = 0
    ) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.rotation.y = rotY;

      const paper = new THREE.Mesh(
        new THREE.PlaneGeometry(width - 0.06, height - 0.06),
        shojiPaperMat
      );
      group.add(paper);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.045), hinokiMat);
      topBar.position.y = height / 2 - 0.03;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.045), hinokiMat);
      botBar.position.y = -height / 2 + 0.06;
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, height, 0.045), hinokiMat);
      leftBar.position.x = -width / 2 + 0.025;
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, height, 0.045), hinokiMat);
      rightBar.position.x = width / 2 - 0.025;
      group.add(topBar, botBar, leftBar, rightBar);

      const cols = 4;
      const rows = 6;
      for (let c = 1; c < cols; c++) {
        const vx = -width / 2 + (width / cols) * c;
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.018, height - 0.12, 0.025), hinokiMat);
        vBar.position.set(vx, 0.03, 0);
        group.add(vBar);
      }
      for (let r = 1; r < rows; r++) {
        const hy = -height / 2 + 0.12 + ((height - 0.18) / rows) * r;
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, 0.018, 0.025), hinokiMat);
        hBar.position.set(0, hy, 0);
        group.add(hBar);
      }

      scene.add(group);
    };

    createShojiScreen(2.8, pavH, -3.55, pavH / 2, -1.45, Math.PI / 2);
    createShojiScreen(2.8, pavH, -3.55, pavH / 2, 1.45, Math.PI / 2);
    createShojiScreen(2.8, pavH, 3.55, pavH / 2, -1.45, -Math.PI / 2);
    createShojiScreen(2.8, pavH, 3.55, pavH / 2, 1.45, -Math.PI / 2);
    createShojiScreen(2.1, pavH, -2.45, pavH / 2, 2.95, Math.PI);
    createShojiScreen(2.1, pavH, 2.45, pavH / 2, 2.95, Math.PI);

    const tokonomaBack = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, pavH, 0.14),
      new THREE.MeshStandardMaterial({ color: "#dfd3be", roughness: 0.9 })
    );
    tokonomaBack.position.set(0, pavH / 2, 3.05);
    tokonomaBack.receiveShadow = true;
    scene.add(tokonomaBack);

    const tokonomaBase = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.12, 0.65), darkCedarMat);
    tokonomaBase.position.set(0, 0.08, 2.75);
    tokonomaBase.castShadow = true;
    tokonomaBase.receiveShadow = true;
    scene.add(tokonomaBase);

    const scrollPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.88, 1.72),
      new THREE.MeshStandardMaterial({ map: createScrollCalligraphyTexture(), roughness: 0.72 })
    );
    scrollPlane.position.set(0, 1.72, 2.97);
    scrollPlane.rotation.y = Math.PI;
    scene.add(scrollPlane);

    const scrollRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.98, 14), darkCedarMat);
    scrollRod.rotation.z = Math.PI / 2;
    scrollRod.position.set(0, 0.85, 2.96);
    scene.add(scrollRod);

    createShojiScreen(1.4, pavH, -2.75, pavH / 2, -2.92, 0);
    createShojiScreen(1.4, pavH, 2.75, pavH / 2, -2.92, 0);

    const engawaDeck = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.6, 0.14, 1.45), hinokiMat);
    engawaDeck.position.set(0, -0.07, -3.65);
    engawaDeck.castShadow = true;
    engawaDeck.receiveShadow = true;
    scene.add(engawaDeck);

    [-3.4, -1.1, 1.1, 3.4].forEach((ex) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), darkCedarMat);
      leg.position.set(ex, -0.32, -4.25);
      scene.add(leg);
    });

    const stoneMat = new THREE.MeshStandardMaterial({ color: "#7a7d78", roughness: 0.88 });
    [
      [0.35, -0.26, -4.75, 0.48],
      [0.15, -0.36, -5.35, 0.52],
      [-0.25, -0.42, -5.95, 0.55],
    ].forEach(([sx, sy, sz, sr]) => {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.08, 0.14, 18), stoneMat);
      stone.scale.set(1.2, 1, 0.9);
      stone.position.set(sx, sy, sz);
      stone.receiveShadow = true;
      scene.add(stone);
    });

    // --- Tea Table, Matcha & Lanterns ---
    const teaTableGroup = new THREE.Group();
    teaTableGroup.position.set(0, 0.02, -0.2);
    scene.add(teaTableGroup);

    const chabudaiTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.055, 0.95), darkCedarMat);
    chabudaiTop.position.y = 0.34;
    chabudaiTop.castShadow = true;
    chabudaiTop.receiveShadow = true;
    teaTableGroup.add(chabudaiTop);

    [
      [-0.62, -0.38],
      [0.62, -0.38],
      [-0.62, 0.38],
      [0.62, 0.38],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), darkCedarMat);
      leg.position.set(lx, 0.17, lz);
      leg.castShadow = true;
      teaTableGroup.add(leg);
    });

    const zabutonMat = new THREE.MeshStandardMaterial({ color: "#586e58", roughness: 0.88 });
    [
      [0, 0.05, 0.62, 0],
      [0, 0.05, -0.98, 0],
      [-1.02, 0.05, -0.2, Math.PI / 2],
    ].forEach(([zx, zy, zz, zrot]) => {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.58), zabutonMat);
      cushion.position.set(zx, zy, zz);
      cushion.rotation.y = zrot;
      cushion.castShadow = true;
      cushion.receiveShadow = true;
      teaTableGroup.add(cushion);
    });

    const ironMat = new THREE.MeshStandardMaterial({
      color: "#26282a",
      roughness: 0.48,
      metalness: 0.72,
    });
    const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), ironMat);
    teapot.scale.set(1.1, 0.78, 1.1);
    teapot.position.set(-0.24, 0.44, -0.05);
    teapot.castShadow = true;
    teaTableGroup.add(teapot);

    const chawanMat = new THREE.MeshStandardMaterial({ color: "#ebe2d3", roughness: 0.32 });
    const matchaMat = new THREE.MeshStandardMaterial({ color: "#5e8c3a", roughness: 0.22 });
    [
      [0.18, 0.14],
      [0.22, -0.18],
    ].forEach(([bx, bz]) => {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.045, 0.075, 22), chawanMat);
      bowl.position.set(bx, 0.405, bz);
      bowl.castShadow = true;
      teaTableGroup.add(bowl);

      const tea = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), matchaMat);
      tea.rotation.x = -Math.PI / 2;
      tea.position.set(bx, 0.438, bz);
      teaTableGroup.add(tea);
    });

    const steamCount = 26;
    const steamGeo = new THREE.BufferGeometry();
    const steamPos = new Float32Array(steamCount * 3);
    const steamLife = new Float32Array(steamCount);
    for (let i = 0; i < steamCount; i++) {
      steamLife[i] = i / steamCount;
      steamPos[i * 3] = 0.18;
      steamPos[i * 3 + 1] = 0.46;
      steamPos[i * 3 + 2] = -0.06;
    }
    steamGeo.setAttribute("position", new THREE.BufferAttribute(steamPos, 3));
    const steamPoints = new THREE.Points(
      steamGeo,
      new THREE.PointsMaterial({
        color: "#ffffff",
        size: 0.042,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      })
    );
    scene.add(steamPoints);

    const createStoneLantern = (x: number, y: number, z: number, scale = 1) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 * scale, 0.32 * scale, 0.22 * scale, 6),
        stoneMat
      );
      base.position.y = 0.11 * scale;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12 * scale, 0.15 * scale, 0.65 * scale, 12),
        stoneMat
      );
      shaft.position.y = 0.52 * scale;
      const platform = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28 * scale, 0.18 * scale, 0.12 * scale, 6),
        stoneMat
      );
      platform.position.y = 0.88 * scale;
      const glowBox = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16 * scale, 0.16 * scale, 0.26 * scale, 6),
        new THREE.MeshStandardMaterial({
          color: "#fff1d0",
          emissive: "#ffaa44",
          emissiveIntensity: 1.4,
          roughness: 0.3,
        })
      );
      glowBox.position.y = 1.06 * scale;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.38 * scale, 0.28 * scale, 6), stoneMat);
      roof.position.y = 1.32 * scale;
      g.add(base, shaft, platform, glowBox, roof);
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = true;
      });
      scene.add(g);
    };
    createStoneLantern(-2.6, -0.45, -4.6, 1.05);
    createStoneLantern(3.2, -0.42, -6.2, 1.15);

    // --- Moss Garden, Animated Ripple Koi Pond & Tsukubai ---
    const mossTex = createMossGardenTexture();
    const gardenGround = new THREE.Mesh(
      new THREE.PlaneGeometry(95, 95),
      new THREE.MeshStandardMaterial({
        map: mossTex.map,
        bumpMap: mossTex.bumpMap,
        bumpScale: 0.03,
        roughness: 0.92,
      })
    );
    gardenGround.rotation.x = -Math.PI / 2;
    gardenGround.position.set(0, -0.48, -15);
    gardenGround.receiveShadow = true;
    scene.add(gardenGround);

    const pondUniforms = {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color("#2f5c5c") },
      uDeepColor: { value: new THREE.Color("#132a2e") },
      uSkyTint: { value: new THREE.Color("#f7dce4") },
      uRainIntensity: { value: 0.15 },
    };
    const pondMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: pondUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSkyTint;
        uniform float uRainIntensity;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          vec2 center = vUv - 0.5;
          float dist = length(center * vec2(1.0, 1.35));
          float edgeAlpha = 1.0 - smoothstep(0.36, 0.49, dist);

          float r1 = sin(dist * 58.0 - uTime * 2.2) * 0.5 + 0.5;
          float r2 = sin((vWorldPos.x * 3.4 + vWorldPos.z * 2.8) + uTime * 1.6) * 0.5 + 0.5;
          float rainDrop = sin(length(fract(vUv * 9.0) - 0.5) * 42.0 - uTime * 7.5) * uRainIntensity;

          float wave = mix(r1, r2, 0.5) + rainDrop * 0.35;
          vec3 waterCol = mix(uDeepColor, uShallowColor, smoothstep(0.45, 0.1, dist));
          waterCol = mix(waterCol, uSkyTint, 0.24 + wave * 0.16);

          gl_FragColor = vec4(waterCol, edgeAlpha * 0.92);
        }
      `,
    });
    const pondMesh = new THREE.Mesh(new THREE.CircleGeometry(6.8, 64), pondMat);
    pondMesh.rotation.x = -Math.PI / 2;
    pondMesh.scale.set(1.35, 0.85, 1);
    pondMesh.position.set(0.4, -0.44, -8.8);
    scene.add(pondMesh);

    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2;
      const rx = 0.4 + Math.cos(ang) * 8.4;
      const rz = -8.8 + Math.sin(ang) * 5.2;
      if (rz > -5.6 && Math.abs(rx) < 1.2) continue;
      const rockSize = 0.28 + (i % 4) * 0.12;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rockSize, 1), stoneMat);
      rock.scale.set(1.3, 0.65, 1.1);
      rock.position.set(rx, -0.42, rz);
      rock.rotation.y = i * 1.1;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }

    const koiFishList: {
      group: THREE.Group;
      tail: THREE.Mesh;
      radiusX: number;
      radiusZ: number;
      speed: number;
      phase: number;
    }[] = [];

    const createKoiFish = (
      color1: string,
      color2: string,
      radiusX: number,
      radiusZ: number,
      speed: number,
      phase: number
    ) => {
      const fish = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.065, 0.26, 6, 12),
        new THREE.MeshStandardMaterial({ color: color1, roughness: 0.25 })
      );
      body.rotation.z = Math.PI / 2;
      body.scale.set(1, 1, 0.72);
      fish.add(body);

      const spot = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 10, 10),
        new THREE.MeshStandardMaterial({ color: color2, roughness: 0.25 })
      );
      spot.position.set(0.05, 0.015, 0);
      fish.add(spot);

      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.065, 0.16, 4),
        new THREE.MeshStandardMaterial({ color: color1, roughness: 0.3 })
      );
      tail.rotation.z = -Math.PI / 2;
      tail.position.set(-0.22, 0, 0);
      fish.add(tail);

      scene.add(fish);
      koiFishList.push({ group: fish, tail, radiusX, radiusZ, speed, phase });
    };
    createKoiFish("#f5593d", "#ffffff", 3.4, 2.1, 0.36, 0.0);
    createKoiFish("#ffffff", "#e6452e", 4.5, 2.7, 0.29, 2.1);
    createKoiFish("#f7a83b", "#ffffff", 2.6, 1.6, 0.42, 4.0);
    createKoiFish("#e84838", "#222222", 5.1, 3.0, 0.25, 5.2);

    const basinGroup = new THREE.Group();
    basinGroup.position.set(2.85, -0.45, -4.55);
    scene.add(basinGroup);

    const stoneBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.38, 18), stoneMat);
    stoneBasin.position.y = 0.19;
    stoneBasin.castShadow = true;
    basinGroup.add(stoneBasin);

    const bambooMat = new THREE.MeshStandardMaterial({ color: "#6b8c42", roughness: 0.45 });
    const bambooPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 12), bambooMat);
    bambooPost.position.set(0.24, 0.36, -0.1);
    basinGroup.add(bambooPost);

    const bambooSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.44, 12), bambooMat);
    bambooSpout.rotation.z = Math.PI / 2.3;
    bambooSpout.position.set(0.06, 0.56, -0.1);
    basinGroup.add(bambooSpout);

    // --- Sakura Trees, Bamboo Grove, Petals & Rain ---
    const sakuraCanopies: { group: THREE.Group; phase: number }[] = [];
    const barkMat = new THREE.MeshStandardMaterial({ color: "#47362e", roughness: 0.9 });
    const blossomPalette = ["#ffd1df", "#ffb8ce", "#ffe3ec", "#f79eb9"];

    const createSakuraTree = (x: number, z: number, scale = 1) => {
      const tree = new THREE.Group();
      tree.position.set(x, -0.48, z);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * scale, 0.26 * scale, 2.7 * scale, 10),
        barkMat
      );
      trunk.position.y = 1.35 * scale;
      trunk.rotation.z = 0.08;
      trunk.castShadow = true;
      tree.add(trunk);

      [
        [0, 3.1, 0, 1.55],
        [-1.15, 2.85, 0.45, 1.25],
        [1.15, 2.95, -0.35, 1.3],
        [-0.5, 3.55, -0.75, 1.2],
        [0.65, 3.45, 0.75, 1.15],
      ].forEach(([cx, cy, cz, cr], idx) => {
        const cloud = new THREE.Mesh(
          new THREE.DodecahedronGeometry(cr * scale, 2),
          new THREE.MeshStandardMaterial({
            color: blossomPalette[idx % blossomPalette.length],
            roughness: 0.78,
          })
        );
        cloud.scale.set(1.25, 0.75, 1.2);
        cloud.position.set(cx * scale, cy * scale, cz * scale);
        cloud.castShadow = true;
        tree.add(cloud);
      });

      scene.add(tree);
      sakuraCanopies.push({ group: tree, phase: x * 0.7 + z });
    };
    createSakuraTree(-5.2, -6.8, 1.25);
    createSakuraTree(5.6, -7.4, 1.3);
    createSakuraTree(-6.8, -13.5, 1.45);
    createSakuraTree(6.5, -14.2, 1.38);

    const bambooStalks: { mesh: THREE.Mesh; phase: number }[] = [];
    for (let i = 0; i < 38; i++) {
      const bx = -13 + (i / 37) * 26 + Math.sin(i * 4.1) * 0.8;
      const bz = -16.5 - (i % 5) * 1.45;
      const bh = 6.5 + (i % 4) * 1.4;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.058, bh, 8), bambooMat);
      stalk.position.set(bx, -0.48 + bh / 2, bz);
      stalk.castShadow = true;
      scene.add(stalk);
      bambooStalks.push({ mesh: stalk, phase: i * 0.6 });
    }

    const petalCount = 320;
    const petalGeo = new THREE.BufferGeometry();
    const petalPos = new Float32Array(petalCount * 3);
    const petalSeed = new Float32Array(petalCount);
    for (let i = 0; i < petalCount; i++) {
      petalPos[i * 3] = (Math.random() - 0.5) * 22;
      petalPos[i * 3 + 1] = Math.random() * 6.5;
      petalPos[i * 3 + 2] = -16 + Math.random() * 19;
      petalSeed[i] = Math.random() * Math.PI * 2;
    }
    petalGeo.setAttribute("position", new THREE.BufferAttribute(petalPos, 3));
    const sakuraPetals = new THREE.Points(
      petalGeo,
      new THREE.PointsMaterial({
        map: createSakuraPetalTexture(),
        size: 0.13,
        transparent: true,
        alphaTest: 0.1,
        depthWrite: false,
      })
    );
    scene.add(sakuraPetals);

    const rainCount = 900;
    const rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 24;
      rainPos[i * 3 + 1] = Math.random() * 9;
      rainPos[i * 3 + 2] = -18 + Math.random() * 20;
    }
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: "#dcebf7",
      size: 0.055,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const rainSystem = new THREE.Points(rainGeo, rainMat);
    scene.add(rainSystem);

    // --- Floor Teleport Rings ---
    const teleportMarkers: THREE.Mesh[] = [];
    const ringGeo = new THREE.RingGeometry(0.18, 0.25, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: "#ffb7cc",
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });
    PAVILION_SPOTS.forEach((spot) => {
      const marker = new THREE.Mesh(ringGeo, ringMat.clone());
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(spot.pos[0], spot.pos[1] + 0.035, spot.pos[2]);
      marker.userData = { spotId: spot.id };
      scene.add(marker);
      teleportMarkers.push(marker);
    });

    let glideTarget: THREE.Vector3 | null = null;
    const glideToSpot = (id: PavilionSpotId) => {
      const spot = PAVILION_SPOTS.find((s) => s.id === id);
      if (!spot) return;
      glideTarget = new THREE.Vector3(...spot.pos);
      lookState.targetYaw = spot.yaw;
      lookState.targetPitch = -0.04;
      setZoneName(spot.label);
    };

    // --- Procedural Zen Web Audio ---
    let currentMoodKey: PavilionMoodKey = "sakura";
    let audioCtx: AudioContext | null = null;
    let audioEnabled = false;
    let masterGain: GainNode | null = null;
    let rainGainNode: GainNode | null = null;
    let chimeInterval: number | null = null;

    const applyMood = (key: PavilionMoodKey) => {
      const m = PAVILION_MOODS[key];
      currentMoodKey = key;
      setMood(key);

      skyUniforms.topColor.value.set(m.topSky);
      skyUniforms.midColor.value.set(m.midSky);
      skyUniforms.bottomColor.value.set(m.botSky);

      sunLight.color.set(m.sunCol);
      sunLight.intensity = m.sunInt;
      hemiLight.color.set(m.hemiSky);
      hemiLight.groundColor.set(m.hemiGround);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(m.fogCol);
        scene.fog.density = m.fogDens;
      }
      lanternLight1.intensity = m.lanternInt;
      lanternLight2.intensity = m.lanternInt;
      shojiPaperMat.emissiveIntensity = m.shojiEmissive;
      rainMat.opacity = m.rainOpacity;
      pondUniforms.uRainIntensity.value = m.rainRipple;
      renderer.toneMappingExposure = m.exposure;

      if (rainGainNode && audioCtx) {
        rainGainNode.gain.setTargetAtTime(key === "rain" ? 0.24 : 0.05, audioCtx.currentTime, 0.5);
      }
    };

    const toggleAudio = () => {
      if (!audioEnabled) {
        onSpatialAudioStart?.();
        if (!audioCtx) {
          audioCtx = getWebAudioContext();
          if (!audioCtx) return;
          masterGain = audioCtx.createGain();
          masterGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
          masterGain.connect(audioCtx.destination);

          const bufLen = audioCtx.sampleRate * 3;
          const noiseBuf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
          const data = noiseBuf.getChannelData(0);
          let last = 0;
          for (let i = 0; i < bufLen; i++) {
            const w = Math.random() * 2 - 1;
            data[i] = (last + 0.03 * w) / 1.03;
            last = data[i];
            data[i] *= 0.55;
          }
          const rainSrc = audioCtx.createBufferSource();
          rainSrc.buffer = noiseBuf;
          rainSrc.loop = true;

          const rainFilter = audioCtx.createBiquadFilter();
          rainFilter.type = "bandpass";
          rainFilter.frequency.value = 620;
          rainFilter.Q.value = 0.7;

          rainGainNode = audioCtx.createGain();
          rainGainNode.gain.value = currentMoodKey === "rain" ? 0.24 : 0.06;

          rainSrc.connect(rainFilter);
          rainFilter.connect(rainGainNode);
          rainGainNode.connect(masterGain);
          rainSrc.start();

          [146.83, 220.0, 293.66, 329.63].forEach((freq) => {
            if (!audioCtx || !masterGain) return;
            const osc = audioCtx.createOscillator();
            osc.type = "sine";
            osc.frequency.value = freq;
            const g = audioCtx.createGain();
            g.gain.value = 0.02;
            osc.connect(g);
            g.connect(masterGain);
            osc.start();
          });

          const yoNotes = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];
          chimeInterval = window.setInterval(() => {
            if (!audioEnabled || !audioCtx || !masterGain) return;
            const now = audioCtx.currentTime;
            const note = yoNotes[Math.floor(Math.random() * yoNotes.length)];
            const osc = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(note, now);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(0.032, now + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
            osc.connect(g);
            g.connect(masterGain);
            osc.start(now);
            osc.stop(now + 3.3);
          }, 2900);
        }

        if (audioCtx.state === "suspended") void audioCtx.resume();
        if (masterGain) {
          masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
          masterGain.gain.exponentialRampToValueAtTime(0.68, audioCtx.currentTime + 1.1);
        }
        audioEnabled = true;
        setAudioOn(true);
      } else {
        if (audioCtx && masterGain) {
          masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
          masterGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.6);
        }
        audioEnabled = false;
        setAudioOn(false);
      }
    };

    const toggleVR = async () => {
      if (!("xr" in navigator) || !navigator.xr) {
        showToast("WebXR headset browser (Quest / Vision / SteamVR) required for VR mode");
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
          showToast("Connect a VR headset to enter immersive WebXR — explore in 360° mode!");
          return;
        }
        const session = await navigator.xr.requestSession("immersive-vr", {
          optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
        });
        await renderer.xr.setSession(session);
        setVrPresenting(true);
        session.addEventListener("end", () => setVrPresenting(false));
      } catch {
        showToast("VR headset not detected — explore smoothly with mouse & WASD");
      }
    };

    actionsRef.current = { applyMood, glideTo: glideToSpot, toggleAudio, toggleVR };

    // --- Input Listeners ---
    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e.target)) return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }
      keys[e.code] = true;
      glideTarget = null;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let dragDistance = 0;
    const canvas = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) return;
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
      dragDistance = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (document.pointerLockElement === canvas) {
        lookState.targetYaw -= e.movementX * 0.0022;
        lookState.targetPitch = Math.max(
          -1.25,
          Math.min(1.25, lookState.targetPitch - e.movementY * 0.0022)
        );
        return;
      }
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      dragDistance += Math.hypot(dx, dy);
      prevX = e.clientX;
      prevY = e.clientY;
      lookState.targetYaw -= dx * 0.0038;
      lookState.targetPitch = Math.max(-1.25, Math.min(1.25, lookState.targetPitch - dy * 0.0038));
    };

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDistance < 8 && e.target === canvas) {
        const rect = canvas.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(teleportMarkers);
        if (hits.length > 0) {
          const spotId = hits[0].object.userData.spotId as PavilionSpotId | undefined;
          if (spotId) glideToSpot(spotId);
        }
      }
      isDragging = false;
    };

    const onDblClick = () => {
      if (canvas.requestPointerLock) canvas.requestPointerLock();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("dblclick", onDblClick);

    const constrainPosition = (pos: THREE.Vector3) => {
      const inOpenFront = pos.x > -1.9 && pos.x < 1.9;
      if (pos.z < -2.75 && !inOpenFront && pos.z > -3.15) {
        pos.z = -2.75;
      }
      if (pos.z > -4.3) {
        pos.x = Math.max(-3.15, Math.min(3.15, pos.x));
        pos.z = Math.min(2.35, pos.z);
        pos.y += (0 - pos.y) * 0.25;
      } else {
        pos.x = Math.max(-4.5, Math.min(4.5, pos.x));
        pos.z = Math.max(-6.2, pos.z);
        pos.y += (-0.34 - pos.y) * 0.25;
      }

      const dxTable = pos.x;
      const dzTable = pos.z - -0.2;
      if (Math.abs(dxTable) < 0.92 && Math.abs(dzTable) < 0.68) {
        if (Math.abs(dxTable) / 0.92 > Math.abs(dzTable) / 0.68) {
          pos.x = Math.sign(dxTable || 1) * 0.92;
        } else {
          pos.z = -0.2 + Math.sign(dzTable || 1) * 0.68;
        }
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // --- Animation Loop ---
    const clock = new THREE.Clock();
    const forwardVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);
    const stepVec = new THREE.Vector3();
    let walkBobPhase = 0;

    const renderLoop = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      pondUniforms.uTime.value = elapsed;

      if (!renderer.xr.isPresenting) {
        lookState.yaw += (lookState.targetYaw - lookState.yaw) * Math.min(1, dt * 10);
        lookState.pitch += (lookState.targetPitch - lookState.pitch) * Math.min(1, dt * 10);
        camera.rotation.order = "YXZ";
        camera.rotation.y = lookState.yaw;
        camera.rotation.x = lookState.pitch;
      }

      let moveForward = 0;
      let moveRight = 0;
      if (keys["KeyW"] || keys["ArrowUp"]) moveForward += 1;
      if (keys["KeyS"] || keys["ArrowDown"]) moveForward -= 1;
      if (keys["KeyD"] || keys["ArrowRight"]) moveRight += 1;
      if (keys["KeyA"] || keys["ArrowLeft"]) moveRight -= 1;
      moveForward -= joyVecRef.current.y;
      moveRight += joyVecRef.current.x;

      const moveSpeed = 2.25;
      let isMoving = false;

      if (Math.hypot(moveForward, moveRight) > 0.05) {
        isMoving = true;
        camera.getWorldDirection(forwardVec);
        forwardVec.y = 0;
        forwardVec.normalize();
        rightVec.crossVectors(forwardVec, upVec).normalize();

        stepVec
          .set(0, 0, 0)
          .addScaledVector(forwardVec, moveForward)
          .addScaledVector(rightVec, moveRight)
          .normalize()
          .multiplyScalar(moveSpeed * dt);

        playerRig.position.add(stepVec);
        constrainPosition(playerRig.position);
      } else if (glideTarget) {
        const toTarget = glideTarget.clone().sub(playerRig.position);
        const dist = toTarget.length();
        if (dist > 0.04) {
          isMoving = true;
          toTarget.normalize().multiplyScalar(Math.min(dist, 2.7 * dt));
          playerRig.position.add(toTarget);
        } else {
          glideTarget = null;
        }
      }

      if (!renderer.xr.isPresenting) {
        if (isMoving) {
          walkBobPhase += dt * 7.5;
          camera.position.y = 1.58 + Math.sin(walkBobPhase) * 0.02;
        } else {
          camera.position.y += (1.58 - camera.position.y) * Math.min(1, dt * 6);
        }
      }

      koiFishList.forEach((koi, idx) => {
        const t = elapsed * koi.speed + koi.phase;
        const x = 0.4 + Math.cos(t) * koi.radiusX;
        const z = -8.8 + Math.sin(t) * koi.radiusZ;
        const nextX = 0.4 + Math.cos(t + 0.05) * koi.radiusX;
        const nextZ = -8.8 + Math.sin(t + 0.05) * koi.radiusZ;
        koi.group.position.set(x, -0.49, z);
        koi.group.rotation.y = Math.atan2(-(nextZ - z), nextX - x);
        koi.tail.rotation.y = Math.sin(elapsed * 8.5 + idx) * 0.35;
      });

      sakuraCanopies.forEach((tree) => {
        tree.group.rotation.z = 0.02 + Math.sin(elapsed * 0.9 + tree.phase) * 0.018;
      });
      bambooStalks.forEach((b) => {
        b.mesh.rotation.z = Math.sin(elapsed * 1.15 + b.phase) * 0.024;
      });

      const pArr = sakuraPetals.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < petalCount; i++) {
        const seed = petalSeed[i];
        pArr[i * 3] += (0.35 + Math.sin(elapsed * 0.8 + seed) * 0.35) * dt;
        pArr[i * 3 + 1] -= (0.32 + Math.cos(elapsed * 0.6 + seed) * 0.08) * dt;
        pArr[i * 3 + 2] += Math.sin(elapsed * 0.7 + seed) * 0.25 * dt;
        if (pArr[i * 3 + 1] < -0.45) {
          pArr[i * 3 + 1] = 6.2;
          pArr[i * 3] = -10 + Math.random() * 18;
        }
        if (pArr[i * 3] > 11) pArr[i * 3] = -11;
      }
      sakuraPetals.geometry.attributes.position.needsUpdate = true;

      if (rainMat.opacity > 0.01) {
        const rArr = rainSystem.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < rainCount; i++) {
          rArr[i * 3 + 1] -= 11.5 * dt;
          rArr[i * 3] += 0.6 * dt;
          if (rArr[i * 3 + 1] < -0.5) {
            rArr[i * 3 + 1] = 8.5;
            rArr[i * 3] = (Math.random() - 0.5) * 24;
          }
        }
        rainSystem.geometry.attributes.position.needsUpdate = true;
      }

      const sArr = steamPoints.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < steamCount; i++) {
        steamLife[i] += dt * 0.26;
        if (steamLife[i] > 1) steamLife[i] -= 1;
        const p = steamLife[i];
        sArr[i * 3] = 0.18 + Math.sin(p * 6 + i) * 0.025 * p;
        sArr[i * 3 + 1] = 0.45 + p * 0.34;
        sArr[i * 3 + 2] = -0.06 + Math.cos(p * 5 + i) * 0.025 * p;
      }
      steamPoints.geometry.attributes.position.needsUpdate = true;

      teleportMarkers.forEach((m, idx) => {
        const s = 1 + Math.sin(elapsed * 2.4 + idx) * 0.08;
        m.scale.set(s, s, 1);
      });

      renderer.render(scene, camera);
    };

    renderer.setAnimationLoop(renderLoop);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("dblclick", onDblClick);
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      if (chimeInterval) window.clearInterval(chimeInterval);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      disposeThreeScene(scene, renderer, pmremGenerator, envTexture);
    };
  }, [onSpatialAudioStart]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#141715] select-none">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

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
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-rose-200/20 bg-stone-950/80 px-3.5 py-2 text-rose-50 shadow-lg">
              <div className="h-2.5 w-2.5 rounded-full bg-rose-300" />
              <div>
                <div className="text-xs font-semibold leading-tight sm:text-sm">
                  Kyoto Tea Pavilion
                </div>
                <div className="text-[11px] text-rose-200/80">
                  {zoneName} · {PAVILION_MOODS[mood].label}
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void actionsRef.current?.toggleVR()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/45 bg-rose-500/25 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/35 cursor-pointer"
              >
                <Glasses className="h-3.5 w-3.5" />
                {vrPresenting ? "Exit VR" : "Enter VR"}
              </button>

              <button
                type="button"
                onClick={() => actionsRef.current?.toggleAudio()}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  audioOn
                    ? "border-rose-300/60 bg-rose-500/25 text-rose-50"
                    : "border-white/15 bg-stone-950/80 text-stone-200 hover:bg-stone-900"
                }`}
              >
                {audioOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{audioOn ? "Ambience On" : "Ambience Off"}</span>
              </button>

              <button
                type="button"
                onClick={() => setControlsOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-stone-950/80 px-2.5 py-1.5 text-xs text-stone-200 hover:bg-stone-900 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{controlsOpen ? "Dock" : "Controls"}</span>
              </button>

              <button
                type="button"
                onClick={() => setHudHidden(true)}
                className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-stone-950/80 p-1.5 text-stone-200 hover:bg-stone-900 cursor-pointer"
                title="Hide Controls"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleFullscreen}
                className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-stone-950/80 p-1.5 text-stone-200 hover:bg-stone-900 cursor-pointer"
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
            <div className="sm:hidden">
              <VirtualJoystick
                onChange={(x, y) => {
                  joyVecRef.current.x = x;
                  joyVecRef.current.y = y;
                }}
                accentClass="bg-rose-200/80 border-white/60"
              />
            </div>

            {controlsOpen && (
              <div className="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-rose-200/20 bg-stone-950/82 px-3 py-2 text-xs text-rose-50 shadow-xl">
                <div className="flex items-center gap-1">
                  {(Object.keys(PAVILION_MOODS) as PavilionMoodKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => actionsRef.current?.applyMood(key)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        mood === key
                          ? "border-rose-300/70 bg-rose-400/25 text-rose-50"
                          : "border-white/10 bg-white/5 text-stone-200 hover:bg-white/15"
                      }`}
                    >
                      {PAVILION_MOODS[key].buttonLabel}
                    </button>
                  ))}
                </div>

                <div className="hidden h-4 w-px bg-white/15 md:block" />

                <div className="flex flex-wrap items-center gap-1">
                  {PAVILION_SPOTS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => actionsRef.current?.glideTo(s.id)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-stone-100 hover:bg-white/15 cursor-pointer"
                    >
                      {s.buttonLabel}
                    </button>
                  ))}
                </div>

                <span className="hidden text-[11px] text-rose-200/70 xl:inline">
                  WASD Walk · Drag Look · Tap Pink Rings
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
