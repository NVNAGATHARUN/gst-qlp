import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  intensityAt,
  type DSConfig,
  type DSAnalysis,
  type ScreenHitSample,
} from '../../lib/labs/doubleSlitEngine';
import {
  applyStudioEnvironment,
  buildInstancedTableBolts,
  createAmbientFluxParticles,
  createBreadboardPBR,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

export type DSCameraPreset = 'iso' | 'top' | 'screen' | 'slits';
export type DSInteractivePart = 'slit-left' | 'slit-right' | 'sensor';

export interface DoubleSlit3DHandle {
  spawnParticle: (sample: ScreenHitSample) => void;
  stampInstantHits: (samples: ScreenHitSample[]) => void;
  clearScreen: () => void;
  setCameraPreset: (preset: DSCameraPreset) => void;
}

interface DoubleSlit3DWorkbenchProps {
  config: DSConfig;
  analysis: DSAnalysis;
  showWavePlane: boolean;
  onPartClick: (part: DSInteractivePart) => void;
  onParticleLand?: (sample: ScreenHitSample) => void;
  lowGraphics?: boolean;
  className?: string;
}

// ── Optical bench coordinates ──────────────────────────────────────────────
const TABLE_W = 15.6;
const TABLE_D = 9.2;
const BEAM_Y = 1.65;
const SOURCE_X = -6.4;
const BARRIER_X = -1.2;
const SCREEN_X = 6.1;
const SCREEN_WIDTH = 7.4; // along Z axis (-3.7 .. +3.7)
const SCREEN_HEIGHT = 3.5;

const CAMERA_TARGETS: Record<DSCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(-1.2, 6.9, 11.4), target: new THREE.Vector3(0.4, 1.3, 0) },
  top: { pos: new THREE.Vector3(0.2, 14.8, 0.15), target: new THREE.Vector3(0.2, 0.8, 0) },
  screen: { pos: new THREE.Vector3(-2.6, 2.35, 0.0), target: new THREE.Vector3(SCREEN_X, 1.85, 0) },
  slits: { pos: new THREE.Vector3(-3.8, 3.0, 4.2), target: new THREE.Vector3(BARRIER_X, 1.65, 0) },
};

function makeBadge(title: string, sub?: string, color = '#38bdf8'): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: Inter, system-ui, -apple-system, sans-serif',
    'font-size: 9.5px',
    'font-weight: 700',
    'letter-spacing: 0.05em',
    'color: #f1f5f9',
    'background: rgba(8, 13, 25, 0.88)',
    'border: 1px solid rgba(148, 163, 184, 0.28)',
    'padding: 2px 7px',
    'border-radius: 6px',
    'pointer-events: none',
    'user-select: none',
    'white-space: nowrap',
    'text-align: center',
    'line-height: 1.25',
    'backdrop-filter: blur(5px)',
    'box-shadow: 0 4px 14px rgba(0,0,0,0.35)',
  ].join(';');
  el.innerHTML = sub
    ? `${title}<div style="font-size:8.5px;font-weight:600;color:${color}">${sub}</div>`
    : title;
  return el;
}

