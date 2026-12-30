import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import type {
  MZConfig,
  MZAnalysis,
  PhotonPathSample,
  ViewMode,
} from '../../lib/labs/machZehnderEngine';
import {
  applyStudioEnvironment,
  buildInstancedTableBolts,
  createAmbientFluxParticles,
  createBreadboardPBR,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

export type MZCameraPreset = 'iso' | 'top' | 'front' | 'phase';

export type MZInteractivePart = 'bs2' | 'which-way' | 'phase' | 'shutter-upper' | 'shutter-lower';

export interface MachZehnder3DHandle {
  spawnPhoton: (sample: PhotonPathSample) => void;
  setCameraPreset: (preset: MZCameraPreset) => void;
}

interface MachZehnder3DWorkbenchProps {
  config: MZConfig;
  analysis: MZAnalysis;
  viewMode: ViewMode;
  selectedPart: MZInteractivePart | null;
  onPartClick: (part: MZInteractivePart) => void;
  onPhotonDetect?: (detector: 'D0' | 'D1' | 'blocked', sensorClicked: boolean) => void;
  lowGraphics?: boolean;
  className?: string;
}

// ── Exact millimeter-aligned optical table coordinates ─────────────────────
const BEAM_Y = 1.65;
const TABLE_CENTER_Z = -1.2;

const PT_SOURCE = new THREE.Vector3(-5.7, BEAM_Y, 2.1);
const PT_BS1 = new THREE.Vector3(-2.2, BEAM_Y, 2.1);
const PT_M1 = new THREE.Vector3(-2.2, BEAM_Y, -2.1);
const PT_M2 = new THREE.Vector3(2.2, BEAM_Y, 2.1);
const PT_BS2 = new THREE.Vector3(2.2, BEAM_Y, -2.1);
const PT_D0 = new THREE.Vector3(5.6, BEAM_Y, -2.1);
const PT_D1 = new THREE.Vector3(2.2, BEAM_Y, -4.95);

const PT_SHUTTER_UPPER = new THREE.Vector3(-2.2, BEAM_Y, 0.0);
const PT_SHUTTER_LOWER = new THREE.Vector3(0.0, BEAM_Y, 2.1);
const PT_SENSOR = new THREE.Vector3(-0.82, BEAM_Y, -2.1);
const PT_PHASE = new THREE.Vector3(0.76, BEAM_Y, -2.1);

const CAMERA_PRESETS: Record<MZCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(-1.2, 8.6, 10.2), target: new THREE.Vector3(0.1, 1.35, -1.0) },
  top: { pos: new THREE.Vector3(0.1, 14.8, -0.95), target: new THREE.Vector3(0.1, 1.3, -1.0) },
  front: { pos: new THREE.Vector3(0.1, 3.6, 11.4), target: new THREE.Vector3(0.1, 1.7, -0.8) },
  phase: { pos: new THREE.Vector3(0.4, 4.2, 2.8), target: new THREE.Vector3(0.1, 1.65, -2.1) },
};

function makeLabel(title: string, sub?: string, accent = '#38bdf8'): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: Inter, system-ui, -apple-system, sans-serif',
    'font-size: 9.5px',
    'font-weight: 700',
    'letter-spacing: 0.05em',
    'color: #f1f5f9',
    'background: rgba(9, 14, 26, 0.84)',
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
    ? `${title}<div style="font-size:8.5px;font-weight:600;color:${accent}">${sub}</div>`
    : title;
  return el;
}

/** Procedural optical breadboard texture with brushed anodized aluminum & M6 holes. */
function createOpticsTableTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141a28';
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed metal grain
  for (let i = 0; i < size; i += 2) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, i, size, 1);
  }

  // Fine technical grid lines
  const step = 32;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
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

  // Countersunk M6 tapped holes
  for (let x = step / 2; x < size; x += step) {
    for (let y = step / 2; y < size; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#090d16';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 4.8, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148,163,184,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5.6, 4.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Create a machined optical pedestal post under any component. */
function addOpticalPost(
  group: THREE.Group,
  x: number,
  z: number,
  topY: number,
  postRadius = 0.14
) {
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.2 });

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.12, 24), baseMat);
  foot.position.set(x, 0.06, z);
  foot.receiveShadow = true;
  foot.castShadow = true;
  group.add(foot);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.24, 20), baseMat);
  collar.position.set(x, 0.24, z);
  group.add(collar);

  // Brass locking thumbscrew
  const screw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 })
  );
  screw.rotation.z = Math.PI / 2;
  screw.position.set(x + 0.28, 0.24, z);
  group.add(screw);

  const postH = Math.max(0.2, topY - 0.34);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(postRadius, postRadius, postH, 20), steelMat);
  post.position.set(x, 0.34 + postH / 2, z);
  post.castShadow = true;
  group.add(post);
}

/** Create a crisp glowing selection ring around clickable 3D parts. */
function makeSelectRing(radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + 0.09, 40),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

/** Build a precision laser beam cylinder (core + halo) between two 3D points. */
interface LaserBeam {
  group: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  waveLine: THREE.Line;
  wavePositions: Float32Array;
  start: THREE.Vector3;
  end: THREE.Vector3;
  dir: THREE.Vector3;
  perp: THREE.Vector3;
  length: number;
  waveSegs: number;
}

