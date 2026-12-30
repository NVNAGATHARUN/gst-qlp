import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  blochFromAngles,
  type BlochVec,
  type TeleportOutcome,
  type TeleportStep,
} from '../../lib/labs/teleportationEngine';
import {
  applyStudioEnvironment,
  buildInstancedTableBolts,
  createAmbientFluxParticles,
  createBreadboardPBR,
  createStudioComposer,
  createVolumetricBeamMaterial,
  type StudioComposerBundle,
} from './studioPipeline';

export type TeleportCameraPreset = 'iso' | 'alice' | 'bob' | 'top';

export interface Teleport3DHandle {
  triggerClassicalPulses: () => void;
  triggerSuccessBurst: () => void;
  setCameraPreset: (preset: TeleportCameraPreset) => void;
}

interface Teleportation3DWorkbenchProps {
  thetaDeg: number;
  phiDeg: number;
  step: TeleportStep;
  outcome: TeleportOutcome;
  lowGraphics?: boolean;
  className?: string;
}

const TABLE_W = 16.4;
const TABLE_D = 8.4;
const SPHERE_Y = 2.55;
const ALICE_X = -5.1;
const BOB_X = 5.1;

const CAMERA_TARGETS: Record<TeleportCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(0, 6.4, 13.4), target: new THREE.Vector3(0, 1.8, 0) },
  alice: { pos: new THREE.Vector3(-4.2, 3.3, 6.2), target: new THREE.Vector3(ALICE_X, SPHERE_Y, 0) },
  bob: { pos: new THREE.Vector3(4.2, 3.3, 6.2), target: new THREE.Vector3(BOB_X, SPHERE_Y, 0) },
  top: { pos: new THREE.Vector3(0, 15.6, 0.2), target: new THREE.Vector3(0, 1.2, 0) },
};

function makeBadge(title: string, sub: string, color = '#38bdf8'): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: Inter, system-ui, -apple-system, sans-serif',
    'font-size: 9.5px',
    'font-weight: 700',
    'letter-spacing: 0.05em',
    'color: #f1f5f9',
    'background: rgba(8, 13, 25, 0.88)',
    'border: 1px solid rgba(148, 163, 184, 0.3)',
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
  el.innerHTML = `${title}<div style="font-size:8.5px;font-weight:600;color:${color}">${sub}</div>`;
  return el;
}

/** Build a sculpted translucent 3D Bloch sphere with wireframe rings & vector arrow. */
function buildBlochStation(accentHex: number) {
  const root = new THREE.Group();

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.12,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.18, 32, 24), shellMat);
  root.add(shell);

  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.38,
  });
  const eqRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.018, 8, 48), ringMat);
  eqRing.rotation.x = Math.PI / 2;
  root.add(eqRing);
  const merRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.014, 8, 48), ringMat);
  root.add(merRing);

  // State vector arrow pivoted from sphere center
  const arrowGroup = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.4,
    metalness: 0.4,
    roughness: 0.2,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.0, 12), shaftMat);
  shaft.position.set(0, 0.5, 0);
  arrowGroup.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.26, 16), shaftMat);
  tip.position.set(0, 1.04, 0);
  arrowGroup.add(tip);
  root.add(arrowGroup);

  // Orbiting gimbal bezel
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.036, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.22 })
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, -0.02, 0);
  root.add(bezel);

  return { root, arrowGroup, shaftMat, shellMat };
}

/** Orient a Bloch arrow group along exact Bloch coordinates (physics Z = Three.js Y). */
function orientBlochArrow(group: THREE.Group, b: BlochVec) {
  const target = new THREE.Vector3(b.x, b.z, -b.y);
  if (target.lengthSq() < 1e-6) target.set(0, 1, 0);
  target.normalize();
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), target);
}

