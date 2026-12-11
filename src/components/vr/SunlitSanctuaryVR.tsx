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

type MoodKey = "golden" | "morning" | "sunset";
type SpotId = "lounge" | "window" | "balcony" | "reading";

interface SunlitMoodConfig {
  label: string;
  topSky: string;
  midSky: string;
  botSky: string;
  sunCol: string;
  sunInt: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  fogCol: string;
  beamCol: string;
  exposure: number;
}

const MOODS: Record<MoodKey, SunlitMoodConfig> = {
  golden: {
    label: "Golden Hour",
    topSky: "#6f96c4",
    midSky: "#f4c892",
    botSky: "#ffe8c4",
    sunCol: "#ffcf8b",
    sunInt: 3.1,
    sunPos: [-10, 6.8, -14],
    hemiSky: "#fff4e2",
    hemiGround: "#b88c64",
    fogCol: "#f4d7b2",
    beamCol: "#ffe3b3",
    exposure: 1.12,
  },
  morning: {
    label: "Morning Dew",
    topSky: "#68a4d8",
    midSky: "#cbe4f2",
    botSky: "#fff7e8",
    sunCol: "#fff3dc",
    sunInt: 2.75,
    sunPos: [9, 9.5, -14],
    hemiSky: "#f0f8ff",
    hemiGround: "#9fb096",
    fogCol: "#dceaf2",
    beamCol: "#fff9ed",
    exposure: 1.16,
  },
  sunset: {
    label: "Sunset Glow",
    topSky: "#4f5e8c",
    midSky: "#e88e6b",
    botSky: "#ffd09c",
    sunCol: "#ff9c63",
    sunInt: 2.95,
    sunPos: [-12, 4.4, -14],
    hemiSky: "#ffd9c2",
    hemiGround: "#8c624d",
    fogCol: "#e8b396",
    beamCol: "#ffc08a",
    exposure: 1.08,
  },
};

const TELEPORT_SPOTS: { id: SpotId; label: string; buttonLabel: string; pos: [number, number, number]; yaw: number }[] = [
  { id: "lounge", label: "Living Lounge", buttonLabel: "Cozy Sofa", pos: [0, 0, 2.3], yaw: 0.15 },
  { id: "window", label: "Panoramic Window", buttonLabel: "Window View", pos: [-1.8, 0, -2.2], yaw: 0.28 },
  { id: "balcony", label: "Lake View Balcony", buttonLabel: "Lake Balcony", pos: [0.1, 0, -5.1], yaw: 0.05 },
  { id: "reading", label: "Reading Nook", buttonLabel: "Reading Nook", pos: [1.85, 0, -1.1], yaw: -0.75 },
];

export interface VRRoomComponentProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onSpatialAudioStart?: () => void;
}

