import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  formatAxisLabel,
  type MagnetStage,
  type AtomTrajectoryResult,
  type StageAnalysis,
} from '../../lib/labs/sternGerlachEngine';
import {
  applyStudioEnvironment,
  buildInstancedTableBolts,
  createAmbientFluxParticles,
  createBreadboardPBR,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

export type CameraPreset = 'iso' | 'front' | 'top' | 'side' | 'focus';
export type PhysicsMode = 'quantum' | 'classical';

export interface SternGerlach3DHandle {
  spawnAtom: (trajectory: AtomTrajectoryResult) => void;
  clearHits: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
}

interface SternGerlach3DWorkbenchProps {
  stages: MagnetStage[];
  stageAnalyses: StageAnalysis[];
  selectedStageId: string | null;
  physicsMode: PhysicsMode;
  showBeamPaths: boolean;
  onSelectStage: (id: string | null) => void;
  onCycleBlocker?: (id: string) => void;
  onAtomHit?: (arm: 'up' | 'down', reachedScreen: boolean) => void;
  lowGraphics?: boolean;
  className?: string;
}

const RAIL_LENGTH = 15.8;
const OVEN_X = -6.7;
const COLLIMATOR_X = -5.4;
const SCREEN_X = 6.7;
const BEAM_Y = 2.05;
const MAX_SLOTS = 4;

/** Evenly spaced X coordinates for 1..N magnets along the optical rail. */
function getStagePositions(count: number): number[] {
  if (count === 0) return [];
  if (count === 1) return [0];
  if (count === 2) return [-2.1, 2.2];
  if (count === 3) return [-3.3, 0.2, 3.6];
  return [-3.9, -1.25, 1.4, 4.05];
}

function makeBadge(text: string, sub?: string, color = '#38bdf8'): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: Inter, system-ui, -apple-system, sans-serif',
    'font-size: 9.5px',
    'font-weight: 700',
    'letter-spacing: 0.05em',
    'color: #f1f5f9',
    'background: rgba(9, 14, 26, 0.88)',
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
    ? `${text}<div style="font-size:8.5px;font-weight:600;color:${color}">${sub}</div>`
    : text;
  return el;
}

/** Procedural brushed anodized M6 optical breadboard texture. */
function createBreadboardTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141a29';
  ctx.fillRect(0, 0, size, size);

  // Brushed aluminum horizontal grain
  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, size, 1);
  }

  // Tinkercad-style crisp precision CAD grid
  const step = 32;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.075)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // M6 tapped mounting holes
  for (let x = step / 2; x < size; x += step) {
    for (let y = step / 2; y < size; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#090d16';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 4.4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148,163,184,0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6.2, 2.8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp engraved pole label texture ("N" / "S") for magnet faces. */
function createPoleLabelTexture(letter: 'N' | 'S', bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 74px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Precision brass-style degree protractor texture mounted around each magnet. */
function createProtractorTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 116, 0, Math.PI * 2);
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const major = deg % 45 === 0;
    const r0 = major ? 98 : 108;
    const r1 = 116;
    ctx.strokeStyle = major ? 'rgba(251, 191, 36, 0.78)' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build a smooth glowing volumetric beam tube between two points. */
function makeBeamSegment(
  a: THREE.Vector3,
  b: THREE.Vector3,
  colorHex: number,
  radius = 0.045,
  opacity = 0.45
): THREE.Group {
  const g = new THREE.Group();
  const delta = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, delta.length());
  const dir = delta.clone().normalize();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, len, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: Math.min(1, opacity * 1.45),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  core.position.copy(mid);
  core.quaternion.copy(quat);
  g.add(core);

  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.7, radius * 1.7, len, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: opacity * 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.copy(mid);
  halo.quaternion.copy(quat);
  g.add(halo);

  return g;
}

/** Cleanly dispose all geometries/materials inside a Three.js Object3D subtree. */
function disposeObject(obj: THREE.Object3D) {
  obj.traverse((child: any) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m: any) => m.dispose());
      else child.material.dispose();
    }
  });
}

interface ActiveAtom {
  root: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  spinArrow: THREE.ArrowHelper;
  trajectory: AtomTrajectoryResult;
  x: number;
  y: number;
  z: number;
  speed: number;
  targetY: number;
  targetZ: number;
  stageX: number[];
  lastPassedStage: number;
  classicalOffset: number; // used when physicsMode === 'classical'
  colorState: 'super' | 'up' | 'down' | 'classical';
  dead: boolean;
}

interface Spark {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

const CAMERA_TARGETS: Record<Exclude<CameraPreset, 'focus'>, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(-0.6, 5.9, 13.6), target: new THREE.Vector3(0, 1.85, 0) },
  front: { pos: new THREE.Vector3(0, 2.55, 15.2), target: new THREE.Vector3(0, 2.0, 0) },
  top: { pos: new THREE.Vector3(0, 16.4, 0.25), target: new THREE.Vector3(0, 0.5, 0) },
  side: { pos: new THREE.Vector3(14.5, 3.6, 3.8), target: new THREE.Vector3(0, 1.9, 0) },
};

