import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  computeCavityMetrics,
  createInitialState,
  polarizationLabel,
  stepCavityState,
  type CavityMetrics,
  type CavityParams,
  type CavityState,
} from '../../lib/labs/cavityQedEngine';
import {
  applyStudioEnvironment,
  buildInstancedTableBolts,
  createAmbientFluxParticles,
  createBreadboardPBR,
  createStudioComposer,
  createVolumetricBeamMaterial,
  type StudioComposerBundle,
} from './studioPipeline';

export type CavityCameraPreset = 'iso' | 'atom' | 'top' | 'analyzer';
export type CavityInteractivePart = 'atom' | 'analyzer' | 'mirror';

export interface CavityQed3DHandle {
  resetState: (startExcited?: boolean) => void;
  setCameraPreset: (preset: CavityCameraPreset) => void;
}

interface CavityQed3DWorkbenchProps {
  params: CavityParams;
  paused: boolean;
  onPartClick: (part: CavityInteractivePart) => void;
  onTelemetryTick?: (metrics: CavityMetrics, t: number) => void;
  lowGraphics?: boolean;
  className?: string;
}

const TABLE_W = 15.8;
const TABLE_D = 8.0;
const BEAM_Y = 2.0;
const MIRROR_L_X = -4.2;
const MIRROR_R_BASE_X = 0.8;
const ANALYZER_X = 3.7;
const DETECTOR_X = 6.2;

const CAMERA_TARGETS: Record<CavityCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(-0.2, 5.8, 12.2), target: new THREE.Vector3(0.4, 1.7, 0) },
  atom: { pos: new THREE.Vector3(-1.4, 2.9, 5.0), target: new THREE.Vector3(-1.7, BEAM_Y, 0) },
  top: { pos: new THREE.Vector3(0.4, 15.0, 0.2), target: new THREE.Vector3(0.4, 1.4, 0) },
  analyzer: { pos: new THREE.Vector3(4.6, 3.0, 4.9), target: new THREE.Vector3(4.7, BEAM_Y, 0) },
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
    'box-shadow: 0 4px 14px rgba(0,0,0,0.4)',
  ].join(';');
  el.innerHTML = sub
    ? `${title}<div style="font-size:8.5px;font-weight:600;color:${color}">${sub}</div>`
    : title;
  return el;
}

/** Build a sculpted concave parabolic Fabry-Pérot mirror using LatheGeometry + PBR dielectric coating. */
function buildConcaveMirror(facingRight: boolean) {
  const g = new THREE.Group();
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const r = (i / 14) * 1.18;
    const depth = (r * r) * 0.22;
    pts.push(new THREE.Vector2(r, depth));
  }
  // Back edge & thick housing
  pts.push(new THREE.Vector2(1.22, 0.34));
  pts.push(new THREE.Vector2(1.22, -0.22));
  pts.push(new THREE.Vector2(0.01, -0.22));

  const body = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 40),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.22 })
  );
  body.rotation.z = facingRight ? -Math.PI / 2 : Math.PI / 2;
  body.castShadow = true;
  g.add(body);

  // Reflective concave dielectric inner surface (with subtle IBL iridescence!)
  const innerPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const r = (i / 12) * 1.08;
    innerPts.push(new THREE.Vector2(r, (r * r) * 0.22 + 0.01));
  }
  const dish = new THREE.Mesh(
    new THREE.LatheGeometry(innerPts, 40),
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.42,
      metalness: 0.98,
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      iridescence: 0.5,
      iridescenceIOR: 1.4,
      side: THREE.DoubleSide,
    })
  );
  dish.rotation.z = facingRight ? -Math.PI / 2 : Math.PI / 2;
  g.add(dish);

  // Machined brass piezo collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(1.23, 0.055, 14, 42),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.92, roughness: 0.18 })
  );
  collar.rotation.y = Math.PI / 2;
  g.add(collar);

  return g;
}

