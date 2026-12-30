import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  evaluateVqeEnergy,
  exactGroundEnergy,
  optimalAngles,
  type VqeParams,
} from '../../lib/labs/vqeEngine';
import {
  applyStudioEnvironment,
  createAmbientFluxParticles,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

export type VqeCameraPreset = 'iso' | 'valley' | 'top' | 'side';

export interface Vqe3DHandle {
  clearTrail: () => void;
  setCameraPreset: (preset: VqeCameraPreset) => void;
}

interface Vqe3DWorkbenchProps {
  params: VqeParams;
  lowGraphics?: boolean;
  className?: string;
}

const GRID = 44;
const SPAN = 9.2;
const Y_SCALE = 2.05;
const MAX_TRAIL = 120;

const CAMERA_TARGETS: Record<VqeCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(7.6, 6.4, 8.8), target: new THREE.Vector3(0, 0.9, 0) },
  valley: { pos: new THREE.Vector3(3.2, 3.2, 5.2), target: new THREE.Vector3(0, 0.6, 0) },
  top: { pos: new THREE.Vector3(0, 14.5, 0.2), target: new THREE.Vector3(0, 0.5, 0) },
  side: { pos: new THREE.Vector3(11.5, 2.2, 0), target: new THREE.Vector3(0, 1.0, 0) },
};

function degToWorldXZ(thetaDeg: number, phiDeg: number): [number, number] {
  const x = (thetaDeg / 360 - 0.5) * SPAN;
  const z = (phiDeg / 360 - 0.5) * SPAN;
  return [x, z];
}

function energyToColor(norm: number): THREE.Color {
  // Deep indigo/emerald valley (0) → cyan/amber slope (0.5) → fiery rose peak (1)
  const c = new THREE.Color();
  if (norm < 0.35) {
    c.lerpColors(new THREE.Color(0x10b981), new THREE.Color(0x06b6d4), norm / 0.35);
  } else if (norm < 0.7) {
    c.lerpColors(new THREE.Color(0x06b6d4), new THREE.Color(0x6366f1), (norm - 0.35) / 0.35);
  } else {
    c.lerpColors(new THREE.Color(0x6366f1), new THREE.Color(0xf43f5e), (norm - 0.7) / 0.3);
  }
  return c;
}