/** Procedural M6 anodized breadboard texture. */
function createBreadboardTex(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121826';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, size, 1);
  }
  const step = 32;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }
  for (let x = step / 2; x < size; x += step) {
    for (let y = step / 2; y < size; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#070b14';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.2)';
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom GLSL real-time wave interference field!
 * Renders incoming plane waves before the barrier and exact dual-slit
 * Huygens circular wave interference (with continuous decoherence V) after it.
 */
const WAVE_VERT = `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WAVE_FRAG = `
  uniform float uTime;
  uniform float uBarrierX;
  uniform float uSourceX;
  uniform float uSlitHalfSep;
  uniform float uWavenumber;
  uniform float uLeftOpen;
  uniform float uRightOpen;
  uniform float uVisibility;
  uniform float uShowWaves;
  uniform vec3 uColor;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    if (uShowWaves < 0.5) discard;

    float x = vWorldPos.x;
    float z = vWorldPos.z;
    float alpha = 0.0;
    float brightness = 0.0;

    if (x < uBarrierX) {
      // Smooth incoming coherent plane waves
      float dist = x - uSourceX;
      float beamWidth = exp(-0.5 * pow(z / 2.2, 2.0));
      float wave = 0.5 + 0.5 * sin(dist * uWavenumber - uTime * 6.0);
      float crest = pow(wave, 2.6);
      brightness = crest * beamWidth;
      alpha = brightness * 0.62 * smoothstep(uSourceX - 0.1, uSourceX + 0.5, x);
    } else {
      // Dual-slit Huygens circular wave interference field!
      vec2 p = vec2(x, z);
      vec2 sL = vec2(uBarrierX, -uSlitHalfSep);
      vec2 sR = vec2(uBarrierX,  uSlitHalfSep);
      float dL = length(p - sL);
      float dR = length(p - sR);

      // Gentle radial spread + attenuation
      float attL = uLeftOpen / (0.85 + 0.24 * dL);
      float attR = uRightOpen / (0.85 + 0.24 * dR);

      float wL = sin(dL * uWavenumber - uTime * 6.0);
      float wR = sin(dR * uWavenumber - uTime * 6.0);

      // Coherent wave intensity vs incoherent sum controlled live by uVisibility!
      float cohAmp = attL * wL + attR * wR;
      float cohInt = 0.5 + 0.5 * clamp(cohAmp * 0.9, -1.0, 1.0);
      float cohGlow = pow(cohInt, 2.0) * (attL + attR) * 0.65;

      // Time-averaged nodal stripes (highlight constructive lanes!)
      float phaseDiff = (dL - dR) * uWavenumber;
      float bothOpen = uLeftOpen * uRightOpen;
      float nodalEnvelope = mix(
        1.0,
        0.5 + 0.5 * uVisibility * cos(phaseDiff),
        bothOpen
      );

      // Smooth incoherent fan when which-way detector turns ON
      float incInt = (pow(0.5 + 0.5 * wL, 2.2) * attL + pow(0.5 + 0.5 * wR, 2.2) * attR) * 0.72;

      float field = mix(incInt, cohGlow * (0.45 + 0.75 * nodalEnvelope), uVisibility);
      float fadeZ = smoothstep(4.2, 2.6, abs(z));
      float fadeX = smoothstep(uBarrierX - 0.05, uBarrierX + 0.28, x) * smoothstep(6.2, 5.75, x);

      brightness = clamp(field * 1.45, 0.0, 1.3);
      alpha = clamp(brightness * 0.56 * fadeZ * fadeX, 0.0, 0.85);
    }

    vec3 col = mix(uColor * 0.65, vec3(1.0), clamp(brightness - 0.72, 0.0, 0.55));
    gl_FragColor = vec4(col, alpha);
  }
`;

interface FlyingParticle {
  meshL: THREE.Mesh;
  meshR: THREE.Mesh;
  progress: number;
  sample: ScreenHitSample;
  slitHalfSep: number;
  targetZ: number;
  targetY: number;
  flashedSlit: boolean;
  landed: boolean;
}

interface FlashBurst {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  expand: number;
}

const DoubleSlit3DWorkbench = forwardRef<DoubleSlit3DHandle, DoubleSlit3DWorkbenchProps>(
  (
    {
      config,
      analysis,
      showWavePlane,
      onPartClick,
      onParticleLand,
      lowGraphics = false,
      className = '',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const configRef = useRef<DSConfig>(config);
    const analysisRef = useRef<DSAnalysis>(analysis);
    const showWaveRef = useRef<boolean>(showWavePlane);
    const onPartClickRef = useRef(onPartClick);
    const onLandRef = useRef(onParticleLand);

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
    const fxGroupRef = useRef<THREE.Group | null>(null);
    const particlesRef = useRef<FlyingParticle[]>([]);
    const flashesRef = useRef<FlashBurst[]>([]);
    const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const screenTexRef = useRef<THREE.CanvasTexture | null>(null);
    const hitBinsRef = useRef<number[]>(new Array(80).fill(0));
    const waveMatRef = useRef<THREE.ShaderMaterial | null>(null);
    const sensorFlashRef = useRef(0);

    useEffect(() => { configRef.current = config; }, [config]);
    useEffect(() => { analysisRef.current = analysis; }, [analysis]);
    useEffect(() => { showWaveRef.current = showWavePlane; }, [showWavePlane]);
    useEffect(() => { onPartClickRef.current = onPartClick; }, [onPartClick]);
    useEffect(() => { onLandRef.current = onParticleLand; }, [onParticleLand]);

    const paintScreenBase = (ctx: CanvasRenderingContext2D, w: number, h: number, cfg: DSConfig, colorHex: string) => {
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, w, h);

      // Calibration grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 10; i++) {
        ctx.beginPath(); ctx.moveTo((w * i) / 10, 0); ctx.lineTo((w * i) / 10, h); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();

      // In Wave Mode paint exact glowing interference fringes directly across the detector plate!
      if (cfg.mode === 'waves') {
        for (let px = 0; px < w; px += 2) {
          const yNorm = (px / w) * 2 - 1;
          const intensity = intensityAt(yNorm, cfg);
          if (intensity < 0.01) continue;
          const grad = ctx.createLinearGradient(px, 0, px, h);
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(0.5, `${colorHex}${Math.round(Math.min(1, intensity) * 225).toString(16).padStart(2, '0')}`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(px, 0, 2.5, h);
        }
      }

      // Header text
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        cfg.mode === 'classical-bullets'
          ? 'TARGET PLATE · BULLETS'
          : cfg.mode === 'waves'
            ? 'LIVE WAVE INTENSITY'
            : 'PHOSPHOR BUILDUP SCREEN',
        w / 2,
        22
      );
    };

    const stampDot = (sample: ScreenHitSample, cfg: DSConfig, colorHex: string) => {
      const canvas = screenCanvasRef.current;
      const tex = screenTexRef.current;
      if (!canvas || !tex) return;
      const ctx = canvas.getContext('2d')!;
      const w = canvas.width;
      const h = canvas.height;
      const px = ((sample.yNorm + 1) / 2) * w;
      const py = h * 0.5 + (Math.random() - 0.5) * (h * 0.48);

      const dotColor = cfg.mode === 'classical-bullets' ? '#fbbf24' : colorHex;
      const r = cfg.mode === 'classical-bullets' ? 4.5 : 5.2;

      const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, dotColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();

      // Update live miniature histogram bars along bottom edge of phosphor plate
      const binIdx = Math.max(0, Math.min(79, Math.floor(((sample.yNorm + 1) / 2) * 80)));
      hitBinsRef.current[binIdx] += 1;
      const maxBin = Math.max(1, ...hitBinsRef.current);

      ctx.fillStyle = 'rgba(6, 10, 20, 0.86)';
      ctx.fillRect(0, h - 42, w, 42);
      ctx.fillStyle = dotColor;
      const bw = w / 80;
      for (let i = 0; i < 80; i++) {
        const bh = (hitBinsRef.current[i] / maxBin) * 34;
        if (bh > 0.5) ctx.fillRect(i * bw, h - bh, Math.max(1.5, bw - 0.8), bh);
      }

      tex.needsUpdate = true;
    };

    const addFlash = (pos: THREE.Vector3, colorHex: number, expand = 2.4, maxLife = 0.35) => {
      const group = fxGroupRef.current;
      if (!group) return;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), mat);
      mesh.position.copy(pos);
      group.add(mesh);
      flashesRef.current.push({ mesh, life: 0, maxLife, expand });
    };

    useImperativeHandle(ref, () => ({
      spawnParticle: (sample: ScreenHitSample) => {
        const group = fxGroupRef.current;
        if (!group) return;
        const cfg = configRef.current;
        const col = cfg.mode === 'classical-bullets' ? 0xfbbf24 : new THREE.Color(analysisRef.current.colorHex).getHex();
        const radius = cfg.mode === 'classical-bullets' ? 0.095 : 0.11;

        const mkOrb = (op: number) => {
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(radius, 12, 12),
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: op,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          return orb;
        };

        const meshL = mkOrb(0.95);
        const meshR = mkOrb(0.95);
        meshL.position.set(SOURCE_X + 0.65, BEAM_Y, 0);
        meshR.position.set(SOURCE_X + 0.65, BEAM_Y, 0);
        meshR.visible = false;
        group.add(meshL);
        group.add(meshR);

        const slitHalfSep = cfg.slitSeparation * 0.34;
        const targetZ = sample.yNorm * (SCREEN_WIDTH * 0.48);
        const targetY = BEAM_Y + (Math.random() - 0.5) * 1.1;

        particlesRef.current.push({
          meshL,
          meshR,
          progress: 0,
          sample,
          slitHalfSep,
          targetZ,
          targetY,
          flashedSlit: false,
          landed: false,
        });
      },
      stampInstantHits: (samples: ScreenHitSample[]) => {
        const cfg = configRef.current;
        const hex = analysisRef.current.colorHex;
        samples.forEach((s) => stampDot(s, cfg, hex));
      },
      clearScreen: () => {
        hitBinsRef.current = new Array(80).fill(0);
        const c = screenCanvasRef.current;
        const t = screenTexRef.current;
        if (c && t) {
          paintScreenBase(c.getContext('2d')!, c.width, c.height, configRef.current, analysisRef.current.colorHex);
          t.needsUpdate = true;
        }
      },
      setCameraPreset: (preset: DSCameraPreset) => {
        const p = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

    // Repaint wave-mode screen bands whenever geometry/wavelength/mode changes
    useEffect(() => {
      if (config.mode === 'waves') {
        const c = screenCanvasRef.current;
        const t = screenTexRef.current;
        if (c && t) {
          paintScreenBase(c.getContext('2d')!, c.width, c.height, config, analysis.colorHex);
          t.needsUpdate = true;
        }
      }
    }, [config, analysis.colorHex]);

    // Build Three.js scene once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#060a14');
      scene.fog = new THREE.FogExp2('#060a14', 0.019);

      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 340);

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.copy(CAMERA_TARGETS.iso.pos);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({ antialias: !lowGraphics, powerPreference: 'high-performance' });
      renderer.setPixelRatio(lowGraphics ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !lowGraphics;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      container.appendChild(renderer.domElement);

      const labelRenderer = new CSS2DRenderer();
      labelRenderer.setSize(width, height);
      labelRenderer.domElement.style.position = 'absolute';
      labelRenderer.domElement.style.top = '0';
      labelRenderer.domElement.style.left = '0';
      labelRenderer.domElement.style.pointerEvents = 'none';
      container.appendChild(labelRenderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.copy(CAMERA_TARGETS.iso.target);
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minDistance = 4.0;
      controls.maxDistance = 26;
      controls.addEventListener('start', () => { desiredCamRef.current = null; });
      controlsRef.current = controls;

      // Studio 3D IBL + HDR Selective Bloom + Color Grading + Vignette
      const studioEnv = !lowGraphics ? applyStudioEnvironment(renderer, scene, 0.72) : null;
      const studioComposer: StudioComposerBundle | null = !lowGraphics
        ? createStudioComposer(renderer, scene, camera, width, height, {
            bloomStrength: 0.46,
            bloomRadius: 0.42,
            bloomThreshold: 0.84,
          })
        : null;

      // Studio lighting
      scene.add(new THREE.AmbientLight(0xdbeafe, lowGraphics ? 0.52 : 0.34));
      scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.52));
      const key = new THREE.DirectionalLight(0xffffff, 1.44);
      key.position.set(7, 13, 9);
      key.castShadow = !lowGraphics;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.82);
      rim.position.set(-9, 5, -8);
      scene.add(rim);

      // Optical Breadboard Table (Procedural PBR + Normal + Roughness)
      const boardPBR = createBreadboardPBR(6.2, 3.6);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_W, 0.46, TABLE_D),
        new THREE.MeshPhysicalMaterial({
          map: boardPBR.map,
          normalMap: boardPBR.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: boardPBR.roughnessMap,
          roughness: 0.48,
          metalness: 0.62,
          clearcoat: lowGraphics ? 0 : 0.52,
          clearcoatRoughness: 0.24,
        })
      );
      board.position.set(0, -0.23, 0);
      board.receiveShadow = true;
      scene.add(board);

      const tableBolts = buildInstancedTableBolts(TABLE_W, TABLE_D, 0.015);
      scene.add(tableBolts);

      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 100 : 320, {
        x: TABLE_W,
        y: 5.5,
        z: TABLE_D,
      });
      scene.add(fluxParticles.points);

      const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.88, roughness: 0.24 });
      const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W + 0.16, 0.5, 0.14), trimMat);
      frontTrim.position.set(0, -0.23, TABLE_D / 2);
      scene.add(frontTrim);
      const backTrim = frontTrim.clone();
      backTrim.position.z = -TABLE_D / 2;
      scene.add(backTrim);

      // Vibration-isolation feet
      const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
      [
        [-6.6, 3.6], [6.6, 3.6], [-6.6, -3.6], [6.6, -3.6],
      ].forEach(([fx, fz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.75, 18), footMat);
        leg.position.set(fx, -0.82, fz);
        scene.add(leg);
      });

      // ── 1. Quantum Emitter / Tunable Source (Left) ───────────────────────
      const source = new THREE.Group();
      source.position.set(SOURCE_X, 0, 0);
      const sBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 1.8), trimMat);
      sBase.position.y = 0.12;
      source.add(sBase);
      const sPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, BEAM_Y - 0.55, 20),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 })
      );
      sPost.position.y = 0.24 + (BEAM_Y - 0.55) / 2;
      source.add(sPost);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.58, 1.45, 24),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.28 })
      );
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(-0.1, BEAM_Y, 0);
      barrel.castShadow = true;
      source.add(barrel);

      const apertureMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 2.0,
      });
      const apertureRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 12, 28), apertureMat);
      apertureRing.rotation.y = Math.PI / 2;
      apertureRing.position.set(0.65, BEAM_Y, 0);
      source.add(apertureRing);

      const srcLabel = new CSS2DObject(makeBadge('QUANTUM SOURCE', '495 nm · Electrons'));
      srcLabel.position.set(-0.1, BEAM_Y + 1.05, 0);
      source.add(srcLabel);
      scene.add(source);

      // ── 2. Live GLSL Wave-Interference Ripple Field ──────────────────────
      const waveMat = new THREE.ShaderMaterial({
        vertexShader: WAVE_VERT,
        fragmentShader: WAVE_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uBarrierX: { value: BARRIER_X },
          uSourceX: { value: SOURCE_X + 0.65 },
          uSlitHalfSep: { value: 0.9 },
          uWavenumber: { value: 5.8 },
          uLeftOpen: { value: 1 },
          uRightOpen: { value: 1 },
          uVisibility: { value: 1 },
          uShowWaves: { value: 1 },
          uColor: { value: new THREE.Color('#22d3ee') },
        },
      });
      waveMatRef.current = waveMat;

      const wavePlane = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_X - SOURCE_X - 0.6, 8.2, 1, 1), waveMat);
      wavePlane.rotation.x = -Math.PI / 2;
      wavePlane.position.set((SOURCE_X + 0.65 + SCREEN_X) / 2, BEAM_Y - 0.15, 0);
      scene.add(wavePlane);

      // ── 3. Dynamic Double-Slit Barrier Wall & Movable Aluminum Jaws ──────
      const wallGroup = new THREE.Group();
      wallGroup.position.set(BARRIER_X, 0, 0);
      const wallBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 7.6), trimMat);
      wallBase.position.y = 0.1;
      wallGroup.add(wallBase);

      const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 });
      const jawOuterL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.75, 2.5), wallMat);
      const jawOuterR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.75, 2.5), wallMat);
      const jawCenter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.75, 1.0), wallMat);
      [jawOuterL, jawOuterR, jawCenter].forEach((m) => {
        m.position.y = 1.56;
        m.castShadow = true;
        wallGroup.add(m);
      });

      // Independent sliding red-striped slit shutters (click directly in 3D!)
      const shutterMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.4,
        metalness: 0.5,
      });
      const mkShutter = () => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.9), shutterMat);
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.12, 0.92),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e })
        );
        stripe.position.y = -0.82;
        b.add(stripe);
        return b;
      };
      const shutterL = mkShutter();
      const shutterR = mkShutter();
      wallGroup.add(shutterL);
      wallGroup.add(shutterR);

      // Interactive raycast targets
      const hitMeshes: THREE.Object3D[] = [];
      const addHit = (part: DSInteractivePart, pos: THREE.Vector3, size: THREE.Vector3) => {
        const h = new THREE.Mesh(
          new THREE.BoxGeometry(size.x, size.y, size.z),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        h.position.copy(pos);
        h.userData.dsPart = part;
        wallGroup.add(h);
        hitMeshes.push(h);
        return h;
      };
      const hitL = addHit('slit-left', new THREE.Vector3(0, BEAM_Y, -0.9), new THREE.Vector3(0.9, 2.5, 1.1));
      const hitR = addHit('slit-right', new THREE.Vector3(0, BEAM_Y, 0.9), new THREE.Vector3(0.9, 2.5, 1.1));

      // Which-Slit Laser Sensor Gantry mounted right next to slits
      const sensorGroup = new THREE.Group();
      sensorGroup.position.set(0.55, 3.05, 0);
      const sensorBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.36, 2.9),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
      );
      sensorGroup.add(sensorBody);

      const sensorLedMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        emissive: 0x1e293b,
        emissiveIntensity: 0.3,
      });
      const sensorBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 2.4), sensorLedMat);
      sensorBar.position.y = -0.2;
      sensorGroup.add(sensorBar);

      const sensorBeamMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sensorBeamL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.14, 1.55, 10, 1, true), sensorBeamMat);
      sensorBeamL.position.set(0, -0.95, -0.9);
      sensorGroup.add(sensorBeamL);
      const sensorBeamR = sensorBeamL.clone();
      sensorBeamR.position.z = 0.9;
      sensorGroup.add(sensorBeamR);

      const sensorLabel = new CSS2DObject(makeBadge('WHICH-SLIT SENSOR', 'OFF · Click to toggle', '#94a3b8'));
      sensorLabel.position.set(0, 0.56, 0);
      sensorGroup.add(sensorLabel);

      wallGroup.add(sensorGroup);
      addHit('sensor', new THREE.Vector3(0.55, 3.05, 0), new THREE.Vector3(0.95, 0.9, 3.2));

      const wallLabel = new CSS2DObject(makeBadge('DOUBLE SLIT', 'Click slits to block'));
      wallLabel.position.set(0, 0.35, -3.55);
      wallGroup.add(wallLabel);
      scene.add(wallGroup);

      // ── 4. Tall Phosphor Detector Screen (Right) ─────────────────────────
      const screenGroup = new THREE.Group();
      screenGroup.position.set(SCREEN_X, 0, 0);
      const scrBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, SCREEN_WIDTH + 0.5), trimMat);
      scrBase.position.y = 0.11;
      screenGroup.add(scrBase);

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, SCREEN_HEIGHT + 0.22, SCREEN_WIDTH + 0.22),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.3 })
      );
      frame.position.set(0.12, BEAM_Y + 0.15, 0);
      frame.castShadow = true;
      screenGroup.add(frame);

      const screenCanvas = document.createElement('canvas');
      screenCanvas.width = 512;
      screenCanvas.height = 256;
      paintScreenBase(screenCanvas.getContext('2d')!, 512, 256, configRef.current, analysisRef.current.colorHex);
      screenCanvasRef.current = screenCanvas;

      const screenTex = new THREE.CanvasTexture(screenCanvas);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      screenTexRef.current = screenTex;

      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(SCREEN_WIDTH, SCREEN_HEIGHT),
        new THREE.MeshBasicMaterial({ map: screenTex })
      );
      face.rotation.y = -Math.PI / 2;
      face.position.set(-0.02, BEAM_Y + 0.15, 0);
      screenGroup.add(face);

      const scrLabel = new CSS2DObject(makeBadge('DETECTOR SCREEN', 'Live interference buildup'));
      scrLabel.position.set(0, BEAM_Y + SCREEN_HEIGHT / 2 + 0.6, 0);
      screenGroup.add(scrLabel);
      scene.add(screenGroup);

      // FX group for flying particles & bursts
      const fxGroup = new THREE.Group();
      scene.add(fxGroup);
      fxGroupRef.current = fxGroup;

      // ── Raycast Hover & Direct 3D Clicking ───────────────────────────────
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const getHit = (e: PointerEvent): DSInteractivePart | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        return hits.length > 0 ? (hits[0].object.userData.dsPart as DSInteractivePart) : null;
      };

      const onMove = (e: PointerEvent) => {
        renderer.domElement.style.cursor = getHit(e) ? 'pointer' : 'grab';
      };
      const onDown = (e: PointerEvent) => { downPos = { x: e.clientX, y: e.clientY }; };
      const onUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const hit = getHit(e);
        if (hit) onPartClickRef.current(hit);
      };

      renderer.domElement.addEventListener('pointermove', onMove);
      renderer.domElement.addEventListener('pointerdown', onDown);
      renderer.domElement.addEventListener('pointerup', onUp);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const nw = Math.max(entry.contentRect.width, 280);
          const nh = Math.max(entry.contentRect.height, 260);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
          studioComposer?.setSize(nw, nh);
          labelRenderer.setSize(nw, nh);
        }
      });
      resizeObserver.observe(container);

      // ── 60 FPS Render Loop ───────────────────────────────────────────────
      let rafId = 0;
      let prevTime = performance.now();

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
        const t = now * 0.001;

        const cfg = configRef.current;
        const ana = analysisRef.current;

        if (desiredCamRef.current) {
          camera.position.lerp(desiredCamRef.current.pos, 0.09);
          controls.target.lerp(desiredCamRef.current.target, 0.09);
          if (
            camera.position.distanceTo(desiredCamRef.current.pos) < 0.04 &&
            controls.target.distanceTo(desiredCamRef.current.target) < 0.04
          ) {
            desiredCamRef.current = null;
          }
        }
        controls.update();

        // Physically update slit jaws & shutter positions to match d & a
        const halfSep = cfg.slitSeparation * 0.34;
        const openW = Math.max(0.22, cfg.slitWidth * 0.56);
        const centerW = Math.max(0.18, halfSep * 2 - openW);
        jawCenter.scale.z = centerW;
        const outerEdge = halfSep + openW / 2;
        const outerW = Math.max(0.8, 3.7 - outerEdge);
        jawOuterL.scale.z = outerW / 2.5;
        jawOuterL.position.z = -(outerEdge + outerW / 2);
        jawOuterR.scale.z = outerW / 2.5;
        jawOuterR.position.z = outerEdge + outerW / 2;

        // Shutters drop smoothly to close Left / Right slit
        const leftClosed = cfg.slitMode === 'right';
        const rightClosed = cfg.slitMode === 'left';
        shutterL.position.z = -halfSep;
        shutterR.position.z = halfSep;
        shutterL.scale.z = Math.max(0.45, openW * 1.35);
        shutterR.scale.z = Math.max(0.45, openW * 1.35);
        shutterL.position.y += ((leftClosed ? 1.56 : 3.25) - shutterL.position.y) * Math.min(1, dt * 11);
        shutterR.position.y += ((rightClosed ? 1.56 : 3.25) - shutterR.position.y) * Math.min(1, dt * 11);

        hitL.position.z = -halfSep;
        hitR.position.z = halfSep;

        // Source glow tracks wavelength spectrum
        apertureMat.color.set(ana.colorHex);
        apertureMat.emissive.set(ana.colorHex);
        srcLabel.element.innerHTML = `${
          cfg.mode === 'classical-bullets' ? 'BULLET CANNON' : cfg.particleKind === 'electrons' ? 'ELECTRON GUN' : 'TUNABLE LASER'
        }<div style="font-size:8.5px;font-weight:600;color:${ana.colorHex}">${
          cfg.mode === 'classical-bullets' ? 'Macroscopic' : `${Math.round(cfg.wavelengthNm)} nm`
        }</div>`;

        // Which-slit detector glow + scanning cone
        if (sensorFlashRef.current > 0) sensorFlashRef.current = Math.max(0, sensorFlashRef.current - dt);
        const sensorActive = cfg.mode === 'quantum-particles' && cfg.detectorStrength > 0.04;
        sensorBeamL.position.z = -halfSep;
        sensorBeamR.position.z = halfSep;
        sensorLedMat.color.set(sensorActive ? (sensorFlashRef.current > 0 ? 0x6ee7b7 : 0xfbbf24) : 0x475569);
        sensorLedMat.emissive.set(sensorActive ? (sensorFlashRef.current > 0 ? 0x10b981 : 0xd97706) : 0x1e293b);
        sensorLedMat.emissiveIntensity = sensorActive ? (sensorFlashRef.current > 0 ? 2.5 : 1.0) : 0.25;
        sensorBeamMat.opacity = sensorActive ? (sensorFlashRef.current > 0 ? 0.55 : 0.2 * cfg.detectorStrength) : 0;
        sensorLabel.element.innerHTML = `WHICH-SLIT SENSOR<div style="font-size:8.5px;font-weight:600;color:${
          sensorActive ? '#fbbf24' : '#94a3b8'
        }">${sensorActive ? `ON (${Math.round(cfg.detectorStrength * 100)}%)` : 'OFF · Click to peek'}</div>`;

        // Update GPU GLSL ripple interference plane uniforms
        const showShader =
          showWaveRef.current && cfg.mode !== 'classical-bullets';
        waveMat.uniforms.uTime.value = t;
        waveMat.uniforms.uSlitHalfSep.value = halfSep;
        waveMat.uniforms.uWavenumber.value = 9.5 - ((cfg.wavelengthNm - 400) / 280) * 4.6;
        waveMat.uniforms.uLeftOpen.value = leftClosed ? 0.0 : 1.0;
        waveMat.uniforms.uRightOpen.value = rightClosed ? 0.0 : 1.0;
        waveMat.uniforms.uVisibility.value = cfg.mode === 'waves' ? 1.0 : Math.max(0, 1 - cfg.detectorStrength);
        waveMat.uniforms.uShowWaves.value = showShader ? 1.0 : 0.0;
        waveMat.uniforms.uColor.value.set(ana.colorHex);

        // Animate flying discrete particles
        const parts = particlesRef.current;
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.progress += dt * 0.56;

          if (p.progress < 0.42) {
            const u = p.progress / 0.42;
            const x = SOURCE_X + 0.65 + u * (BARRIER_X - (SOURCE_X + 0.65));
            const targetSlitZ = p.sample.slit === 'left' ? -p.slitHalfSep : p.slitHalfSep;
            p.meshL.position.set(x, BEAM_Y, cfg.mode === 'classical-bullets' ? u * targetSlitZ : -u * p.slitHalfSep * 0.2);
            p.meshL.visible = true;
            p.meshR.visible = false;
          } else if (p.progress < 1.0) {
            const u = (p.progress - 0.42) / 0.58;
            const x = BARRIER_X + u * (SCREEN_X - 0.08 - BARRIER_X);
            const coherentDual =
              cfg.mode === 'quantum-particles' && cfg.slitMode === 'both' && !p.sample.detectedAtSlit;

            if (coherentDual) {
              // Translucent twin superposition wavepackets emerging from BOTH slits
              p.meshL.visible = true;
              p.meshR.visible = true;
              p.meshL.position.set(x, BEAM_Y + u * (p.targetY - BEAM_Y), -p.slitHalfSep + u * (p.targetZ + p.slitHalfSep));
              p.meshR.position.set(x, BEAM_Y + u * (p.targetY - BEAM_Y), p.slitHalfSep + u * (p.targetZ - p.slitHalfSep));
              (p.meshL.material as THREE.MeshBasicMaterial).opacity = 0.56;
              (p.meshR.material as THREE.MeshBasicMaterial).opacity = 0.56;
            } else {
              const startZ = p.sample.slit === 'left' ? -p.slitHalfSep : p.slitHalfSep;
              p.meshL.visible = true;
              p.meshR.visible = false;
              p.meshL.position.set(x, BEAM_Y + u * (p.targetY - BEAM_Y), startZ + u * (p.targetZ - startZ));
              (p.meshL.material as THREE.MeshBasicMaterial).opacity = 0.96;
            }

            if (p.sample.detectedAtSlit && !p.flashedSlit) {
              p.flashedSlit = true;
              sensorFlashRef.current = 0.22;
              const fz = p.sample.slit === 'left' ? -p.slitHalfSep : p.slitHalfSep;
              addFlash(new THREE.Vector3(BARRIER_X + 0.35, BEAM_Y, fz), 0x34d399, 2.2, 0.28);
            }
          } else if (!p.landed) {
            p.landed = true;
            stampDot(p.sample, cfg, ana.colorHex);
            addFlash(
              new THREE.Vector3(SCREEN_X - 0.08, p.targetY, p.targetZ),
              cfg.mode === 'classical-bullets' ? 0xfbbf24 : new THREE.Color(ana.colorHex).getHex(),
              2.4,
              0.3
            );
            onLandRef.current?.(p.sample);
            fxGroup.remove(p.meshL);
            fxGroup.remove(p.meshR);
            p.meshL.geometry.dispose();
            (p.meshL.material as THREE.Material).dispose();
            p.meshR.geometry.dispose();
            (p.meshR.material as THREE.Material).dispose();
            parts.splice(i, 1);
          }
        }

        // Update flash bursts
        const fl = flashesRef.current;
        for (let i = fl.length - 1; i >= 0; i--) {
          const b = fl[i];
          b.life += dt;
          const k = b.life / b.maxLife;
          b.mesh.scale.setScalar(1 + k * b.expand);
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
          if (k >= 1) {
            fxGroup.remove(b.mesh);
            b.mesh.geometry.dispose();
            (b.mesh.material as THREE.Material).dispose();
            fl.splice(i, 1);
          }
        }

        fluxParticles.update(performance.now() * 0.001, 0.22);
        if (studioComposer) {
          studioComposer.render();
        } else {
          renderer.render(scene, camera);
        }
        labelRenderer.render(scene, camera);
      };
      rafId = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointermove', onMove);
        renderer.domElement.removeEventListener('pointerdown', onDown);
        renderer.domElement.removeEventListener('pointerup', onUp);
        controls.dispose();
        studioComposer?.dispose();
        studioEnv?.dispose();
        boardPBR.dispose();
        fluxParticles.dispose();
        tableBolts.geometry.dispose();
        (tableBolts.material as THREE.Material).dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        if (labelRenderer.domElement.parentNode === container) container.removeChild(labelRenderer.domElement);
      };
    }, [lowGraphics]);

    return (
      <div
        ref={containerRef}
        className={`relative w-full h-full min-h-[420px] overflow-hidden rounded-2xl border border-slate-800 bg-[#060a14] ${className}`}
        aria-label="Interactive 3D Double-Slit quantum wave-tank bench"
      />
    );
  }
);

DoubleSlit3DWorkbench.displayName = 'DoubleSlit3DWorkbench';

export default DoubleSlit3DWorkbench;