interface Spark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const Teleportation3DWorkbench = forwardRef<Teleport3DHandle, Teleportation3DWorkbenchProps>(
  ({ thetaDeg, phiDeg, step, outcome, lowGraphics = false, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const propsRef = useRef({ thetaDeg, phiDeg, step, outcome });
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
    const classicalAnimRef = useRef<{ active: boolean; progress: number }>({ active: false, progress: 0 });
    const fxGroupRef = useRef<THREE.Group | null>(null);
    const sparksRef = useRef<Spark[]>([]);

    useEffect(() => {
      propsRef.current = { thetaDeg, phiDeg, step, outcome };
    }, [thetaDeg, phiDeg, step, outcome]);

    const spawnBurst = (origin: THREE.Vector3, colorHex: number, count: number) => {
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
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), mat);
        mesh.position.copy(origin);
        fx.add(mesh);
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const s = 1.4 + Math.random() * 2.2;
        sparksRef.current.push({
          mesh,
          mat,
          vel: new THREE.Vector3(Math.cos(a) * s, (Math.random() - 0.2) * 2.6, Math.sin(a) * s),
          life: 0,
          maxLife: 0.8 + Math.random() * 0.35,
        });
      }
    };

    useImperativeHandle(ref, () => ({
      triggerClassicalPulses: () => {
        classicalAnimRef.current = { active: true, progress: 0 };
      },
      triggerSuccessBurst: () => {
        spawnBurst(new THREE.Vector3(BOB_X, SPHERE_Y, 0), 0x34d399, 24);
      },
      setCameraPreset: (preset: TeleportCameraPreset) => {
        const p = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: p.pos.clone(), target: p.target.clone() };
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#060a14');
      scene.fog = new THREE.FogExp2('#060a14', 0.017);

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
            bloomThreshold: 0.83,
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
      const rimC = new THREE.DirectionalLight(0x22d3ee, 0.82);
      rimC.position.set(-10, 5, -7);
      scene.add(rimC);
      const rimE = new THREE.DirectionalLight(0x34d399, 0.72);
      rimE.position.set(10, 5, -7);
      scene.add(rimE);

      // Procedural PBR Breadboard Table + Instanced M6 Fasteners + GPU Flux Particles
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
          clearcoat: lowGraphics ? 0 : 0.56,
          clearcoatRoughness: 0.22,
        })
      );
      board.position.set(0, -0.23, 0);
      board.receiveShadow = true;
      scene.add(board);

      const tableBolts = buildInstancedTableBolts(TABLE_W, TABLE_D, 0.015);
      scene.add(tableBolts);

      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 110 : 340, {
        x: TABLE_W,
        y: 6.0,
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

      const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.26 });

      // ── 1. Alice Station (Left) ────────────────────────────────────────────
      const alicePed = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.1, 24), pedestalMat);
      alicePed.position.set(ALICE_X, 0.55, 0);
      scene.add(alicePed);
      const alice = buildBlochStation(0x22d3ee);
      alice.root.position.set(ALICE_X, SPHERE_Y, 0);
      scene.add(alice.root);
      const aliceLabel = new CSS2DObject(makeBadge('ALICE · |ψ⟩', 'Original qubit', '#22d3ee'));
      aliceLabel.position.set(0, 1.65, 0);
      alice.root.add(aliceLabel);

      // ── 2. Bob Station (Right) ─────────────────────────────────────────────
      const bobPed = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.1, 24), pedestalMat);
      bobPed.position.set(BOB_X, 0.55, 0);
      scene.add(bobPed);
      const bob = buildBlochStation(0x34d399);
      bob.root.position.set(BOB_X, SPHERE_Y, 0);
      scene.add(bob.root);
      const bobLabel = new CSS2DObject(makeBadge('BOB · TARGET', 'Awaiting Bell pair', '#34d399'));
      bobLabel.position.set(0, 1.65, 0);
      bob.root.add(bobLabel);

      // ── 3. Center Entanglement Source (|Φ⁺⟩) ───────────────────────────────
      const sourcePed = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.9, 20), pedestalMat);
      sourcePed.position.set(0, 0.45, 0);
      scene.add(sourcePed);
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0xa78bfa,
        emissive: 0x7c3aed,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.85,
        roughness: 0.08,
        clearcoat: 1,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), crystalMat);
      crystal.position.set(0, 1.55, 0);
      scene.add(crystal);
      const srcLabel = new CSS2DObject(makeBadge('BELL SOURCE |Φ⁺⟩', 'Entangles A & B', '#c084fc'));
      srcLabel.position.set(0, 2.55, 0);
      scene.add(srcLabel);

      // Entangled volumetric Fresnel GLSL laser beams from crystal → Alice & Bob
      const beamMatL = createVolumetricBeamMaterial(0xa855f7, 0);
      const beamL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, Math.abs(ALICE_X) - 0.8, 16, 1, true), beamMatL);
      beamL.rotation.z = Math.PI / 2;
      beamL.position.set(ALICE_X / 2, 1.85, 0);
      scene.add(beamL);

      const beamMatR = createVolumetricBeamMaterial(0xa855f7, 0);
      const beamR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, Math.abs(BOB_X) - 0.8, 16, 1, true), beamMatR);
      beamR.rotation.z = Math.PI / 2;
      beamR.position.set(BOB_X / 2, 1.85, 0);
      scene.add(beamR);

      // ── 4. Overhead Classical Feed-Forward Arc (2 Classical Bits c0, c1) ───
      const arcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(ALICE_X, SPHERE_Y + 0.9, 0),
        new THREE.Vector3(0, 5.4, -1.2),
        new THREE.Vector3(BOB_X, SPHERE_Y + 0.9, 0)
      );
      const arcMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        metalness: 0.85,
        roughness: 0.28,
        transparent: true,
        opacity: 0.5,
      });
      const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 44, 0.055, 10, false), arcMat);
      scene.add(arcMesh);

      const pulseMat0 = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const pulse0 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), pulseMat0);
      pulse0.visible = false;
      scene.add(pulse0);
      const pulseMat1 = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
      const pulse1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), pulseMat1);
      pulse1.visible = false;
      scene.add(pulse1);

      const fxGroup = new THREE.Group();
      scene.add(fxGroup);
      fxGroupRef.current = fxGroup;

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

      let rafId = 0;
      let prevTime = performance.now();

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

        // Rotate center BBO crystal
        crystal.rotation.y += dt * 1.1;
        crystal.rotation.x += dt * 0.45;
        const entangled = pr.step !== 'prepare';
        crystalMat.emissiveIntensity = entangled ? 1.85 + Math.sin(tSec * 4) * 0.25 : 0.6;
        beamMatL.uniforms.uTime.value = tSec;
        beamMatR.uniforms.uTime.value = tSec;
        const beamI = pr.step === 'entangle' ? 1.05 : pr.step === 'bell' || pr.step === 'classical' ? 0.55 : 0;
        beamMatL.uniforms.uIntensity.value = beamI;
        beamMatR.uniforms.uIntensity.value = beamI;

        // Alice's Bloch sphere: shows secret |ψ⟩, fades/collapses after Bell measurement (No-Cloning!)
        const aliceVec = blochFromAngles(pr.thetaDeg, pr.phiDeg);
        orientBlochArrow(alice.arrowGroup, aliceVec);
        const aliceDestroyed = pr.step === 'bell' || pr.step === 'classical' || pr.step === 'correct';
        alice.arrowGroup.visible = !aliceDestroyed;
        alice.shellMat.opacity = aliceDestroyed ? 0.05 : 0.14;
        aliceLabel.element.innerHTML = aliceDestroyed
          ? `ALICE · COLLAPSED<div style="font-size:8.5px;font-weight:600;color:#fb7185">Measured (${pr.outcome.m0}${pr.outcome.m1}) · No-Cloning!</div>`
          : `ALICE · |ψ⟩<div style="font-size:8.5px;font-weight:600;color:#22d3ee">θ=${pr.thetaDeg}° · φ=${pr.phiDeg}°</div>`;

        // Bob's Bloch sphere: hidden until entanglement/bell, scrambled until classical correction, exact after!
        const bobHasState = pr.step === 'bell' || pr.step === 'classical' || pr.step === 'correct';
        bob.arrowGroup.visible = bobHasState;
        if (bobHasState) {
          const targetVec = pr.step === 'correct' ? pr.outcome.bobAfter : pr.outcome.bobBefore;
          orientBlochArrow(bob.arrowGroup, targetVec);
          const matched = pr.step === 'correct' && pr.outcome.fidelityAfter > 0.99;
          bob.shaftMat.color.setHex(matched ? 0x34d399 : 0xfbbf24);
          bob.shaftMat.emissive.setHex(matched ? 0x10b981 : 0xd97706);
          bobLabel.element.innerHTML =
            pr.step === 'correct'
              ? `BOB · ${Math.round(pr.outcome.fidelityAfter * 100)}% MATCH<div style="font-size:8.5px;font-weight:600;color:${
                  matched ? '#34d399' : '#fb7185'
                }">${matched ? 'Teleportation Complete!' : 'Uncorrected (No 2 bits!)'}</div>`
              : `BOB · SCRAMBLED<div style="font-size:8.5px;font-weight:600;color:#fbbf24">Needs ${
                  pr.outcome.needsX ? 'X' : ''
                }${pr.outcome.needsZ ? 'Z' : ''}${!pr.outcome.needsX && !pr.outcome.needsZ ? 'I (no gate)' : ''}</div>`;
        } else {
          bobLabel.element.innerHTML = `BOB · TARGET<div style="font-size:8.5px;font-weight:600;color:#94a3b8">${
            entangled ? 'Entangled with Alice' : 'Awaiting Bell pair'
          }</div>`;
        }

        // Classical bit pulses traveling along overhead arc
        if (classicalAnimRef.current.active) {
          classicalAnimRef.current.progress += dt * 0.85;
          const k = classicalAnimRef.current.progress;
          if (k >= 1) {
            classicalAnimRef.current.active = false;
            pulse0.visible = false;
            pulse1.visible = false;
          } else {
            pulse0.visible = true;
            pulse1.visible = true;
            pulse0.position.copy(arcCurve.getPointAt(Math.min(1, k)));
            pulse1.position.copy(arcCurve.getPointAt(Math.max(0, Math.min(1, k - 0.12))));
          }
        }
        arcMat.opacity = pr.step === 'classical' || pr.step === 'correct' ? 0.92 : 0.25;

        // Sparks update
        const spks = sparksRef.current;
        for (let i = spks.length - 1; i >= 0; i--) {
          const sp = spks[i];
          sp.life += dt;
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

        fluxParticles.update(tSec, pr.step === 'classical' ? 0.7 : 0.16);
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
        aria-label="Interactive 3D Quantum Teleportation bench"
      />
    );
  }
);

Teleportation3DWorkbench.displayName = 'Teleportation3DWorkbench';

export default Teleportation3DWorkbench;
