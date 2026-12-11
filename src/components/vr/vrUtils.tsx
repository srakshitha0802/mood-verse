import React, { useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Probes WebGL2 renderer string (never user-agent) to detect software rasterizers
 * such as SwiftShader or llvmpipe so AA/shadow/pixelRatio can adapt gracefully
 * without altering scene content, geometry, or lighting.
 */
export function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement("canvas");
    const gl = probeCanvas.getContext("webgl2") || probeCanvas.getContext("webgl");
    if (!gl) return true;
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = String(
      dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    );
    const isSoft = /SwiftShader|llvmpipe|Software|Basic Render Driver/i.test(rendererStr);
    const loseExt = gl.getExtension("WEBGL_lose_context");
    if (loseExt) loseExt.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

export interface ConfiguredRendererResult {
  renderer: THREE.WebGLRenderer;
  pmremGenerator: THREE.PMREMGenerator;
  envTexture: THREE.Texture;
  isSoftwareGl: boolean;
}

export function createConfiguredRenderer(
  container: HTMLElement,
  exposure = 1.1
): ConfiguredRendererResult {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");

  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.outline = "none";
  renderer.domElement.style.touchAction = "none";

  container.appendChild(renderer.domElement);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  roomEnv.dispose();

  return {
    renderer,
    pmremGenerator,
    envTexture: envTarget.texture,
    isSoftwareGl,
  };
}

export function disposeThreeScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  pmremGenerator?: THREE.PMREMGenerator | null,
  envTexture?: THREE.Texture | null
): void {
  renderer.setAnimationLoop(null);

  if (renderer.xr.isPresenting) {
    const session = renderer.xr.getSession();
    if (session) {
      session.end().catch(() => {});
    }
  }

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of materials) {
        const stdMat = mat as THREE.MeshStandardMaterial & {
          uniforms?: Record<string, { value: unknown }>;
        };
        if (stdMat.map) stdMat.map.dispose();
        if (stdMat.bumpMap) stdMat.bumpMap.dispose();
        if (stdMat.roughnessMap) stdMat.roughnessMap.dispose();
        if (stdMat.normalMap) stdMat.normalMap.dispose();
        if (stdMat.alphaMap) stdMat.alphaMap.dispose();
        if (stdMat.emissiveMap) stdMat.emissiveMap.dispose();
        mat.dispose();
      }
    }
  });

  if (envTexture) {
    envTexture.dispose();
  }
  if (pmremGenerator) {
    pmremGenerator.dispose();
  }

  renderer.dispose();
  if (renderer.domElement.parentElement) {
    renderer.domElement.parentElement.removeChild(renderer.domElement);
  }
}

export function isTypingInInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function getMaxAnisotropy(renderer: THREE.WebGLRenderer, desired = 8): number {
  return Math.min(desired, renderer.capabilities.getMaxAnisotropy());
}

export function getWebAudioContext(): AudioContext | null {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctx ? new Ctx() : null;
}

export interface VirtualJoystickProps {
  onChange: (x: number, y: number) => void;
  accentClass?: string;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onChange,
  accentClass = "bg-amber-200/80 border-white/60",
}) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef(false);

  const updateFromClient = (clientX: number, clientY: number) => {
    const zone = zoneRef.current;
    const knob = knobRef.current;
    if (!zone || !knob) return;
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.34;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    onChange(dx / maxR, dy / maxR);
  };

  const reset = () => {
    activeRef.current = false;
    if (knobRef.current) {
      knobRef.current.style.transform = "translate(0px, 0px)";
    }
    onChange(0, 0);
  };

  return (
    <div
      ref={zoneRef}
      onPointerDown={(e) => {
        e.stopPropagation();
        activeRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!activeRef.current) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={reset}
      className="pointer-events-auto relative flex h-24 w-24 touch-none select-none items-center justify-center rounded-full border border-white/20 bg-stone-950/75 shadow-lg"
      aria-label="Walk joystick"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15">
        <div
          ref={knobRef}
          className={`pointer-events-none h-8 w-8 rounded-full border shadow-md transition-transform duration-75 ${accentClass}`}
        />
      </div>
      <span className="pointer-events-none absolute -top-5 text-[10px] font-medium uppercase tracking-wider text-white/80">
        Walk
      </span>
    </div>
  );
};
