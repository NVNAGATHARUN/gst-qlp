import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import {
  evaluateBlochAt,
  noiseSeverity,
  type BlochState3D,
  type DecoherenceParams,
} from '../../lib/labs/decoherenceEngine';
import {
  applyStudioEnvironment,
  createAmbientFluxParticles,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

export type DecoherenceCameraPreset = 'iso' | 'equator' | 'top' | 'side';

export interface Decoherence3DHandle {
  resetTime: () => void;
  setTimeUs: (tUs: number) => void;
  setCameraPreset: (preset: DecoherenceCameraPreset) => void;
}

interface Decoherence3DWorkbenchProps {
  params: DecoherenceParams;
  paused: boolean;
  onTelemetryTick?: (state: BlochState3D) => void;
  lowGraphics?: boolean;
  className?: string;
}

const SPHERE_R = 2.35;
const MAX_TRAIL_PTS = 240;

const CAMERA_TARGETS: Record<DecoherenceCameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: { pos: new THREE.Vector3(5.6, 3.6, 6.2), target: new THREE.Vector3(0, 0, 0) },
  equator: { pos: new THREE.Vector3(0, 0.35, 8.2), target: new THREE.Vector3(0, 0, 0) },
  top: { pos: new THREE.Vector3(0, 8.6, 0.15), target: new THREE.Vector3(0, 0, 0) },
  side: { pos: new THREE.Vector3(8.2, 0.5, 0), target: new THREE.Vector3(0, 0, 0) },
};

function makePoleBadge(text: string, color = '#e2e8f0'): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = [
    'font-family: ui-monospace, SFMono-Regular, Menlo, monospace',
    'font-size: 11px',
    'font-weight: 800',
    'padding: 2px 7px',
    'border-radius: 6px',
    'pointer-events: none',
    'user-select: none',
    'background: rgba(8, 13, 25, 0.85)',
    `color: ${color}`,
    'border: 1px solid rgba(148, 163, 184, 0.3)',
    'backdrop-filter: blur(4px)',
  ].join(';');
  el.textContent = text;
  return el;
}

