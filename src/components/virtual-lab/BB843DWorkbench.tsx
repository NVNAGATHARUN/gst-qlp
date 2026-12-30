import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  polarizationAngleDeg,
  type BB84Config,
  type BB84Round,
} from '../../lib/labs/bb84Engine';
import {
  applyStudioEnvironment,
  buildInstancedTableBolts,
  createAmbientFluxParticles,
  createBreadboardPBR,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

export type BB84CameraPreset = 'iso' | 'top' | 'eve' | 'alice';
export type BB84InteractivePart = 'eve' | 'alice' | 'bob';

export interface BB843DHandle {
  spawnPhoton: (round: BB84Round) => void;
  setCameraPreset: (preset: BB84CameraPreset) => void;
}

interface BB843DWorkbenchProps {
  config: BB84Config;
  lastRound: BB84Round | null;
  onPartClick: (part: BB84InteractivePart) => void;
  onRoundComplete?: (round: BB84Round) => void;
  lowGraphics?: boolean;
  className?: string;
}

const TABLE_W = 16.0;
const TABLE_D = 7.8;
const BEAM_Y = 1.9;
const ALICE_X = -5.7;
const EVE_X = 0.0;
const BOB_X = 5.7;

const CAMERA_TARGETS: Record<BB84CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(0, 6.2, 13.0), target: new THREE.Vector3(0, 1.55, 0) },
  top: { pos: new THREE.Vector3(0, 15.6, 0.25), target: new THREE.Vector3(0, 1.2, 0) },
  eve: { pos: new THREE.Vector3(0.4, 3.6, 5.2), target: new THREE.Vector3(EVE_X, BEAM_Y, 0) },
  alice: { pos: new THREE.Vector3(ALICE_X + 2.8, 3.2, 4.6), target: new THREE.Vector3(ALICE_X + 0.5, BEAM_Y, 0) },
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
      ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#070b14'; ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.2)'; ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6.2, 3.0);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build a precision rotating wire-grid polarizer wheel aligned to the X beam axis. */
function buildPolarizerWheel(accentHex: number) {
  const wheel = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.09, 16, 36),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 })
  );
  ring.rotation.y = Math.PI / 2;
  wheel.add(ring);

  const glowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.025, 10, 36),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.5,
    })
  );
  glowRing.rotation.y = Math.PI / 2;
  wheel.add(glowRing);

  // Parallel optical wire-grid slits visually showing exact polarization tilt!
  const wireMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.65 });
  [-0.36, -0.18, 0, 0.18, 0.36].forEach((offset) => {
    const h = 2 * Math.sqrt(Math.max(0.01, 0.56 * 0.56 - offset * offset));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, h, 0.026), wireMat);
    bar.position.z = offset;
    wheel.add(bar);
  });

  // Top marker tab
  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.18, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  tab.position.y = 0.72;
  wheel.add(tab);

  return wheel;
}

/** Build a glowing polarized photon orb carrying a visible double-headed tilt vector! */
function makePolarizedPhoton(angleDeg: number, colorHex: number): {
  root: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  arrowGroup: THREE.Group;
  barMat: THREE.MeshBasicMaterial;
} {
  const root = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), coreMat);
  root.add(core);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  root.add(halo);

  // Rotating polarization axis bar + dual arrowheads
  const arrowGroup = new THREE.Group();
  const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.86, 8), barMat);
  arrowGroup.add(bar);

  const tipGeo = new THREE.ConeGeometry(0.075, 0.16, 10);
  const tipTop = new THREE.Mesh(tipGeo, barMat);
  tipTop.position.y = 0.45;
  arrowGroup.add(tipTop);
  const tipBot = new THREE.Mesh(tipGeo, barMat);
  tipBot.rotation.z = Math.PI;
  tipBot.position.y = -0.45;
  arrowGroup.add(tipBot);

  // 0° = horizontal (along Z), 90° = vertical (along Y)
  arrowGroup.rotation.x = ((90 - angleDeg) * Math.PI) / 180;
  root.add(arrowGroup);

  return { root, coreMat, arrowGroup, barMat };
}

