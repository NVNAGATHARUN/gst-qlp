/**
 * studioPipeline.ts
 * Shared AAA Studio 3D Rendering Pipeline for Q-Immerse Virtual Quantum Labs.
 *
 * Uses built-in Three.js 0.183.0 capabilities (zero extra npm dependencies):
 *  1. Procedural Instancing (InstancedMesh M6 optical breadboard bolts)
 *  2. PBR Materials + Normal/Roughness/Metalness procedural canvas maps
 *  3. Image-Based Lighting (PMREMGenerator + RoomEnvironment)
 *  4. GPU Ambient Quantum Flux / Decoherence Dust Particle Shader
 *  5. Subtle Planar Reflection sheen helper (dark optical glass surface)
 *  6. Volumetric Fresnel GLSL Laser Beam Material
 *  7. HDR Selective Bloom (EffectComposer + UnrealBloomPass) + Color Grading + Vignette
 */

import * as THREE from 'three';
// @ts-ignore
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment';
// @ts-ignore
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
// @ts-ignore
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
// @ts-ignore
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass';
// @ts-ignore
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
// @ts-ignore
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass';

export interface StudioComposerBundle {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  gradePass: ShaderPass;
  setSize: (w: number, h: number) => void;
  render: () => void;
  dispose: () => void;
}

/**
 * Custom cinematic color-grading ShaderPass:
 * - Subtle cool-teal shadow tint / warm-amber highlight balance (Q-Immerse signature optics look)
 * - Gentle contrast punch & saturation polish
 * - Soft radial vignette to frame the optical bench
 */
const QImmerseColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.12 },
    uVignette: { value: 0.34 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle shadow-teal / highlight-amber split toning
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 1.01, 1.07);
      vec3 highlightTint = vec3(1.03, 1.00, 0.96);
      col *= mix(shadowTint, highlightTint, smoothstep(0.08, 0.75, luma));

      // Gentle contrast & saturation
      col = (col - 0.5) * uContrast + 0.5;
      float gray = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(gray), col, uSaturation);

      // Soft radial vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.36, 0.92, dot(d, d) * 2.1) * uVignette;
      col *= vig;

      gl_FragColor = vec4(max(col, vec3(0.0)), texel.a);
    }
  `,
};

/**
 * Generates real studio softbox Image-Based Lighting (IBL) via RoomEnvironment.
 * Immediately gives realistic reflections to mirrors, brass knobs, crystals, and anodized posts.
 */
export function applyStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  intensity = 0.68
): { dispose: () => void } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const roomEnv = new RoomEnvironment();
  const renderTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = renderTarget.texture;
  // Set environmentIntensity safely if supported in this Three.js version
  if ('environmentIntensity' in scene) {
    (scene as unknown as { environmentIntensity: number }).environmentIntensity = intensity;
  }
  roomEnv.dispose();

  return {
    dispose: () => {
      if (scene.environment === renderTarget.texture) {
        scene.environment = null;
      }
      renderTarget.dispose();
      pmrem.dispose();
    },
  };
}

/**
 * Creates a selective HDR Bloom + Color Grading EffectComposer pipeline.
 * Designed with threshold >= 0.85 so only glowing lasers, atoms, and indicators bloom —
 * keeping optical hardware and text razor sharp.
 */
export function createStudioComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  options?: { bloomStrength?: number; bloomRadius?: number; bloomThreshold?: number }
): StudioComposerBundle {
  const composer = new EffectComposer(renderer);
  composer.setSize(width, height);
  composer.setPixelRatio(renderer.getPixelRatio());

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    options?.bloomStrength ?? 0.48,
    options?.bloomRadius ?? 0.42,
    options?.bloomThreshold ?? 0.82
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(QImmerseColorGradeShader);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    bloomPass,
    gradePass,
    setSize: (w: number, h: number) => {
      composer.setSize(w, h);
      composer.setPixelRatio(renderer.getPixelRatio());
      bloomPass.resolution.set(w, h);
    },
    render: () => {
      composer.render();
    },
    dispose: () => {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}

export interface BreadboardPBRTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates procedural PBR optical breadboard maps (albedo + normal + roughness)
 * for crisp brushed-anodized metal grain, recessed threaded M6 holes, and subtle gold grid lines.
 */
export function createBreadboardPBR(repeatX = 6, repeatY = 3): BreadboardPBRTextures {
  const size = 512;
  const step = 32;

  // 1. Albedo
  const albCanvas = document.createElement('canvas');
  albCanvas.width = size;
  albCanvas.height = size;
  const aCtx = albCanvas.getContext('2d')!;
  aCtx.fillStyle = '#111827';
  aCtx.fillRect(0, 0, size, size);

  // Brushed horizontal grain
  for (let y = 0; y < size; y++) {
    const shade = (Math.sin(y * 1.7) * 0.5 + 0.5) * 0.025 + (Math.random() * 0.015);
    aCtx.fillStyle = `rgba(255,255,255,${shade.toFixed(3)})`;
    aCtx.fillRect(0, y, size, 1);
  }

  // Subtle gold engraved alignment grid
  aCtx.strokeStyle = 'rgba(251, 191, 36, 0.075)';
  aCtx.lineWidth = 1;
  for (let i = 0; i <= size; i += step) {
    aCtx.beginPath();
    aCtx.moveTo(i, 0);
    aCtx.lineTo(i, size);
    aCtx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(0, i);
    aCtx.lineTo(size, i);
    aCtx.stroke();
  }

  // 2. Roughness (dark = glossy brushed metal, light = matte recessed hole edges)
  const rghCanvas = document.createElement('canvas');
  rghCanvas.width = size;
  rghCanvas.height = size;
  const rCtx = rghCanvas.getContext('2d')!;
  rCtx.fillStyle = '#525252'; // ~0.32 base roughness for sleek anodized lab bench
  rCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const v = 70 + Math.floor(Math.random() * 28);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(0, y, size, 1);
  }

  // 3. Normal Map (flat blue (128,128,255) with beveled circular M6 socket dimples)
  const nrmCanvas = document.createElement('canvas');
  nrmCanvas.width = size;
  nrmCanvas.height = size;
  const nCtx = nrmCanvas.getContext('2d')!;
  nCtx.fillStyle = 'rgb(128,128,255)';
  nCtx.fillRect(0, 0, size, size);

  for (let x = step / 2; x < size; x += step) {
    for (let y = step / 2; y < size; y += step) {
      // Albedo hole
      aCtx.beginPath();
      aCtx.arc(x, y, 4.1, 0, Math.PI * 2);
      aCtx.fillStyle = '#05080f';
      aCtx.fill();
      aCtx.strokeStyle = 'rgba(148,163,184,0.28)';
      aCtx.lineWidth = 1;
      aCtx.stroke();

      // Roughness matte rim
      rCtx.beginPath();
      rCtx.arc(x, y, 4.8, 0, Math.PI * 2);
      rCtx.fillStyle = '#cccccc';
      rCtx.fill();

      // Normal bevel ring (radial gradient fake bevel)
      const grad = nCtx.createRadialGradient(x - 1.2, y - 1.2, 0.5, x, y, 5.2);
      grad.addColorStop(0, 'rgb(128,128,255)');
      grad.addColorStop(0.65, 'rgb(96,96,230)');
      grad.addColorStop(0.88, 'rgb(168,168,240)');
      grad.addColorStop(1, 'rgb(128,128,255)');
      nCtx.beginPath();
      nCtx.arc(x, y, 5.2, 0, Math.PI * 2);
      nCtx.fillStyle = grad;
      nCtx.fill();
    }
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const map = configure(albCanvas, true);
  const normalMap = configure(nrmCanvas, false);
  const roughnessMap = configure(rghCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Procedural Instancing: populates an optical breadboard rim with dozens of machined
 * hex-socket stainless fasteners in a SINGLE GPU draw call.
 */
export function buildInstancedTableBolts(
  tableW: number,
  tableD: number,
  surfaceY = 0.015
): THREE.InstancedMesh {
  const geo = new THREE.CylinderGeometry(0.085, 0.085, 0.04, 6);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.92,
    roughness: 0.22,
  });

  const positions: THREE.Vector3[] = [];
  const marginX = tableW / 2 - 0.45;
  const marginZ = tableD / 2 - 0.45;
  const cols = 12;
  const rows = 5;

  for (let ix = 0; ix < cols; ix++) {
    const x = -marginX + (ix / (cols - 1)) * (marginX * 2);
    positions.push(new THREE.Vector3(x, surfaceY, -marginZ));
    positions.push(new THREE.Vector3(x, surfaceY, marginZ));
  }
  for (let iz = 1; iz < rows - 1; iz++) {
    const z = -marginZ + (iz / (rows - 1)) * (marginZ * 2);
    positions.push(new THREE.Vector3(-marginX, surfaceY, z));
    positions.push(new THREE.Vector3(marginX, surfaceY, z));
  }

  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const dummy = new THREE.Object3D();
  positions.forEach((p, idx) => {
    dummy.position.copy(p);
    dummy.rotation.y = (idx % 3) * 0.45;
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.receiveShadow = true;
  return inst;
}

/**
 * Volumetric Fresnel GLSL Shader for realistic glowing laser beams.
 * Bright hot core fading smoothly to soft atmospheric edges — triggers selective HDR bloom!
 */
export function createVolumetricBeamMaterial(colorHex: number, initialIntensity = 1.0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: initialIntensity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float core = pow(facing, 1.85);
        float halo = pow(facing, 0.7) * 0.35;
        float pulse = 0.92 + 0.08 * sin(uTime * 10.0 - vUv.y * 18.0);
        float alpha = (core + halo) * uIntensity * pulse;
        // Boost HDR brightness at the laser center (> 1.0 triggers clean selective bloom)
        vec3 col = mix(uColor, vec3(1.0), core * 0.45) * (1.35 * uIntensity);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export interface FluxParticleSystem {
  points: THREE.Points;
  update: (tSec: number, noiseLevel: number) => void;
  dispose: () => void;
}

/**
 * GPU-accelerated Ambient Quantum Flux & Decoherence Dust Shader.
 * Replaces static empty space with softly drifting glowing specks whose speed & color
 * respond live to decoherence / leakage (γ + κ).
 */
export function createAmbientFluxParticles(
  count = 420,
  bounds: { x: number; y: number; z: number } = { x: 16, y: 6.5, z: 9 }
): FluxParticleSystem {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * bounds.x;
    positions[i * 3 + 1] = 0.3 + Math.random() * bounds.y;
    positions[i * 3 + 2] = (Math.random() - 0.5) * bounds.z;

    seeds[i * 3] = Math.random() * Math.PI * 2;
    seeds[i * 3 + 1] = 0.5 + Math.random() * 1.4;
    seeds[i * 3 + 2] = 0.6 + Math.random() * 1.6;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNoise: { value: 0.15 },
      uColorCalm: { value: new THREE.Color(0x38bdf8) },
      uColorNoisy: { value: new THREE.Color(0xfb7185) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uNoise;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float speed = 0.35 + uNoise * 2.2;
        p.x += sin(uTime * speed * aSeed.y + aSeed.x) * (0.28 + uNoise * 0.45);
        p.y += cos(uTime * speed * 0.8 + aSeed.x * 1.7) * (0.18 + uNoise * 0.35);
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = (aSeed.z * (18.0 + uNoise * 16.0)) / max(1.0, -mvPos.z);
        vAlpha = (0.18 + 0.25 * sin(uTime * 2.0 + aSeed.x)) * (0.65 + uNoise * 0.7);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNoise;
      uniform vec3 uColorCalm;
      uniform vec3 uColorNoisy;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        vec3 col = mix(uColorCalm, uColorNoisy, clamp(uNoise * 0.7, 0.0, 1.0));
        gl_FragColor = vec4(col * 1.4, glow * vAlpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);

  return {
    points,
    update: (tSec: number, noiseLevel: number) => {
      mat.uniforms.uTime.value = tSec;
      mat.uniforms.uNoise.value = Math.min(1.5, Math.max(0, noiseLevel));
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
