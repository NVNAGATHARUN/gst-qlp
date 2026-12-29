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

export type CameraPreset = 'iso' | 'front' | 'top' | 'side';

export interface SternGerlach3DHandle {
  spawnAtom: (trajectory: AtomTrajectoryResult) => void;
  clearHits: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
}

interface SternGerlach3DWorkbenchProps {
  stages: MagnetStage[];
  stageAnalyses: StageAnalysis[];
  selectedStageId: string | null;
  onSelectStage: (id: string | null) => void;
  onAtomHit?: (arm: 'up' | 'down', reachedScreen: boolean) => void;
  lowGraphics?: boolean;
  className?: string;
}

const RAIL_LENGTH = 15.6;
const OVEN_X = -6.6;
const SCREEN_X = 6.6;
const BEAM_Y = 2.05;
const MAX_SLOTS = 4;

/** Evenly spaced X coordinates for 1..N magnets along the optical rail. */
function getStagePositions(count: number): number[] {
  if (count === 0) return [];
  if (count === 1) return [0];
  if (count === 2) return [-2.1, 2.2];
  if (count === 3) return [-3.4, 0.1, 3.6];
  return [-4.0, -1.3, 1.4, 4.1];
}

function makeBadge(text: string, sub?: string): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: Inter, system-ui, -apple-system, sans-serif',
    'font-size: 10px',
    'font-weight: 700',
    'letter-spacing: 0.04em',
    'color: #e2e8f0',
    'background: rgba(15, 23, 42, 0.86)',
    'border: 1px solid rgba(148, 163, 184, 0.3)',
    'padding: 2px 7px',
    'border-radius: 6px',
    'pointer-events: none',
    'user-select: none',
    'white-space: nowrap',
    'text-align: center',
    'line-height: 1.25',
    'backdrop-filter: blur(4px)',
  ].join(';');
  el.innerHTML = sub
    ? `${text}<div style="font-size:8.5px;font-weight:600;color:#38bdf8">${sub}</div>`
    : text;
  return el;
}

/** Procedural M6 optical breadboard texture so the bench feels tactile and real. */
function createBreadboardTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#182032';
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed metal lines
  ctx.strokeStyle = 'rgba(255,255,255,0.02)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Fine CAD grid lines (Tinkercad feel)
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
  ctx.lineWidth = 1;
  const step = 32;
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
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0c111d';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ActiveAtom {
  mesh: THREE.Mesh;
  halo: THREE.Mesh;
  trajectory: AtomTrajectoryResult;
  x: number;
  y: number;
  z: number;
  speed: number;
  targetY: number;
  targetZ: number;
  stageX: number[];
  lastPassedStage: number;
  colorState: 'super' | 'up' | 'down';
  dead: boolean;
}

interface Spark {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

const CAMERA_TARGETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(0, 6.2, 13.8), target: new THREE.Vector3(0, 1.85, 0) },
  front: { pos: new THREE.Vector3(0, 2.6, 15.2), target: new THREE.Vector3(0, 2.0, 0) },
  top: { pos: new THREE.Vector3(0, 16.5, 0.2), target: new THREE.Vector3(0, 0.5, 0) },
  side: { pos: new THREE.Vector3(14.5, 3.6, 4.0), target: new THREE.Vector3(0, 1.9, 0) },
};