export const SunlitSanctuaryVR: React.FC<VRRoomComponentProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onSpatialAudioStart,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mood, setMood] = useState<MoodKey>("golden");
  const [zoneName, setZoneName] = useState("Living Lounge");
  const [audioOn, setAudioOn] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [vrPresenting, setVrPresenting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const joyVecRef = useRef({ x: 0, y: 0 });
  const actionsRef = useRef<{
    applyMood: (m: MoodKey) => void;
    glideTo: (id: SpotId) => void;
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
      1.12
    );
    const maxAniso = getMaxAnisotropy(renderer, 8);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2("#f4d7b2", 0.011);
    scene.environment = envTexture;
    scene.environmentIntensity = 0.55;

    const playerRig = new THREE.Group();
    playerRig.position.set(0, 0, 2.3);
    scene.add(playerRig);

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      250
    );
    camera.position.set(0, 1.62, 0);
    playerRig.add(camera);

    const lookState = {
      yaw: 0.18,
      pitch: -0.03,
      targetYaw: 0.18,
      targetPitch: -0.03,
    };

    // --- Procedural PBR Textures ---
    const createOakWoodTextures = () => {
      const width = 1024;
      const height = 1024;
      const colorCanvas = document.createElement("canvas");
      const bumpCanvas = document.createElement("canvas");
      const roughCanvas = document.createElement("canvas");
      colorCanvas.width = bumpCanvas.width = roughCanvas.width = width;
      colorCanvas.height = bumpCanvas.height = roughCanvas.height = height;

      const cCtx = colorCanvas.getContext("2d")!;
      const bCtx = bumpCanvas.getContext("2d")!;
      const rCtx = roughCanvas.getContext("2d")!;

      const plankRows = 8;
      const plankCols = 2;
      const plankH = height / plankRows;
      const plankW = width / plankCols;

      for (let row = 0; row < plankRows; row++) {
        const xOffset = (row % 2) * (plankW * 0.5);
        for (let col = -1; col <= plankCols; col++) {
          const px = col * plankW + xOffset;
          const py = row * plankH;

          const toneShift = Math.sin(row * 13.7 + col * 7.3) * 0.5 + 0.5;
          const r = Math.floor(178 + toneShift * 26);
          const g = Math.floor(132 + toneShift * 22);
          const b = Math.floor(88 + toneShift * 16);

          cCtx.fillStyle = `rgb(${r},${g},${b})`;
          cCtx.fillRect(px, py, plankW, plankH);

          const baseRough = Math.floor(95 + toneShift * 35);
          rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
          rCtx.fillRect(px, py, plankW, plankH);

          bCtx.fillStyle = "rgb(140,140,140)";
          bCtx.fillRect(px, py, plankW, plankH);

          const seed = row * 31 + col * 17;
          for (let y = 2; y < plankH - 2; y += 2) {
            const wave = Math.sin((y + seed) * 0.14) * 6 + Math.cos(y * 0.05 + seed) * 4;
            const alpha = 0.06 + (Math.sin(y * 0.37 + seed) * 0.5 + 0.5) * 0.09;
            cCtx.strokeStyle = `rgba(92, 58, 28, ${alpha})`;
            cCtx.lineWidth = 1.4;
            cCtx.beginPath();
            cCtx.moveTo(px, py + y);
            cCtx.bezierCurveTo(
              px + plankW * 0.33,
              py + y + wave,
              px + plankW * 0.66,
              py + y - wave,
              px + plankW,
              py + y
            );
            cCtx.stroke();

            bCtx.strokeStyle = `rgba(110, 110, 110, ${alpha * 1.4})`;
            bCtx.lineWidth = 1;
            bCtx.beginPath();
            bCtx.moveTo(px, py + y);
            bCtx.lineTo(px + plankW, py + y + wave * 0.25);
            bCtx.stroke();
          }

          cCtx.strokeStyle = "rgba(72, 46, 24, 0.55)";
          cCtx.lineWidth = 2.5;
          cCtx.strokeRect(px + 1, py + 1, plankW - 2, plankH - 2);

          bCtx.strokeStyle = "rgb(30, 30, 30)";
          bCtx.lineWidth = 3;
          bCtx.strokeRect(px + 1, py + 1, plankW - 2, plankH - 2);

          rCtx.strokeStyle = "rgb(210, 210, 210)";
          rCtx.lineWidth = 3;
          rCtx.strokeRect(px + 1, py + 1, plankW - 2, plankH - 2);
        }
      }

      const map = new THREE.CanvasTexture(colorCanvas);
      const bumpMap = new THREE.CanvasTexture(bumpCanvas);
      const roughnessMap = new THREE.CanvasTexture(roughCanvas);
      [map, bumpMap, roughnessMap].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(3.5, 3.5);
        t.anisotropy = maxAniso;
      });
      map.colorSpace = THREE.SRGBColorSpace;
      return { map, bumpMap, roughnessMap };
    };

    const createLinenFabricTextures = (baseHex = "#ede4d5", weaveContrast = 0.08) => {
      const size = 512;
      const colorCanvas = document.createElement("canvas");
      const bumpCanvas = document.createElement("canvas");
      colorCanvas.width = bumpCanvas.width = size;
      colorCanvas.height = bumpCanvas.height = size;
      const cCtx = colorCanvas.getContext("2d")!;
      const bCtx = bumpCanvas.getContext("2d")!;

      cCtx.fillStyle = baseHex;
      cCtx.fillRect(0, 0, size, size);
      bCtx.fillStyle = "#808080";
      bCtx.fillRect(0, 0, size, size);

      for (let i = 0; i < size; i += 4) {
        cCtx.fillStyle =
          i % 8 === 0 ? `rgba(255,255,255,${weaveContrast})` : `rgba(80,65,50,${weaveContrast})`;
        cCtx.fillRect(i, 0, 2, size);
        cCtx.fillRect(0, i, size, 2);

        bCtx.fillStyle = i % 8 === 0 ? "rgba(210,210,210,0.45)" : "rgba(65,65,65,0.45)";
        bCtx.fillRect(i, 0, 2, size);
        bCtx.fillRect(0, i, size, 2);
      }

      const map = new THREE.CanvasTexture(colorCanvas);
      const bumpMap = new THREE.CanvasTexture(bumpCanvas);
      [map, bumpMap].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(6, 6);
        t.anisotropy = Math.min(4, maxAniso);
      });
      map.colorSpace = THREE.SRGBColorSpace;
      return { map, bumpMap };
    };

    const createWovenRugTexture = () => {
      const size = 1024;
      const canvas = document.createElement("canvas");
      const bump = document.createElement("canvas");
      canvas.width = bump.width = size;
      canvas.height = bump.height = size;
      const ctx = canvas.getContext("2d")!;
      const bCtx = bump.getContext("2d")!;

      ctx.fillStyle = "#e8dfd1";
      ctx.fillRect(0, 0, size, size);
      bCtx.fillStyle = "#777";
      bCtx.fillRect(0, 0, size, size);

      ctx.strokeStyle = "#c8b49a";
      ctx.lineWidth = 10;
      ctx.strokeRect(48, 48, size - 96, size - 96);
      ctx.strokeStyle = "#b99c7b";
      ctx.lineWidth = 4;
      ctx.strokeRect(72, 72, size - 144, size - 144);

      ctx.strokeStyle = "rgba(165, 134, 102, 0.45)";
      ctx.lineWidth = 5;
      for (let gx = 220; gx <= size - 220; gx += 195) {
        for (let gy = 220; gy <= size - 220; gy += 195) {
          ctx.beginPath();
          ctx.moveTo(gx, gy - 55);
          ctx.lineTo(gx + 55, gy);
          ctx.lineTo(gx, gy + 55);
          ctx.lineTo(gx - 55, gy);
          ctx.closePath();
          ctx.stroke();
        }
      }

      for (let y = 0; y < size; y += 4) {
        for (let x = 0; x < size; x += 6) {
          const n = Math.sin(x * 0.3 + y * 0.7) * 14;
          ctx.fillStyle = n > 0 ? "rgba(255,252,245,0.14)" : "rgba(130,110,90,0.1)";
          ctx.fillRect(x, y, 4, 3);
          const bv = Math.floor(128 + n * 4);
          bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
          bCtx.fillRect(x, y, 4, 3);
        }
      }

      const map = new THREE.CanvasTexture(canvas);
      const bumpMap = new THREE.CanvasTexture(bump);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = maxAniso;
      return { map, bumpMap };
    };

    const createPlasterTexture = () => {
      const size = 512;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#f6efe4";
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 6500; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = 1 + Math.random() * 4;
        ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.16)" : "rgba(205,190,172,0.14)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(4, 4);
      return tex;
    };

    const createArtCanvasTexture = (variant = 0) => {
      const w = 512;
      const h = 640;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;

      ctx.fillStyle = "#f8f2e7";
      ctx.fillRect(0, 0, w, h);

      if (variant === 0) {
        ctx.fillStyle = "#e8b878";
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.36, 95, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#c88c64";
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.72, 165, Math.PI, 0);
        ctx.fill();

        ctx.fillStyle = "#6f8772";
        ctx.beginPath();
        ctx.arc(w * 0.36, h * 0.78, 120, Math.PI, 0);
        ctx.fill();
      } else {
        ctx.fillStyle = "#dfd3c1";
        ctx.fillRect(60, 70, w - 120, h - 140);

        ctx.fillStyle = "#67826b";
        ctx.beginPath();
        ctx.ellipse(w * 0.45, h * 0.48, 70, 145, -0.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#d39b6a";
        ctx.beginPath();
        ctx.ellipse(w * 0.58, h * 0.56, 55, 115, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    // --- Lighting ---
    const hemiLight = new THREE.HemisphereLight("#fff4e2", "#b88c64", 0.85);
    hemiLight.position.set(0, 8, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight("#ffcf8b", 3.1);
    sunLight.position.set(-10, 6.8, -14);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 42;
    const d = 10;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const warmBounceLight = new THREE.PointLight("#ffbe73", 1.4, 14, 1.5);
    warmBounceLight.position.set(-0.5, 1.1, -1.2);
    scene.add(warmBounceLight);

    const lampLight = new THREE.PointLight("#ffaa4c", 1.8, 7, 1.6);
    lampLight.position.set(3.2, 1.85, -2.5);
    scene.add(lampLight);

    const candleLight = new THREE.PointLight("#ff9d3b", 0.65, 3.2, 2);
    candleLight.position.set(-0.35, 0.62, -0.55);
    scene.add(candleLight);

    // --- Outdoor Panorama ---
    const skyUniforms = {
      topColor: { value: new THREE.Color("#6f96c4") },
      midColor: { value: new THREE.Color("#f4c892") },
      bottomColor: { value: new THREE.Color("#ffe8c4") },
      sunDir: { value: new THREE.Vector3(-10, 6.8, -14).normalize() },
    };
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(140, 32, 24),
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
            vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.22, h));
            col = mix(col, topColor, smoothstep(0.22, 0.85, h));
            float sunAmt = max(dot(dir, sunDir), 0.0);
            col += vec3(1.0, 0.82, 0.52) * pow(sunAmt, 14.0) * 0.55;
            col += vec3(1.0, 0.95, 0.85) * pow(sunAmt, 180.0) * 1.4;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    scene.add(skyDome);

    const lakeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 160, 48, 48),
      new THREE.MeshStandardMaterial({
        color: "#5f8799",
        roughness: 0.14,
        metalness: 0.78,
        envMapIntensity: 1.3,
      })
    );
    lakeMesh.rotation.x = -Math.PI / 2;
    lakeMesh.position.set(0, -1.8, -55);
    scene.add(lakeMesh);

    const createMountainRange = (
      zPos: number,
      heightScale: number,
      colorHex: string,
      seedOffset: number
    ) => {
      const geo = new THREE.PlaneGeometry(220, 42, 96, 12);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        if (y > -18) {
          const normY = (y + 21) / 42;
          const ridge =
            Math.sin(x * 0.045 + seedOffset) * 7.5 +
            Math.cos(x * 0.11 - seedOffset * 1.3) * 4.2 +
            Math.sin(x * 0.27 + seedOffset * 2.1) * 1.6;
          pos.setY(i, y + (ridge + 8) * normY * heightScale);
        }
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.95, metalness: 0.0 })
      );
      mesh.position.set(0, 7.5, zPos);
      scene.add(mesh);
    };
    createMountainRange(-98, 1.25, "#99a8bd", 1.2);
    createMountainRange(-72, 0.92, "#7d939e", 3.7);

    const gardenGround = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 24),
      new THREE.MeshStandardMaterial({ color: "#58754b", roughness: 0.92 })
    );
    gardenGround.rotation.x = -Math.PI / 2;
    gardenGround.position.set(0, -1.25, -14);
    scene.add(gardenGround);

    const outdoorTrees: { group: THREE.Group; phase: number }[] = [];
    const createOutdoorTree = (x: number, z: number, scale = 1) => {
      const tree = new THREE.Group();
      tree.position.set(x, -1.25, z);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 3.2 * scale, 8),
        new THREE.MeshStandardMaterial({ color: "#5c4636", roughness: 0.9 })
      );
      trunk.position.y = 1.6 * scale;
      tree.add(trunk);

      const foliageColors = ["#5c824c", "#6c9354", "#4d7041"];
      for (let i = 0; i < 4; i++) {
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry((1.25 - i * 0.16) * scale, 1),
          new THREE.MeshStandardMaterial({
            color: foliageColors[i % foliageColors.length],
            roughness: 0.82,
          })
        );
        crown.position.set(
          Math.sin(i * 2.1) * 0.45 * scale,
          (2.9 + i * 0.65) * scale,
          Math.cos(i * 1.9) * 0.45 * scale
        );
        tree.add(crown);
      }

      scene.add(tree);
      outdoorTrees.push({ group: tree, phase: Math.random() * Math.PI * 2 });
    };
    createOutdoorTree(-6.2, -9.5, 1.15);
    createOutdoorTree(-3.4, -12.5, 0.95);
    createOutdoorTree(4.6, -10.8, 1.2);
    createOutdoorTree(7.4, -8.8, 1.05);

    // --- Architectural Room & Balcony ---
    const oakTex = createOakWoodTextures();
    const plasterBump = createPlasterTexture();

    const floorMat = new THREE.MeshStandardMaterial({
      map: oakTex.map,
      bumpMap: oakTex.bumpMap,
      bumpScale: 0.015,
      roughnessMap: oakTex.roughnessMap,
      roughness: 0.65,
      metalness: 0.04,
    });

    const wallMat = new THREE.MeshStandardMaterial({
      color: "#f5ede0",
      bumpMap: plasterBump,
      bumpScale: 0.006,
      roughness: 0.88,
      metalness: 0.0,
    });

    const warmTimberMat = new THREE.MeshStandardMaterial({
      color: "#b88454",
      bumpMap: oakTex.bumpMap,
      bumpScale: 0.01,
      roughness: 0.55,
    });

    const roomW = 8.4;
    const roomD = 7.6;
    const roomH = 3.5;

    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.2, roomD), floorMat);
    floorMesh.position.set(0, -0.1, 0);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const ceilingMesh = new THREE.Mesh(
      new THREE.BoxGeometry(roomW + 0.4, 0.2, roomD + 0.4),
      wallMat
    );
    ceilingMesh.position.set(0, roomH + 0.1, 0);
    scene.add(ceilingMesh);

    for (let z = -3.0; z <= 3.0; z += 1.5) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.16, 0.18), warmTimberMat);
      beam.position.set(0, roomH - 0.08, z);
      beam.castShadow = true;
      beam.receiveShadow = true;
      scene.add(beam);
    }

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.4, roomH, 0.25), wallMat);
    backWall.position.set(0, roomH / 2, roomD / 2 + 0.125);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, roomH, roomD + 0.4), wallMat);
    rightWall.position.set(roomW / 2 + 0.125, roomH / 2, 0);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    const leftWallBack = new THREE.Mesh(new THREE.BoxGeometry(0.25, roomH, 3.8), wallMat);
    leftWallBack.position.set(-roomW / 2 - 0.125, roomH / 2, 1.9);
    leftWallBack.castShadow = true;
    leftWallBack.receiveShadow = true;
    scene.add(leftWallBack);

    const leftWallFront = new THREE.Mesh(new THREE.BoxGeometry(0.25, roomH, 1.4), wallMat);
    leftWallFront.position.set(-roomW / 2 - 0.125, roomH / 2, -3.1);
    leftWallFront.castShadow = true;
    leftWallFront.receiveShadow = true;
    scene.add(leftWallFront);

    const leftWindowHeader = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.55, 2.4), wallMat);
    leftWindowHeader.position.set(-roomW / 2 - 0.125, roomH - 0.275, -1.2);
    leftWindowHeader.castShadow = true;
    scene.add(leftWindowHeader);

    const leftWindowSill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 2.4), wallMat);
    leftWindowSill.position.set(-roomW / 2 - 0.125, 0.21, -1.2);
    leftWindowSill.castShadow = true;
    leftWindowSill.receiveShadow = true;
    scene.add(leftWindowSill);

    const frameMat = new THREE.MeshStandardMaterial({
      color: "#3c342e",
      roughness: 0.42,
      metalness: 0.65,
    });

    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.4, 0.28, 0.28), wallMat);
    frontHeader.position.set(0, roomH - 0.14, -roomD / 2);
    frontHeader.castShadow = true;
    scene.add(frontHeader);

    [-4.15, -2.55, -1.15, 1.35, 2.75, 4.15].forEach((mx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, roomH, 0.12), frameMat);
      post.position.set(mx, roomH / 2, -roomD / 2);
      post.castShadow = true;
      scene.add(post);
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.14,
      roughness: 0.05,
      metalness: 0.1,
      reflectivity: 0.9,
      depthWrite: false,
    });

    const leftGlassPane = new THREE.Mesh(new THREE.PlaneGeometry(3.0, roomH - 0.28), glassMat);
    leftGlassPane.position.set(-2.65, (roomH - 0.28) / 2, -roomD / 2);
    scene.add(leftGlassPane);

    const rightGlassPane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, roomH - 0.28), glassMat);
    rightGlassPane.position.set(2.75, (roomH - 0.28) / 2, -roomD / 2);
    scene.add(rightGlassPane);

    const deckMat = new THREE.MeshStandardMaterial({
      map: oakTex.map,
      bumpMap: oakTex.bumpMap,
      bumpScale: 0.02,
      color: "#c99b6e",
      roughness: 0.72,
    });
    const balconyDeck = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.2, 0.18, 2.6), deckMat);
    balconyDeck.position.set(0, -0.11, -5.05);
    balconyDeck.receiveShadow = true;
    scene.add(balconyDeck);

    const railTop = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.2, 0.07, 0.1), warmTimberMat);
    railTop.position.set(0, 1.05, -6.28);
    railTop.castShadow = true;
    scene.add(railTop);

    const balconyGlass = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.98, 0.03), glassMat);
    balconyGlass.position.set(0, 0.52, -6.28);
    scene.add(balconyGlass);

    for (let rx = -4.1; rx <= 4.1; rx += 2.05) {
      const baluster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), frameMat);
      baluster.position.set(rx, 0.52, -6.28);
      baluster.castShadow = true;
      scene.add(baluster);
    }

    // --- Cozy Interior Furnishings ---
    const linenCream = createLinenFabricTextures("#efe6d8", 0.06);
    const linenSage = createLinenFabricTextures("#9eb09b", 0.08);
    const linenTerracotta = createLinenFabricTextures("#d59a78", 0.08);
    const rugTex = createWovenRugTexture();

    const rugMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.025, 3.2),
      new THREE.MeshStandardMaterial({
        map: rugTex.map,
        bumpMap: rugTex.bumpMap,
        bumpScale: 0.02,
        roughness: 0.94,
      })
    );
    rugMesh.position.set(-0.2, 0.012, -0.35);
    rugMesh.receiveShadow = true;
    scene.add(rugMesh);

    const sofaGroup = new THREE.Group();
    sofaGroup.position.set(-0.3, 0, 1.15);
    scene.add(sofaGroup);

    const sofaWoodBase = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 0.98), warmTimberMat);
    sofaWoodBase.position.y = 0.16;
    sofaWoodBase.castShadow = true;
    sofaWoodBase.receiveShadow = true;
    sofaGroup.add(sofaWoodBase);

    [
      [-1.25, -0.4],
      [1.25, -0.4],
      [-1.25, 0.4],
      [1.25, 0.4],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.14, 12), warmTimberMat);
      leg.position.set(lx, 0.07, lz);
      sofaGroup.add(leg);
    });

    const sofaFabricMat = new THREE.MeshStandardMaterial({
      map: linenCream.map,
      bumpMap: linenCream.bumpMap,
      bumpScale: 0.015,
      roughness: 0.88,
    });

    for (let i = -1; i <= 1; i++) {
      const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.22, 0.88), sofaFabricMat);
      seatCushion.position.set(i * 0.9, 0.34, -0.02);
      seatCushion.castShadow = true;
      seatCushion.receiveShadow = true;
      sofaGroup.add(seatCushion);

      const backCushion = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.46, 0.24), sofaFabricMat);
      backCushion.position.set(i * 0.9, 0.64, 0.34);
      backCushion.rotation.x = -0.14;
      backCushion.castShadow = true;
      backCushion.receiveShadow = true;
      sofaGroup.add(backCushion);
    }

    [-1.32, 1.32].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.96), sofaFabricMat);
      arm.position.set(ax, 0.44, 0);
      arm.castShadow = true;
      arm.receiveShadow = true;
      sofaGroup.add(arm);
    });

    const sagePillowMat = new THREE.MeshStandardMaterial({
      map: linenSage.map,
      bumpMap: linenSage.bumpMap,
      bumpScale: 0.015,
      roughness: 0.85,
    });
    const terraPillowMat = new THREE.MeshStandardMaterial({
      map: linenTerracotta.map,
      bumpMap: linenTerracotta.bumpMap,
      bumpScale: 0.015,
      roughness: 0.85,
    });

    const addPillow = (
      x: number,
      y: number,
      z: number,
      rotY: number,
      rotZ: number,
      mat: THREE.Material
    ) => {
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.14), mat);
      pillow.position.set(x, y, z);
      pillow.rotation.set(-0.22, rotY, rotZ);
      pillow.castShadow = true;
      sofaGroup.add(pillow);
    };
    addPillow(-1.02, 0.58, 0.16, 0.32, 0.12, sagePillowMat);
    addPillow(-0.74, 0.56, 0.2, 0.12, -0.08, terraPillowMat);
    addPillow(1.02, 0.58, 0.16, -0.35, -0.14, terraPillowMat);

    // Organic Oak Coffee Table
    const tableGroup = new THREE.Group();
    tableGroup.position.set(-0.3, 0, -0.45);
    scene.add(tableGroup);

    const tableTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.66, 0.055, 36),
      warmTimberMat
    );
    tableTop.scale.set(1.35, 1, 0.85);
    tableTop.position.y = 0.41;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);

    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3 + 0.4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.41, 12), warmTimberMat);
      leg.position.set(Math.cos(ang) * 0.55, 0.2, Math.sin(ang) * 0.36);
      leg.rotation.z = -Math.cos(ang) * 0.12;
      leg.rotation.x = Math.sin(ang) * 0.12;
      leg.castShadow = true;
      tableGroup.add(leg);
    }

    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.042, 0.1, 20),
      new THREE.MeshStandardMaterial({ color: "#f7efe3", roughness: 0.25, metalness: 0.05 })
    );
    mug.position.set(0.18, 0.485, 0.08);
    mug.castShadow = true;
    tableGroup.add(mug);

    const teaLiquid = new THREE.Mesh(
      new THREE.CircleGeometry(0.042, 18),
      new THREE.MeshStandardMaterial({ color: "#8a5228", roughness: 0.15 })
    );
    teaLiquid.rotation.x = -Math.PI / 2;
    teaLiquid.position.set(0.18, 0.532, 0.08);
    tableGroup.add(teaLiquid);

    const bookCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.015, 0.24),
      new THREE.MeshStandardMaterial({ color: "#788c74", roughness: 0.7 })
    );
    bookCover.position.set(-0.26, 0.445, 0.04);
    bookCover.rotation.y = 0.22;
    bookCover.castShadow = true;
    tableGroup.add(bookCover);

    const bookPages = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.022, 0.22),
      new THREE.MeshStandardMaterial({ color: "#fcf8f0", roughness: 0.85 })
    );
    bookPages.position.set(-0.26, 0.456, 0.04);
    bookPages.rotation.y = 0.22;
    tableGroup.add(bookPages);

    const candleHolder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.04, 0.09, 20),
      new THREE.MeshPhysicalMaterial({
        color: "#ffe8cc",
        transparent: true,
        opacity: 0.55,
        roughness: 0.1,
      })
    );
    candleHolder.position.set(-0.05, 0.48, -0.1);
    tableGroup.add(candleHolder);

    const candleFlame = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 10, 10),
      new THREE.MeshBasicMaterial({ color: "#ffcf6e" })
    );
    candleFlame.scale.set(0.7, 1.6, 0.7);
    candleFlame.position.set(-0.05, 0.51, -0.1);
    tableGroup.add(candleFlame);

    // Reading Nook
    const nookChair = new THREE.Group();
    nookChair.position.set(2.55, 0, -1.65);
    nookChair.rotation.y = -0.68;
    scene.add(nookChair);

    const chairSeat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.42, 0.16, 24),
      terraPillowMat
    );
    chairSeat.position.y = 0.36;
    chairSeat.castShadow = true;
    nookChair.add(chairSeat);

    const chairBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.44, 24, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      terraPillowMat
    );
    chairBack.position.y = 0.62;
    chairBack.castShadow = true;
    nookChair.add(chairBack);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.34, 10), warmTimberMat);
      cLeg.position.set(Math.cos(a) * 0.28, 0.17, Math.sin(a) * 0.28);
      nookChair.add(cLeg);
    }

    const lampGroup = new THREE.Group();
    lampGroup.position.set(3.25, 0, -2.55);
    scene.add(lampGroup);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 1.55, 10), warmTimberMat);
      leg.position.set(Math.cos(a) * 0.18, 0.76, Math.sin(a) * 0.18);
      leg.rotation.z = Math.cos(a) * 0.16;
      leg.rotation.x = -Math.sin(a) * 0.16;
      leg.castShadow = true;
      lampGroup.add(leg);
    }

    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.28, 0.34, 28, 1, true),
      new THREE.MeshStandardMaterial({
        color: "#fff1d6",
        emissive: "#ffb866",
        emissiveIntensity: 0.45,
        roughness: 0.75,
        side: THREE.DoubleSide,
      })
    );
    lampShade.position.y = 1.65;
    lampGroup.add(lampShade);

    // Bookshelves
    const bookColors = ["#8c9e87", "#d19875", "#e4d5be", "#748a96", "#c48668", "#b7a994"];
    [1.25, 1.75].forEach((shelfY, sIdx) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 1.85), warmTimberMat);
      shelf.position.set(4.04, shelfY, 0.45);
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      scene.add(shelf);

      let bz = -0.32 + sIdx * 0.12;
      for (let b = 0; b < 7; b++) {
        const bh = 0.22 + (b % 3) * 0.035;
        const bt = 0.032 + (b % 2) * 0.012;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.19, bh, bt),
          new THREE.MeshStandardMaterial({
            color: bookColors[(b + sIdx * 2) % bookColors.length],
            roughness: 0.75,
          })
        );
        book.position.set(4.03, shelfY + 0.02 + bh / 2, bz);
        book.castShadow = true;
        scene.add(book);
        bz += bt + 0.008;
      }
    });

    // Framed Art
    const addFramedArt = (x: number, y: number, z: number, rotY: number, variant: number) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.22, 0.045), warmTimberMat);
      frame.position.set(x, y, z);
      frame.rotation.y = rotY;
      frame.castShadow = true;
      scene.add(frame);

      const artPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 1.1),
        new THREE.MeshStandardMaterial({ map: createArtCanvasTexture(variant), roughness: 0.65 })
      );
      artPlane.position.set(x, y, z - 0.025);
      artPlane.rotation.y = rotY;
      scene.add(artPlane);
    };
    addFramedArt(-0.95, 1.85, 3.77, Math.PI, 0);
    addFramedArt(0.35, 1.85, 3.77, Math.PI, 1);

    // Biophilic Plants & Curtains
    const indoorLeaves: { mesh: THREE.Group; phase: number }[] = [];
    const terracottaPotMat = new THREE.MeshStandardMaterial({ color: "#c47a56", roughness: 0.78 });
    const ceramicPotMat = new THREE.MeshStandardMaterial({ color: "#efe7da", roughness: 0.35 });
    const leafMat1 = new THREE.MeshStandardMaterial({
      color: "#4c7548",
      roughness: 0.45,
      side: THREE.DoubleSide,
    });
    const leafMat2 = new THREE.MeshStandardMaterial({
      color: "#618d56",
      roughness: 0.42,
      side: THREE.DoubleSide,
    });

    const createIndoorPlant = (
      x: number,
      y: number,
      z: number,
      scale = 1,
      useCeramic = false
    ) => {
      const plant = new THREE.Group();
      plant.position.set(x, y, z);

      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 * scale, 0.18 * scale, 0.36 * scale, 24),
        useCeramic ? ceramicPotMat : terracottaPotMat
      );
      pot.position.y = 0.18 * scale;
      pot.castShadow = true;
      pot.receiveShadow = true;
      plant.add(pot);

      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22 * scale, 0.22 * scale, 0.04 * scale, 20),
        new THREE.MeshStandardMaterial({ color: "#3b2d22", roughness: 0.95 })
      );
      soil.position.y = 0.34 * scale;
      plant.add(soil);

      const leafCount = 11;
      for (let i = 0; i < leafCount; i++) {
        const angle = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.25;
        const height = (0.45 + (i % 4) * 0.22) * scale;
        const leafHolder = new THREE.Group();
        leafHolder.position.set(0, 0.32 * scale, 0);
        leafHolder.rotation.y = angle;

        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.01 * scale, 0.015 * scale, height, 6),
          leafMat1
        );
        stem.position.set(0.12 * scale, height * 0.5, 0);
        stem.rotation.z = -0.32;
        leafHolder.add(stem);

        const bladeGeo = new THREE.SphereGeometry(0.22 * scale, 12, 10);
        bladeGeo.scale(1.45, 0.06, 0.95);
        const blade = new THREE.Mesh(bladeGeo, i % 2 === 0 ? leafMat1 : leafMat2);
        blade.position.set(0.32 * scale, height * 0.95, 0);
        blade.rotation.z = -0.55;
        blade.castShadow = true;
        leafHolder.add(blade);

        plant.add(leafHolder);
        indoorLeaves.push({ mesh: leafHolder, phase: i * 0.9 + x });
      }

      scene.add(plant);
    };

    createIndoorPlant(-3.35, 0, -2.95, 1.35, true);
    createIndoorPlant(3.45, 0, -3.05, 1.15, false);
    createIndoorPlant(-3.3, 0, 2.75, 1.25, false);
    createIndoorPlant(-3.2, -0.02, -5.5, 1.0, false);

    const curtainMat = new THREE.MeshStandardMaterial({
      color: "#fffaf0",
      transparent: true,
      opacity: 0.62,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });

    const createCurtain = (xPos: number) => {
      const geo = new THREE.PlaneGeometry(0.95, roomH - 0.15, 16, 24);
      const curtain = new THREE.Mesh(geo, curtainMat);
      curtain.position.set(xPos, (roomH - 0.15) / 2, -roomD / 2 + 0.16);
      scene.add(curtain);
      return { mesh: curtain, basePositions: Float32Array.from(geo.attributes.position.array) };
    };
    const leftCurtain = createCurtain(-1.55);
    const rightCurtain = createCurtain(1.75);

    // Sunbeams, Dust Motes & Steam
    const beamMat = new THREE.MeshBasicMaterial({
      color: "#ffe3b3",
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    [-2.4, 0.1, 2.5].forEach((bx) => {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6.2), beamMat);
      beam.position.set(bx + 0.5, 1.6, -1.6);
      beam.rotation.set(0.62, 0.25, -0.22);
      scene.add(beam);
    });

    const moteCount = 240;
    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(moteCount * 3);
    const motePhases = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 7.6;
      motePos[i * 3 + 1] = 0.25 + Math.random() * 2.9;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 7.0;
      motePhases[i] = Math.random() * Math.PI * 2;
    }
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    const dustMotes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: "#ffe6b8",
        size: 0.026,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(dustMotes);

    const steamCount = 22;
    const steamGeo = new THREE.BufferGeometry();
    const steamPos = new Float32Array(steamCount * 3);
    const steamProgress = new Float32Array(steamCount);
    for (let i = 0; i < steamCount; i++) {
      steamProgress[i] = i / steamCount;
      steamPos[i * 3] = -0.12;
      steamPos[i * 3 + 1] = 0.55;
      steamPos[i * 3 + 2] = -0.37;
    }
    steamGeo.setAttribute("position", new THREE.BufferAttribute(steamPos, 3));
    const steamPoints = new THREE.Points(
      steamGeo,
      new THREE.PointsMaterial({
        color: "#ffffff",
        size: 0.045,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      })
    );
    scene.add(steamPoints);

    // Teleport Floor Markers
    const teleportMarkers: THREE.Mesh[] = [];
    const ringGeo = new THREE.RingGeometry(0.18, 0.25, 32);
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: "#ffd996",
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    TELEPORT_SPOTS.forEach((spot) => {
      const marker = new THREE.Mesh(ringGeo, baseRingMat.clone());
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(spot.pos[0], 0.025, spot.pos[2]);
      marker.userData = { spotId: spot.id };
      scene.add(marker);
      teleportMarkers.push(marker);
    });

    let glideTarget: THREE.Vector3 | null = null;
    const glideToSpot = (id: SpotId) => {
      const spot = TELEPORT_SPOTS.find((s) => s.id === id);
      if (!spot) return;
      glideTarget = new THREE.Vector3(...spot.pos);
      lookState.targetYaw = spot.yaw;
      lookState.targetPitch = -0.02;
      setZoneName(spot.label);
    };

    // Mood Switching
    const applyMood = (key: MoodKey) => {
      const m = MOODS[key];
      setMood(key);
      skyUniforms.topColor.value.set(m.topSky);
      skyUniforms.midColor.value.set(m.midSky);
      skyUniforms.bottomColor.value.set(m.botSky);
      skyUniforms.sunDir.value.set(...m.sunPos).normalize();
      sunLight.color.set(m.sunCol);
      sunLight.intensity = m.sunInt;
      sunLight.position.set(...m.sunPos);
      hemiLight.color.set(m.hemiSky);
      hemiLight.groundColor.set(m.hemiGround);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(m.fogCol);
      }
      beamMat.color.set(m.beamCol);
      renderer.toneMappingExposure = m.exposure;
    };

    // Generative Peaceful Web Audio
    let audioCtx: AudioContext | null = null;
    let audioEnabled = false;
    let masterGain: GainNode | null = null;
    let chimeTimer: number | null = null;

    const toggleAudio = () => {
      if (!audioEnabled) {
        onSpatialAudioStart?.();
        if (!audioCtx) {
          audioCtx = getWebAudioContext();
          if (!audioCtx) return;
          masterGain = audioCtx.createGain();
          masterGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
          masterGain.connect(audioCtx.destination);

          const bufferSize = audioCtx.sampleRate * 3;
          const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
          const data = noiseBuffer.getChannelData(0);
          let lastOut = 0;
          for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            data[i] = (lastOut + 0.02 * white) / 1.02;
            lastOut = data[i];
            data[i] *= 0.6;
          }
          const breezeSource = audioCtx.createBufferSource();
          breezeSource.buffer = noiseBuffer;
          breezeSource.loop = true;

          const breezeFilter = audioCtx.createBiquadFilter();
          breezeFilter.type = "lowpass";
          breezeFilter.frequency.value = 340;

          const breezeGain = audioCtx.createGain();
          breezeGain.gain.value = 0.16;

          breezeSource.connect(breezeFilter);
          breezeFilter.connect(breezeGain);
          breezeGain.connect(masterGain);
          breezeSource.start();

          [174.61, 220.0, 261.63, 329.63, 392.0].forEach((freq) => {
            if (!audioCtx || !masterGain) return;
            const osc = audioCtx.createOscillator();
            osc.type = "sine";
            osc.frequency.value = freq;
            const g = audioCtx.createGain();
            g.gain.value = 0.022;
            osc.connect(g);
            g.connect(masterGain);
            osc.start();
          });

          const chimeNotes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
          chimeTimer = window.setInterval(() => {
            if (!audioEnabled || !audioCtx || !masterGain) return;
            const now = audioCtx.currentTime;
            const note = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(note, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(0.035, now + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(now);
            osc.stop(now + 3.5);
          }, 3200);
        }

        if (audioCtx.state === "suspended") void audioCtx.resume();
        if (masterGain) {
          masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
          masterGain.gain.exponentialRampToValueAtTime(0.65, audioCtx.currentTime + 1.2);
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

    // --- Input Handling ---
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
          const spotId = hits[0].object.userData.spotId as SpotId | undefined;
          if (spotId) glideToSpot(spotId);
        }
      }
      isDragging = false;
    };

    const onDblClick = () => {
      if (canvas.requestPointerLock) {
        canvas.requestPointerLock();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("dblclick", onDblClick);

    const constrainPosition = (pos: THREE.Vector3) => {
      const inBalconyDoorway = pos.x > -0.95 && pos.x < 1.15;
      if (pos.z < -3.45 && !inBalconyDoorway && pos.z > -4.05) {
        pos.z = -3.45;
      }
      if (pos.z < -3.8) {
        pos.x = Math.max(-3.7, Math.min(3.7, pos.x));
        pos.z = Math.max(-5.85, pos.z);
      } else {
        pos.x = Math.max(-3.65, Math.min(3.65, pos.x));
        pos.z = Math.min(3.25, pos.z);
      }

      const dxSofa = pos.x - -0.3;
      const dzSofa = pos.z - 0.35;
      if (Math.abs(dxSofa) < 1.48 && Math.abs(dzSofa) < 1.25) {
        if (Math.abs(dxSofa) / 1.48 > Math.abs(dzSofa) / 1.25) {
          pos.x = -0.3 + Math.sign(dxSofa || 1) * 1.48;
        } else {
          pos.z = 0.35 + Math.sign(dzSofa || 1) * 1.25;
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

    const animateCurtain = (
      curtainObj: { mesh: THREE.Mesh; basePositions: Float32Array },
      t: number,
      phaseOffset: number
    ) => {
      const pos = curtainObj.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const base = curtainObj.basePositions;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const topFactor = Math.max(0, (1.65 - by) / 3.35);
        const wave = Math.sin(by * 2.1 + t * 1.45 + phaseOffset) * 0.085 * topFactor;
        const ripple = Math.cos(bx * 6.0 + t * 1.8) * 0.025 * topFactor;
        pos.setZ(i, wave + ripple);
      }
      pos.needsUpdate = true;
    };

    const renderLoop = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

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

      const moveSpeed = 2.35;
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
        toTarget.y = 0;
        const dist = toTarget.length();
        if (dist > 0.05) {
          isMoving = true;
          toTarget.normalize().multiplyScalar(Math.min(dist, 2.8 * dt));
          playerRig.position.add(toTarget);
        } else {
          glideTarget = null;
        }
      }

      if (!renderer.xr.isPresenting) {
        if (isMoving) {
          walkBobPhase += dt * 7.8;
          camera.position.y = 1.62 + Math.sin(walkBobPhase) * 0.022;
        } else {
          camera.position.y += (1.62 - camera.position.y) * Math.min(1, dt * 6);
        }
      }

      indoorLeaves.forEach((item) => {
        item.mesh.rotation.z = Math.sin(elapsed * 1.1 + item.phase) * 0.032;
      });
      outdoorTrees.forEach((t) => {
        t.group.rotation.z = Math.sin(elapsed * 0.85 + t.phase) * 0.025;
      });

      animateCurtain(leftCurtain, elapsed, 0);
      animateCurtain(rightCurtain, elapsed, 1.4);

      const flicker = 0.92 + Math.sin(elapsed * 11.3) * 0.05 + Math.cos(elapsed * 17.7) * 0.04;
      candleFlame.scale.set(0.7 * flicker, 1.6 * flicker, 0.7 * flicker);
      candleLight.intensity = 0.62 * flicker;

      const mArr = dustMotes.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < moteCount; i++) {
        const ph = motePhases[i];
        mArr[i * 3] += Math.sin(elapsed * 0.35 + ph) * 0.0012;
        mArr[i * 3 + 1] += Math.cos(elapsed * 0.42 + ph) * 0.001;
      }
      dustMotes.geometry.attributes.position.needsUpdate = true;

      const sArr = steamPoints.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < steamCount; i++) {
        steamProgress[i] += dt * 0.24;
        if (steamProgress[i] > 1) steamProgress[i] -= 1;
        const p = steamProgress[i];
        sArr[i * 3] = -0.12 + Math.sin(p * 6 + i) * 0.028 * p;
        sArr[i * 3 + 1] = 0.54 + p * 0.32;
        sArr[i * 3 + 2] = -0.37 + Math.cos(p * 5 + i) * 0.028 * p;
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
      if (chimeTimer) window.clearInterval(chimeTimer);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      disposeThreeScene(scene, renderer, pmremGenerator, envTexture);
    };
  }, [onSpatialAudioStart]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#161310] select-none">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Toast message */}
      {toast && (
        <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-200/30 bg-stone-950/90 px-4 py-1.5 text-xs font-medium text-amber-100 shadow-lg">
          {toast}
        </div>
      )}

      {/* Restore HUD button when hidden */}
      {hudHidden ? (
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          className="absolute top-3 right-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-amber-200/25 bg-stone-950/85 px-3 py-1.5 text-xs font-medium text-amber-50 hover:bg-stone-900 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          Show Controls
        </button>
      ) : (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-amber-200/20 bg-stone-950/80 px-3.5 py-2 text-amber-50 shadow-lg">
              <div className="h-2.5 w-2.5 rounded-full bg-amber-300" />
              <div>
                <div className="text-xs font-semibold leading-tight sm:text-sm">
                  Sunlit Sanctuary
                </div>
                <div className="text-[11px] text-amber-200/80">
                  {zoneName} · {MOODS[mood].label}
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void actionsRef.current?.toggleVR()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/45 bg-amber-500/25 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/35 cursor-pointer"
              >
                <Glasses className="h-3.5 w-3.5" />
                {vrPresenting ? "Exit VR" : "Enter VR"}
              </button>

              <button
                type="button"
                onClick={() => actionsRef.current?.toggleAudio()}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  audioOn
                    ? "border-amber-300/60 bg-amber-500/25 text-amber-50"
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
                title="Toggle Room Controls"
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
                accentClass="bg-amber-200/80 border-white/60"
              />
            </div>

            {controlsOpen && (
              <div className="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-200/20 bg-stone-950/82 px-3 py-2 text-xs text-amber-50 shadow-xl">
                <div className="flex items-center gap-1">
                  {(Object.keys(MOODS) as MoodKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => actionsRef.current?.applyMood(key)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        mood === key
                          ? "border-amber-300/70 bg-amber-400/25 text-amber-50"
                          : "border-white/10 bg-white/5 text-stone-200 hover:bg-white/15"
                      }`}
                    >
                      {MOODS[key].label}
                    </button>
                  ))}
                </div>

                <div className="hidden h-4 w-px bg-white/15 md:block" />

                <div className="flex flex-wrap items-center gap-1">
                  {TELEPORT_SPOTS.map((s) => (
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

                <span className="hidden text-[11px] text-amber-200/70 xl:inline">
                  WASD Walk · Drag / Double-Click Look · Tap Rings
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