function createLaserBeam(
  start: THREE.Vector3,
  end: THREE.Vector3,
  colorHex: number,
  haloHex: number,
  waveSegs = 64
): LaserBeam {
  const group = new THREE.Group();
  const delta = new THREE.Vector3().subVectors(end, start);
  const length = delta.length();
  const dir = delta.clone().normalize();
  // Horizontal perpendicular vector for crisp top-view & iso wave readability
  const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

  const coreMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, length, 10, 1, true), coreMat);
  core.position.copy(mid);
  core.quaternion.copy(quat);
  group.add(core);

  const haloMat = new THREE.MeshBasicMaterial({
    color: haloHex,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, length, 12, 1, true), haloMat);
  halo.position.copy(mid);
  halo.quaternion.copy(quat);
  group.add(halo);

  const wavePositions = new Float32Array((waveSegs + 1) * 3);
  const waveGeo = new THREE.BufferGeometry();
  waveGeo.setAttribute('position', new THREE.BufferAttribute(wavePositions, 3));
  const waveMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const waveLine = new THREE.Line(waveGeo, waveMat);
  group.add(waveLine);

  return { group, core, halo, waveLine, wavePositions, start, end, dir, perp, length, waveSegs };
}

function updateLaserBeam(
  beam: LaserBeam,
  intensity: number,
  time: number,
  phaseOffsetRad: number,
  showWave: boolean,
  showBeam: boolean,
  waveFreq = 1.9
) {
  const amp = Math.sqrt(Math.max(0, intensity));
  const active = intensity > 0.004;

  const coreMat = beam.core.material as THREE.MeshBasicMaterial;
  const haloMat = beam.halo.material as THREE.MeshBasicMaterial;
  const waveMat = beam.waveLine.material as THREE.LineBasicMaterial;

  beam.core.visible = active && (showBeam || showWave);
  beam.halo.visible = active && (showBeam || showWave);
  beam.waveLine.visible = active && showWave;

  if (!active) return;

  coreMat.opacity = showWave ? 0.28 * amp : 0.9 * amp;
  haloMat.opacity = (showWave ? 0.14 : 0.28) * amp;
  beam.halo.scale.set(0.55 + 0.75 * amp, 1, 0.55 + 0.75 * amp);

  if (showWave) {
    waveMat.opacity = Math.min(1, 0.35 + 0.65 * amp);
    const maxOffset = 0.27 * amp;
    const pos = beam.wavePositions;
    for (let i = 0; i <= beam.waveSegs; i++) {
      const u = i / beam.waveSegs;
      const dist = u * beam.length;
      const s = Math.sin(dist * waveFreq - time * 5.2 + phaseOffsetRad) * maxOffset;
      const idx = i * 3;
      pos[idx] = beam.start.x + beam.dir.x * dist + beam.perp.x * s;
      pos[idx + 1] = beam.start.y + Math.sin(dist * waveFreq - time * 5.2 + phaseOffsetRad) * maxOffset * 0.28;
      pos[idx + 2] = beam.start.z + beam.dir.z * dist + beam.perp.z * s;
    }
    beam.waveLine.geometry.attributes.position.needsUpdate = true;
  }
}

interface BurstEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  expand: number;
}

interface FlyingPhoton {
  groupUpper: THREE.Mesh;
  groupLower: THREE.Mesh;
  progress: number; // 0 -> 1.0 total journey
  sample: PhotonPathSample;
  sensorFlashed: boolean;
  sparked: boolean;
  detected: boolean;
}