const Vqe3DWorkbench = forwardRef<Vqe3DHandle, Vqe3DWorkbenchProps>(
  ({ params, lowGraphics = false, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const paramsRef = useRef(params);
    const trailRef = useRef<THREE.Vector3[]>([]);
    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

    useEffect(() => {
      paramsRef.current = params;
    }, [params]);

    useImperativeHandle(ref, () => ({
      clearTrail: () => {
        trailRef.current = [];
      },
      setCameraPreset: (preset: VqeCameraPreset) => {
        const t = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: t.pos.clone(), target: t.target.clone() };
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

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.copy(CAMERA_TARGETS.iso.pos);

      const renderer = new THREE.WebGLRenderer({
        antialias: !lowGraphics,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(lowGraphics ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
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
      controls.maxDistance = 24;
      controls.addEventListener('start', () => {
        desiredCamRef.current = null;
      });

      const studioEnv = !lowGraphics ? applyStudioEnvironment(renderer, scene, 0.72) : null;
      const studioComposer: StudioComposerBundle | null = !lowGraphics
        ? createStudioComposer(renderer, scene, camera, width, height, {
            bloomStrength: 0.46,
            bloomRadius: 0.42,
            bloomThreshold: 0.84,
          })
        : null;

      scene.add(new THREE.AmbientLight(0xdbeafe, lowGraphics ? 0.55 : 0.36));
      scene.add(new THREE.HemisphereLight(0xfbbf24, 0x0f172a, 0.55));
      const key = new THREE.DirectionalLight(0xffffff, 1.45);
      key.position.set(8, 14, 9);
      scene.add(key);
      const rimC = new THREE.DirectionalLight(0x22d3ee, 0.72);
      rimC.position.set(-10, 6, -8);
      scene.add(rimC);

      const fluxParticles = createAmbientFluxParticles(lowGraphics ? 110 : 320, {
        x: 13,
        y: 6.5,
        z: 13,
      });
      scene.add(fluxParticles.points);

      // Floor frame under landscape
      const frame = new THREE.GridHelper(SPAN + 0.6, 12, 0x334155, 0x1e293b);
      frame.position.set(0, -0.05, 0);
      scene.add(frame);

      // Build dynamic 3D Energy Surface PlaneGeometry
      const surfGeo = new THREE.PlaneGeometry(SPAN, SPAN, GRID, GRID);
      surfGeo.rotateX(-Math.PI / 2);
      const vertCount = surfGeo.attributes.position.count;
      const colorArr = new Float32Array(vertCount * 3);
      surfGeo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));

      const surfMat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        metalness: 0.25,
        roughness: 0.22,
        clearcoat: lowGraphics ? 0 : 0.6,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      });
      const surfMesh = new THREE.Mesh(surfGeo, surfMat);
      scene.add(surfMesh);

      const wireMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
      });
      const wireMesh = new THREE.Mesh(surfGeo, wireMat);
      wireMesh.position.y = 0.012;
      scene.add(wireMesh);

      // True Global Ground-State Beacon Pin (Emerald)
      const pinMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.8, 12), pinMat);
      scene.add(pin);
      const minEl = document.createElement('div');
      minEl.style.cssText =
        'font-family: ui-monospace, monospace; font-size: 9px; font-weight: 800; color: #6ee7b7; background: rgba(6,78,59,0.9); border: 1px solid rgba(52,211,153,0.7); padding: 2px 6px; border-radius: 5px; pointer-events: none; white-space: nowrap;';
      minEl.textContent = 'E₀ GROUND STATE';
      const minLabel = new CSS2DObject(minEl);
      scene.add(minLabel);

      // Rolling Variational Ansatz Marble (Glowing Solar Gold)
      const marbleMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.85,
        metalness: 0.35,
        roughness: 0.1,
      });
      const marble = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), marbleMat);
      scene.add(marble);
      const mEl = document.createElement('div');
      mEl.style.cssText =
        'font-family: ui-monospace, monospace; font-size: 9.5px; font-weight: 800; color: #fef08a; background: rgba(15,23,42,0.9); border: 1px solid rgba(251,191,36,0.7); padding: 2px 6px; border-radius: 5px; pointer-events: none; white-space: nowrap;';
      const marbleLabel = new CSS2DObject(mEl);
      scene.add(marbleLabel);

      // Trail ribbon showing gradient descent path
      const trailArr = new Float32Array(MAX_TRAIL * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailArr, 3));
      trailGeo.setDrawRange(0, 0);
      const trailMat = new THREE.LineBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.92,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      scene.add(trailLine);

      let lastBond = -1;
      const updateSurface = (bondLengthA: number) => {
        const e0 = exactGroundEnergy(bondLengthA);
        const pos = surfGeo.attributes.position as THREE.BufferAttribute;
        const col = surfGeo.attributes.color as THREE.BufferAttribute;
        const maxDelta = 2.05;

        for (let i = 0; i < vertCount; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const th = (x / SPAN + 0.5) * 360;
          const ph = (z / SPAN + 0.5) * 360;
          const e = evaluateVqeEnergy(th, ph, bondLengthA);
          const norm = Math.max(0, Math.min(1, (e - e0) / maxDelta));
          pos.setY(i, norm * Y_SCALE * 1.45 + 0.15);
          const c = energyToColor(norm);
          col.setXYZ(i, c.r, c.g, c.b);
        }
        pos.needsUpdate = true;
        col.needsUpdate = true;
        surfGeo.computeVertexNormals();

        const opt = optimalAngles(bondLengthA);
        const [ox, oz] = degToWorldXZ(opt.thetaDeg, opt.phiDeg);
        pin.position.set(ox, 1.55, oz);
        minLabel.position.set(ox, 3.05, oz);
        minEl.textContent = `E₀ = ${e0.toFixed(3)} Ha`;
      };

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
      const marblePos = new THREE.Vector3();

      const tick = () => {
        rafId = requestAnimationFrame(tick);
        const pr = paramsRef.current;
        const tSec = performance.now() * 0.001;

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

        if (Math.abs(pr.bondLengthA - lastBond) > 1e-4) {
          lastBond = pr.bondLengthA;
          updateSurface(pr.bondLengthA);
        }

        const e0 = exactGroundEnergy(pr.bondLengthA);
        const curE = evaluateVqeEnergy(pr.thetaDeg, pr.phiDeg, pr.bondLengthA);
        const norm = Math.max(0, Math.min(1, (curE - e0) / 2.05));
        const [mx, mz] = degToWorldXZ(pr.thetaDeg, pr.phiDeg);
        const my = norm * Y_SCALE * 1.45 + 0.39;
        marblePos.set(mx, my, mz);
        marble.position.lerp(marblePos, 0.25);
        marbleLabel.position.set(marble.position.x, marble.position.y + 0.55, marble.position.z);
        mEl.textContent = `E = ${curE.toFixed(3)} Ha`;

        // Color marble emerald when converged to ground-state valley!
        const errMha = (curE - e0) * 1000;
        if (errMha < 15) {
          marbleMat.color.setHex(0x6ee7b7);
          marbleMat.emissive.setHex(0x10b981);
        } else {
          marbleMat.color.setHex(0xfef08a);
          marbleMat.emissive.setHex(0xf59e0b);
        }

        const trail = trailRef.current;
        if (trail.length === 0 || trail[trail.length - 1].distanceTo(marble.position) > 0.14) {
          trail.push(marble.position.clone());
          if (trail.length > MAX_TRAIL) trail.shift();
        }
        for (let i = 0; i < trail.length; i++) {
          trailArr[i * 3] = trail[i].x;
          trailArr[i * 3 + 1] = trail[i].y;
          trailArr[i * 3 + 2] = trail[i].z;
        }
        trailGeo.setDrawRange(0, trail.length);
        trailGeo.attributes.position.needsUpdate = true;

        fluxParticles.update(tSec, 0.16 + pr.shotNoise * 12);
        if (studioComposer) studioComposer.render();
        else renderer.render(scene, camera);
        labelRenderer.render(scene, camera);
      };
      rafId = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        controls.dispose();
        studioComposer?.dispose();
        studioEnv?.dispose();
        fluxParticles.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        if (labelRenderer.domElement.parentNode === container) container.removeChild(labelRenderer.domElement);
      };
    }, [lowGraphics]);

    return (
      <div
        ref={containerRef}
        className={`relative w-full h-full min-h-[420px] overflow-hidden rounded-2xl border border-slate-800 bg-[#060a14] ${className}`}
        aria-label="Interactive 3D VQE molecular energy landscape"
      />
    );
  }
);

Vqe3DWorkbench.displayName = 'Vqe3DWorkbench';

export default Vqe3DWorkbench;
