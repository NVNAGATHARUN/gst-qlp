import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import { bitstring, type GroverPhase } from '../../lib/labs/groverEngine';
import {
  applyStudioEnvironment,
  createAmbientFluxParticles,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

export type GroverCameraPreset = 'iso' | 'front' | 'top' | 'target';

export interface Grover3DHandle {
  triggerOraclePulse: (targetIdx: number) => void;
  triggerDiffusionWave: () => void;
  triggerMeasureBeam: (measuredIdx: number) => void;
  setCameraPreset: (preset: GroverCameraPreset) => void;
}

interface Grover3DWorkbenchProps {
  numQubits: 2 | 3 | 4;
  targetIndex: number;
  amplitudes: number[];
  mean: number;
  phase: GroverPhase;
  lastMeasuredIndex: number | null;
  onSelectTarget: (index: number) => void;
  lowGraphics?: boolean;
  className?: string;
}

const AMP_SCALE = 3.2; // Visual height for amplitude = 1.0

const CAMERA_TARGETS: Record<GroverCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(0, 6.2, 12.6), target: new THREE.Vector3(0, 0.7, 0) },
  front: { pos: new THREE.Vector3(0, 1.35, 13.8), target: new THREE.Vector3(0, 0.65, 0) },
  top: { pos: new THREE.Vector3(0, 15.2, 0.2), target: new THREE.Vector3(0, 0, 0) },
  target: { pos: new THREE.Vector3(0, 3.6, 8.2), target: new THREE.Vector3(0, 0.9, 0) },
};

function makePillarLabel(bits: string, isTarget: boolean, amp: number): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: ui-monospace, SFMono-Regular, Menlo, monospace',
    'font-size: 9px',
    'font-weight: 700',
    'padding: 1px 5px',
    'border-radius: 5px',
    'pointer-events: none',
    'user-select: none',
    'white-space: nowrap',
    'text-align: center',
    'line-height: 1.2',
    'backdrop-filter: blur(4px)',
    `color: ${isTarget ? '#fef08a' : '#e2e8f0'}`,
    `background: ${isTarget ? 'rgba(120, 53, 15, 0.9)' : 'rgba(15, 23, 42, 0.85)'}`,
    `border: 1px solid ${isTarget ? 'rgba(251, 191, 36, 0.75)' : 'rgba(148, 163, 184, 0.28)'}`,
  ].join(';');
  const pct = Math.round(amp * amp * 100);
  el.innerHTML = `${isTarget ? '★ ' : ''}|${bits}⟩<div style="font-size:8px;color:${amp < -0.001 ? '#fb7185' : isTarget ? '#fde047' : '#67e8f9'}">${pct}%</div>`;
  return el;
}

interface PillarVisual {
  index: number;
  group: THREE.Group;
  bar: THREE.Mesh;
  barMat: THREE.MeshPhysicalMaterial;
  cap: THREE.Mesh;
  capMat: THREE.MeshStandardMaterial;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  label: CSS2DObject;
  hitBox: THREE.Mesh;
  currentAmp: number;
  worldPos: THREE.Vector3;
}