const MachZehnder3DWorkbench = forwardRef<MachZehnder3DHandle, MachZehnder3DWorkbenchProps>(
  (
    {
      config,
      analysis,
      viewMode,
      selectedPart,
      onPartClick,
      onPhotonDetect,
      lowGraphics = false,
      className = '',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const configRef = useRef<MZConfig>(config);
    const analysisRef = useRef<MZAnalysis>(analysis);
    const viewModeRef = useRef<ViewMode>(viewMode);
    const selectedPartRef = useRef<MZInteractivePart | null>(selectedPart);
    const onPartClickRef = useRef(onPartClick);
    const onDetectRef = useRef(onPhotonDetect);

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
    const fxGroupRef = useRef<THREE.Group | null>(null);
    const photonsRef = useRef<FlyingPhoton[]>([]);
    const burstsRef = useRef<BurstEffect[]>([]);

    useEffect(() => { configRef.current = config; }, [config]);
    useEffect(() => { analysisRef.current = analysis; }, [analysis]);
    useEffect(() => { viewModeRef.current = viewMode; }, [viewMode]);
    useEffect(() => { selectedPartRef.current = selectedPart; }, [selectedPart]);
    useEffect(() => { onPartClickRef.current = onPartClick; }, [onPartClick]);
    useEffect(() => { onDetectRef.current = onPhotonDetect; }, [onPhotonDetect]);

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
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), mat);
      mesh.position.copy(pos);
      group.add(mesh);
      burstsRef.current.push({ mesh, life: 0, maxLife, expand });
    };

    const makePhotonOrb = (colorHex: number, opacity = 0.95) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 14), mat);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 12),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: opacity * 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      orb.add(halo);
      return orb;
    };

    useImperativeHandle(ref, () => ({
      spawnPhoton: (sample: PhotonPathSample) => {
        const group = fxGroupRef.current;
        if (!group) return;
        const gU = makePhotonOrb(0x38bdf8, 0.95);
        const gL = makePhotonOrb(0x38bdf8, 0.95);
        gU.position.copy(PT_SOURCE);
        gL.position.copy(PT_SOURCE);
        gL.visible = false; // single photon before BS1
        group.add(gU);
        group.add(gL);

        photonsRef.current.push({
          groupUpper: gU,
          groupLower: gL,
          progress: 0,
          sample,
          sensorFlashed: false,
          sparked: false,
          detected: false,
        });
      },
      setCameraPreset: (preset: MZCameraPreset) => {
        const p = CAMERA_PRESETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#070b15');
      scene.fog = new THREE.FogExp2('#070b15', 0.022);

      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 340);

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.copy(CAMERA_PRESETS.iso.pos);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: !lowGraphics,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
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
      controls.target.copy(CAMERA_PRESETS.iso.target);
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minDistance = 4.2;
      controls.maxDistance = 24;
      controls.addEventListener('start', () => {
        desiredCamRef.current = null;
      });
      controlsRef.current = controls;

      // Studio 3D IBL + HDR Selective Bloom + Color Grading + Vignette
      const studioEnv = !lowGraphics ? applyStudioEnvironment(renderer, scene, 0.72) : null;
      const studioComposer: StudioComposerBundle | null = !lowGraphics
        ? createStudioComposer(renderer, scene, camera, width, height, {
            bloomStrength: 0.48,
            bloomRadius: 0.44,
            bloomThreshold: 0.84,
          })
        : null;

      // ── Studio Lighting ──────────────────────────────────────────────────
      scene.add(new THREE.AmbientLight(0xdbeafe, lowGraphics ? 0.5 : 0.34));
      scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.54));

      const key = new THREE.DirectionalLight(0xffffff, 1.45);
      key.position.set(7, 13, 9);
      key.castShadow = !lowGraphics;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 36;
      key.shadow.camera.left = -10;
      key.shadow.camera.right = 10;
      key.shadow.camera.top = 10;
      key.shadow.camera.bottom = -10;
      scene.add(key);

      const rimCool = new THREE.DirectionalLight(0x22d3ee, 0.82);
      rimCool.position.set(-9, 6, -8);
      scene.add(rimCool);

      const rimWarm = new THREE.DirectionalLight(0xfbbf24, 0.36);
      rimWarm.position.set(8, 3, -7);
      scene.add(rimWarm);

      // ── Optical Breadboard Table (Procedural PBR + Normal + Roughness) ───
      const tableW = 14.4;
      const tableD = 10.6;
      const boardPBR = createBreadboardPBR(6.0, 4.4);
      const table = new THREE.Mesh(
        new THREE.BoxGeometry(tableW, 0.46, tableD),
        new THREE.MeshPhysicalMaterial({
          map: boardPBR.map,
          normalMap: boardPBR.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: boardPBR.roughnessMap,
          roughness: 0.46,
          metalness: 0.64,
          clearcoat: lowGraphics ? 0 : 0.56,
          clearcoatRoughness: 0.22,
        })
      );
      table.position.set(0, -0.23, TABLE_CENTER_Z);
      table.receiveShadow = true;
      scene.add(table);

      const tableBolts = buildInstancedTableBolts(tableW, tableD, 0.015);
      tableBolts.position.set(0, 0, TABLE_CENTER_Z);
      scene.add(tableBolts);

      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 110 : 340, {
        x: tableW,
        y: 5.5,
        z: tableD,
      });
      fluxParticles.points.position.set(0, 0, TABLE_CENTER_Z);
      scene.add(fluxParticles.points);

      const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.88, roughness: 0.24 });
      const sideF = new THREE.Mesh(new THREE.BoxGeometry(tableW + 0.16, 0.5, 0.12), trimMat);
      sideF.position.set(0, -0.23, TABLE_CENTER_Z + tableD / 2);
      scene.add(sideF);
      const sideB = sideF.clone();
      sideB.position.z = TABLE_CENTER_Z - tableD / 2;
      scene.add(sideB);

      // Corner vibration-isolation feet
      const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.2 });
      [
        [-6.3, TABLE_CENTER_Z + 4.4],
        [6.3, TABLE_CENTER_Z + 4.4],
        [-6.3, TABLE_CENTER_Z - 4.4],
        [6.3, TABLE_CENTER_Z - 4.4],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.8, 18), legMat);
        leg.position.set(lx, -0.86, lz);
        scene.add(leg);
      });

      // Subtle guide tracks etched onto breadboard showing optical square
      const guideGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(PT_SOURCE.x, 0.02, PT_SOURCE.z),
        new THREE.Vector3(PT_M2.x, 0.02, PT_M2.z),
        new THREE.Vector3(PT_D1.x, 0.02, PT_D1.z),
      ]);
      const guideGeo2 = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(PT_BS1.x, 0.02, PT_BS1.z),
        new THREE.Vector3(PT_M1.x, 0.02, PT_M1.z),
        new THREE.Vector3(PT_D0.x, 0.02, PT_D0.z),
      ]);
      const guideMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 });
      scene.add(new THREE.Line(guideGeo, guideMat));
      scene.add(new THREE.Line(guideGeo2, guideMat));

      // Interactive raycast targets
      const interactiveMeshes: THREE.Object3D[] = [];
      const selectRings: Record<MZInteractivePart, THREE.Mesh> = {} as any;
      let hoveredPart: MZInteractivePart | null = null;

      const registerInteractive = (part: MZInteractivePart, parent: THREE.Object3D, hitGeo: THREE.BufferGeometry, hitPos?: THREE.Vector3, ringRadius = 0.72) => {
        const hit = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
        if (hitPos) hit.position.copy(hitPos);
        hit.userData.mzPart = part;
        parent.add(hit);
        interactiveMeshes.push(hit);

        const ring = makeSelectRing(ringRadius);
        if (hitPos) {
          ring.position.x = hitPos.x;
          ring.position.z = hitPos.z;
        }
        ring.position.y = 0.025;
        scene.add(ring);
        selectRings[part] = ring;
      };

      // ── 1. Laser / Single-Photon Source ──────────────────────────────────
      const sourceGroup = new THREE.Group();
      addOpticalPost(sourceGroup, PT_SOURCE.x - 0.15, PT_SOURCE.z, BEAM_Y - 0.35);
      const laserBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.46, 1.55, 24),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.28 })
      );
      laserBody.rotation.z = Math.PI / 2;
      laserBody.position.set(PT_SOURCE.x - 0.35, BEAM_Y, PT_SOURCE.z);
      laserBody.castShadow = true;
      sourceGroup.add(laserBody);

      // Cooling fins
      for (let f = -0.5; f <= 0.1; f += 0.2) {
        const fin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 })
        );
        fin.rotation.z = Math.PI / 2;
        fin.position.set(PT_SOURCE.x - 0.35 + f, BEAM_Y, PT_SOURCE.z);
        sourceGroup.add(fin);
      }

      const emitterGlow = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.045, 12, 24),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.0 })
      );
      emitterGlow.rotation.y = Math.PI / 2;
      emitterGlow.position.set(PT_SOURCE.x + 0.44, BEAM_Y, PT_SOURCE.z);
      sourceGroup.add(emitterGlow);

      const srcLabel = new CSS2DObject(makeLabel('PHOTON SOURCE', 'Single / coherent'));
      srcLabel.position.set(PT_SOURCE.x - 0.3, BEAM_Y + 0.95, PT_SOURCE.z);
      sourceGroup.add(srcLabel);
      scene.add(sourceGroup);

      // ── 2. Cube Beam Splitters (BS1 fixed, BS2 removable) ────────────────
      const buildBeamSplitter = (pos: THREE.Vector3, diagonalAngleY: number, title: string, sub: string) => {
        const root = new THREE.Group();
        addOpticalPost(root, pos.x, pos.z, BEAM_Y - 0.48);

        const cubeGroup = new THREE.Group();
        cubeGroup.position.copy(pos);

        const glassMat = new THREE.MeshPhysicalMaterial({
          color: 0xa5f3fc,
          transparent: true,
          opacity: 0.36,
          roughness: 0.08,
          metalness: 0.1,
          transmission: 0.35,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        });
        const cube = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), glassMat);
        cube.castShadow = true;
        cubeGroup.add(cube);

        // Crisp glowing wireframe edges
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(0.96, 0.96, 0.96)),
          new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72 })
        );
        cubeGroup.add(edges);

        // 45° dielectric splitter film inside the glass cube
        const diagPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(1.28, 0.9),
          new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
          })
        );
        diagPlane.rotation.y = diagonalAngleY;
        cubeGroup.add(diagPlane);

        const lbl = new CSS2DObject(makeLabel(title, sub));
        lbl.position.set(0, 0.88, 0);
        cubeGroup.add(lbl);

        root.add(cubeGroup);
        scene.add(root);
        return { root, cubeGroup, label: lbl };
      };

      buildBeamSplitter(PT_BS1, -Math.PI / 4, 'BS1 (50:50)', 'Splits path');
      const bs2 = buildBeamSplitter(PT_BS2, Math.PI / 4, 'BS2 (50:50)', 'Click to remove');

      // BS2 vertical target & click hit area
      registerInteractive(
        'bs2',
        bs2.root,
        new THREE.BoxGeometry(1.4, 2.2, 1.4),
        new THREE.Vector3(PT_BS2.x, BEAM_Y, PT_BS2.z),
        0.78
      );

      // ── 3. Dielectric Mirrors (M1 & M2) ──────────────────────────────────
      const buildMirror = (pos: THREE.Vector3, rotY: number, title: string) => {
        const root = new THREE.Group();
        addOpticalPost(root, pos.x, pos.z, BEAM_Y - 0.56);

        const mount = new THREE.Group();
        mount.position.copy(pos);
        mount.rotation.y = rotY;

        const frame = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.62, 0.2, 28),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.28 })
        );
        frame.rotation.x = Math.PI / 2;
        frame.castShadow = true;
        mount.add(frame);

        const face = new THREE.Mesh(
          new THREE.CircleGeometry(0.52, 28),
          new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.22,
            metalness: 0.98,
            roughness: 0.04,
            side: THREE.DoubleSide,
          })
        );
        face.position.z = 0.11;
        mount.add(face);

        // Two precision brass micrometer knobs behind mirror
        const knobMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 });
        [
          [-0.36, 0.34],
          [0.36, -0.34],
        ].forEach(([kx, ky]) => {
          const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 14), knobMat);
          knob.rotation.x = Math.PI / 2;
          knob.position.set(kx, ky, -0.18);
          mount.add(knob);
        });

        const lbl = new CSS2DObject(makeLabel(title, 'Mirror 45°'));
        lbl.position.set(0, 0.96, 0);
        mount.add(lbl);

        root.add(mount);
        scene.add(root);
      };

      buildMirror(PT_M1, Math.PI / 4, 'M1');
      buildMirror(PT_M2, -Math.PI * 0.75, 'M2');

      // ── 4. Sapphire Phase Shifter (φ dial on Upper Arm) ──────────────────
      const phaseRoot = new THREE.Group();
      addOpticalPost(phaseRoot, PT_PHASE.x, PT_PHASE.z, BEAM_Y - 0.55);

      const phaseHolder = new THREE.Group();
      phaseHolder.position.copy(PT_PHASE);

      const phasePlateMat = new THREE.MeshPhysicalMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.62,
        roughness: 0.08,
        metalness: 0.1,
        clearcoat: 1,
      });
      const phasePlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.08, 1.08), phasePlateMat);
      phaseHolder.add(phasePlate);

      const phaseFrame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.25, 1.1, 1.1)),
        new THREE.LineBasicMaterial({ color: 0xfde68a })
      );
      phasePlate.add(phaseFrame);

      const phaseLabel = new CSS2DObject(makeLabel('PHASE φ', '0°', '#fbbf24'));
      phaseLabel.position.set(0, 0.96, 0);
      phaseHolder.add(phaseLabel);

      phaseRoot.add(phaseHolder);
      scene.add(phaseRoot);

      registerInteractive(
        'phase',
        phaseRoot,
        new THREE.BoxGeometry(1.1, 1.9, 1.3),
        new THREE.Vector3(PT_PHASE.x, BEAM_Y, PT_PHASE.z),
        0.68
      );

      // ── 5. Removable Which-Way Sensor Gantry (Upper Arm) ─────────────────
      const sensorRoot = new THREE.Group();
      addOpticalPost(sensorRoot, PT_SENSOR.x, PT_SENSOR.z, BEAM_Y - 0.55, 0.11);

      const sensorGroup = new THREE.Group();
      sensorGroup.position.copy(PT_SENSOR);

      const sensorHousing = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.11, 16, 32),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 })
      );
      sensorHousing.rotation.y = Math.PI / 2;
      sensorGroup.add(sensorHousing);

      const sensorLedMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        emissive: 0x1e293b,
        emissiveIntensity: 0.3,
      });
      const sensorLed = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.035, 10, 32), sensorLedMat);
      sensorLed.rotation.y = Math.PI / 2;
      sensorGroup.add(sensorLed);

      const sensorLabel = new CSS2DObject(makeLabel('PATH SENSOR', 'OFF', '#94a3b8'));
      sensorLabel.position.set(0, 0.92, 0);
      sensorGroup.add(sensorLabel);

      sensorRoot.add(sensorGroup);
      scene.add(sensorRoot);

      registerInteractive(
        'which-way',
        sensorRoot,
        new THREE.BoxGeometry(0.95, 1.9, 1.25),
        new THREE.Vector3(PT_SENSOR.x, BEAM_Y, PT_SENSOR.z),
        0.68
      );

      // ── 6. Mechanical Beam Shutters (Upper & Lower Arms) ─────────────────
      const buildShutter = (pos: THREE.Vector3, rotY: number, labelText: string, part: MZInteractivePart) => {
        const root = new THREE.Group();
        addOpticalPost(root, pos.x, pos.z, BEAM_Y - 0.55, 0.1);

        const pivot = new THREE.Group();
        pivot.position.set(pos.x, BEAM_Y + 0.55, pos.z);
        pivot.rotation.y = rotY;

        const bladeMat = new THREE.MeshStandardMaterial({
          color: 0x111827,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.35,
          metalness: 0.5,
          roughness: 0.55,
        });
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 0.12), bladeMat);
        blade.position.y = 0.2;
        pivot.add(blade);

        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 0.1, 0.14),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e })
        );
        stripe.position.y = -0.18;
        blade.add(stripe);

        const lbl = new CSS2DObject(makeLabel(labelText, 'OPEN', '#10b981'));
        lbl.position.set(0, 0.88, 0);
        pivot.add(lbl);

        root.add(pivot);
        scene.add(root);

        registerInteractive(
          part,
          root,
          new THREE.BoxGeometry(1.15, 2.0, 1.15),
          new THREE.Vector3(pos.x, BEAM_Y, pos.z),
          0.62
        );

        return { blade, label: lbl };
      };

      const upperShutter = buildShutter(PT_SHUTTER_UPPER, 0, 'UPPER GATE', 'shutter-upper');
      const lowerShutter = buildShutter(PT_SHUTTER_LOWER, Math.PI / 2, 'LOWER GATE', 'shutter-lower');

      // ── 7. Avalanche Photodiode Detectors (D0 & D1) ──────────────────────
      const buildDetector = (pos: THREE.Vector3, lookDir: THREE.Vector3, name: string, accentHex: number) => {
        const root = new THREE.Group();
        addOpticalPost(root, pos.x, pos.z, BEAM_Y - 0.5);

        const housing = new THREE.Group();
        housing.position.copy(pos);
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), lookDir);
        housing.quaternion.copy(quat);

        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.62, 0.92, 24),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.78, roughness: 0.3 })
        );
        body.rotation.x = Math.PI / 2;
        body.position.z = -0.35;
        body.castShadow = true;
        housing.add(body);

        const ledRingMat = new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 0.8,
          roughness: 0.25,
        });
        const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 14, 32), ledRingMat);
        ledRing.position.z = 0.12;
        housing.add(ledRing);

        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(0.39, 28),
          new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.25 })
        );
        lens.position.z = 0.11;
        housing.add(lens);

        const lbl = new CSS2DObject(makeLabel(name, '0%'));
        lbl.position.set(0, 0.96, -0.2);
        housing.add(lbl);

        root.add(housing);
        scene.add(root);
        return { ledRingMat, lensMat: lens.material as THREE.MeshBasicMaterial, label: lbl };
      };

      const detD0 = buildDetector(PT_D0, new THREE.Vector3(-1, 0, 0), 'DETECTOR D0', 0x22d3ee);
      const detD1 = buildDetector(PT_D1, new THREE.Vector3(0, 0, 1), 'DETECTOR D1', 0xfb7185);

      // ── 8. Laser / 3D Electromagnetic Wave Beams ─────────────────────────
      const beamIn = createLaserBeam(PT_SOURCE.clone().setX(PT_SOURCE.x + 0.45), PT_BS1, 0x38bdf8, 0x0ea5e9, 44);
      const beamUpper1 = createLaserBeam(PT_BS1, PT_M1, 0x38bdf8, 0x0284c7, 52);
      const beamUpper2 = createLaserBeam(PT_M1, PT_PHASE, 0x38bdf8, 0x0284c7, 40);
      const beamUpper3 = createLaserBeam(PT_PHASE, PT_BS2, 0xfbbf24, 0xd97706, 28); // amber after phase shift!
      const beamLower1 = createLaserBeam(PT_BS1, PT_M2, 0x67e8f9, 0x06b6d4, 52);
      const beamLower2 = createLaserBeam(PT_M2, PT_BS2, 0x67e8f9, 0x06b6d4, 52);
      const beamOutD0 = createLaserBeam(PT_BS2, PT_D0, 0x22d3ee, 0x06b6d4, 48);
      const beamOutD1 = createLaserBeam(PT_BS2, PT_D1, 0xfb7185, 0xe11d48, 42);

      [beamIn, beamUpper1, beamUpper2, beamUpper3, beamLower1, beamLower2, beamOutD0, beamOutD1].forEach((b) =>
        scene.add(b.group)
      );

      // Dynamic photon / starburst FX group
      const fxGroup = new THREE.Group();
      scene.add(fxGroup);
      fxGroupRef.current = fxGroup;

      // ── Pointer Raycasting (Hover + Direct Click-to-Toggle) ──────────────
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const getHitPart = (e: PointerEvent): MZInteractivePart | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        return hits.length > 0 ? (hits[0].object.userData.mzPart as MZInteractivePart) : null;
      };

      const onPointerMove = (e: PointerEvent) => {
        const hit = getHitPart(e);
        hoveredPart = hit;
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      };

      const onPointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };

      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const hit = getHitPart(e);
        if (hit) onPartClickRef.current(hit);
      };

      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Responsive container resize observer
      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const nw = Math.max(entry.contentRect.width, 280);
          const nh = Math.max(entry.contentRect.height, 280);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
          studioComposer?.setSize(nw, nh);
          labelRenderer.setSize(nw, nh);
        }
      });
      resizeObserver.observe(container);

      // Helper to linearly interpolate along piecewise polyline
      const evalPath = (pts: THREE.Vector3[], t: number, out: THREE.Vector3) => {
        const u = Math.max(0, Math.min(1, t));
        const seg = u * (pts.length - 1);
        const i = Math.min(pts.length - 2, Math.floor(seg));
        const frac = seg - i;
        out.lerpVectors(pts[i], pts[i + 1], frac);
      };

      // ── 60 FPS Main Render Loop ──────────────────────────────────────────
      let rafId = 0;
      let prevTime = performance.now();
      let sensorFlashTimer = 0;

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
        const t = now * 0.001;

        const cfg = configRef.current;
        const ana = analysisRef.current;
        const mode = viewModeRef.current;
        const sel = selectedPartRef.current;

        // Smooth camera transition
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

        // Smooth BS2 glide in / out (raised when removed!)
        const bs2TargetY = cfg.bs2Present ? BEAM_Y : BEAM_Y + 2.0;
        bs2.cubeGroup.position.y += (bs2TargetY - bs2.cubeGroup.position.y) * Math.min(1, dt * 10);
        bs2.label.element.innerHTML = `BS2 (50:50)<div style="font-size:8.5px;font-weight:600;color:${
          cfg.bs2Present ? '#22d3ee' : '#fb7185'
        }">${cfg.bs2Present ? 'IN · Click to remove' : 'OUT · Click to insert'}</div>`;

        // Smooth shutter drop
        const upClosed = cfg.blockedArm === 'upper';
        const loClosed = cfg.blockedArm === 'lower';
        upperShutter.blade.position.y += ((upClosed ? -0.58 : 0.42) - upperShutter.blade.position.y) * Math.min(1, dt * 12);
        lowerShutter.blade.position.y += ((loClosed ? -0.58 : 0.42) - lowerShutter.blade.position.y) * Math.min(1, dt * 12);
        upperShutter.label.element.innerHTML = `UPPER GATE<div style="font-size:8.5px;font-weight:600;color:${
          upClosed ? '#fb7185' : '#34d399'
        }">${upClosed ? 'BLOCKED' : 'OPEN'}</div>`;
        lowerShutter.label.element.innerHTML = `LOWER GATE<div style="font-size:8.5px;font-weight:600;color:${
          loClosed ? '#fb7185' : '#34d399'
        }">${loClosed ? 'BLOCKED' : 'OPEN'}</div>`;

        // Phase shifter plate optical thickness/glow reaction
        const phiRad = (cfg.phaseDeg * Math.PI) / 180;
        const thicknessScale = 0.65 + (cfg.phaseDeg / 360) * 1.45;
        phasePlate.scale.x += (thicknessScale - phasePlate.scale.x) * Math.min(1, dt * 10);
        phasePlateMat.emissiveIntensity = 0.28 + 0.42 * (cfg.phaseDeg / 360);
        phaseLabel.element.innerHTML = `PHASE φ<div style="font-size:8.5px;font-weight:600;color:#fbbf24">${Math.round(
          cfg.phaseDeg
        )}°</div>`;

        // Which-way sensor LED state
        if (sensorFlashTimer > 0) sensorFlashTimer = Math.max(0, sensorFlashTimer - dt);
        if (cfg.whichWayStrength > 0.05) {
          sensorLedMat.color.set(sensorFlashTimer > 0 ? 0x6ee7b7 : 0xf59e0b);
          sensorLedMat.emissive.set(sensorFlashTimer > 0 ? 0x10b981 : 0xd97706);
          sensorLedMat.emissiveIntensity = sensorFlashTimer > 0 ? 2.6 : 0.9 + cfg.whichWayStrength * 0.9;
        } else {
          sensorLedMat.color.set(0x475569);
          sensorLedMat.emissive.set(0x1e293b);
          sensorLedMat.emissiveIntensity = 0.25;
        }
        sensorLabel.element.innerHTML = `PATH SENSOR<div style="font-size:8.5px;font-weight:600;color:${
          cfg.whichWayStrength > 0.05 ? '#fbbf24' : '#94a3b8'
        }">${cfg.whichWayStrength >= 0.99 ? 'ON (100%)' : cfg.whichWayStrength > 0.05 ? `${Math.round(cfg.whichWayStrength * 100)}% WEAK` : 'OFF'}</div>`;

        // Selection / hover rings
        (Object.keys(selectRings) as MZInteractivePart[]).forEach((part) => {
          const mat = selectRings[part].material as THREE.MeshBasicMaterial;
          const isHot = part === hoveredPart || part === sel;
          mat.opacity += ((isHot ? 0.88 : 0.14) - mat.opacity) * Math.min(1, dt * 12);
          mat.color.set(part === hoveredPart ? 0x67e8f9 : part === sel ? 0xfbbf24 : 0x64748b);
        });

        // Detector live intensity glow & labels
        detD0.ledRingMat.emissiveIntensity = 0.18 + ana.pD0 * 2.4;
        detD0.lensMat.opacity = 0.08 + ana.pD0 * 0.55;
        detD0.label.element.innerHTML = `DETECTOR D0<div style="font-size:9px;font-weight:700;color:#22d3ee">${Math.round(
          ana.pD0 * 100
        )}%</div>`;

        detD1.ledRingMat.emissiveIntensity = 0.18 + ana.pD1 * 2.4;
        detD1.lensMat.opacity = 0.08 + ana.pD1 * 0.55;
        detD1.label.element.innerHTML = `DETECTOR D1<div style="font-size:9px;font-weight:700;color:#fb7185">${Math.round(
          ana.pD1 * 100
        )}%</div>`;

        // Update beams based on viewing mode
        const showWave = mode === 'wave';
        const showBeam = mode === 'beam';
        const upperMidInt = upClosed ? 0 : 0.5;
        const lowerInt = loClosed ? 0 : 0.5;
        // Phase shifts visibly on the upper arm AFTER passing the sapphire cell
        const distU1 = PT_BS1.distanceTo(PT_M1);
        const distU2 = PT_M1.distanceTo(PT_PHASE);
        const distL1 = PT_BS1.distanceTo(PT_M2);

        updateLaserBeam(beamIn, 1.0, t, 0, showWave, showBeam);
        updateLaserBeam(beamUpper1, upClosed ? 0 : 0.5, t, 0, showWave, showBeam);
        updateLaserBeam(beamUpper2, upperMidInt, t, distU1 * 1.9, showWave, showBeam);
        updateLaserBeam(beamUpper3, upperMidInt, t, (distU1 + distU2) * 1.9 + phiRad, showWave, showBeam);
        updateLaserBeam(beamLower1, lowerInt, t, 0, showWave, showBeam);
        updateLaserBeam(beamLower2, lowerInt, t, distL1 * 1.9, showWave, showBeam);
        updateLaserBeam(beamOutD0, ana.pD0, t, (distU1 + distU2) * 1.9, showWave, showBeam);
        updateLaserBeam(beamOutD1, ana.pD1, t, (distU1 + distU2) * 1.9 + Math.PI, showWave, showBeam);

        // Update discrete flying single photons (with twin superposition ghosting!)
        const photons = photonsRef.current;
        for (let i = photons.length - 1; i >= 0; i--) {
          const p = photons[i];
          p.progress += dt * 0.42;

          if (p.progress < 0.2) {
            // Source -> BS1 (single crisp orb)
            const u = p.progress / 0.2;
            p.groupUpper.position.lerpVectors(PT_SOURCE, PT_BS1, u);
            p.groupUpper.visible = true;
            p.groupLower.visible = false;
            (p.groupUpper.material as THREE.MeshBasicMaterial).opacity = 0.95;
          } else if (p.progress < 0.72) {
            // Inside interferometer arms
            const u = (p.progress - 0.2) / 0.52;
            const upperPath = [PT_BS1, PT_M1, PT_BS2];
            const lowerPath = [PT_BS1, PT_M2, PT_BS2];

            evalPath(upperPath, u, p.groupUpper.position);
            evalPath(lowerPath, u, p.groupLower.position);

            const isCoherent = cfg.blockedArm === 'none' && cfg.whichWayStrength < 0.5;
            if (isCoherent) {
              // Ghostly quantum superposition wavepackets on both paths!
              p.groupUpper.visible = true;
              p.groupLower.visible = true;
              (p.groupUpper.material as THREE.MeshBasicMaterial).opacity = 0.56;
              (p.groupLower.material as THREE.MeshBasicMaterial).opacity = 0.56;
            } else {
              // Single definite path (either blocked or observed by sensor)
              p.groupUpper.visible = p.sample.chosenArm === 'upper';
              p.groupLower.visible = p.sample.chosenArm === 'lower';
              (p.groupUpper.material as THREE.MeshBasicMaterial).opacity = 0.95;
              (p.groupLower.material as THREE.MeshBasicMaterial).opacity = 0.95;
            }

            // Spark at shutter if blocked
            if (p.sample.blocked && !p.sparked && u >= 0.25) {
              p.sparked = true;
              const sparkPos = p.sample.chosenArm === 'upper' ? PT_SHUTTER_UPPER : PT_SHUTTER_LOWER;
              addBurst(sparkPos, 0xfbbf24, 2.2, 0.35);
              onDetectRef.current?.('blocked', p.sample.sensorTriggered);
              fxGroup.remove(p.groupUpper);
              fxGroup.remove(p.groupLower);
              photons.splice(i, 1);
              continue;
            }

            // Trigger flash ring at which-way sensor
            if (p.sample.sensorTriggered && !p.sensorFlashed && u >= 0.68) {
              p.sensorFlashed = true;
              sensorFlashTimer = 0.28;
              addBurst(PT_SENSOR, 0x34d399, 2.4, 0.32);
            }
          } else {
            // Recombined output -> D0 or D1
            const u = (p.progress - 0.72) / 0.28;
            const targetDet = p.sample.detector === 'D0' ? PT_D0 : PT_D1;
            const detColor = p.sample.detector === 'D0' ? 0x22d3ee : 0xfb7185;
            p.groupUpper.visible = true;
            p.groupLower.visible = false;
            (p.groupUpper.material as THREE.MeshBasicMaterial).color.set(detColor);
            (p.groupUpper.material as THREE.MeshBasicMaterial).opacity = 0.98;
            p.groupUpper.position.lerpVectors(PT_BS2, targetDet, u);

            if (u >= 1 && !p.detected) {
              p.detected = true;
              addBurst(targetDet, detColor, 3.0, 0.45);
              onDetectRef.current?.(p.sample.detector, p.sample.sensorTriggered);
              fxGroup.remove(p.groupUpper);
              fxGroup.remove(p.groupLower);
              photons.splice(i, 1);
            }
          }
        }

        // Update radial starburst bursts
        const bursts = burstsRef.current;
        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i];
          b.life += dt;
          const k = b.life / b.maxLife;
          b.mesh.scale.setScalar(1 + k * b.expand);
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
          if (k >= 1) {
            fxGroup.remove(b.mesh);
            b.mesh.geometry.dispose();
            (b.mesh.material as THREE.Material).dispose();
            bursts.splice(i, 1);
          }
        }

        fluxParticles.update(performance.now() * 0.001, 0.14 + configRef.current.whichWayStrength * 0.78);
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
        className={`relative w-full h-full min-h-[420px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070b15] ${className}`}
        aria-label="Interactive 3D Mach-Zehnder Interferometer optical bench"
      />
    );
  }
);

MachZehnder3DWorkbench.displayName = 'MachZehnder3DWorkbench';

export default MachZehnder3DWorkbench;