/** Build rotatable wire-grid polarizer wheel for output Malus's Law stage. */
function buildAnalyzerWheel() {
  const wheel = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.86, 0.09, 16, 36),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.26 })
  );
  ring.rotation.y = Math.PI / 2;
  wheel.add(ring);

  const glow = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.025, 10, 36),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 1.4 })
  );
  glow.rotation.y = Math.PI / 2;
  wheel.add(glow);

  const wireMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.68 });
  [-0.48, -0.24, 0, 0.24, 0.48].forEach((offset) => {
    const h = 2 * Math.sqrt(Math.max(0.01, 0.72 * 0.72 - offset * offset));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, h, 0.028), wireMat);
    bar.position.z = offset;
    wheel.add(bar);
  });

  const marker = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.2, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  marker.position.y = 0.88;
  wheel.add(marker);

  return wheel;
}

interface LeakParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const WAVE_SEGS = 64;

const CavityQed3DWorkbench = forwardRef<CavityQed3DHandle, CavityQed3DWorkbenchProps>(
  ({ params, paused, onPartClick, onTelemetryTick, lowGraphics = false, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const paramsRef = useRef<CavityParams>(params);
    const pausedRef = useRef<boolean>(paused);
    const onPartClickRef = useRef(onPartClick);
    const onTickRef = useRef(onTelemetryTick);
    const stateRef = useRef<CavityState>(createInitialState(true));

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
    const fxGroupRef = useRef<THREE.Group | null>(null);
    const leaksRef = useRef<LeakParticle[]>([]);

    useEffect(() => { paramsRef.current = params; }, [params]);
    useEffect(() => { pausedRef.current = paused; }, [paused]);
    useEffect(() => { onPartClickRef.current = onPartClick; }, [onPartClick]);
    useEffect(() => { onTickRef.current = onTelemetryTick; }, [onTelemetryTick]);

    useImperativeHandle(ref, () => ({
      resetState: (startExcited = true) => {
        stateRef.current = createInitialState(startExcited);
      },
      setCameraPreset: (preset: CavityCameraPreset) => {
        const p = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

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

      const renderer = new THREE.WebGLRenderer({ antialias: !lowGraphics, powerPreference: 'high-performance', preserveDrawingBuffer: true });
      renderer.setPixelRatio(lowGraphics ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !lowGraphics;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;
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
      controls.minDistance = 3.8;
      controls.maxDistance = 26;
      controls.addEventListener('start', () => { desiredCamRef.current = null; });
      controlsRef.current = controls;

      // Studio 3D IBL (RoomEnvironment softbox reflections across mirrors, brass & posts)
      const studioEnv = !lowGraphics ? applyStudioEnvironment(renderer, scene, 0.72) : null;

      // HDR Selective Bloom + Color Grading + Vignette Composer (Studio 3D mode)
      const studioComposer: StudioComposerBundle | null = !lowGraphics
        ? createStudioComposer(renderer, scene, camera, width, height, {
            bloomStrength: 0.46,
            bloomRadius: 0.42,
            bloomThreshold: 0.84,
          })
        : null;

      // Studio lighting
      scene.add(new THREE.AmbientLight(0xdbeafe, lowGraphics ? 0.55 : 0.35));
      scene.add(new THREE.HemisphereLight(0xfbbf24, 0x0f172a, 0.48));
      const key = new THREE.DirectionalLight(0xffffff, 1.45);
      key.position.set(7, 13, 10);
      key.castShadow = !lowGraphics;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);
      const rimC = new THREE.DirectionalLight(0x22d3ee, 0.82);
      rimC.position.set(-9, 5, -7);
      scene.add(rimC);
      const rimG = new THREE.DirectionalLight(0xf59e0b, 0.56);
      rimG.position.set(8, 4, -7);
      scene.add(rimG);

      // Optical Breadboard Table — Procedural PBR (albedo + normal + roughness maps)
      const boardPBR = createBreadboardPBR(6.2, 3.1);
      const boardMat = new THREE.MeshPhysicalMaterial({
        map: boardPBR.map,
        normalMap: boardPBR.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: boardPBR.roughnessMap,
        roughness: 0.48,
        metalness: 0.62,
        clearcoat: lowGraphics ? 0 : 0.58,
        clearcoatRoughness: 0.22,
        reflectivity: 0.9,
      });
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_W, 0.46, TABLE_D),
        boardMat
      );
      board.position.set(0, -0.23, 0);
      board.receiveShadow = true;
      scene.add(board);

      // Procedural Instancing: 32+ machined stainless hex fasteners in 1 GPU draw call
      const tableBolts = buildInstancedTableBolts(TABLE_W, TABLE_D, 0.015);
      scene.add(tableBolts);

      // GPU Ambient Quantum Flux / Decoherence Dust Particle Shader
      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 120 : 380, {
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

      // Isolation feet
      const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
      [[-6.7, 3.0], [6.7, 3.0], [-6.7, -3.0], [6.7, -3.0]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.75, 18), legMat);
        leg.position.set(lx, -0.82, lz);
        scene.add(leg);
      });

      const hitMeshes: THREE.Object3D[] = [];
      const addHit = (part: CavityInteractivePart, parent: THREE.Object3D, pos: THREE.Vector3, size: THREE.Vector3) => {
        const h = new THREE.Mesh(
          new THREE.BoxGeometry(size.x, size.y, size.z),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        h.position.copy(pos);
        h.userData.cavPart = part;
        parent.add(h);
        hitMeshes.push(h);
      };

      const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });

      // ── 1. Left High-Reflective Concave Mirror ───────────────────────────
      const mirrorLRoot = new THREE.Group();
      mirrorLRoot.position.set(MIRROR_L_X, 0, 0);
      const baseL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.8), trimMat);
      baseL.position.set(0, 0.11, 0);
      mirrorLRoot.add(baseL);
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.0, 16), postMat);
      pL.position.y = 0.65;
      mirrorLRoot.add(pL);
      const mirrorL = buildConcaveMirror(true);
      mirrorL.position.y = BEAM_Y;
      mirrorLRoot.add(mirrorL);
      const lblL = new CSS2DObject(makeBadge('MIRROR M1', '99.99% reflective'));
      lblL.position.set(0, BEAM_Y + 1.65, 0);
      mirrorLRoot.add(lblL);
      scene.add(mirrorLRoot);

      // ── 2. Right Piezo-Tuned Leaky Mirror (Moves with Detuning Δ!) ────────
      const mirrorRRoot = new THREE.Group();
      mirrorRRoot.position.set(MIRROR_R_BASE_X, 0, 0);
      const baseR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.8), trimMat);
      baseR.position.set(0, 0.11, 0);
      mirrorRRoot.add(baseR);
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.0, 16), postMat);
      pR.position.y = 0.65;
      mirrorRRoot.add(pR);
      const mirrorR = buildConcaveMirror(false);
      mirrorR.position.y = BEAM_Y;
      mirrorRRoot.add(mirrorR);
      const lblR = new CSS2DObject(makeBadge('MIRROR M2', 'Leaky (κ) · Piezo', '#fbbf24'));
      lblR.position.set(0, BEAM_Y + 1.65, 0);
      mirrorRRoot.add(lblR);
      scene.add(mirrorRRoot);
      addHit('mirror', mirrorRRoot, new THREE.Vector3(0, BEAM_Y, 0), new THREE.Vector3(1.2, 2.6, 2.4));

      // ── 3. Trapped Two-Level Atom Core (Center of Cavity) ────────────────
      const atomRoot = new THREE.Group();
      atomRoot.position.set((MIRROR_L_X + MIRROR_R_BASE_X) / 2, BEAM_Y, 0);

      const nucleusMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.8,
        roughness: 0.15,
      });
      const nucleus = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 20, 20),
        nucleusMat
      );
      atomRoot.add(nucleus);

      // Ground orbital shell |g⟩ (tight cool cyan)
      const groundShellMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.45,
        wireframe: true,
      });
      const groundShell = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), groundShellMat);
      atomRoot.add(groundShell);

      // Excited orbital shell |e⟩ (swollen blazing amber-gold)
      const excitedShellMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const excitedShell = new THREE.Mesh(new THREE.SphereGeometry(0.76, 20, 20), excitedShellMat);
      atomRoot.add(excitedShell);

      const orbitRing1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.024, 10, 36),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.8 })
      );
      atomRoot.add(orbitRing1);
      const orbitRing2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.024, 10, 36),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.8 })
      );
      orbitRing2.rotation.y = Math.PI / 2;
      atomRoot.add(orbitRing2);

      const atomLabel = new CSS2DObject(makeBadge('TRAPPED ATOM', 'Click to re-excite', '#fbbf24'));
      atomLabel.position.set(0, 1.38, 0);
      atomRoot.add(atomLabel);
      scene.add(atomRoot);
      addHit('atom', atomRoot, new THREE.Vector3(0, 0, 0), new THREE.Vector3(1.5, 1.8, 1.5));

      // ── 4. Live 3D Standing-Wave Cavity Field (rotates with θ_p!) ────────
      const fieldGroup = new THREE.Group();
      fieldGroup.position.set(0, BEAM_Y, 0);

      const wavePosA = new Float32Array((WAVE_SEGS + 1) * 3);
      const waveGeoA = new THREE.BufferGeometry();
      waveGeoA.setAttribute('position', new THREE.BufferAttribute(wavePosA, 3));
      const waveMatA = new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const waveLineA = new THREE.Line(waveGeoA, waveMatA);
      fieldGroup.add(waveLineA);

      const wavePosB = new Float32Array((WAVE_SEGS + 1) * 3);
      const waveGeoB = new THREE.BufferGeometry();
      waveGeoB.setAttribute('position', new THREE.BufferAttribute(wavePosB, 3));
      const waveMatB = new THREE.LineBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const waveLineB = new THREE.Line(waveGeoB, waveMatB);
      fieldGroup.add(waveLineB);

      // Soft volumetric mode envelope cylinder inside cavity
      const modeGlowMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const modeGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4.6, 20, 1, true), modeGlowMat);
      modeGlow.rotation.z = Math.PI / 2;
      modeGlow.position.x = (MIRROR_L_X + MIRROR_R_BASE_X) / 2;
      fieldGroup.add(modeGlow);
      scene.add(fieldGroup);

      // ── 5. Output Polarization Analyzer Wheel (θ_a) & Detector ───────────
      const analyzerRoot = new THREE.Group();
      analyzerRoot.position.set(ANALYZER_X, 0, 0);
      const baseA = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.8), trimMat);
      baseA.position.set(0, 0.11, 0);
      analyzerRoot.add(baseA);
      const pA = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.0, 16), postMat);
      pA.position.y = 0.65;
      analyzerRoot.add(pA);
      const analyzerWheel = buildAnalyzerWheel();
      analyzerWheel.position.y = BEAM_Y;
      analyzerRoot.add(analyzerWheel);
      const aLabel = new CSS2DObject(makeBadge('POLARIZER θa', '0° · Click +45°', '#22d3ee'));
      aLabel.position.set(0, BEAM_Y + 1.45, 0);
      analyzerRoot.add(aLabel);
      scene.add(analyzerRoot);
      addHit('analyzer', analyzerRoot, new THREE.Vector3(0, BEAM_Y, 0), new THREE.Vector3(1.2, 2.2, 2.0));

      // Volumetric Fresnel GLSL Laser Beams (M2 → Analyzer & Analyzer → Detector)
      const leakBeamMat = createVolumetricBeamMaterial(0x38bdf8, 0.65);
      const leakBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, ANALYZER_X - MIRROR_R_BASE_X, 18, 1, true), leakBeamMat);
      leakBeam.rotation.z = Math.PI / 2;
      leakBeam.position.set((MIRROR_R_BASE_X + ANALYZER_X) / 2, BEAM_Y, 0);
      scene.add(leakBeam);

      const transBeamMat = createVolumetricBeamMaterial(0x22d3ee, 0.78);
      const transBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, DETECTOR_X - ANALYZER_X, 18, 1, true), transBeamMat);
      transBeam.rotation.z = Math.PI / 2;
      transBeam.position.set((ANALYZER_X + DETECTOR_X) / 2, BEAM_Y, 0);
      scene.add(transBeam);

      // Output Photodiode Detector
      const det = new THREE.Group();
      det.position.set(DETECTOR_X, 0, 0);
      const baseD = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 1.6), trimMat);
      baseD.position.set(0, 0.11, 0);
      det.add(baseD);
      const pD = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.0, 16), postMat);
      pD.position.y = 0.65;
      det.add(pD);
      const detBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.6, 0.9, 24),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 })
      );
      detBody.rotation.z = Math.PI / 2;
      detBody.position.y = BEAM_Y;
      det.add(detBody);
      const detLedMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 1.5 });
      const detRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 12, 32), detLedMat);
      detRing.rotation.y = Math.PI / 2;
      detRing.position.set(-0.46, BEAM_Y, 0);
      det.add(detRing);
      const dLabel = new CSS2DObject(makeBadge('DETECTOR', '100% pass', '#22d3ee'));
      dLabel.position.set(0, BEAM_Y + 1.15, 0);
      det.add(dLabel);
      scene.add(det);

      // FX group for escaping leakage photons
      const fxGroup = new THREE.Group();
      scene.add(fxGroup);
      fxGroupRef.current = fxGroup;

      // Raycast hover & click
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const findPart = (e: PointerEvent): CavityInteractivePart | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        return hits.length > 0 ? (hits[0].object.userData.cavPart as CavityInteractivePart) : null;
      };

      const onMove = (e: PointerEvent) => { renderer.domElement.style.cursor = findPart(e) ? 'pointer' : 'grab'; };
      const onDown = (e: PointerEvent) => { downPos = { x: e.clientX, y: e.clientY }; };
      const onUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const p = findPart(e);
        if (p) onPartClickRef.current(p);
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

      const upAxis = new THREE.Vector3(0, 1, 0);
      const spawnLeak = (pos: THREE.Vector3, vel: THREE.Vector3, colorHex: number) => {
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        // Velocity-stretched photon light streak (clean crisp motion trail without blurring UI labels!)
        const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.24, 4, 8), mat);
        mesh.position.copy(pos);
        mesh.quaternion.setFromUnitVectors(upAxis, vel.clone().normalize());
        fxGroup.add(mesh);
        leaksRef.current.push({ mesh, vel, life: 0, maxLife: 1.05 });
      };

      // ── 60 FPS Main Render Loop ──────────────────────────────────────────
      let rafId = 0;
      let prevTime = performance.now();
      let lastReportTime = 0;

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
        const tSec = now * 0.001;
        const p = paramsRef.current;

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

        // Advance exact Jaynes-Cummings physics state
        if (!pausedRef.current) {
          stateRef.current = stepCavityState(stateRef.current, p, dt * p.speed);
        }
        const m = computeCavityMetrics(stateRef.current, p);

        if (now - lastReportTime > 90) {
          lastReportTime = now;
          onTickRef.current?.(m, stateRef.current.t);
        }

        // Slide right mirror physically to visualize Detuning Δ!
        const targetMRX = MIRROR_R_BASE_X + p.detuning * 0.28;
        mirrorRRoot.position.x += (targetMRX - mirrorRRoot.position.x) * Math.min(1, dt * 8);
        const cavLeft = MIRROR_L_X + 0.16;
        const cavRight = mirrorRRoot.position.x - 0.16;
        const cavMid = (cavLeft + cavRight) / 2;
        atomRoot.position.x = cavMid;
        modeGlow.position.x = cavMid;
        modeGlow.scale.y = Math.max(0.5, (cavRight - cavLeft) / 4.6);

        // Morph Trapped Atom between |g⟩ (cyan tight) and |e⟩ (gold swollen)
        const pe = m.pExcited;
        const pg = m.pPhoton;
        excitedShell.scale.setScalar(0.52 + pe * 0.72);
        excitedShellMat.opacity = 0.08 + pe * 0.56;
        groundShell.scale.setScalar(0.85 + pg * 0.22);
        nucleusMat.emissiveIntensity = 0.7 + pe * 2.0;
        orbitRing1.rotation.z += dt * (1.2 + pe * 2.8);
        orbitRing1.rotation.x += dt * 0.8;
        orbitRing2.rotation.y += dt * (1.0 + pg * 2.4);
        atomLabel.element.innerHTML = `TRAPPED ATOM<div style="font-size:8.5px;font-weight:600;color:${
          pe > 0.5 ? '#fbbf24' : '#22d3ee'
        }">|e⟩ ${Math.round(pe * 100)}% · Click to excite</div>`;

        // Standing-wave electromagnetic cavity mode rotated to photon polarization θ_p!
        const polRad = ((90 - p.photonPolDeg) * Math.PI) / 180;
        const amp = Math.sqrt(pg) * 0.68;
        const osc = Math.cos(tSec * 9.0);
        const span = Math.max(0.5, cavRight - cavLeft);
        for (let i = 0; i <= WAVE_SEGS; i++) {
          const u = i / WAVE_SEGS;
          const x = cavLeft + u * span;
          const env = Math.sin(u * Math.PI * 4) * amp * osc;
          const envB = Math.sin(u * Math.PI * 4) * amp * -osc;
          const idx = i * 3;
          wavePosA[idx] = x;
          wavePosA[idx + 1] = Math.cos(polRad) * env;
          wavePosA[idx + 2] = Math.sin(polRad) * env;

          wavePosB[idx] = x;
          wavePosB[idx + 1] = Math.cos(polRad) * envB;
          wavePosB[idx + 2] = Math.sin(polRad) * envB;
        }
        waveLineA.geometry.attributes.position.needsUpdate = true;
        waveLineB.geometry.attributes.position.needsUpdate = true;
        waveMatA.opacity = 0.08 + Math.sqrt(pg) * 0.9;
        waveMatB.opacity = 0.04 + Math.sqrt(pg) * 0.5;
        modeGlowMat.opacity = 0.03 + pg * 0.24;

        // Rotate Analyzer Wheel to θ_a
        analyzerWheel.rotation.x += (((90 - p.analyzerDeg) * Math.PI) / 180 - analyzerWheel.rotation.x) * Math.min(1, dt * 10);
        aLabel.element.innerHTML = `POLARIZER θa<div style="font-size:8.5px;font-weight:600;color:#22d3ee">${polarizationLabel(
          p.analyzerDeg
        )} · Click +45°</div>`;

        // Update GPU ambient quantum flux / decoherence dust shader live from γ + κ
        fluxParticles.update(tSec, (p.gamma + p.kappa) * 0.6);

        // Volumetric Fresnel laser beams (M2 → Analyzer & Malus-filtered → Detector)
        const leakStrength = Math.min(1.25, p.kappa * (0.3 + pg * 1.6));
        leakBeamMat.uniforms.uTime.value = tSec;
        leakBeamMat.uniforms.uIntensity.value = 0.14 + leakStrength * 0.95;
        const transStrength = leakStrength * m.malusTransmission;
        transBeamMat.uniforms.uTime.value = tSec;
        transBeamMat.uniforms.uIntensity.value = m.malusTransmission > 0.01 ? 0.1 + transStrength * 1.15 : 0;
        detLedMat.emissiveIntensity = 0.18 + m.malusTransmission * 2.5;
        dLabel.element.innerHTML = `DETECTOR<div style="font-size:8.5px;font-weight:700;color:${
          m.malusTransmission > 0.5 ? '#22d3ee' : m.malusTransmission > 0.05 ? '#fbbf24' : '#fb7185'
        }">${Math.round(m.malusTransmission * 100)}% transmitted</div>`;

        // Spawn realistic mirror-leakage & spontaneous-emission photon streaks
        if (!pausedRef.current && Math.random() < p.kappa * pg * dt * 12) {
          spawnLeak(new THREE.Vector3(cavRight + 0.1, BEAM_Y, 0), new THREE.Vector3(3.8, (Math.random() - 0.5) * 0.32, (Math.random() - 0.5) * 0.32), 0x22d3ee);
        }
        if (!pausedRef.current && Math.random() < p.gamma * pe * dt * 14) {
          const ang = Math.random() * Math.PI * 2;
          spawnLeak(new THREE.Vector3(cavMid, BEAM_Y, 0), new THREE.Vector3(Math.cos(ang) * 1.4, 1.8 + Math.random(), Math.sin(ang) * 2.2), 0xfbbf24);
        }

        // Update leakage photon streaks
        const lks = leaksRef.current;
        for (let i = lks.length - 1; i >= 0; i--) {
          const lk = lks[i];
          lk.life += dt;
          lk.mesh.position.addScaledVector(lk.vel, dt);
          const k = lk.life / lk.maxLife;
          (lk.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
          if (k >= 1) {
            fxGroup.remove(lk.mesh);
            lk.mesh.geometry.dispose();
            (lk.mesh.material as THREE.Material).dispose();
            lks.splice(i, 1);
          }
        }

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
        aria-label="Interactive 3D Cavity QED and photon polarization bench"
      />
    );
  }
);

CavityQed3DWorkbench.displayName = 'CavityQed3DWorkbench';

export default CavityQed3DWorkbench;