interface ActivePhoton {
  root: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  arrowGroup: THREE.Group;
  barMat: THREE.MeshBasicMaterial;
  round: BB84Round;
  progress: number;
  eveFlashed: boolean;
  finished: boolean;
}

interface PulseBurst {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  expand: number;
}

const BB843DWorkbench = forwardRef<BB843DHandle, BB843DWorkbenchProps>(
  ({ config, lastRound, onPartClick, onRoundComplete, lowGraphics = false, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const configRef = useRef<BB84Config>(config);
    const lastRoundRef = useRef<BB84Round | null>(lastRound);
    const onPartClickRef = useRef(onPartClick);
    const onCompleteRef = useRef(onRoundComplete);

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
    const fxGroupRef = useRef<THREE.Group | null>(null);
    const photonsRef = useRef<ActivePhoton[]>([]);
    const burstsRef = useRef<PulseBurst[]>([]);
    const eveFlashRef = useRef(0);
    const bobFlashRef = useRef<{ timer: number; color: number }>({ timer: 0, color: 0x10b981 });
    const siftPulseRef = useRef(0);

    useEffect(() => { configRef.current = config; }, [config]);
    useEffect(() => { lastRoundRef.current = lastRound; }, [lastRound]);
    useEffect(() => { onPartClickRef.current = onPartClick; }, [onPartClick]);
    useEffect(() => { onCompleteRef.current = onRoundComplete; }, [onRoundComplete]);

    const addBurst = (pos: THREE.Vector3, colorHex: number, expand = 2.6, maxLife = 0.42) => {
      const group = fxGroupRef.current;
      if (!group) return;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), mat);
      mesh.position.copy(pos);
      group.add(mesh);
      burstsRef.current.push({ mesh, life: 0, maxLife, expand });
    };

    useImperativeHandle(ref, () => ({
      spawnPhoton: (round: BB84Round) => {
        const group = fxGroupRef.current;
        if (!group) return;
        const p = makePolarizedPhoton(round.aliceAngleDeg, 0x22d3ee);
        p.root.position.set(ALICE_X + 0.7, BEAM_Y, 0);
        group.add(p.root);

        photonsRef.current.push({
          ...p,
          round,
          progress: 0,
          eveFlashed: false,
          finished: false,
        });
      },
      setCameraPreset: (preset: BB84CameraPreset) => {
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
      controls.minDistance = 4.2;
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
      key.position.set(7, 14, 10);
      key.castShadow = !lowGraphics;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x22d3ee, 0.8);
      rim.position.set(-10, 5, -7);
      scene.add(rim);
      const rimR = new THREE.DirectionalLight(0xf43f5e, 0.48);
      rimR.position.set(8, 4, -7);
      scene.add(rimR);

      // Optical breadboard table (Procedural PBR + Normal + Roughness)
      const boardPBR = createBreadboardPBR(6.4, 3.1);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_W, 0.46, TABLE_D),
        new THREE.MeshPhysicalMaterial({
          map: boardPBR.map,
          normalMap: boardPBR.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: boardPBR.roughnessMap,
          roughness: 0.48,
          metalness: 0.62,
          clearcoat: lowGraphics ? 0 : 0.54,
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

      // Corner vibration-isolation feet
      const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
      [[-6.8, 3.0], [6.8, 3.0], [-6.8, -3.0], [6.8, -3.0]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.75, 18), legMat);
        leg.position.set(lx, -0.82, lz);
        scene.add(leg);
      });

      // ── Quantum Optical Fiber Channel (Translucent Glass Tube) ───────────
      const fiberTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, BOB_X - ALICE_X - 1.2, 20, 1, true),
        new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.14,
          roughness: 0.1,
          clearcoat: 1.0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      fiberTube.rotation.z = Math.PI / 2;
      fiberTube.position.set(0, BEAM_Y, 0);
      scene.add(fiberTube);

      // Fiber center guide beam
      const coreLine = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, BOB_X - ALICE_X - 1.2, 8),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending })
      );
      coreLine.rotation.z = Math.PI / 2;
      coreLine.position.set(0, BEAM_Y, 0);
      scene.add(coreLine);

      // Public Classical Channel (dashed line running behind fiber for sifting!)
      const classicalMat = new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 0.3,
        gapSize: 0.22,
        transparent: true,
        opacity: 0.55,
      });
      const classicalLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(ALICE_X, 0.55, -2.0),
          new THREE.Vector3(BOB_X, 0.55, -2.0),
        ]),
        classicalMat
      );
      classicalLine.computeLineDistances();
      scene.add(classicalLine);

      const classLabel = new CSS2DObject(makeBadge('PUBLIC CLASSICAL CHANNEL', 'Basis sifting only (+ / ×)', '#94a3b8'));
      classLabel.position.set(0, 0.95, -2.0);
      scene.add(classLabel);

      // Interactive raycast targets
      const hitMeshes: THREE.Object3D[] = [];
      const addHit = (part: BB84InteractivePart, pos: THREE.Vector3, size: THREE.Vector3) => {
        const h = new THREE.Mesh(
          new THREE.BoxGeometry(size.x, size.y, size.z),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        h.position.copy(pos);
        h.userData.bbPart = part;
        scene.add(h);
        hitMeshes.push(h);
      };

      // ── 1. ALICE Station (Left, Cyan) ────────────────────────────────────
      const alice = new THREE.Group();
      alice.position.set(ALICE_X, 0, 0);
      const aBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 2.3), trimMat);
      aBase.position.y = 0.12;
      alice.add(aBase);

      const aBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.35, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 })
      );
      aBody.position.set(-0.55, BEAM_Y - 0.15, 0);
      aBody.castShadow = true;
      alice.add(aBody);

      const aPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 1.0, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 })
      );
      aPost.position.set(0.5, 0.72, 0);
      alice.add(aPost);

      const aliceWheel = buildPolarizerWheel(0x22d3ee);
      aliceWheel.position.set(0.5, BEAM_Y, 0);
      alice.add(aliceWheel);

      const aliceLabel = new CSS2DObject(makeBadge('ALICE (SENDER)', 'Click to toggle basis', '#22d3ee'));
      aliceLabel.position.set(0.1, BEAM_Y + 1.45, 0);
      alice.add(aliceLabel);
      scene.add(alice);
      addHit('alice', new THREE.Vector3(ALICE_X + 0.3, BEAM_Y, 0), new THREE.Vector3(1.8, 2.6, 2.2));

      // ── 2. EVE Eavesdropper Gantry (Center, Removable Crimson!) ──────────
      const eveRoot = new THREE.Group();
      eveRoot.position.set(EVE_X, 0, 0);

      const eveGantry = new THREE.Group();
      eveGantry.position.set(0, BEAM_Y, 0);

      const eveBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.15, 1.55),
        new THREE.MeshStandardMaterial({
          color: 0x1e1118,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.35,
          metalness: 0.75,
          roughness: 0.3,
        })
      );
      eveBox.position.y = 0.92;
      eveBox.castShadow = true;
      eveGantry.add(eveBox);

      const eveWheel = buildPolarizerWheel(0xf43f5e);
      eveGantry.add(eveWheel);

      const eveBeaconMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        emissive: 0x1e293b,
        emissiveIntensity: 0.3,
      });
      const eveBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), eveBeaconMat);
      eveBeacon.position.y = 1.62;
      eveGantry.add(eveBeacon);

      const eveLabel = new CSS2DObject(makeBadge('EVE (SPY)', 'OFF · Click to insert', '#94a3b8'));
      eveLabel.position.set(0, 2.25, 0);
      eveGantry.add(eveLabel);

      eveRoot.add(eveGantry);
      scene.add(eveRoot);
      addHit('eve', new THREE.Vector3(EVE_X, BEAM_Y + 0.6, 0), new THREE.Vector3(1.8, 3.2, 2.0));

      // ── 3. BOB Station (Right, Emerald) ──────────────────────────────────
      const bob = new THREE.Group();
      bob.position.set(BOB_X, 0, 0);
      const bBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 2.4), trimMat);
      bBase.position.y = 0.12;
      bob.add(bBase);

      const bPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 1.0, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 })
      );
      bPost.position.set(-0.55, 0.72, 0);
      bob.add(bPost);

      const bobWheel = buildPolarizerWheel(0x10b981);
      bobWheel.position.set(-0.55, BEAM_Y, 0);
      bob.add(bobWheel);

      const bBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.45, 1.5),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 })
      );
      bBody.position.set(0.55, BEAM_Y - 0.1, 0);
      bBody.castShadow = true;
      bob.add(bBody);

      const bobDomeMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.8,
      });
      const bobDome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), bobDomeMat);
      bobDome.position.set(0.55, BEAM_Y + 0.78, 0);
      bob.add(bobDome);

      const bobLabel = new CSS2DObject(makeBadge('BOB (RECEIVER)', 'Click to toggle basis', '#34d399'));
      bobLabel.position.set(0.0, BEAM_Y + 1.45, 0);
      bob.add(bobLabel);
      scene.add(bob);
      addHit('bob', new THREE.Vector3(BOB_X - 0.2, BEAM_Y, 0), new THREE.Vector3(2.0, 2.6, 2.2));

      // Dynamic FX group
      const fxGroup = new THREE.Group();
      scene.add(fxGroup);
      fxGroupRef.current = fxGroup;

      // Raycast hover & click
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const findPart = (e: PointerEvent): BB84InteractivePart | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        return hits.length > 0 ? (hits[0].object.userData.bbPart as BB84InteractivePart) : null;
      };

      const onMove = (e: PointerEvent) => {
        renderer.domElement.style.cursor = findPart(e) ? 'pointer' : 'grab';
      };
      const onDown = (e: PointerEvent) => { downPos = { x: e.clientX, y: e.clientY }; };
      const onUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const part = findPart(e);
        if (part) onPartClickRef.current(part);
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

      // ── 60 FPS Main Render Loop ──────────────────────────────────────────
      let rafId = 0;
      let prevTime = performance.now();

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;

        const cfg = configRef.current;
        const last = lastRoundRef.current;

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

        // Rotate Alice & Bob polarizer wheels smoothly to active basis/angle
        const aliceTargetDeg = cfg.aliceManual
          ? polarizationAngleDeg(cfg.aliceBasis, cfg.aliceBit)
          : last
            ? last.aliceAngleDeg
            : 0;
        aliceWheel.rotation.x += (((90 - aliceTargetDeg) * Math.PI) / 180 - aliceWheel.rotation.x) * Math.min(1, dt * 10);
        aliceLabel.element.innerHTML = `ALICE (SENDER)<div style="font-size:8.5px;font-weight:600;color:#22d3ee">Basis ${
          cfg.aliceManual ? cfg.aliceBasis : last?.aliceBasis ?? '+'
        } · bit ${cfg.aliceManual ? cfg.aliceBit : last?.aliceBit ?? 0}</div>`;

        const bobBasisNow = cfg.bobManual ? cfg.bobBasis : last?.bobBasis ?? '+';
        const bobTargetDeg = bobBasisNow === '+' ? 0 : 45;
        bobWheel.rotation.x += (((90 - bobTargetDeg) * Math.PI) / 180 - bobWheel.rotation.x) * Math.min(1, dt * 10);
        bobLabel.element.innerHTML = `BOB (RECEIVER)<div style="font-size:8.5px;font-weight:600;color:#34d399">Analyzer ${bobBasisNow}</div>`;

        // Smooth Eve gantry drop onto fiber when interceptRate > 0!
        const eveOn = cfg.eveInterceptRate > 0.01;
        eveGantry.position.y += ((eveOn ? BEAM_Y : BEAM_Y + 2.35) - eveGantry.position.y) * Math.min(1, dt * 9);
        if (last?.eveBasis) {
          const eDeg = last.eveBasis === '+' ? 0 : 45;
          eveWheel.rotation.x += (((90 - eDeg) * Math.PI) / 180 - eveWheel.rotation.x) * Math.min(1, dt * 12);
        }

        if (eveFlashRef.current > 0) eveFlashRef.current = Math.max(0, eveFlashRef.current - dt);
        eveBeaconMat.color.set(eveOn ? (eveFlashRef.current > 0 ? 0xfda4af : 0xf43f5e) : 0x475569);
        eveBeaconMat.emissive.set(eveOn ? 0xe11d48 : 0x1e293b);
        eveBeaconMat.emissiveIntensity = eveOn ? (eveFlashRef.current > 0 ? 3.0 : 1.0 + 0.4 * Math.sin(now * 0.008)) : 0.2;
        eveLabel.element.innerHTML = `EVE (EAVESDROPPER)<div style="font-size:8.5px;font-weight:600;color:${
          eveOn ? '#fb7185' : '#94a3b8'
        }">${eveOn ? `ON (${Math.round(cfg.eveInterceptRate * 100)}%) · Click` : 'OFF · Click to spy'}</div>`;

        if (bobFlashRef.current.timer > 0) {
          bobFlashRef.current.timer = Math.max(0, bobFlashRef.current.timer - dt);
          bobDomeMat.color.set(bobFlashRef.current.color);
          bobDomeMat.emissive.set(bobFlashRef.current.color);
          bobDomeMat.emissiveIntensity = 2.6;
        } else {
          bobDomeMat.color.set(0x10b981);
          bobDomeMat.emissive.set(0x10b981);
          bobDomeMat.emissiveIntensity = 0.65;
        }

        if (siftPulseRef.current > 0) {
          siftPulseRef.current = Math.max(0, siftPulseRef.current - dt);
          classicalMat.color.set(0x22d3ee);
          classicalMat.opacity = 0.95;
        } else {
          classicalMat.color.set(0x94a3b8);
          classicalMat.opacity = 0.45;
        }

        // Update flying polarized photons!
        const photons = photonsRef.current;
        for (let i = photons.length - 1; i >= 0; i--) {
          const p = photons[i];
          p.progress += dt * 0.65;
          const x = ALICE_X + 0.7 + p.progress * (BOB_X - 0.55 - (ALICE_X + 0.7));
          p.root.position.set(x, BEAM_Y, 0);

          // Dramatic Eve intercept flash & arrow twist at center!
          if (p.round.eveIntercepted && !p.eveFlashed && x >= EVE_X) {
            p.eveFlashed = true;
            eveFlashRef.current = 0.25;
            addBurst(new THREE.Vector3(EVE_X, BEAM_Y, 0), 0xf43f5e, 2.5, 0.36);

            if (p.round.eveWrongBasis) {
              // Visibly rotate the photon polarization arrow to Eve's WRONG basis!
              p.arrowGroup.rotation.x = ((90 - p.round.photonAngleToBobDeg) * Math.PI) / 180;
              p.coreMat.color.set(0xfb7185);
              p.barMat.color.set(0xfda4af);
            }
          }

          if (p.progress >= 1 && !p.finished) {
            p.finished = true;
            const col = p.round.isError
              ? 0xf43f5e
              : p.round.basisMatched
                ? 0x10b981
                : 0x64748b;
            bobFlashRef.current = { timer: 0.28, color: col };
            if (p.round.basisMatched) siftPulseRef.current = 0.22;
            addBurst(new THREE.Vector3(BOB_X - 0.3, BEAM_Y, 0), col, 2.6, 0.38);
            onCompleteRef.current?.(p.round);

            fxGroup.remove(p.root);
            p.root.traverse((obj: any) => {
              if (obj.geometry) obj.geometry.dispose();
              if (obj.material) obj.material.dispose();
            });
            photons.splice(i, 1);
          }
        }

        // Update flash bursts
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

        fluxParticles.update(performance.now() * 0.001, 0.14 + configRef.current.eveInterceptRate * 0.95);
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
        aria-label="Interactive 3D BB84 Quantum Key Distribution optical bench"
      />
    );
  }
);

BB843DWorkbench.displayName = 'BB843DWorkbench';

export default BB843DWorkbench;
