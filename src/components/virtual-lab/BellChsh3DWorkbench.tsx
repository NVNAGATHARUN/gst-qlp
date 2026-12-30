import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  BELL_STATE_META,
  type BellConfig,
  type BellPairSample,
} from '../../lib/labs/bellChshEngine';
import {
  applyStudioEnvironment,
  buildInstancedTableBolts,
  createAmbientFluxParticles,
  createBreadboardPBR,
  createStudioComposer,
  createVolumetricBeamMaterial,
  type StudioComposerBundle,
} from './studioPipeline';

export type BellCameraPreset = 'iso' | 'top' | 'crystal' | 'alice' | 'bob';
export type BellInteractivePart = 'crystal' | 'alice' | 'bob';

export interface BellChsh3DHandle {
  spawnPair: (sample: BellPairSample) => void;
  setCameraPreset: (preset: BellCameraPreset) => void;
}

interface BellChsh3DWorkbenchProps {
  config: BellConfig;
  onPartClick: (part: BellInteractivePart) => void;
  onPairMeasured?: (sample: BellPairSample) => void;
  lowGraphics?: boolean;
  className?: string;
}

const TABLE_W = 16.4;
const TABLE_D = 8.4;
const BEAM_Y = 1.95;
const ALICE_X = -5.8;
const BOB_X = 5.8;

const CAMERA_TARGETS: Record<BellCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(0, 6.2, 13.0), target: new THREE.Vector3(0, 1.6, 0) },
  top: { pos: new THREE.Vector3(0, 15.6, 0.25), target: new THREE.Vector3(0, 1.2, 0) },
  crystal: { pos: new THREE.Vector3(1.8, 3.3, 4.6), target: new THREE.Vector3(0, BEAM_Y, 0) },
  alice: { pos: new THREE.Vector3(ALICE_X + 3.0, 3.2, 4.8), target: new THREE.Vector3(ALICE_X, BEAM_Y, 0) },
  bob: { pos: new THREE.Vector3(BOB_X - 3.0, 3.2, 4.8), target: new THREE.Vector3(BOB_X, BEAM_Y, 0) },
};

function makeBadge(title: string, sub?: string, color = '#a78bfa'): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: Inter, system-ui, -apple-system, sans-serif',
    'font-size: 9.5px',
    'font-weight: 700',
    'letter-spacing: 0.05em',
    'color: #f1f5f9',
    'background: rgba(8, 12, 24, 0.88)',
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

