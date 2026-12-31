import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
// @ts-ignore
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer';
import type { QaoaGraphDef } from '../../lib/labs/qaoaEngine';
import {
  applyStudioEnvironment,
  createAmbientFluxParticles,
  createStudioComposer,
  type StudioComposerBundle,
} from './studioPipeline';

interface Qaoa3DWorkbenchProps {
  graph: QaoaGraphDef;
  bestBits: string; // e.g. "101"
  approxRatio: number; // 0..1
  className?: string;
}

export default function Qaoa3DWorkbench({
  graph,
  bestBits,
  approxRatio,
  className = '',
}: Qaoa3DWorkbenchProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const width = el.clientWidth || 640;
    const height = el.clientHeight || 460;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060910);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 40);
    camera.position.set(0.3, 0.6, 5.2);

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
      bloomStrength: 0.28,
      bloomRadius: 0.35,
      bloomThreshold: 0.85,
    });

    const amb = new THREE.AmbientLight(0xdbeafe, 0.45);
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(4, 6, 5);
    const rim = new THREE.DirectionalLight(0x22d3ee, 1.0);
    rim.position.set(-4, -2, 3);
    scene.add(amb, key, rim);

    const flux = createAmbientFluxParticles(110, { x: 8, y: 6, z: 6 });
    scene.add(flux.points);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.6;
    controls.maxDistance = 10;

    // Subtle platform ring under graph
    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.012, 12, 72),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.22 })
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.set(0, -1.65, 0);
    scene.add(baseRing);

    const group = new THREE.Group();
    scene.add(group);

    // Build nodes
    const setZeroMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.65,
    });
    const setOneMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.65,
    });

    const nodeMeshes: THREE.Mesh[] = [];
    graph.nodes.forEach((n) => {
      const bitChar = bestBits[bestBits.length - 1 - n.id] ?? '0';
      const isOne = bitChar === '1';
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 32), isOne ? setOneMat : setZeroMat);
      mesh.position.set(n.x, n.y, n.z);
      group.add(mesh);
      nodeMeshes.push(mesh);

      // Orbit halo around each node
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.35, 0.014, 12, 32),
        new THREE.MeshBasicMaterial({ color: isOne ? 0xfbbf24 : 0x67e8f9, transparent: true, opacity: 0.55 })
      );
      halo.position.set(n.x, n.y, n.z);
      halo.rotation.x = Math.PI / 3;
      group.add(halo);

      const lbl = document.createElement('div');
      lbl.style.fontFamily = "'JetBrains Mono', monospace";
      lbl.style.fontSize = '10px';
      lbl.style.fontWeight = '700';
      lbl.style.padding = '2px 7px';
      lbl.style.borderRadius = '999px';
      lbl.style.background = 'rgba(7,10,16,0.88)';
      lbl.style.border = `1px solid ${isOne ? '#f59e0b88' : '#22d3ee88'}`;
      lbl.style.color = isOne ? '#fde68a' : '#a5f3fc';
      lbl.textContent = `${n.label} |${bitChar}⟩`;
      const obj = new CSS2DObject(lbl);
      obj.position.set(n.x, n.y + 0.45, n.z);
      group.add(obj);
    });

    // Build edges (Emerald glowing beam if CUT between 0 and 1; dim slate if uncut)
    const cutMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.75 + approxRatio * 0.6,
      roughness: 0.25,
      metalness: 0.4,
    });
    const uncutMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.55,
      metalness: 0.3,
      transparent: true,
      opacity: 0.55,
    });

    graph.edges.forEach(([u, v]) => {
      const nu = graph.nodes[u];
      const nv = graph.nodes[v];
      const bu = bestBits[bestBits.length - 1 - u] ?? '0';
      const bv = bestBits[bestBits.length - 1 - v] ?? '0';
      const isCut = bu !== bv;

      const p1 = new THREE.Vector3(nu.x, nu.y, nu.z);
      const p2 = new THREE.Vector3(nv.x, nv.y, nv.z);
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(isCut ? 0.036 : 0.018, isCut ? 0.036 : 0.018, len, 16),
        isCut ? cutMat : uncutMat
      );
      cyl.position.copy(p1).addScaledVector(dir, 0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      group.add(cyl);

      if (isCut) {
        // Cut slice indicator disc at midpoint
        const slice = new THREE.Mesh(
          new THREE.RingGeometry(0.08, 0.14, 24),
          new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
        );
        slice.position.copy(p1).addScaledVector(dir, 0.5);
        slice.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
        group.add(slice);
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
      group.rotation.y = Math.sin(t * 0.35) * 0.22;
      nodeMeshes.forEach((m, idx) => {
        m.scale.setScalar(1 + Math.sin(t * 2.1 + idx) * 0.03);
      });
      flux.update(t, 0.08);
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
  }, [graph, bestBits, approxRatio]);

  return <div ref={mountRef} className={`w-full h-full relative ${className}`} />;
}