const SternGerlach3DWorkbench = forwardRef<SternGerlach3DHandle, SternGerlach3DWorkbenchProps>(
  ({ stages, stageAnalyses, selectedStageId, onSelectStage, onAtomHit, lowGraphics = false, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const stagesRef = useRef<MagnetStage[]>(stages);
    const analysesRef = useRef<StageAnalysis[]>(stageAnalyses);
    const selectedIdRef = useRef<string | null>(selectedStageId);
    const onSelectRef = useRef(onSelectStage);
    const onHitRef = useRef(onAtomHit);

    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const magnetGroupRef = useRef<THREE.Group | null>(null);
    const atomGroupRef = useRef<THREE.Group | null>(null);
    const magnetEntriesRef = useRef<Map<string, {
      root: THREE.Group;
      rotor: THREE.Group;
      selectionRing: THREE.Mesh;
      blockerUp: THREE.Mesh;
      blockerDown: THREE.Mesh;
      hitMesh: THREE.Mesh;
      labelObj: CSS2DObject;
    }>>(new Map());
    const activeAtomsRef = useRef<ActiveAtom[]>([]);
    const sparksRef = useRef<Spark[]>([]);
    const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const screenTexRef = useRef<THREE.CanvasTexture | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

    useEffect(() => { stagesRef.current = stages; }, [stages]);
    useEffect(() => { analysesRef.current = stageAnalyses; }, [stageAnalyses]);
    useEffect(() => { selectedIdRef.current = selectedStageId; }, [selectedStageId]);
    useEffect(() => { onSelectRef.current = onSelectStage; }, [onSelectStage]);
    useEffect(() => { onHitRef.current = onAtomHit; }, [onAtomHit]);

    const paintDetectorBase = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, w, h);

      // Subtle crosshair & measurement grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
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

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w / 2, 16);
      ctx.lineTo(w / 2, h - 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16, h / 2);
      ctx.lineTo(w - 16, h / 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DETECTOR PLATE', w / 2, 24);
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.8)';
      ctx.fillText('+ SPIN', w / 2, 44);
      ctx.fillStyle = 'rgba(251, 113, 133, 0.8)';
      ctx.fillText('− SPIN', w / 2, h - 18);
    };

    const drawDetectorHit = (arm: 'up' | 'down', axisAngleDeg: number) => {
      const canvas = screenCanvasRef.current;
      const tex = screenTexRef.current;
      if (!canvas || !tex) return;
      const ctx = canvas.getContext('2d')!;
      const w = canvas.width;
      const h = canvas.height;
      const rad = (axisAngleDeg * Math.PI) / 180;
      const sign = arm === 'up' ? 1 : -1;
      // Map deflection along magnet axis onto the detector glass
      const r = 74 + (Math.random() - 0.5) * 14;
      const spread = (Math.random() - 0.5) * 20;
      const px = w / 2 + Math.sin(rad) * sign * r + Math.cos(rad) * spread;
      const py = h / 2 - Math.cos(rad) * sign * r + Math.sin(rad) * spread;

      const grad = ctx.createRadialGradient(px, py, 0, px, py, 8);
      if (arm === 'up') {
        grad.addColorStop(0, 'rgba(165, 243, 252, 0.98)');
        grad.addColorStop(0.4, 'rgba(34, 211, 238, 0.6)');
        grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      } else {
        grad.addColorStop(0, 'rgba(254, 205, 211, 0.98)');
        grad.addColorStop(0.4, 'rgba(251, 113, 133, 0.6)');
        grad.addColorStop(1, 'rgba(251, 113, 133, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      tex.needsUpdate = true;
    };

    const spawnSpark = (x: number, y: number, z: number) => {
      const group = atomGroupRef.current;
      if (!group) return;
      const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat);
      mesh.position.set(x, y, z);
      group.add(mesh);
      sparksRef.current.push({ mesh, life: 0, maxLife: 0.32 });
    };

    useImperativeHandle(ref, () => ({
      spawnAtom: (trajectory: AtomTrajectoryResult) => {
        const group = atomGroupRef.current;
        if (!group) return;

        const mat = new THREE.MeshStandardMaterial({
          color: 0xc4b5fd,
          emissive: 0x8b5cf6,
          emissiveIntensity: 1.4,
          roughness: 0.2,
          metalness: 0.3,
        });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 14), mat);
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0xa78bfa,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), haloMat);
        mesh.add(halo);

        const jitterY = (Math.random() - 0.5) * 0.08;
        const jitterZ = (Math.random() - 0.5) * 0.08;
        mesh.position.set(OVEN_X + 0.85, BEAM_Y + jitterY, jitterZ);
        group.add(mesh);

        const stageX = getStagePositions(stagesRef.current.length);
        activeAtomsRef.current.push({
          mesh,
          halo,
          trajectory,
          x: mesh.position.x,
          y: mesh.position.y,
          z: mesh.position.z,
          speed: 5.4 + Math.random() * 0.7,
          targetY: BEAM_Y,
          targetZ: 0,
          stageX,
          lastPassedStage: -1,
          colorState: 'super',
          dead: false,
        });
      },
      clearHits: () => {
        const canvas = screenCanvasRef.current;
        const tex = screenTexRef.current;
        if (canvas && tex) {
          paintDetectorBase(canvas.getContext('2d')!, canvas.width, canvas.height);
          tex.needsUpdate = true;
        }
      },
      setCameraPreset: (preset: CameraPreset) => {
        const p = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

    // Build scene once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#090e1c');
      scene.fog = new THREE.FogExp2('#090e1c', 0.022);
      sceneRef.current = scene;

      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 320);

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.copy(CAMERA_TARGETS.iso.pos);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({ antialias: !lowGraphics, powerPreference: 'high-performance' });
      renderer.setPixelRatio(lowGraphics ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !lowGraphics;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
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
      controls.minDistance = 5;
      controls.maxDistance = 26;
      controls.addEventListener('start', () => {
        desiredCamRef.current = null;
      });
      controlsRef.current = controls;

      // Studio lighting
      scene.add(new THREE.AmbientLight(0xdbeafe, 0.55));
      const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.55);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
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

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
      rimLight.position.set(-10, 6, -8);
      scene.add(rimLight);

      // ── Optical breadboard table ─────────────────────────────────────────
      const boardGeo = new THREE.BoxGeometry(RAIL_LENGTH + 1.8, 0.42, 6.8);
      const boardMat = new THREE.MeshStandardMaterial({
        map: createBreadboardTexture(),
        roughness: 0.55,
        metalness: 0.45,
      });
      const board = new THREE.Mesh(boardGeo, boardMat);
      board.position.set(0, -0.21, 0);
      board.receiveShadow = true;
      scene.add(board);

      // Brushed aluminum trim frame
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.3 });
      const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(RAIL_LENGTH + 1.9, 0.48, 0.14), trimMat);
      frontTrim.position.set(0, -0.2, 3.45);
      scene.add(frontTrim);
      const backTrim = frontTrim.clone();
      backTrim.position.z = -3.45;
      scene.add(backTrim);

      // Precision optical rail along X axis
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(RAIL_LENGTH, 0.16, 1.35),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 })
      );
      rail.position.set(0, 0.08, 0);
      rail.receiveShadow = true;
      scene.add(rail);

      // Subtle glowing beam center guide line
      const beamLineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(OVEN_X + 0.8, BEAM_Y, 0),
        new THREE.Vector3(SCREEN_X - 0.15, BEAM_Y, 0),
      ]);
      const beamLineMat = new THREE.LineDashedMaterial({
        color: 0x6366f1,
        dashSize: 0.22,
        gapSize: 0.18,
        transparent: true,
        opacity: 0.45,
      });
      const beamLine = new THREE.Line(beamLineGeo, beamLineMat);
      beamLine.computeLineDistances();
      scene.add(beamLine);

      // ── Silver Atom Oven (Left Source) ───────────────────────────────────
      const oven = new THREE.Group();
      oven.position.set(OVEN_X, 0, 0);

      const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.82, roughness: 0.25 });
      const ovenPedestal = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 1.5), trimMat);
      ovenPedestal.position.y = 0.26;
      oven.add(ovenPedestal);

      const ovenPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.2, 20), postMat);
      ovenPost.position.y = 0.92;
      oven.add(ovenPost);

      const ovenBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.72, 1.35, 28),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.32 })
      );
      ovenBody.rotation.z = Math.PI / 2;
      ovenBody.position.set(-0.15, BEAM_Y, 0);
      ovenBody.castShadow = true;
      oven.add(ovenBody);

      // Glowing heater coil rings
      const coilMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      });
      [-0.45, -0.15, 0.15].forEach((ox) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.045, 10, 28), coilMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(ox, BEAM_Y, 0);
        oven.add(ring);
      });

      // Collimator nozzle
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.34, 0.42, 20),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 })
      );
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.set(0.68, BEAM_Y, 0);
      oven.add(nozzle);

      const ovenLabel = new CSS2DObject(makeBadge('SILVER OVEN', 'Unpolarized beam'));
      ovenLabel.position.set(-0.1, BEAM_Y + 1.15, 0);
      oven.add(ovenLabel);
      scene.add(oven);

      // ── Detector Glass Screen (Right End) ────────────────────────────────
      const detector = new THREE.Group();
      detector.position.set(SCREEN_X, 0, 0);

      const detBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 2.3), trimMat);
      detBase.position.y = 0.26;
      detector.add(detBase);

      const detFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 3.05, 3.05),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.3 })
      );
      detFrame.position.set(0.08, BEAM_Y, 0);
      detFrame.castShadow = true;
      detector.add(detFrame);

      const screenCanvas = document.createElement('canvas');
      screenCanvas.width = 256;
      screenCanvas.height = 256;
      paintDetectorBase(screenCanvas.getContext('2d')!, 256, 256);
      screenCanvasRef.current = screenCanvas;

      const screenTex = new THREE.CanvasTexture(screenCanvas);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      screenTexRef.current = screenTex;

      const glassMat = new THREE.MeshBasicMaterial({ map: screenTex });
      const glassFace = new THREE.Mesh(new THREE.PlaneGeometry(2.72, 2.72), glassMat);
      glassFace.rotation.y = -Math.PI / 2;
      glassFace.position.set(-0.04, BEAM_Y, 0);
      detector.add(glassFace);

      const detLabel = new CSS2DObject(makeBadge('DETECTOR', 'Phosphor screen'));
      detLabel.position.set(0, BEAM_Y + 1.9, 0);
      detector.add(detLabel);
      scene.add(detector);

      // Dynamic groups for magnets and flying atoms
      const magnetGroup = new THREE.Group();
      scene.add(magnetGroup);
      magnetGroupRef.current = magnetGroup;

      const atomGroup = new THREE.Group();
      scene.add(atomGroup);
      atomGroupRef.current = atomGroup;

      // Click raycaster for Tinkercad-style selection
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const onPointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };

      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);

        const targets: THREE.Object3D[] = [];
        magnetEntriesRef.current.forEach((entry) => targets.push(entry.hitMesh));
        const hits = raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          const id = hits[0].object.userData.stageId as string;
          onSelectRef.current(id);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Resize observer
      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const nw = Math.max(entry.contentRect.width, 280);
          const nh = Math.max(entry.contentRect.height, 260);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
          labelRenderer.setSize(nw, nh);
        }
      });
      resizeObserver.observe(container);

      // Animation loop
      let rafId = 0;
      let prevTime = performance.now();

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;

        // Smooth camera preset interpolation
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

        // Smooth magnet rotation, selection halo & blocker sliding
        const activeStages = stagesRef.current;
        const selectedId = selectedIdRef.current;
        const analyses = analysesRef.current;
        activeStages.forEach((st, idx) => {
          const entry = magnetEntriesRef.current.get(st.id);
          if (!entry) return;
          const targetRotX = -(st.axisAngleDeg * Math.PI) / 180;
          entry.rotor.rotation.x += (targetRotX - entry.rotor.rotation.x) * Math.min(1, dt * 10);

          const isSelected = st.id === selectedId;
          const ringMat = entry.selectionRing.material as THREE.MeshBasicMaterial;
          ringMat.opacity += ((isSelected ? 0.85 : 0.14) - ringMat.opacity) * Math.min(1, dt * 10);
          ringMat.color.set(isSelected ? 0x22d3ee : 0x64748b);

          // Slide beam blocker plates smoothly into/out of the + / - arm
          const upClosed = st.blocked === 'up' && idx < activeStages.length - 1;
          const downClosed = st.blocked === 'down' && idx < activeStages.length - 1;
          entry.blockerUp.position.y += ((upClosed ? 0.42 : 1.05) - entry.blockerUp.position.y) * Math.min(1, dt * 11);
          entry.blockerDown.position.y += ((downClosed ? -0.42 : -1.05) - entry.blockerDown.position.y) * Math.min(1, dt * 11);

          const info = analyses[idx];
          if (info) {
            const pct = Math.round(info.incomingFraction * 100);
            entry.labelObj.element.innerHTML = `${formatAxisLabel(st.axisAngleDeg)}<div style="font-size:8.5px;font-weight:600;color:${
              info.beamDead ? '#fb7185' : '#38bdf8'
            }">${pct}% in${st.blocked !== 'none' && idx < activeStages.length - 1 ? ` · block ${st.blocked === 'down' ? '−' : '+'}` : ''}</div>`;
          }
        });

        // Update flying silver atoms
        const atoms = activeAtomsRef.current;
        for (let i = atoms.length - 1; i >= 0; i--) {
          const a = atoms[i];
          a.x += a.speed * dt;

          // Check stage decision crossings
          for (let s = a.lastPassedStage + 1; s < a.stageX.length; s++) {
            if (a.x >= a.stageX[s]) {
              a.lastPassedStage = s;
              const dec = a.trajectory.decisions[s];
              if (dec) {
                const rad = (dec.axisAngleDeg * Math.PI) / 180;
                const sign = dec.arm === 'up' ? 1 : -1;
                const offset = s === a.stageX.length - 1 ? 0.68 : 0.42;
                a.targetY = BEAM_Y + Math.cos(rad) * sign * offset;
                a.targetZ = Math.sin(rad) * sign * offset;
                a.colorState = dec.arm;

                const mat = a.mesh.material as THREE.MeshStandardMaterial;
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
                  spawnSpark(a.stageX[s] + 0.65, a.targetY, a.targetZ);
                  a.dead = true;
                  onHitRef.current?.(dec.arm, false);
                }
              }
            }
          }

          a.y += (a.targetY - a.y) * Math.min(1, dt * 8);
          a.z += (a.targetZ - a.z) * Math.min(1, dt * 8);
          a.mesh.position.set(a.x, a.y, a.z);

          // Subtle superposition halo pulse before measurement
          if (a.colorState === 'super') {
            const p = 1 + Math.sin(now * 0.015 + i) * 0.16;
            a.halo.scale.setScalar(p);
          } else {
            a.halo.scale.setScalar(0.85);
          }

          const hitBlocker = a.dead && a.x >= (a.stageX[a.lastPassedStage] ?? 0) + 0.55;
          const hitScreen = !a.dead && a.x >= SCREEN_X - 0.1;

          if (hitBlocker || hitScreen) {
            if (hitScreen) {
              drawDetectorHit(a.trajectory.finalArm, a.trajectory.finalAxisDeg);
              onHitRef.current?.(a.trajectory.finalArm, true);
            }
            atomGroup.remove(a.mesh);
            (a.mesh.geometry as THREE.BufferGeometry).dispose();
            (a.mesh.material as THREE.Material).dispose();
            (a.halo.geometry as THREE.BufferGeometry).dispose();
            (a.halo.material as THREE.Material).dispose();
            atoms.splice(i, 1);
          }
        }

        // Update blocker absorption sparks
        const sparks = sparksRef.current;
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.life += dt;
          const t = sp.life / sp.maxLife;
          sp.mesh.scale.setScalar(1 + t * 1.8);
          (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
          if (t >= 1) {
            atomGroup.remove(sp.mesh);
            sp.mesh.geometry.dispose();
            (sp.mesh.material as THREE.Material).dispose();
            sparks.splice(i, 1);
          }
        }

        renderer.render(scene, camera);
        labelRenderer.render(scene, camera);
      };
      rafId = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        if (labelRenderer.domElement.parentNode === container) container.removeChild(labelRenderer.domElement);
      };
    }, [lowGraphics]);

    // Sync magnet 3D assemblies whenever stages list changes
    useEffect(() => {
      const group = magnetGroupRef.current;
      if (!group) return;

      // Clear previous magnet meshes cleanly
      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
      }
      magnetEntriesRef.current.clear();

      const positions = getStagePositions(stages.length);

      stages.slice(0, MAX_SLOTS).forEach((stage, idx) => {
        const root = new THREE.Group();
        root.position.set(positions[idx], 0, 0);

        // Machined base plate
        const base = new THREE.Mesh(
          new THREE.BoxGeometry(1.45, 0.2, 2.05),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 })
        );
        base.position.y = 0.24;
        base.receiveShadow = true;
        root.add(base);

        // Tinkercad-style selection halo ring on breadboard
        const selectionRing = new THREE.Mesh(
          new THREE.RingGeometry(1.06, 1.2, 32),
          new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.2, side: THREE.DoubleSide })
        );
        selectionRing.rotation.x = -Math.PI / 2;
        selectionRing.position.y = 0.17;
        root.add(selectionRing);

        // Twin vertical support posts
        const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.22 });
        const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.5, 16), postMat);
        postL.position.set(0, 1.0, -0.78);
        root.add(postL);
        const postR = postL.clone();
        postR.position.z = 0.78;
        root.add(postR);

        // Rotating magnet assembly around the X beam axis
        const rotor = new THREE.Group();
        rotor.position.set(0, BEAM_Y, 0);
        rotor.rotation.x = -(stage.axisAngleDeg * Math.PI) / 180;

        // North pole (sharp knife-edge red anodized wedge pointing down)
        const northMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.52, roughness: 0.32 });
        const northTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 0.86), northMat);
        northTop.position.set(0, 0.92, 0);
        northTop.castShadow = true;
        rotor.add(northTop);

        const wedgeShape = new THREE.Shape();
        wedgeShape.moveTo(-0.42, 0.36);
        wedgeShape.lineTo(0.42, 0.36);
        wedgeShape.lineTo(0, -0.14);
        wedgeShape.closePath();
        const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 1.14, bevelEnabled: false });
        wedgeGeo.center();
        const wedge = new THREE.Mesh(wedgeGeo, northMat);
        wedge.rotation.y = Math.PI / 2;
        wedge.position.set(0, 0.45, 0);
        rotor.add(wedge);

        // South pole (grooved blue anodized block at bottom)
        const southMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.52, roughness: 0.32 });
        const southBlock = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.55, 0.9), southMat);
        southBlock.position.set(0, -0.84, 0);
        southBlock.castShadow = true;
        rotor.add(southBlock);

        // Side yoke joining N and S
        const yokeMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.28 });
        const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.85, 0.2), yokeMat);
        yoke.position.set(0, 0.04, -0.58);
        rotor.add(yoke);

        // Subtle curved magnetic field lines inside gap
        const fieldMat = new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.42 });
        [-0.3, 0, 0.3].forEach((fx) => {
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(fx, 0.28, 0),
            new THREE.Vector3(fx, 0.0, 0.14),
            new THREE.Vector3(fx, -0.52, 0)
          );
          const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(12));
          rotor.add(new THREE.Line(geo, fieldMat));
        });

        // Physical beam blockers mounted just after the magnet exit
        const blockerMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.4,
          roughness: 0.65,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.25,
        });
        const blockerGeo = new THREE.BoxGeometry(0.08, 0.42, 0.76);
        const blockerUp = new THREE.Mesh(blockerGeo, blockerMat);
        blockerUp.position.set(0.86, 1.05, 0);
        rotor.add(blockerUp);

        const blockerDown = new THREE.Mesh(blockerGeo, blockerMat);
        blockerDown.position.set(0.86, -1.05, 0);
        rotor.add(blockerDown);

        root.add(rotor);

        // Invisible generous raycast target for easy click selection
        const hitMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.65, 2.75, 1.85),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.position.set(0, 1.75, 0);
        hitMesh.userData.stageId = stage.id;
        root.add(hitMesh);

        // Crisp floating CSS2D stage label
        const labelObj = new CSS2DObject(makeBadge(formatAxisLabel(stage.axisAngleDeg)));
        labelObj.position.set(0, 3.65, 0);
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
        className={`relative w-full h-full min-h-[380px] overflow-hidden rounded-2xl border border-slate-800 bg-[#090e1c] ${className}`}
        aria-label="Interactive 3D Stern-Gerlach virtual lab bench"
      />
    );
  }
);

SternGerlach3DWorkbench.displayName = 'SternGerlach3DWorkbench';

export default SternGerlach3DWorkbench;