function createBreadboardTex(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111624';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, size, 1);
  }
  const step = 32;
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.075)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }
  for (let x = step / 2; x < size; x += step) {
    for (let y = step / 2; y < size; y += step) {
      ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#070a12'; ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.2)'; ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6.4, 3.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProtractorTex(accent: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.85;
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const major = deg % 45 === 0;
    const r0 = major ? 94 : 105;
    ctx.strokeStyle = major ? '#fbbf24' : accent;
    ctx.lineWidth = major ? 3.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * 114, cy + Math.sin(rad) * 114);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface FlyingEntangledPair {
  orbA: THREE.Mesh;
  orbB: THREE.Mesh;
  tetherLine: THREE.Line;
  tetherPos: Float32Array;
  sample: BellPairSample;
  progress: number;
  measured: boolean;
}

interface StarBurst {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  expand: number;
}

const TETHER_SEGS = 36;

const BellChsh3DWorkbench = forwardRef<BellChsh3DHandle, BellChsh3DWorkbenchProps>(
  ({ config, onPartClick, onPairMeasured, lowGraphics = false, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const configRef = useRef<BellConfig>(config);
    const onPartClickRef = useRef(onPartClick);
    const onMeasuredRef = useRef(onPairMeasured);

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
    const fxGroupRef = useRef<THREE.Group | null>(null);
    const pairsRef = useRef<FlyingEntangledPair[]>([]);
    const burstsRef = useRef<StarBurst[]>([]);

    const flashARef = useRef<{ t: number; color: number; up: boolean }>({ t: 0, color: 0x22d3ee, up: true });
    const flashBRef = useRef<{ t: number; color: number; up: boolean }>({ t: 0, color: 0xfb7185, up: true });
    const coincFlashRef = useRef<{ t: number; color: number }>({ t: 0, color: 0x10b981 });

    useEffect(() => { configRef.current = config; }, [config]);
    useEffect(() => { onPartClickRef.current = onPartClick; }, [onPartClick]);
    useEffect(() => { onMeasuredRef.current = onPairMeasured; }, [onPairMeasured]);

    const addBurst = (pos: THREE.Vector3, colorHex: number, expand = 2.8, maxLife = 0.44) => {
      const group = fxGroupRef.current;
      if (!group) return;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), mat);
      mesh.position.copy(pos);
      group.add(mesh);
      burstsRef.current.push({ mesh, life: 0, maxLife, expand });
    };

    const mkPhoton = (colorHex: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), mat);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 12),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      orb.add(halo);
      return orb;
    };

    useImperativeHandle(ref, () => ({
      spawnPair: (sample: BellPairSample) => {
        const group = fxGroupRef.current;
        if (!group) return;
        const isCl = configRef.current.physicsMode === 'classical';
        const orbA = mkPhoton(isCl ? 0xfbbf24 : 0x22d3ee);
        const orbB = mkPhoton(isCl ? 0xfbbf24 : 0xf472b6);
        orbA.position.set(0, BEAM_Y, 0);
        orbB.position.set(0, BEAM_Y, 0);
        group.add(orbA);
        group.add(orbB);

        // Glowing entanglement correlation tether linking Alice & Bob!
        const tetherPos = new Float32Array((TETHER_SEGS + 1) * 3);
        const tetherGeo = new THREE.BufferGeometry();
        tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPos, 3));
        const tetherMat = new THREE.LineBasicMaterial({
          color: isCl ? 0xf59e0b : 0xa78bfa,
          transparent: true,
          opacity: isCl ? 0.25 : 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const tetherLine = new THREE.Line(tetherGeo, tetherMat);
        group.add(tetherLine);

        addBurst(new THREE.Vector3(0, BEAM_Y, 0), isCl ? 0xf59e0b : 0xa78bfa, 2.0, 0.28);

        pairsRef.current.push({
          orbA,
          orbB,
          tetherLine,
          tetherPos,
          sample,
          progress: 0,
          measured: false,
        });
      },
      setCameraPreset: (preset: BellCameraPreset) => {
        const p = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#060913');
      scene.fog = new THREE.FogExp2('#060913', 0.018);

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
      renderer.toneMappingExposure = 1.22;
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
            bloomStrength: 0.48,
            bloomRadius: 0.44,
            bloomThreshold: 0.83,
          })
        : null;

      // Studio 3-point + violet/cyan/rose lighting
      scene.add(new THREE.AmbientLight(0xe0e7ff, lowGraphics ? 0.52 : 0.34));
      scene.add(new THREE.HemisphereLight(0xa78bfa, 0x0f172a, 0.52));
      const key = new THREE.DirectionalLight(0xffffff, 1.44);
      key.position.set(6, 14, 10);
      key.castShadow = !lowGraphics;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);
      const rimL = new THREE.DirectionalLight(0x22d3ee, 0.88);
      rimL.position.set(-10, 5, -6);
      scene.add(rimL);
      const rimR = new THREE.DirectionalLight(0xf472b6, 0.82);
      rimR.position.set(10, 5, -6);
      scene.add(rimR);

      // Optical Breadboard Table (Procedural PBR + Normal + Roughness)
      const boardPBR = createBreadboardPBR(6.4, 3.2);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_W, 0.46, TABLE_D),
        new THREE.MeshPhysicalMaterial({
          map: boardPBR.map,
          normalMap: boardPBR.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: boardPBR.roughnessMap,
          roughness: 0.46,
          metalness: 0.64,
          clearcoat: lowGraphics ? 0 : 0.58,
          clearcoatRoughness: 0.22,
        })
      );
      board.position.set(0, -0.23, 0);
      board.receiveShadow = true;
      scene.add(board);

      const tableBolts = buildInstancedTableBolts(TABLE_W, TABLE_D, 0.015);
      scene.add(tableBolts);

      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 110 : 360, {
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
      [[-7.0, 3.2], [7.0, 3.2], [-7.0, -3.2], [7.0, -3.2]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.75, 18), legMat);
        leg.position.set(lx, -0.82, lz);
        scene.add(leg);
      });

      // Dual Vacuum Glass Channels (Crystal → Alice & Crystal → Bob)
      const tubeGeo = new THREE.CylinderGeometry(0.28, 0.28, BOB_X - 1.3, 20, 1, true);
      const tubeMat = new THREE.MeshPhysicalMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.12,
        roughness: 0.1,
        clearcoat: 1,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const tubeL = new THREE.Mesh(tubeGeo, tubeMat);
      tubeL.rotation.z = Math.PI / 2;
      tubeL.position.set(ALICE_X / 2 - 0.15, BEAM_Y, 0);
      scene.add(tubeL);
      const tubeR = new THREE.Mesh(tubeGeo, tubeMat);
      tubeR.rotation.z = Math.PI / 2;
      tubeR.position.set(BOB_X / 2 + 0.15, BEAM_Y, 0);
      scene.add(tubeR);

      // Rear Coincidence Bridge Arc (Classical comparison channel!)
      const arcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(ALICE_X, 0.65, -2.2),
        new THREE.Vector3(0, 3.9, -3.2),
        new THREE.Vector3(BOB_X, 0.65, -2.2)
      );
      const arcMat = new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
      });
      const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 48, 0.045, 8, false), arcMat);
      scene.add(arcMesh);

      const coincLabel = new CSS2DObject(makeBadge('COINCIDENCE COUNTER', 'Classical link (no FTL)', '#10b981'));
      coincLabel.position.set(0, 3.65, -3.1);
      scene.add(coincLabel);

      // Interactive raycast targets
      const hitMeshes: THREE.Object3D[] = [];
      const addHit = (part: BellInteractivePart, pos: THREE.Vector3, size: THREE.Vector3) => {
        const h = new THREE.Mesh(
          new THREE.BoxGeometry(size.x, size.y, size.z),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        h.position.copy(pos);
        h.userData.bellPart = part;
        scene.add(h);
        hitMeshes.push(h);
      };

      // ── 1. Center SPDC Entanglement BBO Crystal ──────────────────────────
      const crystalRoot = new THREE.Group();
      const cBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.24, 28), trimMat);
      cBase.position.y = 0.12;
      crystalRoot.add(cBase);

      const cPed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 1.15, 20),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.24 })
      );
      cPed.position.y = 0.78;
      crystalRoot.add(cPed);

      // Rear pump laser tower
      const pumpTower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 1.1, 20),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.28 })
      );
      pumpTower.rotation.x = Math.PI / 2;
      pumpTower.position.set(0, BEAM_Y, 2.55);
      crystalRoot.add(pumpTower);
      const pumpBeamMat = createVolumetricBeamMaterial(0xc084fc, 1.05);
      const pumpBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 2.1, 18, 1, true),
        pumpBeamMat
      );
      pumpBeam.rotation.x = Math.PI / 2;
      pumpBeam.position.set(0, BEAM_Y, 1.35);
      crystalRoot.add(pumpBeam);

      // Spinning BBO Crystal Core
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0xa78bfa,
        emissive: 0x7c3aed,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.78,
        roughness: 0.06,
        metalness: 0.15,
        clearcoat: 1.0,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), crystalMat);
      crystal.position.y = BEAM_Y;
      crystalRoot.add(crystal);

      const crystalWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.76, 0)),
        new THREE.LineBasicMaterial({ color: 0xe9d5ff, transparent: true, opacity: 0.85 })
      );
      crystal.add(crystalWire);

      // Counter-rotating gimbal rings
      const gimbalMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.9,
        metalness: 0.8,
        roughness: 0.2,
      });
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.035, 12, 40), gimbalMat);
      ring1.position.y = BEAM_Y;
      crystalRoot.add(ring1);
      const ring2 = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.025, 12, 40),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.75 })
      );
      ring2.position.y = BEAM_Y;
      ring2.rotation.y = Math.PI / 2;
      crystalRoot.add(ring2);

      const crystalLabel = new CSS2DObject(makeBadge('SPDC CRYSTAL · |Φ⁺⟩', 'Click to cycle Bell state'));
      crystalLabel.position.set(0, BEAM_Y + 1.58, 0);
      crystalRoot.add(crystalLabel);
      scene.add(crystalRoot);
      addHit('crystal', new THREE.Vector3(0, BEAM_Y, 0), new THREE.Vector3(2.2, 2.8, 2.2));

      // ── 2. Alice & Bob Rotating Analyzer Stations ────────────────────────
      const buildAnalyzer = (x: number, accentHex: number, accentStr: string, name: string, part: BellInteractivePart) => {
        const root = new THREE.Group();
        root.position.set(x, 0, 0);

        const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 2.6), trimMat);
        base.position.y = 0.12;
        root.add(base);

        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.18, 1.05, 16),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 })
        );
        post.position.y = 0.72;
        root.add(post);

        const protractor = new THREE.Mesh(
          new THREE.PlaneGeometry(3.15, 3.15),
          new THREE.MeshBasicMaterial({
            map: createProtractorTex(accentStr),
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        protractor.rotation.y = Math.PI / 2;
        protractor.position.set(x < 0 ? 0.55 : -0.55, BEAM_Y, 0);
        root.add(protractor);

        const rotor = new THREE.Group();
        rotor.position.set(0, BEAM_Y, 0);

        const frameRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.95, 0.085, 16, 36),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 })
        );
        frameRing.rotation.y = Math.PI / 2;
        rotor.add(frameRing);

        // Glowing axis pointer needle
        const needle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, 1.72, 10),
          new THREE.MeshBasicMaterial({ color: accentHex })
        );
        rotor.add(needle);

        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(0.12, 0.28, 12),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        tip.position.y = 0.92;
        rotor.add(tip);

        // Dual APD Detector Pods (+ / −)
        const podUpMat = new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x06b6d4,
          emissiveIntensity: 0.4,
        });
        const podUp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), podUpMat);
        podUp.position.y = 1.2;
        rotor.add(podUp);

        const podDnMat = new THREE.MeshStandardMaterial({
          color: 0xfb7185,
          emissive: 0xe11d48,
          emissiveIntensity: 0.4,
        });
        const podDn = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), podDnMat);
        podDn.position.y = -1.2;
        rotor.add(podDn);

        root.add(rotor);

        const label = new CSS2DObject(makeBadge(name, '0° · Click +45°', accentStr));
        label.position.set(0, BEAM_Y + 1.85, 0);
        root.add(label);

        scene.add(root);
        addHit(part, new THREE.Vector3(x, BEAM_Y, 0), new THREE.Vector3(2.0, 3.0, 2.4));

        return { rotor, podUpMat, podDnMat, label };
      };

      const alice = buildAnalyzer(ALICE_X, 0x22d3ee, '#22d3ee', 'ALICE', 'alice');
      const bob = buildAnalyzer(BOB_X, 0xf472b6, '#f472b6', 'BOB', 'bob');

      // FX group for entangled pairs & bursts
      const fxGroup = new THREE.Group();
      scene.add(fxGroup);
      fxGroupRef.current = fxGroup;

      // Raycasting hover & click
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const findPart = (e: PointerEvent): BellInteractivePart | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        return hits.length > 0 ? (hits[0].object.userData.bellPart as BellInteractivePart) : null;
      };

      const onMove = (e: PointerEvent) => {
        renderer.domElement.style.cursor = findPart(e) ? 'pointer' : 'grab';
      };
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

      // ── 60 FPS Main Animation Loop ───────────────────────────────────────
      let rafId = 0;
      let prevTime = performance.now();

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
        const t = now * 0.001;
        const cfg = configRef.current;
        const isCl = cfg.physicsMode === 'classical';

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

        // Animate SPDC BBO crystal & rings proportionally to visibility V
        const spinRate = isCl ? 0.4 : 0.7 + cfg.visibility * 1.1;
        crystal.rotation.y += dt * spinRate;
        crystal.rotation.x = Math.sin(t * 1.4) * 0.22;
        ring1.rotation.z += dt * spinRate * 0.85;
        ring1.rotation.x = Math.cos(t * 0.9) * 0.35;
        ring2.rotation.x -= dt * spinRate * 0.7;

        const cColor = isCl ? 0xf59e0b : cfg.visibility > 0.707 ? 0xa78bfa : 0x64748b;
        crystalMat.color.set(cColor);
        crystalMat.emissive.set(isCl ? 0xd97706 : 0x7c3aed);
        crystalMat.emissiveIntensity = isCl ? 0.65 : 0.45 + cfg.visibility * 1.4;
        crystalLabel.element.innerHTML = `${
          isCl ? 'CLASSICAL SOURCE' : `SPDC · ${BELL_STATE_META[cfg.bellState].ket}`
        }<div style="font-size:8.5px;font-weight:600;color:${
          isCl ? '#fbbf24' : cfg.visibility > 0.707 ? '#c4b5fd' : '#94a3b8'
        }">${isCl ? 'Hidden instructions' : `V = ${Math.round(cfg.visibility * 100)}% · Click to switch`}</div>`;

        // Rotate Alice & Bob analyzers smoothly to exact θA / θB
        const targetRotA = -(cfg.angleA * Math.PI) / 180;
        const targetRotB = -(cfg.angleB * Math.PI) / 180;
        alice.rotor.rotation.x += (targetRotA - alice.rotor.rotation.x) * Math.min(1, dt * 10);
        bob.rotor.rotation.x += (targetRotB - bob.rotor.rotation.x) * Math.min(1, dt * 10);
        alice.label.element.innerHTML = `ALICE<div style="font-size:8.5px;font-weight:600;color:#22d3ee">θA = ${Math.round(
          cfg.angleA
        )}° · Click +45°</div>`;
        bob.label.element.innerHTML = `BOB<div style="font-size:8.5px;font-weight:600;color:#f472b6">θB = ${Math.round(
          cfg.angleB
        )}° · Click +45°</div>`;

        // Detector flashes
        if (flashARef.current.t > 0) {
          flashARef.current.t = Math.max(0, flashARef.current.t - dt);
          alice.podUpMat.emissiveIntensity = flashARef.current.up ? 3.0 : 0.25;
          alice.podDnMat.emissiveIntensity = !flashARef.current.up ? 3.0 : 0.25;
        } else {
          alice.podUpMat.emissiveIntensity = 0.35;
          alice.podDnMat.emissiveIntensity = 0.35;
        }

        if (flashBRef.current.t > 0) {
          flashBRef.current.t = Math.max(0, flashBRef.current.t - dt);
          bob.podUpMat.emissiveIntensity = flashBRef.current.up ? 3.0 : 0.25;
          bob.podDnMat.emissiveIntensity = !flashBRef.current.up ? 3.0 : 0.25;
        } else {
          bob.podUpMat.emissiveIntensity = 0.35;
          bob.podDnMat.emissiveIntensity = 0.35;
        }

        if (coincFlashRef.current.t > 0) {
          coincFlashRef.current.t = Math.max(0, coincFlashRef.current.t - dt);
          arcMat.color.set(coincFlashRef.current.color);
          arcMat.opacity = 0.95;
        } else {
          arcMat.color.set(0x64748b);
          arcMat.opacity = 0.35;
        }

        // Update flying entangled pairs + dynamic sinusoidal tether ribbon!
        const pairs = pairsRef.current;
        for (let i = pairs.length - 1; i >= 0; i--) {
          const p = pairs[i];
          p.progress += dt * 0.72;
          const xA = p.progress * ALICE_X;
          const xB = p.progress * BOB_X;
          p.orbA.position.set(xA, BEAM_Y, 0);
          p.orbB.position.set(xB, BEAM_Y, 0);

          // Animate glowing wave tether linking Alice & Bob photons across space
          const amp = isCl ? 0.04 : 0.16 * cfg.visibility;
          const pos = p.tetherPos;
          for (let s = 0; s <= TETHER_SEGS; s++) {
            const u = s / TETHER_SEGS;
            const lx = xA + u * (xB - xA);
            const env = Math.sin(u * Math.PI);
            const wave = Math.sin(u * Math.PI * 5 - t * 14) * amp * env;
            const idx = s * 3;
            pos[idx] = lx;
            pos[idx + 1] = BEAM_Y + wave;
            pos[idx + 2] = Math.cos(u * Math.PI * 5 - t * 14) * amp * 0.4 * env;
          }
          p.tetherLine.geometry.attributes.position.needsUpdate = true;

          if (p.progress >= 1 && !p.measured) {
            p.measured = true;
            const aUp = p.sample.aliceOutcome === 1;
            const bUp = p.sample.bobOutcome === 1;
            const colA = aUp ? 0x22d3ee : 0xfb7185;
            const colB = bUp ? 0x22d3ee : 0xfb7185;
            flashARef.current = { t: 0.28, color: colA, up: aUp };
            flashBRef.current = { t: 0.28, color: colB, up: bUp };
            coincFlashRef.current = { t: 0.3, color: p.sample.same ? 0x10b981 : 0xfbbf24 };

            addBurst(new THREE.Vector3(ALICE_X, BEAM_Y, 0), colA, 3.0, 0.42);
            addBurst(new THREE.Vector3(BOB_X, BEAM_Y, 0), colB, 3.0, 0.42);
            onMeasuredRef.current?.(p.sample);

            fxGroup.remove(p.orbA);
            fxGroup.remove(p.orbB);
            fxGroup.remove(p.tetherLine);
            p.orbA.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
            p.orbB.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
            p.tetherLine.geometry.dispose();
            (p.tetherLine.material as THREE.Material).dispose();
            pairs.splice(i, 1);
          }
        }

        // Update bursts
        const bs = burstsRef.current;
        for (let i = bs.length - 1; i >= 0; i--) {
          const b = bs[i];
          b.life += dt;
          const k = b.life / b.maxLife;
          b.mesh.scale.setScalar(1 + k * b.expand);
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
          if (k >= 1) {
            fxGroup.remove(b.mesh);
            b.mesh.geometry.dispose();
            (b.mesh.material as THREE.Material).dispose();
            bs.splice(i, 1);
          }
        }

        pumpBeamMat.uniforms.uTime.value = performance.now() * 0.001;
        fluxParticles.update(performance.now() * 0.001, 0.12 + (1 - configRef.current.visibility) * 1.1);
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
        className={`relative w-full h-full min-h-[420px] overflow-hidden rounded-2xl border border-slate-800 bg-[#060913] ${className}`}
        aria-label="Interactive 3D Bell Inequality and CHSH entanglement bench"
      />
    );
  }
);

BellChsh3DWorkbench.displayName = 'BellChsh3DWorkbench';

export default BellChsh3DWorkbench;