interface Spark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const Grover3DWorkbench = forwardRef<Grover3DHandle, Grover3DWorkbenchProps>(
  (
    {
      numQubits,
      targetIndex,
      amplitudes,
      mean,
      phase,
      lastMeasuredIndex,
      onSelectTarget,
      lowGraphics = false,
      className = '',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const propsRef = useRef({ numQubits, targetIndex, amplitudes, mean, phase, lastMeasuredIndex });
    const onSelectRef = useRef(onSelectTarget);

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

    const oraclePulseRef = useRef<{ active: boolean; idx: number; age: number }>({
      active: false,
      idx: targetIndex,
      age: 0,
    });
    const diffWaveRef = useRef<{ active: boolean; age: number }>({ active: false, age: 0 });
    const measureBeamRef = useRef<{ active: boolean; idx: number; age: number }>({
      active: false,
      idx: 0,
      age: 0,
    });
    const pillarsRef = useRef<PillarVisual[]>([]);
    const fxGroupRef = useRef<THREE.Group | null>(null);
    const sparksRef = useRef<Spark[]>([]);

    useEffect(() => {
      propsRef.current = { numQubits, targetIndex, amplitudes, mean, phase, lastMeasuredIndex };
    }, [numQubits, targetIndex, amplitudes, mean, phase, lastMeasuredIndex]);

    useEffect(() => {
      onSelectRef.current = onSelectTarget;
    }, [onSelectTarget]);

    const spawnSparks = (origin: THREE.Vector3, colorHex: number, count: number) => {
      const fx = fxGroupRef.current;
      if (!fx) return;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), mat);
        mesh.position.copy(origin);
        fx.add(mesh);
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 1.6 + Math.random() * 2.2;
        sparksRef.current.push({
          mesh,
          mat,
          vel: new THREE.Vector3(Math.cos(angle) * speed, 1.4 + Math.random() * 2.5, Math.sin(angle) * speed),
          life: 0,
          maxLife: 0.75 + Math.random() * 0.4,
        });
      }
    };

    useImperativeHandle(ref, () => ({
      triggerOraclePulse: (targetIdx: number) => {
        oraclePulseRef.current = { active: true, idx: targetIdx, age: 0 };
        const pv = pillarsRef.current[targetIdx];
        if (pv) spawnSparks(new THREE.Vector3(pv.worldPos.x, 0.25, pv.worldPos.z), 0xf43f5e, 14);
      },
      triggerDiffusionWave: () => {
        diffWaveRef.current = { active: true, age: 0 };
        const pv = pillarsRef.current[propsRef.current.targetIndex];
        if (pv) spawnSparks(new THREE.Vector3(pv.worldPos.x, 1.4, pv.worldPos.z), 0x22d3ee, 16);
      },
      triggerMeasureBeam: (measuredIdx: number) => {
        measureBeamRef.current = { active: true, idx: measuredIdx, age: 0 };
        const pv = pillarsRef.current[measuredIdx];
        if (pv) spawnSparks(new THREE.Vector3(pv.worldPos.x, Math.max(0.4, Math.abs(pv.currentAmp) * AMP_SCALE), pv.worldPos.z), 0xfbbf24, 22);
      },
      setCameraPreset: (preset: GroverCameraPreset) => {
        if (preset === 'target') {
          const pv = pillarsRef.current[propsRef.current.targetIndex];
          if (pv) {
            desiredCamRef.current = {
              pos: new THREE.Vector3(pv.worldPos.x * 1.15, 3.2, pv.worldPos.z + 5.8),
              target: new THREE.Vector3(pv.worldPos.x, 0.9, pv.worldPos.z),
            };
            return;
          }
        }
        const p = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#060a14');
      scene.fog = new THREE.FogExp2('#060a14', 0.018);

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
      controls.maxPolarAngle = Math.PI * 0.62; // allow glancing underneath to see flipped negative phase pillars!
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
            bloomStrength: 0.48,
            bloomRadius: 0.45,
            bloomThreshold: 0.82,
          })
        : null;

      // Studio lighting
      scene.add(new THREE.AmbientLight(0xdbeafe, lowGraphics ? 0.52 : 0.34));
      scene.add(new THREE.HemisphereLight(0xa78bfa, 0x0f172a, 0.52));
      const key = new THREE.DirectionalLight(0xffffff, 1.44);
      key.position.set(7, 14, 10);
      key.castShadow = !lowGraphics;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);
      const rimV = new THREE.DirectionalLight(0xa855f7, 0.86);
      rimV.position.set(-10, 6, -8);
      scene.add(rimV);
      const rimC = new THREE.DirectionalLight(0x22d3ee, 0.76);
      rimC.position.set(9, 4, -8);
      scene.add(rimC);

      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 110 : 360, {
        x: 15,
        y: 6.5,
        z: 15,
      });
      scene.add(fluxParticles.points);

      // ── Circular Optical Arena & Reflective Zero-Amplitude Glass Plane ─────
      const zeroPlaneMat = new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.58,
        roughness: 0.14,
        metalness: 0.72,
        clearcoat: lowGraphics ? 0 : 1,
        clearcoatRoughness: 0.1,
        reflectivity: 1,
        side: THREE.DoubleSide,
      });
      const zeroPlane = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 0.04, 64), zeroPlaneMat);
      zeroPlane.position.set(0, -0.02, 0);
      zeroPlane.receiveShadow = true;
      scene.add(zeroPlane);

      const outerRingMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.85,
        roughness: 0.26,
      });
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(6.85, 0.14, 16, 72), outerRingMat);
      outerRing.rotation.x = Math.PI / 2;
      scene.add(outerRing);

      const brassRingMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        metalness: 0.88,
        roughness: 0.22,
      });
      const brassRing = new THREE.Mesh(new THREE.TorusGeometry(6.45, 0.04, 12, 72), brassRingMat);
      brassRing.rotation.x = Math.PI / 2;
      brassRing.position.set(0, 0.02, 0);
      scene.add(brassRing);

      const innerGrid = new THREE.GridHelper(13, 13, 0x334155, 0x1e293b);
      innerGrid.position.set(0, 0.01, 0);
      scene.add(innerGrid);

      // Lower floor pedestal ring below negative amplitudes so phase flips feel grounded
      const floorRingMat = new THREE.MeshStandardMaterial({
        color: 0x1e1b4b,
        emissive: 0x312e81,
        emissiveIntensity: 0.25,
        roughness: 0.65,
      });
      const floorDisc = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.9, 0.18, 64), floorRingMat);
      floorDisc.position.set(0, -3.5, 0);
      scene.add(floorDisc);

      // Translucent Mean-Amplitude Sheet (μ) — glides vertically to exact mean!
      const meanMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const meanDisc = new THREE.Mesh(new THREE.CircleGeometry(6.15, 48), meanMat);
      meanDisc.rotation.x = -Math.PI / 2;
      scene.add(meanDisc);

      const meanRimMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
      });
      const meanRim = new THREE.Mesh(new THREE.TorusGeometry(6.15, 0.032, 8, 64), meanRimMat);
      meanRim.rotation.x = Math.PI / 2;
      scene.add(meanRim);

      const meanLabelEl = document.createElement('div');
      meanLabelEl.style.cssText =
        'font-family: ui-monospace, monospace; font-size: 9px; font-weight: 700; color: #fde047; background: rgba(15,23,42,0.88); border: 1px solid rgba(251,191,36,0.6); padding: 1px 6px; border-radius: 5px; pointer-events: none; white-space: nowrap;';
      meanLabelEl.textContent = 'MEAN μ';
      const meanLabel = new CSS2DObject(meanLabelEl);
      meanLabel.position.set(-5.6, 0.2, 0);
      scene.add(meanLabel);

      // ── Sweeping FX Rings & Readout Laser ───────────────────────────────────
      const oracleRingMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const oracleRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.075, 12, 36), oracleRingMat);
      oracleRing.rotation.x = Math.PI / 2;
      scene.add(oracleRing);

      const diffRingMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const diffRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 12, 64), diffRingMat);
      diffRing.rotation.x = Math.PI / 2;
      scene.add(diffRing);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const measureBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 7.6, 20, 1, true), beamMat);
      measureBeam.position.set(0, 2.2, 0);
      scene.add(measureBeam);

      // Dynamic Pillar Group
      const pillarsGroup = new THREE.Group();
      scene.add(pillarsGroup);

      const fxGroup = new THREE.Group();
      scene.add(fxGroup);
      fxGroupRef.current = fxGroup;

      const hitMeshes: THREE.Object3D[] = [];
      const pillarList: PillarVisual[] = [];

      const N = 1 << numQubits;
      const barRadius = numQubits === 2 ? 0.62 : numQubits === 3 ? 0.44 : 0.3;
      const arcRadius = numQubits === 2 ? 3.1 : numQubits === 3 ? 4.2 : 5.0;

      for (let i = 0; i < N; i++) {
        // Arrange states in an ergonomic front-facing semicircular amphitheater
        const u = N === 1 ? 0.5 : i / (N - 1);
        const angle = numQubits === 4
          ? Math.PI * 0.92 - u * Math.PI * 1.84 // wide horseshoe for 16 pillars
          : Math.PI * 0.82 - u * Math.PI * 0.64; // front amphitheater arc for 4 & 8

        const x = numQubits === 4 ? Math.sin(angle) * arcRadius : Math.cos(angle) * arcRadius;
        const z = numQubits === 4 ? Math.cos(angle) * arcRadius * 0.82 : (1 - Math.sin(angle)) * arcRadius * 0.55 - 0.8;

        const g = new THREE.Group();
        g.position.set(x, 0, z);

        // Glowing pedestal ring on zero-plane
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        });
        const halo = new THREE.Mesh(new THREE.RingGeometry(barRadius * 1.05, barRadius * 1.38, 28), haloMat);
        halo.rotation.x = -Math.PI / 2;
        halo.position.set(0, 0.025, 0);
        g.add(halo);

        // Main signed amplitude pillar
        const barGeo = new THREE.CylinderGeometry(barRadius, barRadius * 1.04, 1, 24);
        const barMat = new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.45,
          metalness: 0.35,
          roughness: 0.16,
          transmission: lowGraphics ? 0 : 0.25,
          transparent: true,
          opacity: 0.92,
          clearcoat: 0.8,
        });
        const bar = new THREE.Mesh(barGeo, barMat);
        bar.castShadow = !lowGraphics;
        g.add(bar);

        // Bright energy cap
        const capMat = new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x22d3ee,
          emissiveIntensity: 0.9,
          metalness: 0.6,
          roughness: 0.15,
        });
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(barRadius * 1.02, barRadius * 1.02, 0.08, 24), capMat);
        g.add(cap);

        // Clickable hit volume
        const hitBox = new THREE.Mesh(
          new THREE.BoxGeometry(barRadius * 2.5, 4.4, barRadius * 2.5),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitBox.position.set(0, 1.0, 0);
        hitBox.userData.groverIndex = i;
        g.add(hitBox);
        hitMeshes.push(hitBox);

        const label = new CSS2DObject(makePillarLabel(bitstring(i, numQubits), i === targetIndex, amplitudes[i] ?? 0));
        label.position.set(0, 0.85, 0);
        g.add(label);

        pillarsGroup.add(g);
        pillarList.push({
          index: i,
          group: g,
          bar,
          barMat,
          cap,
          capMat,
          halo,
          haloMat,
          label,
          hitBox,
          currentAmp: amplitudes[i] ?? 0,
          worldPos: new THREE.Vector3(x, 0, z),
        });
      }
      pillarsRef.current = pillarList;

      // Raycasting hover & click to pick marked target state |ω⟩
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const findIndex = (e: PointerEvent): number | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        return hits.length > 0 ? (hits[0].object.userData.groverIndex as number) : null;
      };

      const onMove = (e: PointerEvent) => {
        renderer.domElement.style.cursor = findIndex(e) !== null ? 'pointer' : 'grab';
      };
      const onDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };
      const onUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const idx = findIndex(e);
        if (idx !== null) onSelectRef.current(idx);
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

      // ── 60 FPS Main Render Loop ─────────────────────────────────────────────
      let rafId = 0;
      let prevTime = performance.now();
      let currentMeanY = mean * AMP_SCALE;

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
        const tSec = now * 0.001;
        const pr = propsRef.current;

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

        // Smoothly glide the translucent Mean plane (μ)
        const targetMeanY = pr.mean * AMP_SCALE;
        currentMeanY += (targetMeanY - currentMeanY) * Math.min(1, dt * 7);
        meanDisc.position.set(0, currentMeanY, 0);
        meanRim.position.set(0, currentMeanY, 0);
        meanLabel.position.set(-5.6, currentMeanY + 0.16, 0);
        meanLabelEl.textContent = `MEAN μ = ${pr.mean.toFixed(2)}`;

        // Animate each amplitude pillar smoothly (including BELOW 0 for phase flips!)
        for (const pv of pillarList) {
          const targetAmp = pr.amplitudes[pv.index] ?? 0;
          pv.currentAmp += (targetAmp - pv.currentAmp) * Math.min(1, dt * 8.5);
          const absH = Math.max(0.05, Math.abs(pv.currentAmp) * AMP_SCALE);
          const sign = pv.currentAmp >= 0 ? 1 : -1;
          const isTarget = pv.index === pr.targetIndex;
          const isNeg = pv.currentAmp < -0.005;
          const isMeasured = pr.lastMeasuredIndex === pv.index;

          pv.bar.scale.set(1, absH, 1);
          pv.bar.position.set(0, sign * (absH / 2), 0);
          pv.cap.position.set(0, sign * absH, 0);

          if (isNeg) {
            // Oracle-flipped negative phase state glows dramatic crimson-rose
            pv.barMat.color.setHex(0xfb7185);
            pv.barMat.emissive.setHex(0xe11d48);
            pv.barMat.emissiveIntensity = 0.9 + Math.sin(tSec * 6) * 0.2;
            pv.capMat.color.setHex(0xffe4e6);
            pv.capMat.emissive.setHex(0xf43f5e);
            pv.haloMat.color.setHex(0xf43f5e);
            pv.haloMat.opacity = 0.85;
          } else if (isTarget) {
            // Marked target state glows blazing solar gold
            pv.barMat.color.setHex(0xfbbf24);
            pv.barMat.emissive.setHex(0xd97706);
            pv.barMat.emissiveIntensity = 0.72 + Math.sin(tSec * 3.5) * 0.14;
            pv.capMat.color.setHex(0xfef9c3);
            pv.capMat.emissive.setHex(0xfbbf24);
            pv.haloMat.color.setHex(0xfbbf24);
            pv.haloMat.opacity = 0.88;
          } else if (isMeasured) {
            pv.barMat.color.setHex(0x34d399);
            pv.barMat.emissive.setHex(0x059669);
            pv.barMat.emissiveIntensity = 0.65;
            pv.capMat.color.setHex(0xd1fae5);
            pv.capMat.emissive.setHex(0x10b981);
            pv.haloMat.color.setHex(0x34d399);
            pv.haloMat.opacity = 0.7;
          } else {
            // Unmarked superposition pillars in cool quantum cyan-indigo
            pv.barMat.color.setHex(0x38bdf8);
            pv.barMat.emissive.setHex(0x1d4ed8);
            pv.barMat.emissiveIntensity = 0.34;
            pv.capMat.color.setHex(0xe0f2fe);
            pv.capMat.emissive.setHex(0x22d3ee);
            pv.haloMat.color.setHex(0x38bdf8);
            pv.haloMat.opacity = 0.32;
          }

          // Label tracks pillar tip cleanly
          const tipY = sign >= 0 ? absH + 0.38 : -absH - 0.38;
          pv.label.position.set(0, tipY, 0);
          const bits = bitstring(pv.index, numQubits);
          const pct = Math.round(targetAmp * targetAmp * 100);
          pv.label.element.style.color = isTarget ? '#fef08a' : '#e2e8f0';
          pv.label.element.style.background = isTarget ? 'rgba(120, 53, 15, 0.9)' : 'rgba(15, 23, 42, 0.85)';
          pv.label.element.style.borderColor = isNeg
            ? 'rgba(251, 113, 133, 0.85)'
            : isTarget
              ? 'rgba(251, 191, 36, 0.8)'
              : 'rgba(148, 163, 184, 0.28)';
          pv.label.element.innerHTML = `${isTarget ? '★ ' : ''}|${bits}⟩<div style="font-size:8px;color:${
            isNeg ? '#fb7185' : isTarget ? '#fde047' : '#67e8f9'
          }">${isNeg ? '−' : ''}${pct}%</div>`;
        }

        // Oracle laser ring pulse
        if (oraclePulseRef.current.active) {
          oraclePulseRef.current.age += dt;
          const k = oraclePulseRef.current.age / 0.85;
          const pv = pillarList[oraclePulseRef.current.idx];
          if (k >= 1 || !pv) {
            oraclePulseRef.current.active = false;
            oracleRingMat.opacity = 0;
          } else {
            oracleRing.position.set(pv.worldPos.x, 1.8 - k * 3.6, pv.worldPos.z);
            oracleRing.scale.setScalar(0.75 + k * 0.7);
            oracleRingMat.opacity = Math.sin(k * Math.PI) * 0.95;
          }
        }

        // Diffusion harmonic wave ring
        if (diffWaveRef.current.active) {
          diffWaveRef.current.age += dt;
          const k = diffWaveRef.current.age / 0.95;
          if (k >= 1) {
            diffWaveRef.current.active = false;
            diffRingMat.opacity = 0;
          } else {
            diffRing.position.set(0, currentMeanY, 0);
            diffRing.scale.setScalar(0.6 + k * 6.2);
            diffRingMat.opacity = (1 - k) * 0.88;
          }
        }

        // Measurement vertical readout laser
        if (measureBeamRef.current.active) {
          measureBeamRef.current.age += dt;
          const k = measureBeamRef.current.age / 1.1;
          const pv = pillarList[measureBeamRef.current.idx];
          if (k >= 1 || !pv) {
            measureBeamRef.current.active = false;
            beamMat.opacity = 0;
          } else {
            measureBeam.position.set(pv.worldPos.x, 2.2, pv.worldPos.z);
            beamMat.opacity = (1 - k) * 0.55;
          }
        }

        // Update sparks
        const spks = sparksRef.current;
        for (let i = spks.length - 1; i >= 0; i--) {
          const sp = spks[i];
          sp.life += dt;
          sp.vel.y -= 4.2 * dt;
          sp.mesh.position.addScaledVector(sp.vel, dt);
          const k = sp.life / sp.maxLife;
          sp.mat.opacity = Math.max(0, 1 - k);
          if (k >= 1) {
            fxGroup.remove(sp.mesh);
            sp.mesh.geometry.dispose();
            sp.mat.dispose();
            spks.splice(i, 1);
          }
        }

        fluxParticles.update(tSec, pr.phase === 'oracle' ? 0.8 : 0.16);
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
        fluxParticles.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        if (labelRenderer.domElement.parentNode === container) container.removeChild(labelRenderer.domElement);
      };
    }, [numQubits, lowGraphics]);

    return (
      <div
        ref={containerRef}
        className={`relative w-full h-full min-h-[420px] overflow-hidden rounded-2xl border border-slate-800 bg-[#060a14] ${className}`}
        aria-label="Interactive 3D Grover amplitude amplification arena"
      />
    );
  }
);

Grover3DWorkbench.displayName = 'Grover3DWorkbench';

export default Grover3DWorkbench;
