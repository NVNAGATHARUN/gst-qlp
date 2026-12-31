import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import type { QftResult } from '../../lib/labs/qftEngine';
import {
  applyStudioEnvironment,
  createAmbientFluxParticles,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

interface Qft3DWorkbenchProps {
  qft: QftResult;
  className?: string;
}

export default function Qft3DWorkbench({ qft, className = '' }: Qft3DWorkbenchProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const width = el.clientWidth || 640;
    const height = el.clientHeight || 460;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060910);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 45);
    camera.position.set(0.2, 3.8, 5.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    el.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(width, height);
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.inset = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';
    el.appendChild(labelRenderer.domElement);

    applyStudioEnvironment(renderer, scene);
    const composer: StudioComposerBundle = createStudioComposer(renderer, scene, camera, width, height, {
      bloomStrength: 0.25,
      bloomRadius: 0.35,
      bloomThreshold: 0.85,
    });

    const amb = new THREE.AmbientLight(0xdbeafe, 0.48);
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(5, 8, 5);
    scene.add(amb, key);

    const flux = createAmbientFluxParticles(110, { x: 8, y: 6, z: 8 });
    scene.add(flux.points);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.6;
    controls.maxDistance = 12;

    const ringRadius = qft.N > 8 ? 2.55 : 2.1;
    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(ringRadius, 0.018, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 })
    );
    baseRing.rotation.x = Math.PI / 2;
    scene.add(baseRing);

    const wheel = new THREE.Group();
    scene.add(wheel);

    // Phase-colored circular pillars + phasor clock arrows
    qft.bins.forEach((bin) => {
      const ang = (bin.k / qft.N) * Math.PI * 2;
      const px = Math.cos(ang) * ringRadius;
      const pz = Math.sin(ang) * ringRadius;
      const heightVal = Math.max(0.12, bin.magnitude * 2.4);

      const hue = bin.phaseRad / (Math.PI * 2);
      const color = new THREE.Color().setHSL(hue, 0.88, bin.prob > 0.01 ? 0.56 : 0.22);

      const pillarMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: bin.prob > 0.05 ? 0.55 : 0.12,
        roughness: 0.25,
        metalness: 0.55,
      });

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, heightVal, 20), pillarMat);
      pillar.position.set(px, heightVal / 2, pz);
      wheel.add(pillar);

      // Rotating phasor clock arrow atop each pillar
      if (bin.magnitude > 0.02) {
        const arrowLen = qft.N > 8 ? 0.34 : 0.46;
        const shaft = new THREE.Mesh(
          new THREE.BoxGeometry(arrowLen, 0.035, 0.035),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        const pivot = new THREE.Group();
        pivot.position.set(px, heightVal + 0.08, pz);
        pivot.rotation.y = -bin.phaseRad;
        shaft.position.set(arrowLen / 2, 0, 0);
        pivot.add(shaft);
        const tip = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 12, 12),
          new THREE.MeshBasicMaterial({ color })
        );
        tip.position.set(arrowLen, 0, 0);
        pivot.add(tip);
        wheel.add(pivot);
      }

      if (qft.N <= 8 || bin.k % 2 === 0 || bin.prob > 0.5) {
        const lbl = document.createElement('div');
        lbl.style.fontFamily = "'JetBrains Mono', monospace";
        lbl.style.fontSize = '9.5px';
        lbl.style.fontWeight = '700';
        lbl.style.color = bin.prob > 0.5 ? '#6ee7b7' : '#cbd5e1';
        lbl.style.background = 'rgba(7,10,16,0.82)';
        lbl.style.padding = '1px 5px';
        lbl.style.borderRadius = '6px';
        lbl.textContent = qft.inverseApplied
          ? `|${bin.bits}⟩ ${Math.round(bin.prob * 100)}%`
          : `|${bin.k}⟩ ${Math.round(bin.phaseDeg)}°`;
        const obj = new CSS2DObject(lbl);
        obj.position.set(px * 1.18, heightVal + 0.25, pz * 1.18);
        wheel.add(obj);
      }
    });

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      labelRenderer.setSize(w, h);
      composer.setSize(w, h);
    });
    ro.observe(el);

    let raf = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      wheel.rotation.y = t * 0.14;
      flux.update(t, 0.06);
      controls.update();
      composer.render();
      labelRenderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      composer.dispose();
      flux.dispose();
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
      if (el.contains(labelRenderer.domElement)) el.removeChild(labelRenderer.domElement);
    };
  }, [qft]);

  return <div ref={mountRef} className={`w-full h-full relative ${className}`} />;
}