const SternGerlach3DWorkbench = forwardRef<SternGerlach3DHandle, SternGerlach3DWorkbenchProps>(
  (
    {
      stages,
      stageAnalyses,
      selectedStageId,
      physicsMode,
      showBeamPaths,
      onSelectStage,
      onCycleBlocker,
      onAtomHit,
      lowGraphics = false,
      className = '',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const stagesRef = useRef<MagnetStage[]>(stages);
    const analysesRef = useRef<StageAnalysis[]>(stageAnalyses);
    const selectedIdRef = useRef<string | null>(selectedStageId);
    const physicsModeRef = useRef<PhysicsMode>(physicsMode);
    const showBeamRef = useRef<boolean>(showBeamPaths);
    const onSelectRef = useRef(onSelectStage);
    const onCycleRef = useRef(onCycleBlocker);
    const onHitRef = useRef(onAtomHit);

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const magnetGroupRef = useRef<THREE.Group | null>(null);
    const beamGroupRef = useRef<THREE.Group | null>(null);
    const atomGroupRef = useRef<THREE.Group | null>(null);
    const magnetEntriesRef = useRef<
      Map<
        string,
        {
          root: THREE.Group;
          rotor: THREE.Group;
          selectionRing: THREE.Mesh;
          blockerUp: THREE.Mesh;
          blockerDown: THREE.Mesh;
          hitMesh: THREE.Mesh;
          labelObj: CSS2DObject;
        }
      >
    >(new Map());
    const activeAtomsRef = useRef<ActiveAtom[]>([]);
    const sparksRef = useRef<Spark[]>([]);
    const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const screenTexRef = useRef<THREE.CanvasTexture | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
    const hoveredStageRef = useRef<string | null>(null);
    const hitBinsRef = useRef<{ up: number; down: number; classical: number[] }>({
      up: 0,
      down: 0,
      classical: new Array(24).fill(0),
    });

    useEffect(() => { stagesRef.current = stages; }, [stages]);
    useEffect(() => { analysesRef.current = stageAnalyses; }, [stageAnalyses]);
    useEffect(() => { selectedIdRef.current = selectedStageId; }, [selectedStageId]);
    useEffect(() => { physicsModeRef.current = physicsMode; }, [physicsMode]);
    useEffect(() => { showBeamRef.current = showBeamPaths; }, [showBeamPaths]);
    useEffect(() => { onSelectRef.current = onSelectStage; }, [onSelectStage]);
    useEffect(() => { onCycleRef.current = onCycleBlocker; }, [onCycleBlocker]);
    useEffect(() => { onHitRef.current = onAtomHit; }, [onAtomHit]);

    const paintDetectorBase = (ctx: CanvasRenderingContext2D, w: number, h: number, mode: PhysicsMode) => {
      ctx.fillStyle = '#070c17';
      ctx.fillRect(0, 0, w, h);

      // Subtle calibration grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.13)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo((w * i) / 8, 0);
        ctx.lineTo((w * i) / 8, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, (h * i) / 8);
        ctx.lineTo(w, (h * i) / 8);
        ctx.stroke();
      }

      // Crosshairs
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w / 2, 22);
      ctx.lineTo(w / 2, h - 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(18, h / 2);
      ctx.lineTo(w - 18, h / 2);
      ctx.stroke();

      // Mode title on top edge of phosphor glass
      ctx.fillStyle = mode === 'classical' ? 'rgba(251, 191, 36, 0.9)' : 'rgba(56, 189, 248, 0.9)';
      ctx.font = 'bold 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(mode === 'classical' ? 'CLASSICAL SMEAR (1922)' : 'PHOSPHOR DETECTOR', w / 2, 22);

      ctx.font = '600 11px Inter, sans-serif';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.fillText('+ SPIN', w / 2, 42);
      ctx.fillStyle = 'rgba(251, 113, 133, 0.85)';
      ctx.fillText('− SPIN', w / 2, h - 14);
    };

    const drawDetectorHit = (arm: 'up' | 'down', axisAngleDeg: number, classicalOffset?: number) => {
      const canvas = screenCanvasRef.current;
      const tex = screenTexRef.current;
      if (!canvas || !tex) return;
      const ctx = canvas.getContext('2d')!;
      const w = canvas.width;
      const h = canvas.height;
      const rad = (axisAngleDeg * Math.PI) / 180;

      if (physicsModeRef.current === 'classical') {
        const offset = classicalOffset ?? (Math.random() * 2 - 1);
        const r = offset * 84;
        const spread = (Math.random() - 0.5) * 16;
        const px = w / 2 + Math.sin(rad) * r + Math.cos(rad) * spread;
        const py = h / 2 - Math.cos(rad) * r + Math.sin(rad) * spread;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, 9);
        grad.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
        grad.addColorStop(0.5, 'rgba(251, 191, 36, 0.55)');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();
        tex.needsUpdate = true;
        return;
      }

      const sign = arm === 'up' ? 1 : -1;
      const r = 74 + (Math.random() - 0.5) * 13;
      const spread = (Math.random() - 0.5) * 18;
      const px = w / 2 + Math.sin(rad) * sign * r + Math.cos(rad) * spread;
      const py = h / 2 - Math.cos(rad) * sign * r + Math.sin(rad) * spread;

      const grad = ctx.createRadialGradient(px, py, 0, px, py, 9);
      if (arm === 'up') {
        hitBinsRef.current.up += 1;
        grad.addColorStop(0, 'rgba(207, 250, 254, 0.98)');
        grad.addColorStop(0.42, 'rgba(34, 211, 238, 0.65)');
        grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      } else {
        hitBinsRef.current.down += 1;
        grad.addColorStop(0, 'rgba(255, 228, 230, 0.98)');
        grad.addColorStop(0.42, 'rgba(251, 113, 133, 0.65)');
        grad.addColorStop(1, 'rgba(251, 113, 133, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fill();

      // Draw compact live histogram bar on the right rim of the detector plate
      const total = Math.max(1, hitBinsRef.current.up + hitBinsRef.current.down);
      ctx.fillStyle = 'rgba(7, 12, 23, 0.9)';
      ctx.fillRect(w - 22, 46, 16, h - 92);
      const upBar = Math.round((hitBinsRef.current.up / total) * 58);
      const dnBar = Math.round((hitBinsRef.current.down / total) * 58);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(w - 19, h / 2 - 12 - upBar, 10, upBar);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(w - 19, h / 2 + 12, 10, dnBar);

      tex.needsUpdate = true;
    };

    const spawnSpark = (x: number, y: number, z: number, colorHex = 0xfbbf24) => {
      const group = atomGroupRef.current;
      if (!group) return;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), mat);
      mesh.position.set(x, y, z);
      group.add(mesh);
      sparksRef.current.push({ mesh, life: 0, maxLife: 0.36 });
    };

    useImperativeHandle(ref, () => ({
      spawnAtom: (trajectory: AtomTrajectoryResult) => {
        const group = atomGroupRef.current;
        if (!group) return;

        const root = new THREE.Group();
        const isClassical = physicsModeRef.current === 'classical';
        const baseColor = isClassical ? 0xfbbf24 : 0xc4b5fd;

        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 14, 14),
          new THREE.MeshStandardMaterial({
            color: baseColor,
            emissive: isClassical ? 0xd97706 : 0x7c3aed,
            emissiveIntensity: 1.5,
            roughness: 0.18,
            metalness: 0.28,
          })
        );
        root.add(core);

        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 12, 12),
          new THREE.MeshBasicMaterial({
            color: baseColor,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        root.add(halo);

        // Mini glowing 3D magnetic spin dipole vector arrow inside each atom!
        const randDir = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        const spinArrow = new THREE.ArrowHelper(randDir, new THREE.Vector3(0, 0, 0), 0.34, isClassical ? 0xfde68a : 0xe9d5ff, 0.11, 0.08);
        root.add(spinArrow);

        const jitterY = (Math.random() - 0.5) * 0.06;
        const jitterZ = (Math.random() - 0.5) * 0.06;
        root.position.set(OVEN_X + 0.9, BEAM_Y + jitterY, jitterZ);
        group.add(root);

        const stageX = getStagePositions(stagesRef.current.length);
        activeAtomsRef.current.push({
          root,
          core,
          halo,
          spinArrow,
          trajectory,
          x: root.position.x,
          y: root.position.y,
          z: root.position.z,
          speed: 5.5 + Math.random() * 0.6,
          targetY: BEAM_Y,
          targetZ: 0,
          stageX,
          lastPassedStage: -1,
          classicalOffset: Math.random() * 2 - 1,
          colorState: isClassical ? 'classical' : 'super',
          dead: false,
        });
      },
      clearHits: () => {
        hitBinsRef.current = { up: 0, down: 0, classical: new Array(24).fill(0) };
        const canvas = screenCanvasRef.current;
        const tex = screenTexRef.current;
        if (canvas && tex) {
          paintDetectorBase(canvas.getContext('2d')!, canvas.width, canvas.height, physicsModeRef.current);
          tex.needsUpdate = true;
        }
      },
      setCameraPreset: (preset: CameraPreset) => {
        if (preset === 'focus') {
          const idx = stagesRef.current.findIndex((s) => s.id === selectedIdRef.current);
          const posArr = getStagePositions(stagesRef.current.length);
          const focusX = idx >= 0 ? posArr[idx] : 0;
          desiredCamRef.current = {
            pos: new THREE.Vector3(focusX + 2.8, BEAM_Y + 1.8, 4.9),
            target: new THREE.Vector3(focusX, BEAM_Y, 0),
          };
          return;
        }
        const p = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

    // Repaint detector header cleanly when switching Quantum ↔ Classical
    useEffect(() => {
      hitBinsRef.current = { up: 0, down: 0, classical: new Array(24).fill(0) };
      const canvas = screenCanvasRef.current;
      const tex = screenTexRef.current;
      if (canvas && tex) {
        paintDetectorBase(canvas.getContext('2d')!, canvas.width, canvas.height, physicsMode);
        tex.needsUpdate = true;
      }
    }, [physicsMode]);

    // Build Three.js studio scene once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#070b15');
      scene.fog = new THREE.FogExp2('#070b15', 0.02);

      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 340);

      const camera = new THREE.PerspectiveCamera(39, width / height, 0.1, 100);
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
      controls.addEventListener('start', () => {
        desiredCamRef.current = null;
      });
      controlsRef.current = controls;

      // Studio 3D IBL + HDR Selective Bloom + Color Grading + Vignette
      const studioEnv = !lowGraphics ? applyStudioEnvironment(renderer, scene, 0.72) : null;
      const studioComposer: StudioComposerBundle | null = !lowGraphics
        ? createStudioComposer(renderer, scene, camera, width, height, {
            bloomStrength: 0.44,
            bloomRadius: 0.4,
            bloomThreshold: 0.85,
          })
        : null;

      // Studio lighting
      scene.add(new THREE.AmbientLight(0xdbeafe, lowGraphics ? 0.52 : 0.36));
      scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.54));

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.48);
      keyLight.position.set(8, 14, 10);
      keyLight.castShadow = !lowGraphics;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      keyLight.shadow.camera.left = -10;
      keyLight.shadow.camera.right = 10;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -10;
      scene.add(keyLight);

      const rimCool = new THREE.DirectionalLight(0x22d3ee, 0.82);
      rimCool.position.set(-10, 6, -8);
      scene.add(rimCool);

      const rimWarm = new THREE.DirectionalLight(0xf59e0b, 0.38);
      rimWarm.position.set(-7, 3.5, 6);
      scene.add(rimWarm);

      // ── Optical Breadboard Bench (Procedural PBR + Normal + Roughness) ───
      const boardW = RAIL_LENGTH + 1.8;
      const boardD = 7.0;
      const boardPBR = createBreadboardPBR(6.4, 2.8);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(boardW, 0.44, boardD),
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
      board.position.set(0, -0.22, 0);
      board.receiveShadow = true;
      scene.add(board);

      const tableBolts = buildInstancedTableBolts(boardW, boardD, 0.015);
      scene.add(tableBolts);

      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 100 : 320, {
        x: boardW,
        y: 5.5,
        z: boardD,
      });
      scene.add(fluxParticles.points);

      const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.88, roughness: 0.24 });
      const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(RAIL_LENGTH + 1.9, 0.48, 0.14), trimMat);
      frontTrim.position.set(0, -0.22, 3.54);
      scene.add(frontTrim);
      const backTrim = frontTrim.clone();
      backTrim.position.z = -3.54;
      scene.add(backTrim);

      // Vibration-isolation feet
      const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.25 });
      [
        [-6.8, 2.7],
        [6.8, 2.7],
        [-6.8, -2.7],
        [6.8, -2.7],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.75, 18), legMat);
        leg.position.set(lx, -0.82, lz);
        scene.add(leg);
      });

      // Machined dovetail optical rail
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(RAIL_LENGTH, 0.16, 1.48),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.68, roughness: 0.34 })
      );
      rail.position.set(0, 0.08, 0);
      rail.receiveShadow = true;
      scene.add(rail);

      // Reference beam axis line
      const axisGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(OVEN_X + 0.85, BEAM_Y, 0),
        new THREE.Vector3(SCREEN_X - 0.15, BEAM_Y, 0),
      ]);
      const axisLine = new THREE.Line(
        axisGeo,
        new THREE.LineDashedMaterial({ color: 0x6366f1, dashSize: 0.24, gapSize: 0.18, transparent: true, opacity: 0.38 })
      );
      axisLine.computeLineDistances();
      scene.add(axisLine);

      // ── Silver Atom Effusion Oven (Left) ─────────────────────────────────
      const oven = new THREE.Group();
      oven.position.set(OVEN_X, 0, 0);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });

      const ovenBase = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.22, 1.65), trimMat);
      ovenBase.position.y = 0.27;
      oven.add(ovenBase);

      const ovenPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.25, 20), postMat);
      ovenPost.position.y = 0.94;
      oven.add(ovenPost);

      const ovenBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.66, 0.7, 1.38, 28),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.3 })
      );
      ovenBody.rotation.z = Math.PI / 2;
      ovenBody.position.set(-0.14, BEAM_Y, 0);
      ovenBody.castShadow = true;
      oven.add(ovenBody);

      // Glowing heater coil rings
      const coilMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.55,
        roughness: 0.25,
      });
      [-0.46, -0.14, 0.18].forEach((ox) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.045, 10, 28), coilMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(ox, BEAM_Y, 0);
        oven.add(ring);
      });

      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.34, 0.44, 20),
        postMat
      );
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.set(0.72, BEAM_Y, 0);
      oven.add(nozzle);

      const ovenLabel = new CSS2DObject(makeBadge('SILVER OVEN', 'Ag atoms · 1000°C', '#fbbf24'));
      ovenLabel.position.set(-0.12, BEAM_Y + 1.18, 0);
      oven.add(ovenLabel);
      scene.add(oven);

      // ── Collimating Slit Baffle ──────────────────────────────────────────
      const slit = new THREE.Group();
      slit.position.set(COLLIMATOR_X, 0, 0);
      const slitBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 1.55), trimMat);
      slitBase.position.y = 0.25;
      slit.add(slitBase);
      const slitTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 1.15), trimMat);
      slitTop.position.set(0, BEAM_Y + 0.5, 0);
      slit.add(slitTop);
      const slitBot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.48, 1.15), trimMat);
      slitBot.position.set(0, BEAM_Y - 0.88, 0);
      slit.add(slitBot);
      const slitLabel = new CSS2DObject(makeLabelSmall('SLIT'));
      slitLabel.position.set(0, BEAM_Y + 1.05, 0);
      slit.add(slitLabel);
      scene.add(slit);

      // ── Phosphor Detector Plate (Right) ──────────────────────────────────
      const detector = new THREE.Group();
      detector.position.set(SCREEN_X, 0, 0);
      const detBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 2.5), trimMat);
      detBase.position.y = 0.28;
      detector.add(detBase);

      const detFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 3.2, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 })
      );
      detFrame.position.set(0.1, BEAM_Y, 0);
      detFrame.castShadow = true;
      detector.add(detFrame);

      const screenCanvas = document.createElement('canvas');
      screenCanvas.width = 256;
      screenCanvas.height = 256;
      paintDetectorBase(screenCanvas.getContext('2d')!, 256, 256, physicsModeRef.current);
      screenCanvasRef.current = screenCanvas;

      const screenTex = new THREE.CanvasTexture(screenCanvas);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      screenTexRef.current = screenTex;

      const glassFace = new THREE.Mesh(
        new THREE.PlaneGeometry(2.82, 2.82),
        new THREE.MeshBasicMaterial({ map: screenTex })
      );
      glassFace.rotation.y = -Math.PI / 2;
      glassFace.position.set(-0.03, BEAM_Y, 0);
      detector.add(glassFace);

      const detLabel = new CSS2DObject(makeBadge('DETECTOR PLATE', 'Live counts + bar', '#22d3ee'));
      detLabel.position.set(0, BEAM_Y + 1.98, 0);
      detector.add(detLabel);
      scene.add(detector);

      // Dynamic groups
      const magnetGroup = new THREE.Group();
      scene.add(magnetGroup);
      magnetGroupRef.current = magnetGroup;

      const beamGroup = new THREE.Group();
      scene.add(beamGroup);
      beamGroupRef.current = beamGroup;

      const atomGroup = new THREE.Group();
      scene.add(atomGroup);
      atomGroupRef.current = atomGroup;

      // ── Raycast Hover / Click / Double-Click Blocker Cycle ───────────────
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const findHitStage = (e: PointerEvent | MouseEvent): string | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const targets: THREE.Object3D[] = [];
        magnetEntriesRef.current.forEach((entry) => targets.push(entry.hitMesh));
        const hits = raycaster.intersectObjects(targets, false);
        return hits.length > 0 ? (hits[0].object.userData.stageId as string) : null;
      };

      const onPointerMove = (e: PointerEvent) => {
        const id = findHitStage(e);
        hoveredStageRef.current = id;
        renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      };
      const onPointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const id = findHitStage(e);
        if (id) onSelectRef.current(id);
      };
      const onDoubleClick = (e: MouseEvent) => {
        const id = findHitStage(e);
        if (id) onCycleRef.current?.(id);
      };

      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('dblclick', onDoubleClick);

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

      // ── Animation Loop ───────────────────────────────────────────────────
      let rafId = 0;
      let prevTime = performance.now();

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;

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

        const activeStages = stagesRef.current;
        const selectedId = selectedIdRef.current;
        const hoveredId = hoveredStageRef.current;
        const analyses = analysesRef.current;

        activeStages.forEach((st, idx) => {
          const entry = magnetEntriesRef.current.get(st.id);
          if (!entry) return;
          const targetRotX = -(st.axisAngleDeg * Math.PI) / 180;
          entry.rotor.rotation.x += (targetRotX - entry.rotor.rotation.x) * Math.min(1, dt * 11);

          const isSelected = st.id === selectedId;
          const isHovered = st.id === hoveredId;
          const ringMat = entry.selectionRing.material as THREE.MeshBasicMaterial;
          ringMat.opacity += ((isHovered ? 0.95 : isSelected ? 0.85 : 0.16) - ringMat.opacity) * Math.min(1, dt * 10);
          ringMat.color.set(isHovered ? 0x67e8f9 : isSelected ? 0xfbbf24 : 0x64748b);

          const upClosed = st.blocked === 'up' && idx < activeStages.length - 1;
          const downClosed = st.blocked === 'down' && idx < activeStages.length - 1;
          entry.blockerUp.position.y += ((upClosed ? 0.42 : 1.12) - entry.blockerUp.position.y) * Math.min(1, dt * 11);
          entry.blockerDown.position.y += ((downClosed ? -0.42 : -1.12) - entry.blockerDown.position.y) * Math.min(1, dt * 11);

          const info = analyses[idx];
          if (info) {
            const pct = Math.round(info.incomingFraction * 100);
            entry.labelObj.element.innerHTML = `${formatAxisLabel(st.axisAngleDeg)}<div style="font-size:8.5px;font-weight:600;color:${
              info.beamDead ? '#fb7185' : '#38bdf8'
            }">${pct}% in${st.blocked !== 'none' && idx < activeStages.length - 1 ? ` · block ${st.blocked === 'down' ? '−' : '+'}` : ''}</div>`;
          }
        });

        // Update flying silver atoms + 3D dipole arrows
        const atoms = activeAtomsRef.current;
        const isClassical = physicsModeRef.current === 'classical';
        for (let i = atoms.length - 1; i >= 0; i--) {
          const a = atoms[i];
          a.x += a.speed * dt;

          for (let s = a.lastPassedStage + 1; s < a.stageX.length; s++) {
            if (a.x >= a.stageX[s]) {
              a.lastPassedStage = s;
              const dec = a.trajectory.decisions[s];
              if (dec) {
                const rad = (dec.axisAngleDeg * Math.PI) / 180;
                if (isClassical) {
                  const spread = s === a.stageX.length - 1 ? 0.84 : 0.48;
                  a.targetY = BEAM_Y + Math.cos(rad) * a.classicalOffset * spread;
                  a.targetZ = Math.sin(rad) * a.classicalOffset * spread;
                  a.colorState = 'classical';
                } else {
                  const sign = dec.arm === 'up' ? 1 : -1;
                  const offset = s === a.stageX.length - 1 ? 0.72 : 0.44;
                  a.targetY = BEAM_Y + Math.cos(rad) * sign * offset;
                  a.targetZ = Math.sin(rad) * sign * offset;
                  a.colorState = dec.arm;

                  // Snap 3D spin vector arrow along measurement axis!
                  const axisVec = new THREE.Vector3(0, Math.cos(rad) * sign, Math.sin(rad) * sign).normalize();
                  a.spinArrow.setDirection(axisVec);
                  a.spinArrow.setColor(dec.arm === 'up' ? 0x22d3ee : 0xfb7185);

                  const mat = a.core.material as THREE.MeshStandardMaterial;
                  const haloMat = a.halo.material as THREE.MeshBasicMaterial;
                  if (dec.arm === 'up') {
                    mat.color.set(0x67e8f9);
                    mat.emissive.set(0x06b6d4);
                    haloMat.color.set(0x22d3ee);
                  } else {
                    mat.color.set(0xfda4af);
                    mat.emissive.set(0xf43f5e);
                    haloMat.color.set(0xfb7185);
                  }

                  if (dec.blockedHere) {
                    spawnSpark(a.stageX[s] + 0.7, a.targetY, a.targetZ, 0xfbbf24);
                    a.dead = true;
                    onHitRef.current?.(dec.arm, false);
                  }
                }
              }
            }
          }

          a.y += (a.targetY - a.y) * Math.min(1, dt * 8);
          a.z += (a.targetZ - a.z) * Math.min(1, dt * 8);
          a.root.position.set(a.x, a.y, a.z);

          if (a.colorState === 'super') {
            a.spinArrow.rotation.x += dt * 4.5;
            a.spinArrow.rotation.z += dt * 2.8;
            a.halo.scale.setScalar(1 + Math.sin(now * 0.015 + i) * 0.16);
          } else {
            a.halo.scale.setScalar(0.82);
          }

          const hitBlocker = a.dead && a.x >= (a.stageX[a.lastPassedStage] ?? 0) + 0.6;
          const hitScreen = !a.dead && a.x >= SCREEN_X - 0.1;

          if (hitBlocker || hitScreen) {
            if (hitScreen) {
              drawDetectorHit(a.trajectory.finalArm, a.trajectory.finalAxisDeg, a.classicalOffset);
              onHitRef.current?.(a.trajectory.finalArm, true);
            }
            atomGroup.remove(a.root);
            disposeObject(a.root);
            atoms.splice(i, 1);
          }
        }

        // Update absorption sparks
        const sparks = sparksRef.current;
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.life += dt;
          const k = sp.life / sp.maxLife;
          sp.mesh.scale.setScalar(1 + k * 2.2);
          (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
          if (k >= 1) {
            atomGroup.remove(sp.mesh);
            sp.mesh.geometry.dispose();
            (sp.mesh.material as THREE.Material).dispose();
            sparks.splice(i, 1);
          }
        }

        fluxParticles.update(performance.now() * 0.001, 0.16);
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
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('dblclick', onDoubleClick);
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

    // Sync glowing volumetric probability beam paths whenever stages / analyses / mode change
    useEffect(() => {
      const group = beamGroupRef.current;
      if (!group) return;
      while (group.children.length > 0) {
        const c = group.children[0];
        group.remove(c);
        disposeObject(c);
      }
      if (!showBeamPaths) return;

      const positions = getStagePositions(stages.length);
      const isClassical = physicsMode === 'classical';

      if (stages.length === 0) {
        group.add(
          makeBeamSegment(
            new THREE.Vector3(OVEN_X + 0.85, BEAM_Y, 0),
            new THREE.Vector3(SCREEN_X - 0.1, BEAM_Y, 0),
            isClassical ? 0xfbbf24 : 0xa78bfa,
            0.055,
            0.48
          )
        );
        return;
      }

      // Oven -> Stage 1 incoming beam
      group.add(
        makeBeamSegment(
          new THREE.Vector3(OVEN_X + 0.85, BEAM_Y, 0),
          new THREE.Vector3(positions[0], BEAM_Y, 0),
          isClassical ? 0xfbbf24 : 0xa78bfa,
          0.06,
          0.52
        )
      );

      // Split beams after every magnet
      stages.forEach((st, idx) => {
        const info = stageAnalyses[idx];
        if (!info || info.incomingFraction <= 1e-4) return;
        const sx = positions[idx];
        const nextX = idx < stages.length - 1 ? positions[idx + 1] : SCREEN_X - 0.08;
        const rad = (st.axisAngleDeg * Math.PI) / 180;
        const isLast = idx === stages.length - 1;

        if (isClassical) {
          // Classical continuous fan band
          for (const frac of [-0.65, -0.32, 0, 0.32, 0.65]) {
            const off = isLast ? 0.82 * frac : 0.45 * frac;
            group.add(
              makeBeamSegment(
                new THREE.Vector3(sx, BEAM_Y, 0),
                new THREE.Vector3(nextX, BEAM_Y + Math.cos(rad) * off, Math.sin(rad) * off),
                0xfbbf24,
                0.045,
                0.28
              )
            );
          }
          return;
        }

        const off = isLast ? 0.72 : 0.44;
        const upEnd = new THREE.Vector3(
          st.blocked === 'up' && !isLast ? sx + 0.82 : nextX,
          BEAM_Y + Math.cos(rad) * off,
          Math.sin(rad) * off
        );
        const dnEnd = new THREE.Vector3(
          st.blocked === 'down' && !isLast ? sx + 0.82 : nextX,
          BEAM_Y - Math.cos(rad) * off,
          -Math.sin(rad) * off
        );

        const pUp = info.incomingFraction * info.pUpConditional;
        const pDn = info.incomingFraction * info.pDownConditional;
        if (pUp > 0.005) {
          group.add(makeBeamSegment(new THREE.Vector3(sx, BEAM_Y, 0), upEnd, 0x22d3ee, 0.028 + 0.06 * Math.sqrt(pUp), 0.25 + 0.52 * Math.sqrt(pUp)));
        }
        if (pDn > 0.005) {
          group.add(makeBeamSegment(new THREE.Vector3(sx, BEAM_Y, 0), dnEnd, 0xfb7185, 0.028 + 0.06 * Math.sqrt(pDn), 0.25 + 0.52 * Math.sqrt(pDn)));
        }
      });
    }, [stages, stageAnalyses, physicsMode, showBeamPaths]);

    // Sync magnet 3D hardware assemblies whenever stages array changes
    useEffect(() => {
      const group = magnetGroupRef.current;
      if (!group) return;

      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        disposeObject(child);
      }
      magnetEntriesRef.current.clear();

      const positions = getStagePositions(stages.length);
      const texN = createPoleLabelTexture('N', '#dc2626');
      const texS = createPoleLabelTexture('S', '#2563eb');
      const protractorTex = createProtractorTexture();

      stages.slice(0, MAX_SLOTS).forEach((stage, idx) => {
        const root = new THREE.Group();
        root.position.set(positions[idx], 0, 0);

        // Machined rail carriage base + brass clamps
        const base = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.22, 2.15),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.32 })
        );
        base.position.y = 0.25;
        base.receiveShadow = true;
        root.add(base);

        // Selection halo ring on breadboard
        const selectionRing = new THREE.Mesh(
          new THREE.RingGeometry(1.08, 1.24, 36),
          new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.2, side: THREE.DoubleSide })
        );
        selectionRing.rotation.x = -Math.PI / 2;
        selectionRing.position.y = 0.175;
        root.add(selectionRing);

        // Precision degree protractor ring aligned to beam center
        const protractor = new THREE.Mesh(
          new THREE.PlaneGeometry(3.2, 3.2),
          new THREE.MeshBasicMaterial({ map: protractorTex, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false })
        );
        protractor.rotation.y = Math.PI / 2;
        protractor.position.set(-0.68, BEAM_Y, 0);
        root.add(protractor);

        // Support posts
        const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
        const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.55, 16), postMat);
        postL.position.set(0, 1.0, -0.82);
        root.add(postL);
        const postR = postL.clone();
        postR.position.z = 0.82;
        root.add(postR);

        // Rotating asymmetrical magnet rotor
        const rotor = new THREE.Group();
        rotor.position.set(0, BEAM_Y, 0);
        rotor.rotation.x = -(stage.axisAngleDeg * Math.PI) / 180;

        // North pole (sharp knife-edge red anodized block)
        const northMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.48, roughness: 0.3 });
        const northTop = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.54, 0.9), northMat);
        northTop.position.set(0, 0.92, 0);
        northTop.castShadow = true;
        rotor.add(northTop);

        // "N" label badge on front face
        const nBadge = new THREE.Mesh(
          new THREE.PlaneGeometry(0.42, 0.42),
          new THREE.MeshBasicMaterial({ map: texN })
        );
        nBadge.position.set(0, 0.92, 0.46);
        rotor.add(nBadge);

        const wedgeShape = new THREE.Shape();
        wedgeShape.moveTo(-0.44, 0.36);
        wedgeShape.lineTo(0.44, 0.36);
        wedgeShape.lineTo(0, -0.14);
        wedgeShape.closePath();
        const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 1.16, bevelEnabled: false });
        wedgeGeo.center();
        const wedge = new THREE.Mesh(wedgeGeo, northMat);
        wedge.rotation.y = Math.PI / 2;
        wedge.position.set(0, 0.44, 0);
        rotor.add(wedge);

        // South pole (grooved blue anodized block)
        const southMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.48, roughness: 0.3 });
        const southBlock = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.56, 0.92), southMat);
        southBlock.position.set(0, -0.84, 0);
        southBlock.castShadow = true;
        rotor.add(southBlock);

        const sBadge = new THREE.Mesh(
          new THREE.PlaneGeometry(0.42, 0.42),
          new THREE.MeshBasicMaterial({ map: texS })
        );
        sBadge.position.set(0, -0.84, 0.47);
        rotor.add(sBadge);

        // Back structural yoke
        const yoke = new THREE.Mesh(
          new THREE.BoxGeometry(0.92, 1.9, 0.2),
          new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.26 })
        );
        yoke.position.set(0, 0.04, -0.58);
        rotor.add(yoke);

        // Curved non-uniform magnetic field lines inside gap
        const fieldMat = new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.52 });
        [-0.32, 0, 0.32].forEach((fx) => {
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(fx, 0.28, 0),
            new THREE.Vector3(fx, 0.0, 0.16),
            new THREE.Vector3(fx, -0.52, 0)
          );
          rotor.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(14)), fieldMat));
        });

        // Sliding mechanical beam blockers (+ and − arms)
        const blockerMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.45,
          roughness: 0.6,
          emissive: 0x991b1b,
          emissiveIntensity: 0.38,
        });
        const blockerGeo = new THREE.BoxGeometry(0.1, 0.46, 0.8);
        const blockerUp = new THREE.Mesh(blockerGeo, blockerMat);
        blockerUp.position.set(0.84, 1.12, 0);
        const stripeUp = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.07, 0.82),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e })
        );
        stripeUp.position.y = -0.18;
        blockerUp.add(stripeUp);
        rotor.add(blockerUp);

        const blockerDown = new THREE.Mesh(blockerGeo, blockerMat);
        blockerDown.position.set(0.84, -1.12, 0);
        const stripeDn = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.07, 0.82),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e })
        );
        stripeDn.position.y = 0.18;
        blockerDown.add(stripeDn);
        rotor.add(blockerDown);

        root.add(rotor);

        // Generous invisible click target
        const hitMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 2.85, 1.95),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.position.set(0, 1.75, 0);
        hitMesh.userData.stageId = stage.id;
        root.add(hitMesh);

        const labelObj = new CSS2DObject(makeBadge(formatAxisLabel(stage.axisAngleDeg)));
        labelObj.position.set(0, 3.72, 0);
        root.add(labelObj);

        group.add(root);
        magnetEntriesRef.current.set(stage.id, {
          root,
          rotor,
          selectionRing,
          blockerUp,
          blockerDown,
          hitMesh,
          labelObj,
        });
      });
    }, [stages]);

    return (
      <div
        ref={containerRef}
        className={`relative w-full h-full min-h-[400px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070b15] ${className}`}
        aria-label="Interactive 3D Stern-Gerlach virtual lab bench"
      />
    );
  }
);

function makeLabelSmall(text: string): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText =
    'font-family:Inter,sans-serif;font-size:8.5px;font-weight:700;color:#cbd5e1;background:rgba(15,23,42,0.75);padding:1px 5px;border-radius:4px;border:1px solid rgba(148,163,184,0.22);pointer-events:none;';
  el.textContent = text;
  return el;
}

SternGerlach3DWorkbench.displayName = 'SternGerlach3DWorkbench';

export default SternGerlach3DWorkbench;
