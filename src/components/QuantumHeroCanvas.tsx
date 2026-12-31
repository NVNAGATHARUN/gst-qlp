import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface QuantumHeroCanvasProps {
  /** Polar angle θ in degrees (0° = |0⟩ north pole, 180° = |1⟩ south pole). */
  thetaDeg: number;
  /** True when dark spatial obsidian theme is active. */
  isDark: boolean;
}

/**
 * Full-bleed interactive Three.js quantum centerpiece for the Home hero.
 * Renders a luminous translucent Bloch sphere, gimbaled meridian rings,
 * live rotating state vector |ψ⟩, and drifting GPU phase particles that
 * respond smoothly to mouse/touch parallax and the live θ slider.
 */
export default function QuantumHeroCanvas({ thetaDeg, isDark }: QuantumHeroCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const thetaRef = useRef(thetaDeg);
  const darkRef = useRef(isDark);
  const colorUpdatersRef = useRef<((dark: boolean) => void) | null>(null);

  useEffect(() => {
    thetaRef.current = thetaDeg;
  }, [thetaDeg]);

  useEffect(() => {
    darkRef.current = isDark;
    colorUpdatersRef.current?.(isDark);
  }, [isDark]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = Math.max(container.clientWidth, 320);
    let height = Math.max(container.clientHeight, 320);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.65, 7.6);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    // Master floating quantum assembly — offset slightly right on wide viewports
    const root = new THREE.Group();
    scene.add(root);

    const updateLayoutOffset = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      if (w >= 1120) {
        camera.position.z = 7.4;
        root.position.set(1.85, 0.05, 0);
        root.scale.setScalar(1.06);
      } else if (w >= 900) {
        camera.position.z = aspect < 1.25 ? 8.8 : 7.8;
        root.position.set(1.55, 0.05, 0);
        root.scale.setScalar(0.92);
      } else if (w >= 640) {
        camera.position.z = 8.8;
        root.position.set(0.6, 0.35, -0.6);
        root.scale.setScalar(0.84);
      } else {
        camera.position.z = 9.2;
        root.position.set(0, 0.85, -1.2);
        root.scale.setScalar(0.74);
      }
    };
    updateLayoutOffset(width, height);

    // Lighting for glass refraction sheen
    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(0x38bdf8, 18, 25);
    keyLight.position.set(4, 4, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x818cf8, 14, 25);
    rimLight.position.set(-4, -2, 3);
    scene.add(rimLight);

    // Core glowing singularity inside Bloch sphere
    const coreGeo = new THREE.SphereGeometry(0.14, 32, 32);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    root.add(coreMesh);

    // Translucent glass Bloch shell
    const sphereGeo = new THREE.SphereGeometry(1.75, 48, 48);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: darkRef.current ? 0x0c192c : 0xe0f2fe,
      transparent: true,
      opacity: darkRef.current ? 0.14 : 0.24,
      roughness: 0.12,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    root.add(sphereMesh);

    // Wireframe latitude/longitude lattice
    const wireGeo = new THREE.SphereGeometry(1.76, 20, 14);
    const wireMat = new THREE.MeshBasicMaterial({
      color: darkRef.current ? 0x38bdf8 : 0x0284c7,
      wireframe: true,
      transparent: true,
      opacity: darkRef.current ? 0.11 : 0.14,
      depthWrite: false,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    root.add(wireMesh);

    // Precision glowing rings (equator + tilted orbital gimbals)
    const equatorGeo = new THREE.TorusGeometry(1.78, 0.014, 16, 128);
    const equatorMat = new THREE.MeshBasicMaterial({
      color: darkRef.current ? 0x22d3ee : 0x0284c7,
      transparent: true,
      opacity: darkRef.current ? 0.72 : 0.62,
    });
    const equator = new THREE.Mesh(equatorGeo, equatorMat);
    equator.rotation.x = Math.PI / 2;
    root.add(equator);

    const orbit1Geo = new THREE.TorusGeometry(2.38, 0.008, 12, 128);
    const orbit1Mat = new THREE.MeshBasicMaterial({
      color: darkRef.current ? 0x818cf8 : 0x4f46e5,
      transparent: true,
      opacity: darkRef.current ? 0.42 : 0.34,
    });
    const orbit1 = new THREE.Mesh(orbit1Geo, orbit1Mat);
    orbit1.rotation.set(Math.PI * 0.36, 0.3, 0);
    root.add(orbit1);

    const orbit2Geo = new THREE.TorusGeometry(2.72, 0.006, 12, 128);
    const orbit2Mat = new THREE.MeshBasicMaterial({
      color: darkRef.current ? 0x34d399 : 0x059669,
      transparent: true,
      opacity: darkRef.current ? 0.28 : 0.25,
    });
    const orbit2 = new THREE.Mesh(orbit2Geo, orbit2Mat);
    orbit2.rotation.set(-Math.PI * 0.28, -0.55, 0.2);
    root.add(orbit2);

    // Orbiting satellite electrons on the outer rings
    const satGeo = new THREE.SphereGeometry(0.065, 20, 20);
    const sat1Mat = new THREE.MeshBasicMaterial({ color: 0x818cf8 });
    const sat1 = new THREE.Mesh(satGeo, sat1Mat);
    orbit1.add(sat1);

    const sat2Mat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const sat2 = new THREE.Mesh(satGeo, sat2Mat);
    orbit2.add(sat2);

    // Z-axis pole line (|0⟩ to |1⟩)
    const axisPts = [new THREE.Vector3(0, -2.05, 0), new THREE.Vector3(0, 2.05, 0)];
    const axisGeo = new THREE.BufferGeometry().setFromPoints(axisPts);
    const axisMat = new THREE.LineBasicMaterial({
      color: darkRef.current ? 0x94a3b8 : 0x475569,
      transparent: true,
      opacity: 0.45,
    });
    root.add(new THREE.Line(axisGeo, axisMat));

    // Pole marker caps
    const poleGeo = new THREE.SphereGeometry(0.055, 16, 16);
    const poleMat = new THREE.MeshBasicMaterial({
      color: darkRef.current ? 0xf8fafc : 0x0f172a,
    });
    const northPole = new THREE.Mesh(poleGeo, poleMat);
    northPole.position.set(0, 1.78, 0);
    root.add(northPole);
    const southPole = new THREE.Mesh(poleGeo, poleMat);
    southPole.position.set(0, -1.78, 0);
    root.add(southPole);

    // Dynamic State Vector |ψ⟩
    const vectorPivot = new THREE.Group();
    root.add(vectorPivot);

    const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.56, 16);
    shaftGeo.translate(0, 0.78, 0);
    const vecMat = new THREE.MeshBasicMaterial({
      color: darkRef.current ? 0x38bdf8 : 0x0284c7,
    });
    const shaft = new THREE.Mesh(shaftGeo, vecMat);
    vectorPivot.add(shaft);

    const tipGeo = new THREE.ConeGeometry(0.075, 0.22, 24);
    tipGeo.translate(0, 1.62, 0);
    const tip = new THREE.Mesh(tipGeo, vecMat);
    vectorPivot.add(tip);

    const tipGlowGeo = new THREE.SphereGeometry(0.14, 24, 24);
    const tipGlowMat = new THREE.MeshBasicMaterial({
      color: darkRef.current ? 0x22d3ee : 0x0ea5e9,
      transparent: true,
      opacity: darkRef.current ? 0.42 : 0.28,
    });
    const tipGlow = new THREE.Mesh(tipGlowGeo, tipGlowMat);
    tipGlow.position.set(0, 1.72, 0);
    vectorPivot.add(tipGlow);

    // Subtle GPU quantum phase particle field
    const particleCount = 170;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 2.6 + Math.random() * 6.2;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(ph) * Math.cos(th);
      positions[i * 3 + 1] = r * Math.cos(ph) * 0.72;
      positions[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 1.2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: darkRef.current ? 0x7dd3fc : 0x0369a1,
      size: darkRef.current ? 0.048 : 0.044,
      transparent: true,
      opacity: darkRef.current ? 0.55 : 0.34,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Theme updater without tearing down WebGL context
    colorUpdatersRef.current = (dark: boolean) => {
      sphereMat.color.setHex(dark ? 0x0c192c : 0xe0f2fe);
      sphereMat.opacity = dark ? 0.14 : 0.26;
      wireMat.color.setHex(dark ? 0x38bdf8 : 0x0284c7);
      wireMat.opacity = dark ? 0.11 : 0.13;
      equatorMat.color.setHex(dark ? 0x22d3ee : 0x0284c7);
      equatorMat.opacity = dark ? 0.72 : 0.62;
      orbit1Mat.color.setHex(dark ? 0x818cf8 : 0x4f46e5);
      orbit1Mat.opacity = dark ? 0.42 : 0.34;
      orbit2Mat.color.setHex(dark ? 0x34d399 : 0x059669);
      orbit2Mat.opacity = dark ? 0.28 : 0.25;
      axisMat.color.setHex(dark ? 0x94a3b8 : 0x475569);
      poleMat.color.setHex(dark ? 0xf8fafc : 0x0f172a);
      vecMat.color.setHex(dark ? 0x38bdf8 : 0x0284c7);
      tipGlowMat.color.setHex(dark ? 0x22d3ee : 0x0ea5e9);
      tipGlowMat.opacity = dark ? 0.42 : 0.28;
      particleMat.color.setHex(dark ? 0x7dd3fc : 0x0369a1);
      particleMat.opacity = dark ? 0.55 : 0.34;
    };

    // Smooth mouse/pointer parallax
    let targetMx = 0;
    let targetMy = 0;
    let curMx = 0;
    let curMy = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetMx = (e.clientX / window.innerWidth - 0.5) * 0.55;
      targetMy = (e.clientY / window.innerHeight - 0.5) * 0.35;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      width = Math.max(container.clientWidth, 320);
      height = Math.max(container.clientHeight, 320);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      updateLayoutOffset(width, height);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    // Visibility pause when hero scrolls off-screen
    let inView = true;
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    io.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;
    let currentThetaRad = (thetaRef.current * Math.PI) / 180;

    const renderFrame = () => {
      const t = clock.getElapsedTime();
      curMx += (targetMx - curMx) * 0.05;
      curMy += (targetMy - curMy) * 0.05;

      const targetThetaRad = (thetaRef.current * Math.PI) / 180;
      currentThetaRad += (targetThetaRad - currentThetaRad) * 0.08;

      if (!prefersReduced) {
        root.rotation.y = t * 0.16 + curMx * 0.9;
        root.rotation.x = 0.22 + Math.sin(t * 0.32) * 0.05 + curMy * 0.6;
        orbit1.rotation.z = t * 0.22;
        orbit2.rotation.z = -t * 0.18;
        sat1.position.set(Math.cos(t * 0.85) * 2.38, Math.sin(t * 0.85) * 2.38, 0);
        sat2.position.set(Math.cos(-t * 0.62) * 2.72, Math.sin(-t * 0.62) * 2.72, 0);
        particles.rotation.y = -t * 0.035;
        particles.rotation.x = Math.sin(t * 0.1) * 0.04;
      } else {
        root.rotation.y = 0.4 + curMx * 0.4;
        root.rotation.x = 0.22 + curMy * 0.3;
        sat1.position.set(2.38, 0, 0);
        sat2.position.set(-2.72, 0, 0);
      }

      // Apply live state vector |ψ⟩ rotation (polar θ around Z/Y plane, gentle azimuthal φ precession)
      vectorPivot.rotation.z = -currentThetaRad;
      vectorPivot.rotation.y = prefersReduced ? 0.4 : t * 0.52;

      renderer.render(scene, camera);
    };

    const loop = () => {
      rafId = requestAnimationFrame(loop);
      if (inView) renderFrame();
    };
    renderFrame();
    loop();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      resizeObs.disconnect();
      io.disconnect();
      colorUpdatersRef.current = null;
      renderer.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      equatorGeo.dispose();
      equatorMat.dispose();
      orbit1Geo.dispose();
      orbit1Mat.dispose();
      orbit2Geo.dispose();
      orbit2Mat.dispose();
      satGeo.dispose();
      sat1Mat.dispose();
      sat2Mat.dispose();
      axisGeo.dispose();
      axisMat.dispose();
      poleGeo.dispose();
      poleMat.dispose();
      shaftGeo.dispose();
      vecMat.dispose();
      tipGeo.dispose();
      tipGlowGeo.dispose();
      tipGlowMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="qs-hero-canvas"
      aria-hidden="true"
    />
  );
}