const Decoherence3DWorkbench = forwardRef<Decoherence3DHandle, Decoherence3DWorkbenchProps>(
  ({ params, paused, onTelemetryTick, lowGraphics = false, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const paramsRef = useRef(params);
    const pausedRef = useRef(paused);
    const onTickRef = useRef(onTelemetryTick);
    const timeUsRef = useRef(0);
    const trailPtsRef = useRef<THREE.Vector3[]>([]);

    const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

    useEffect(() => {
      paramsRef.current = params;
    }, [params]);

    useEffect(() => {
      pausedRef.current = paused;
    }, [paused]);

    useEffect(() => {
      onTickRef.current = onTelemetryTick;
    }, [onTelemetryTick]);

    useImperativeHandle(ref, () => ({
      resetTime: () => {
        timeUsRef.current = 0;
        trailPtsRef.current = [];
      },
      setTimeUs: (tUs: number) => {
        timeUsRef.current = Math.max(0, tUs);
        // Rebuild trail cleanly up to tUs
        const pts: THREE.Vector3[] = [];
        const p = paramsRef.current;
        const steps = Math.min(MAX_TRAIL_PTS, Math.max(2, Math.floor(tUs * 6)));
        for (let i = 0; i <= steps; i++) {
          const st = evaluateBlochAt(p, (i / steps) * tUs);
          pts.push(new THREE.Vector3(st.x * SPHERE_R, st.z * SPHERE_R, -st.y * SPHERE_R));
        }
        trailPtsRef.current = pts;
      },
      setCameraPreset: (preset: DecoherenceCameraPreset) => {
        const t = CAMERA_TARGETS[preset];
        desiredCamRef.current = { pos: t.pos.clone(), target: t.target.clone() };
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#060a14');
      scene.fog = new THREE.FogExp2('#060a14', 0.022);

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
      controls.minDistance = 3.8;
      controls.maxDistance = 18;
      controls.addEventListener('start', () => {
        desiredCamRef.current = null;
      });

      // Studio 3D IBL + HDR Selective Bloom + Color Grading + Vignette
      const studioEnv = !lowGraphics ? applyStudioEnvironment(renderer, scene, 0.72) : null;
      const studioComposer: StudioComposerBundle | null = !lowGraphics
        ? createStudioComposer(renderer, scene, camera, width, height, {
            bloomStrength: 0.48,
            bloomRadius: 0.42,
            bloomThreshold: 0.82,
          })
        : null;

      // Studio Lighting
      scene.add(new THREE.AmbientLight(0xdbeafe, lowGraphics ? 0.55 : 0.34));
      scene.add(new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.52));
      const key = new THREE.DirectionalLight(0xffffff, 1.45);
      key.position.set(7, 10, 8);
      scene.add(key);
      const rimC = new THREE.DirectionalLight(0x22d3ee, 0.85);
      rimC.position.set(-8, 4, -6);
      scene.add(rimC);
      const rimR = new THREE.DirectionalLight(0xf43f5e, 0.55);
      rimR.position.set(8, -4, -6);
      scene.add(rimR);

      // Ambient Environmental Decoherence Noise Swarm (GPU Shader)
      const noiseSwarm = createAmbientFluxParticles(lowGraphics ? 140 : 460, {
        x: 11,
        y: 8.5,
        z: 11,
      });
      noiseSwarm.points.position.set(0, -4.0, 0);
      scene.add(noiseSwarm.points);

      // ── Outer Translucent Glass Bloch Sphere ───────────────────────────────
      const sphereShell = new THREE.Mesh(
        new THREE.SphereGeometry(SPHERE_R, 48, 36),
        new THREE.MeshPhysicalMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0.085,
          roughness: 0.06,
          metalness: 0.08,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
          iridescence: lowGraphics ? 0 : 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      scene.add(sphereShell);

      // Subtle wireframe latitude grid inside
      const latMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16 });
      [-0.5, 0, 0.5].forEach((f) => {
        const rr = SPHERE_R * Math.sqrt(1 - f * f);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, f === 0 ? 0.018 : 0.01, 8, 72), latMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, f * SPHERE_R, 0);
        scene.add(ring);
      });

      // Machined brass meridian gimbal rings
      const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.22 });
      const merXZ = new THREE.Mesh(new THREE.TorusGeometry(SPHERE_R + 0.04, 0.022, 10, 72), brassMat);
      scene.add(merXZ);
      const merYZ = new THREE.Mesh(new THREE.TorusGeometry(SPHERE_R + 0.04, 0.022, 10, 72), brassMat);
      merYZ.rotation.y = Math.PI / 2;
      scene.add(merYZ);

      // Axes & basis labels (Physics Z = Three.js Y)
      const axisMat = new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.5 });
      const makeAxis = (a: THREE.Vector3, b: THREE.Vector3) => {
        const g = new THREE.BufferGeometry().setFromPoints([a, b]);
        scene.add(new THREE.Line(g, axisMat));
      };
      makeAxis(new THREE.Vector3(-SPHERE_R - 0.35, 0, 0), new THREE.Vector3(SPHERE_R + 0.35, 0, 0));
      makeAxis(new THREE.Vector3(0, -SPHERE_R - 0.35, 0), new THREE.Vector3(0, SPHERE_R + 0.35, 0));
      makeAxis(new THREE.Vector3(0, 0, -SPHERE_R - 0.35), new THREE.Vector3(0, 0, SPHERE_R + 0.35));

      const addLabel = (txt: string, pos: THREE.Vector3, col: string) => {
        const o = new CSS2DObject(makePoleBadge(txt, col));
        o.position.copy(pos);
        scene.add(o);
      };
      addLabel('|0⟩', new THREE.Vector3(0, SPHERE_R + 0.55, 0), '#34d399');
      addLabel('|1⟩', new THREE.Vector3(0, -SPHERE_R - 0.55, 0), '#fb7185');
      addLabel('|+⟩', new THREE.Vector3(SPHERE_R + 0.55, 0, 0), '#38bdf8');
      addLabel('|−⟩', new THREE.Vector3(-SPHERE_R - 0.55, 0, 0), '#94a3b8');
      addLabel('|+i⟩', new THREE.Vector3(0, 0, -SPHERE_R - 0.55), '#fbbf24');
      addLabel('|−i⟩', new THREE.Vector3(0, 0, SPHERE_R + 0.55), '#c084fc');

      // Equatorial Coherence Halo Ring (shrinks with √(rx²+ry²))
      const cohRingMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cohRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.024, 8, 64), cohRingMat);
      cohRing.rotation.x = Math.PI / 2;
      scene.add(cohRing);

      // Glowing Maximally Mixed Core (ρ = I/2)
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mixedCore = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), coreMat);
      scene.add(mixedCore);

      // ── Live Glowing Bloch Vector Arrow ────────────────────────────────────
      const arrowGroup = new THREE.Group();
      const arrowMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.75,
        metalness: 0.3,
        roughness: 0.15,
      });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1, 16), arrowMat);
      shaft.position.set(0, 0.5, 0);
      arrowGroup.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 20), arrowMat);
      tip.position.set(0, 1.0, 0);
      arrowGroup.add(tip);
      scene.add(arrowGroup);

      // Glowing tip orb
      const tipOrbMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      const tipOrb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), tipOrbMat);
      scene.add(tipOrb);

      // ── Real-Time 3D Spiral Trajectory Trail ───────────────────────────────
      const trailPositions = new Float32Array(MAX_TRAIL_PTS * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      trailGeo.setDrawRange(0, 0);
      const trailMat = new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      scene.add(trailLine);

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
      const vec = new THREE.Vector3();
      let rafId = 0;
      let prevTime = performance.now();
      let lastReport = 0;

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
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

        if (!pausedRef.current) {
          timeUsRef.current += dt * 1.45 * p.speed;
        }
        const st = evaluateBlochAt(p, timeUsRef.current);

        // Physics (x, y, z) -> Three.js (x, z, -y)
        vec.set(st.x * SPHERE_R, st.z * SPHERE_R, -st.y * SPHERE_R);
        const len = vec.length();
        if (len > 0.015) {
          arrowGroup.visible = true;
          arrowGroup.quaternion.setFromUnitVectors(upAxis, vec.clone().normalize());
          const bodyLen = Math.max(0.08, len - 0.14);
          shaft.scale.set(1, bodyLen, 1);
          shaft.position.set(0, bodyLen * 0.5, 0);
          tip.position.set(0, bodyLen, 0);
        } else {
          arrowGroup.visible = false;
        }
        tipOrb.position.copy(vec);

        // Color shifts smoothly from cyan (pure) → amber → rose (heavily mixed)
        const pureK = Math.max(0, Math.min(1, (st.purity - 0.5) * 2));
        if (pureK > 0.65) {
          arrowMat.color.setHex(0x22d3ee);
          arrowMat.emissive.setHex(0x0ea5e9);
        } else if (pureK > 0.25) {
          arrowMat.color.setHex(0xfbbf24);
          arrowMat.emissive.setHex(0xd97706);
        } else {
          arrowMat.color.setHex(0xfb7185);
          arrowMat.emissive.setHex(0xe11d48);
        }

        // Update shrinking equatorial coherence ring
        const cohR = Math.max(0.04, st.coherence * SPHERE_R);
        cohRing.scale.setScalar(cohR);
        cohRing.position.set(0, st.z * SPHERE_R, 0);
        cohRingMat.opacity = st.coherence > 0.02 ? 0.15 + st.coherence * 0.45 : 0;

        // Mixed-state core pulses stronger as purity drops
        coreMat.opacity = 0.08 + (1 - pureK) * 0.45;
        mixedCore.scale.setScalar(0.85 + (1 - pureK) * 0.7);

        // Record spiral trajectory trail
        const trail = trailPtsRef.current;
        if (!pausedRef.current) {
          if (trail.length === 0 || trail[trail.length - 1].distanceTo(vec) > 0.035) {
            trail.push(vec.clone());
            if (trail.length > MAX_TRAIL_PTS) trail.shift();
          }
        }
        for (let i = 0; i < trail.length; i++) {
          trailPositions[i * 3] = trail[i].x;
          trailPositions[i * 3 + 1] = trail[i].y;
          trailPositions[i * 3 + 2] = trail[i].z;
        }
        trailGeo.setDrawRange(0, trail.length);
        trailGeo.attributes.position.needsUpdate = true;

        // Environmental decoherence swarm responds live to noise severity!
        noiseSwarm.update(now * 0.001, noiseSeverity(p));

        if (now - lastReport > 95) {
          lastReport = now;
          onTickRef.current?.(st);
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
        controls.dispose();
        studioComposer?.dispose();
        studioEnv?.dispose();
        noiseSwarm.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        if (labelRenderer.domElement.parentNode === container) container.removeChild(labelRenderer.domElement);
      };
    }, [lowGraphics]);

    return (
      <div
        ref={containerRef}
        className={`relative w-full h-full min-h-[420px] overflow-hidden rounded-2xl border border-slate-800 bg-[#060a14] ${className}`}
        aria-label="Interactive 3D Bloch sphere decoherence and T1/T2 noise workbench"
      />
    );
  }
);

Decoherence3DWorkbench.displayName = 'Decoherence3DWorkbench';

export default Decoherence3DWorkbench;
