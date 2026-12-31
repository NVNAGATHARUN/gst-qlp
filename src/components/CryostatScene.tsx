/**
 * CryostatScene.tsx
 * Ultra-High-Fidelity 3D Quantum Hardware Digital Twin & Cryostat Engineering Simulation
 *
 * Modeled directly after the real-world Bluefors / IBM Quantum dilution refrigerators:
 * - 5 Mirror-Polished 24K Gold Stage Plates (50K, 4K, Still 800mK, Cold Plate 100mK, Mixing Chamber 10mK)
 *   with stepped beveled rims, 24 perimeter socket-head hex cap screws, and dual concentric CNC breadboard holes
 * - 3 Heavy Polished Structural Titanium/Steel Columns (120° spacing) with gold clamping split-collars and hex bolts
 * - Dense Multi-Color Quantum Wiring Loom (28 cables across 4 quadrants):
 *   * High-frequency electric-blue RF microwave coax lines
 *   * Gleaming semi-rigid OFHC copper microwave coax lines
 *   * Braided silver flexible DC / flux bias lines
 *   * Gold cable-tie comb brackets and rectangular gold bulkhead feedthroughs with brass SMA connectors
 * - Dilution Refrigeration Machinery:
 *   * Prominent vertical OFHC copper ribbed bellows heat exchanger with 20 stacked cooling disc fins & bypass elbows
 *   * Silver Still chimney and central continuous heat exchanger helix
 *   * Sintered silver step heat exchangers and spiraled copper capillaries
 * - Centered Superconducting Qubit Module (<10 mK):
 *   * Suspended by 4 gold standoff pillars with collar bolts
 *   * CNC gold shielding package box with 12 perimeter screws on beveled lid frame
 *   * Deep sapphire quantum processor die with 16-qubit crossbar circuit grid
 *   * 16 radial microscopic gold wirebonds connecting chip to package carrier
 *   * 16 miniature gold SMA microwave coaxial ports with 12 curved 90° copper coax lines routing to the mixing chamber
 * - Underside Attenuation Stage (Bottom View 180°):
 *   * 24 downward-facing gold cylindrical SMA microwave attenuators with silver coaxial pins
 *   * 8 silver cryogenic microwave low-pass filter canisters
 *   * Dual HEMT low-noise amplifiers with aluminum chassis and gold lids
 *   * Cryogenic microwave circulators / isolators
 * - 300 K Room Temperature Vacuum Flange:
 *   * Heavy polished stainless steel flange ring with 24 perimeter bolts
 *   * Dual-row 16-SMA RF feedthrough tower
 *   * Secondary circular RF feedthrough plate with 8 SMA connectors
 *   * Central ISO-KF vacuum pumping collar with brass clamp and Pirani gauge
 *   * Pulse tube cryocooler motor head with flexible stainless steel supply hose
 * - Crystal-clear vacuum shroud with subtle edge glow and chrome mounting rings
 * - True 360° / full-sphere Orbit Controls (Top-down 0°, Bottom-up 180°, 360° horizontal rotation)
 * - Zero camera clipping (near: 0.02, minDistance: 0.20 for deep microscopic component inspection)
 * - ACESFilmic PBR lighting with low ambient (0.30) and high-contrast specular reflections
 */

import React, { useRef, useEffect } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import {
  HARDWARE_COMPONENTS,
  COMPONENT_ALIASES,
} from "../lib/hardware-components";
import { type SignalFlowStep } from "../lib/signal-flow";
import {
  createAmbientFluxParticles,
  createStudioComposer,
  type StudioComposerBundle,
} from "./virtual-lab/studioPipeline";

/* ─── Types ─────────────────────────────────────────────── */
export type SignalPovMode = "chase" | "macro" | "hero" | "free";
export type CameraPreset = "home" | "top" | "bottom" | "front" | "back" | "left" | "right" | "isometric";
export type RenderMode = "presentation" | "engineering" | "inspection";
export type ShieldMode = "closed" | "cutaway" | "open";

interface SceneProps {
  selectedId: string | null;
  hiddenIds: Set<string>;
  explodeFactor: number; // 0–1
  showLabels: boolean;
  autoRotate: boolean;
  isolated: boolean;
  activeSignalStep: SignalFlowStep | null;
  signalProgress: number; // 0–1
  signalPovMode?: SignalPovMode;
  onSelectComponent: (id: string) => void;
  onHover: (data: { x: number; y: number; name: string; temp?: string } | null) => void;
  onResetViewRequest?: () => void;

  cameraPreset?: CameraPreset;
  renderMode?: RenderMode;
  shieldsOpen?: boolean;
  shieldMode?: ShieldMode;
  vacuumEnclosureVisible?: boolean;
  cutawayMode?: boolean;
  inspectTrigger?: number;
  panelOpen?: boolean;
  presetTrigger?: number;
}

interface MeshMeta {
  componentId: string;
  assembledPos: THREE.Vector3;
  assembledRot: THREE.Euler;
  explodedPos: THREE.Vector3;
  explodedRot: THREE.Euler;
}

const META_KEY = "__atlasMeta";

/* ─── Material Factory ───────────────────────────────────── */
function makeMat(params: {
  color: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  transparent?: boolean;
  opacity?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
}) {
  return new THREE.MeshStandardMaterial({
    color: params.color,
    roughness: params.roughness ?? 0.25,
    metalness: params.metalness ?? 0.8,
    transparent: params.transparent ?? false,
    opacity: params.opacity ?? 1,
    emissive: params.emissive ? new THREE.Color(params.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: params.emissiveIntensity ?? 0,
    side: params.side ?? THREE.FrontSide,
  });
}

/* ─── Photorealistic PBR Materials ───────────────────────── */
const MAT = {
  // Active Selection Highlight (non-destructive fallback)
  selectedBlue: makeMat({
    color: 0xf5ba2a,
    roughness: 0.18,
    metalness: 0.92,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.28,
  }),
  selectedBlueGlass: makeMat({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.12,
    transparent: true,
    opacity: 0.22,
    emissive: 0x0284c7,
    emissiveIntensity: 0.20,
    side: THREE.DoubleSide,
  }),

  // Mirror-Polished 24K Gold-Plated OFHC Copper (Balanced Specular Contrast)
  goldPlate: makeMat({ color: 0xebb129, roughness: 0.22, metalness: 0.92 }),
  goldRim: makeMat({ color: 0xdca11f, roughness: 0.24, metalness: 0.90 }),
  goldHardware: makeMat({ color: 0xf0bb35, roughness: 0.20, metalness: 0.92 }),
  goldBright: makeMat({ color: 0xf5c445, roughness: 0.16, metalness: 0.94 }),
  goldCircuits: makeMat({
    color: 0xffd700,
    roughness: 0.10,
    metalness: 0.95,
    emissive: 0x442800,
    emissiveIntensity: 0.30,
  }),
  smaGold: makeMat({ color: 0xe3a024, roughness: 0.24, metalness: 0.90 }),
  brassCoupling: makeMat({ color: 0xcf9422, roughness: 0.26, metalness: 0.88 }),

  // Machined Stainless Steel & Brushed Aluminum (Zero White Blowout)
  polishedSteel: makeMat({ color: 0xdbe3ec, roughness: 0.24, metalness: 0.90 }),
  brushedSteel: makeMat({ color: 0x8b99ad, roughness: 0.32, metalness: 0.86 }),
  silverMirror: makeMat({ color: 0xcfd8e3, roughness: 0.20, metalness: 0.92 }),
  helicalSilver: makeMat({ color: 0xcad4e0, roughness: 0.24, metalness: 0.90 }),
  vacuumHoseSteel: makeMat({ color: 0x94a3b8, roughness: 0.36, metalness: 0.85 }),

  // Dark Anodized CNC Top Flange & Screws
  topFlangeDark: makeMat({ color: 0x1b2029, roughness: 0.32, metalness: 0.80 }),
  plateHoleDark: makeMat({ color: 0x101318, roughness: 0.45, metalness: 0.65 }),

  // OFHC Copper & Ribbed Heat Exchangers
  copperOFHC: makeMat({ color: 0xcc5e29, roughness: 0.22, metalness: 0.92 }),
  copperRibbed: makeMat({ color: 0xd1612b, roughness: 0.22, metalness: 0.92 }),
  copperTubing: makeMat({ color: 0xb34e22, roughness: 0.28, metalness: 0.88 }),
  copperBraid: makeMat({ color: 0xd97538, roughness: 0.35, metalness: 0.90 }),

  // Pulse Tube Cryocooler
  pulseTubeWhite: makeMat({ color: 0xf8fafc, roughness: 0.20, metalness: 0.15 }),
  pulseTubeRegen: makeMat({ color: 0x334155, roughness: 0.25, metalness: 0.82 }),

  // Microelectronics & Quantum Processor Die
  sapphireDie: makeMat({ color: 0x050f24, roughness: 0.04, metalness: 0.92 }),
  hemtChassis: makeMat({ color: 0x94a3b8, roughness: 0.16, metalness: 0.94 }),
  coaxBlue: makeMat({ color: 0x0284c7, roughness: 0.22, metalness: 0.65 }),
  coaxCopper: makeMat({ color: 0xd4642c, roughness: 0.15, metalness: 0.95 }),
  coaxSilver: makeMat({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.95 }),

  // Vacuum Enclosure & Multi-layer Radiation Shields
  vacCanSteel: makeMat({
    color: 0x1b2028,
    roughness: 0.28,
    metalness: 0.88,
    side: THREE.DoubleSide,
  }),
  vacCanCutaway: makeMat({
    color: 0x242a34,
    roughness: 0.25,
    metalness: 0.86,
    side: THREE.DoubleSide,
  }),
  vacCanWindowGlass: makeMat({
    color: 0x38bdf8,
    roughness: 0.05,
    metalness: 0.15,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  }),
  shield50KCan: makeMat({
    color: 0xca8a04,
    roughness: 0.18,
    metalness: 0.94,
    side: THREE.DoubleSide,
  }),
  shield4KCan: makeMat({
    color: 0xf5ba2a,
    roughness: 0.12,
    metalness: 0.97,
    side: THREE.DoubleSide,
  }),
  vacCanGlass: makeMat({
    color: 0xbae6fd,
    roughness: 0.02,
    metalness: 0.05,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
  }),
  vacCanRing: makeMat({ color: 0x0f172a, roughness: 0.20, metalness: 0.85 }),
  vacCanRim: makeMat({ color: 0x94a3b8, roughness: 0.10, metalness: 0.97 }),

  // Subtle Floor Pedestal
  floorPedestal: makeMat({ color: 0x090b0e, roughness: 0.40, metalness: 0.60 }),
};

/* ─── Mesh Helpers ───────────────────────────────────────── */
function makeCylinder(
  rt: number, rb: number, h: number, segs: number,
  mat: THREE.Material,
  open = false,
  thetaStart = 0,
  thetaLength = Math.PI * 2
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rt, rb, h, segs, 1, open, thetaStart, thetaLength);
  const mesh = new THREE.Mesh(geo, mat);
  (mesh as unknown as Record<string, unknown>).__origMat = mat;
  return mesh;
}

function makeDisc(r: number, h: number, mat: THREE.Material, segs = 64): THREE.Mesh {
  return makeCylinder(r, r, h, segs, mat);
}

function makeTube(curve: THREE.Curve<THREE.Vector3>, segments: number, radius: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.TubeGeometry(curve, segments, radius, 8, false);
  const mesh = new THREE.Mesh(geo, mat);
  (mesh as unknown as Record<string, unknown>).__origMat = mat;
  return mesh;
}

class HelixCurve extends THREE.Curve<THREE.Vector3> {
  radius: number;
  pitch: number;
  turns: number;
  center: THREE.Vector3;

  constructor(radius: number, pitch: number, turns: number, center = new THREE.Vector3()) {
    super();
    this.radius = radius;
    this.pitch = pitch;
    this.turns = turns;
    this.center = center;
  }

  getPoint(t: number, optionalTarget = new THREE.Vector3()) {
    const angle = t * Math.PI * 2 * this.turns;
    const x = Math.cos(angle) * this.radius + this.center.x;
    const y = t * this.pitch * this.turns + this.center.y;
    const z = Math.sin(angle) * this.radius + this.center.z;
    return optionalTarget.set(x, y, z);
  }
}

function tag(
  obj: THREE.Object3D,
  id: string,
  assembledPos: THREE.Vector3,
  explodedPos: THREE.Vector3,
  name: string,
  assembledRot: THREE.Euler = new THREE.Euler(),
  explodedRot: THREE.Euler = new THREE.Euler()
) {
  obj.name = name;
  (obj as unknown as Record<string, unknown>)[META_KEY] = {
    componentId: id,
    assembledPos: assembledPos.clone(),
    assembledRot: assembledRot.clone(),
    explodedPos: explodedPos.clone(),
    explodedRot: explodedRot.clone(),
  } as MeshMeta;
  obj.position.copy(assembledPos);
  obj.rotation.copy(assembledRot);
}

/* ─── Solid 360° Circular Gold Stage Plate Builder ───────── */
function createGoldStagePlate(
  root: THREE.Group,
  compId: string,
  radius: number,
  yPos: number,
  explodedY: number,
  baseName: string,
  boltCount = 24
) {
  // 1. Solid Mirror 24K Gold Plate Disc
  const plate = makeCylinder(radius, radius, 0.048, 64, MAT.goldPlate);
  tag(plate, compId, new THREE.Vector3(0, yPos, 0), new THREE.Vector3(0, explodedY, 0), `${baseName}_Plate`);
  root.add(plate);

  // 2. Pronounced Gold Stepped Rim
  const rim = makeCylinder(radius + 0.016, radius + 0.016, 0.024, 64, MAT.goldRim);
  tag(rim, compId, new THREE.Vector3(0, yPos + 0.012, 0), new THREE.Vector3(0, explodedY + 0.012, 0), `${baseName}_Rim`);
  root.add(rim);

  // 3. Lower Stepped Lip
  const lip = makeCylinder(radius + 0.008, radius + 0.008, 0.018, 64, MAT.goldRim);
  tag(lip, compId, new THREE.Vector3(0, yPos - 0.024, 0), new THREE.Vector3(0, explodedY - 0.024, 0), `${baseName}_Lip`);
  root.add(lip);

  // 4. Milled Concentric Ring Groove
  const groove = makeCylinder(radius * 0.82, radius * 0.82, 0.006, 48, MAT.goldRim);
  tag(groove, compId, new THREE.Vector3(0, yPos + 0.025, 0), new THREE.Vector3(0, explodedY + 0.025, 0), `${baseName}_Groove`);
  root.add(groove);

  // 5. Perimeter Stainless Steel Hex Socket Cap Screws
  const boltRadius = radius - 0.022;
  for (let b = 0; b < boltCount; b++) {
    const bAng = (b / boltCount) * Math.PI * 2;
    const bx = Math.cos(bAng) * boltRadius;
    const bz = Math.sin(bAng) * boltRadius;
    const bolt = makeCylinder(0.008, 0.008, 0.020, 8, MAT.polishedSteel);
    tag(bolt, compId, new THREE.Vector3(bx, yPos + 0.028, bz), new THREE.Vector3(bx, explodedY + 0.028, bz), `${baseName}_Bolt_${b}`);
    root.add(bolt);
  }

  // 6. Dual Concentric Breadboard Perforation Rings
  const innerHoleRads = [radius * 0.45, radius * 0.64];
  innerHoleRads.forEach((hr, rIdx) => {
    const holesInRing = 20;
    for (let h = 0; h < holesInRing; h++) {
      const hAng = (h / holesInRing) * Math.PI * 2;
      const hx = Math.cos(hAng) * hr;
      const hz = Math.sin(hAng) * hr;
      const holeMesh = makeCylinder(0.006, 0.006, 0.008, 6, MAT.plateHoleDark);
      tag(holeMesh, compId, new THREE.Vector3(hx, yPos + 0.025, hz), new THREE.Vector3(hx, explodedY + 0.025, hz), `${baseName}_Hole_${rIdx}_${h}`);
      root.add(holeMesh);
    }
  });

  // 7. Radial Gold Underside Stiffening Ribs
  for (let r = 0; r < 3; r++) {
    const rAng = (r / 3) * Math.PI * 2 + Math.PI / 6;
    const ribW = radius * 0.85;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(ribW, 0.028, 0.022), MAT.goldHardware);
    (rib as unknown as Record<string, unknown>).__origMat = MAT.goldHardware;
    rib.rotation.y = rAng;
    const midR = ribW * 0.45;
    const rx = Math.cos(rAng) * midR;
    const rz = Math.sin(rAng) * midR;
    tag(rib, compId, new THREE.Vector3(rx, yPos - 0.038, rz), new THREE.Vector3(rx, explodedY - 0.038, rz), `${baseName}_Rib_${r}`, new THREE.Euler(0, rAng, 0));
    root.add(rib);
  }

  // 8. Rectangular Gold Feedthrough Terminal Block with Dual Rows of Ports
  const blockW = Math.min(0.24, radius * 0.38);
  const blockMesh = new THREE.Mesh(new THREE.BoxGeometry(blockW, 0.046, 0.082), MAT.goldHardware);
  (blockMesh as unknown as Record<string, unknown>).__origMat = MAT.goldHardware;
  tag(blockMesh, compId, new THREE.Vector3(0.06, yPos + 0.045, radius * 0.38), new THREE.Vector3(0.06, explodedY + 0.045, radius * 0.38), `${baseName}_FeedthroughBlock`);
  root.add(blockMesh);

  for (let pr = -2; pr <= 2; pr++) {
    const portHole = makeCylinder(0.006, 0.006, 0.014, 8, MAT.plateHoleDark);
    portHole.rotation.x = Math.PI / 2;
    tag(portHole, compId, new THREE.Vector3(0.06 + pr * 0.038, yPos + 0.045, radius * 0.38 + 0.042), new THREE.Vector3(0.06 + pr * 0.038, explodedY + 0.045, radius * 0.38 + 0.042), `${baseName}_BlockPort_${pr}`);
    root.add(portHole);
  }
}

/* ─── Build the Complete High-Detail Cryostat Assembly ───── */
function buildCryostat(root: THREE.Group) {
  // ── 1. Structural Columns (3 Heavy Columns, 120° Spaced) ────
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const rx = Math.cos(angle) * 0.58;
    const rz = Math.sin(angle) * 0.58;
    const rod = makeCylinder(0.028, 0.028, 4.6, 24, MAT.polishedSteel);
    const aPos = new THREE.Vector3(rx, 0.60, rz);
    const ePos = new THREE.Vector3(rx * 1.8, 0.60, rz * 1.8);
    tag(rod, "room-temperature-flange", aPos, ePos, `SupportRod_${i}`);
    root.add(rod);

    // Heavy CNC gold clamping split-collars at each cryogenic stage
    [1.95, 1.25, 0.50, -0.15, -0.85].forEach((stageY, j) => {
      const collar = makeCylinder(0.048, 0.048, 0.065, 24, MAT.goldHardware);
      const caPos = new THREE.Vector3(rx, stageY, rz);
      const cePos = new THREE.Vector3(rx * 1.8, stageY + (2.0 - stageY) * 0.3, rz * 1.8);
      tag(collar, "room-temperature-flange", caPos, cePos, `RodCollar_${i}_${j}`);
      root.add(collar);

      [-0.035, 0.035].forEach((bx, bIdx) => {
        const bolt = makeCylinder(0.007, 0.007, 0.016, 6, MAT.polishedSteel);
        bolt.rotation.z = Math.PI / 2;
        tag(bolt, "room-temperature-flange", new THREE.Vector3(rx + bx, stageY, rz), new THREE.Vector3(rx * 1.8 + bx, stageY + (2.0 - stageY) * 0.3, rz * 1.8), `CollarBolt_${i}_${j}_${bIdx}`);
        root.add(bolt);
      });
    });
  }

  // ── 2. Vacuum Enclosure and Radiation Shields ─────────────
  const shieldGroup = new THREE.Group();
  shieldGroup.name = "ShieldGroup";

  // Full Outer Vacuum Can (OVC)
  const outerCan = makeCylinder(1.08, 1.08, 5.60, 64, MAT.vacCanSteel, false);
  tag(outerCan, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 0.60, 0), new THREE.Vector3(0, 0.60, 0), "OuterVacuumCan");
  shieldGroup.add(outerCan);

  // Cutaway Outer Vacuum Can (reveals 140° opening)
  const cutawayCan = makeCylinder(1.08, 1.08, 5.60, 64, MAT.vacCanCutaway, true, Math.PI * 0.2, Math.PI * 1.6);
  cutawayCan.visible = false;
  tag(cutawayCan, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 0.60, 0), new THREE.Vector3(0, 0.60, 0), "OuterVacuumCanCutaway");
  shieldGroup.add(cutawayCan);

  // Observation Viewport Rings on the OVC
  [-0.6, 0.8, 2.0].forEach((portY, pIdx) => {
    const portRim = makeCylinder(0.18, 0.18, 0.05, 32, MAT.vacCanRim);
    portRim.rotation.x = Math.PI / 2;
    portRim.position.set(0, portY, 1.08);
    tag(portRim, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, portY, 1.08), new THREE.Vector3(0, portY, 1.08), `PortRim_${pIdx}`);
    shieldGroup.add(portRim);

    const portGlass = makeDisc(0.16, 0.02, MAT.vacCanWindowGlass, 32);
    portGlass.rotation.x = Math.PI / 2;
    portGlass.position.set(0, portY, 1.085);
    tag(portGlass, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, portY, 1.085), new THREE.Vector3(0, portY, 1.085), `PortGlass_${pIdx}`);
    shieldGroup.add(portGlass);
  });

  // 50K Radiation Shield Can (Closed)
  const shield50K = makeCylinder(0.98, 0.98, 4.30, 48, MAT.shield50KCan, true, 0, Math.PI * 2);
  tag(shield50K, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 0.40, 0), new THREE.Vector3(0, 0.40, 0), "Shield50K");
  shieldGroup.add(shield50K);

  // 50K Cutaway Radiation Shield Can (matches 140° opening)
  const cutawayShield50K = makeCylinder(0.98, 0.98, 4.30, 48, MAT.shield50KCan, true, Math.PI * 0.2, Math.PI * 1.6);
  cutawayShield50K.visible = false;
  tag(cutawayShield50K, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 0.40, 0), new THREE.Vector3(0, 0.40, 0), "Shield50KCutaway");
  shieldGroup.add(cutawayShield50K);

  // 4K Radiation Shield Can (Closed)
  const shield4K = makeCylinder(0.88, 0.88, 3.20, 48, MAT.shield4KCan, true, 0, Math.PI * 2);
  tag(shield4K, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 0.10, 0), new THREE.Vector3(0, 0.10, 0), "Shield4K");
  shieldGroup.add(shield4K);

  // 4K Cutaway Radiation Shield Can (matches 140° opening)
  const cutawayShield4K = makeCylinder(0.88, 0.88, 3.20, 48, MAT.shield4KCan, true, Math.PI * 0.2, Math.PI * 1.6);
  cutawayShield4K.visible = false;
  tag(cutawayShield4K, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 0.10, 0), new THREE.Vector3(0, 0.10, 0), "Shield4KCutaway");
  shieldGroup.add(cutawayShield4K);

  const topCanRing = makeCylinder(1.12, 1.12, 0.09, 48, MAT.vacCanRing);
  tag(topCanRing, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 3.42, 0), new THREE.Vector3(0, 4.3, 0), "VacCanTopRing");
  shieldGroup.add(topCanRing);

  const topCanRim = makeCylinder(1.14, 1.14, 0.03, 48, MAT.vacCanRim);
  tag(topCanRim, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, 3.46, 0), new THREE.Vector3(0, 4.34, 0), "VacCanTopRim");
  shieldGroup.add(topCanRim);

  const botCanRing = makeCylinder(1.12, 1.12, 0.12, 48, MAT.vacCanRing);
  tag(botCanRing, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, -2.25, 0), new THREE.Vector3(0, -3.20, 0), "VacCanBotRing");
  shieldGroup.add(botCanRing);

  const botCanRim = makeCylinder(1.14, 1.14, 0.04, 48, MAT.vacCanRim);
  tag(botCanRim, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, -2.31, 0), new THREE.Vector3(0, -3.26, 0), "VacCanBotRim");
  shieldGroup.add(botCanRim);

  const botCap = makeDisc(1.08, 0.08, MAT.topFlangeDark);
  tag(botCap, "vacuum-enclosure-and-radiation-shields", new THREE.Vector3(0, -2.36, 0), new THREE.Vector3(0, -3.32, 0), "VacCanBotCap");
  shieldGroup.add(botCap);

  root.add(shieldGroup);

  // Faint Floor Pedestal / Reflection Disc (Stationary on ground)
  const floorDisc = makeDisc(2.2, 0.02, MAT.floorPedestal, 48);
  tag(floorDisc, "floor-pedestal", new THREE.Vector3(0, -2.42, 0), new THREE.Vector3(0, -3.42, 0), "FloorPedestal");
  root.add(floorDisc);

  // ── 3. Room Temperature Flange (~300 K) ───────────────────
  const rtFlange = makeDisc(1.12, 0.085, MAT.topFlangeDark);
  tag(rtFlange, "room-temperature-flange", new THREE.Vector3(0, 2.65, 0), new THREE.Vector3(0, 3.55, 0), "RoomTempFlange");
  root.add(rtFlange);

  const rtFlangeRim = makeCylinder(1.14, 1.14, 0.06, 48, MAT.polishedSteel);
  tag(rtFlangeRim, "room-temperature-flange", new THREE.Vector3(0, 2.66, 0), new THREE.Vector3(0, 3.56, 0), "RoomTempFlangeRim");
  root.add(rtFlangeRim);

  for (let b = 0; b < 24; b++) {
    const bAng = (b / 24) * Math.PI * 2;
    const bx = Math.cos(bAng) * 1.06;
    const bz = Math.sin(bAng) * 1.06;
    const bolt = makeCylinder(0.013, 0.013, 0.024, 8, MAT.polishedSteel);
    tag(bolt, "room-temperature-flange", new THREE.Vector3(bx, 2.705, bz), new THREE.Vector3(bx, 3.605, bz), `FlangeBolt_${b}`);
    root.add(bolt);
  }

  // Primary RF Feedthrough Tower with Dual-Column 16-SMA Bulkhead Ports
  const towerPost = makeCylinder(0.048, 0.048, 0.25, 16, MAT.polishedSteel);
  tag(towerPost, "room-temperature-flange", new THREE.Vector3(-0.35, 2.82, -0.42), new THREE.Vector3(-0.70, 3.72, -0.84), "FeedthroughRiser");
  root.add(towerPost);

  const towerBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.54, 0.14), MAT.topFlangeDark);
  (towerBody as unknown as Record<string, unknown>).__origMat = MAT.topFlangeDark;
  tag(towerBody, "room-temperature-flange", new THREE.Vector3(-0.35, 3.22, -0.42), new THREE.Vector3(-0.70, 4.12, -0.84), "FeedthroughTower");
  root.add(towerBody);

  const towerFace = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.012), MAT.polishedSteel);
  (towerFace as unknown as Record<string, unknown>).__origMat = MAT.polishedSteel;
  tag(towerFace, "room-temperature-flange", new THREE.Vector3(-0.35, 3.22, -0.35), new THREE.Vector3(-0.70, 4.12, -0.77), "FeedthroughFace");
  root.add(towerFace);

  [-0.06, 0.06].forEach((colX, cIdx) => {
    [0.20, 0.14, 0.08, 0.02, -0.04, -0.10, -0.16, -0.22].forEach((rowY, rIdx) => {
      const smaBulkhead = makeCylinder(0.014, 0.014, 0.035, 10, MAT.smaGold);
      smaBulkhead.rotation.x = Math.PI / 2;
      const smaPos = new THREE.Vector3(-0.35 + colX, 3.22 + rowY, -0.34);
      const smaExploded = new THREE.Vector3(-0.70 + colX, 4.12 + rowY, -0.76);
      tag(smaBulkhead, "room-temperature-flange", smaPos, smaExploded, `SMABulkhead_${cIdx}_${rIdx}`);
      root.add(smaBulkhead);

      const smaPin = makeCylinder(0.003, 0.003, 0.040, 8, MAT.goldHardware);
      smaPin.rotation.x = Math.PI / 2;
      tag(smaPin, "room-temperature-flange", smaPos, smaExploded, `SMAPin_${cIdx}_${rIdx}`);
      root.add(smaPin);
    });
  });

  // Secondary circular RF port with 8 gold SMA connectors
  const secRfPort = makeCylinder(0.12, 0.12, 0.04, 24, MAT.polishedSteel);
  tag(secRfPort, "room-temperature-flange", new THREE.Vector3(0.32, 2.72, -0.45), new THREE.Vector3(0.64, 3.62, -0.90), "SecondaryRFPortPlate");
  root.add(secRfPort);

  for (let s = 0; s < 8; s++) {
    const sAng = (s / 8) * Math.PI * 2;
    const sx = Math.cos(sAng) * 0.075;
    const sz = Math.sin(sAng) * 0.075;
    const smaSec = makeCylinder(0.012, 0.012, 0.035, 10, MAT.smaGold);
    tag(smaSec, "room-temperature-flange", new THREE.Vector3(0.32 + sx, 2.74, -0.45 + sz), new THREE.Vector3(0.64 + sx, 3.64, -0.90 + sz), `SecSMA_${s}`);
    root.add(smaSec);
  }

  // Central vacuum ISO-KF pumping collar & Pirani vacuum gauge
  const pumpCollar = makeCylinder(0.22, 0.22, 0.24, 32, MAT.topFlangeDark);
  tag(pumpCollar, "room-temperature-flange", new THREE.Vector3(-0.55, 2.82, 0.20), new THREE.Vector3(-1.10, 3.72, 0.40), "PumpCollar");
  root.add(pumpCollar);

  const pumpRim = makeCylinder(0.26, 0.26, 0.05, 32, MAT.polishedSteel);
  tag(pumpRim, "room-temperature-flange", new THREE.Vector3(-0.55, 2.94, 0.20), new THREE.Vector3(-1.10, 3.84, 0.40), "PumpCollarRim");
  root.add(pumpRim);

  const isoClamp = makeCylinder(0.275, 0.275, 0.03, 32, MAT.goldHardware);
  tag(isoClamp, "room-temperature-flange", new THREE.Vector3(-0.55, 2.96, 0.20), new THREE.Vector3(-1.10, 3.86, 0.40), "PumpClampRing");
  root.add(isoClamp);

  const gaugeTube = makeCylinder(0.032, 0.032, 0.16, 16, MAT.polishedSteel);
  gaugeTube.rotation.z = Math.PI / 2;
  tag(gaugeTube, "room-temperature-flange", new THREE.Vector3(-0.72, 2.86, 0.20), new THREE.Vector3(-1.27, 3.76, 0.40), "VacuumGaugeTube");
  root.add(gaugeTube);

  const gaugeHead = makeCylinder(0.045, 0.045, 0.08, 16, MAT.topFlangeDark);
  gaugeHead.rotation.z = Math.PI / 2;
  tag(gaugeHead, "room-temperature-flange", new THREE.Vector3(-0.83, 2.86, 0.20), new THREE.Vector3(-1.38, 3.76, 0.40), "VacuumGaugeSensor");
  root.add(gaugeHead);

  // ── 4. Pulse Tube Cryocooler ──────────────────────────────
  const ptOffX = 0.65;
  const ptOffZ = 0.15;

  const ptMotor = makeCylinder(0.21, 0.21, 0.26, 32, MAT.pulseTubeWhite);
  tag(ptMotor, "pulse-tube-cryocooler", new THREE.Vector3(ptOffX, 2.83, ptOffZ), new THREE.Vector3(ptOffX * 1.8, 3.66, ptOffZ * 1.8), "PTMotorHead");
  root.add(ptMotor);

  const ptMotorCap = makeDisc(0.225, 0.035, MAT.polishedSteel);
  tag(ptMotorCap, "pulse-tube-cryocooler", new THREE.Vector3(ptOffX, 2.97, ptOffZ), new THREE.Vector3(ptOffX * 1.8, 3.80, ptOffZ * 1.8), "PTMotorCap");
  root.add(ptMotorCap);

  const ptHoseSupplyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(ptOffX - 0.06, 3.00, ptOffZ),
    new THREE.Vector3(ptOffX - 0.12, 3.15, ptOffZ - 0.05),
    new THREE.Vector3(ptOffX - 0.22, 3.25, ptOffZ - 0.15),
    new THREE.Vector3(ptOffX - 0.35, 3.30, ptOffZ - 0.25),
  ]);
  const ptHoseSupply = makeTube(ptHoseSupplyCurve, 24, 0.018, MAT.vacuumHoseSteel);
  tag(ptHoseSupply, "pulse-tube-cryocooler", new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.5, 0.8, 0.2), "PTHoseSupply");
  root.add(ptHoseSupply);

  const pt1st = makeCylinder(0.12, 0.12, 0.68, 24, MAT.pulseTubeRegen);
  tag(pt1st, "pulse-tube-cryocooler", new THREE.Vector3(ptOffX, 2.31, ptOffZ), new THREE.Vector3(ptOffX * 1.8, 2.95, ptOffZ * 1.8), "PT1stStage");
  root.add(pt1st);

  const pt1stFlange = makeDisc(0.16, 0.045, MAT.goldHardware);
  tag(pt1stFlange, "pulse-tube-cryocooler", new THREE.Vector3(ptOffX, 1.97, ptOffZ), new THREE.Vector3(ptOffX * 1.8, 2.60, ptOffZ * 1.8), "PT1stFlange");
  root.add(pt1stFlange);

  for (let b = 0; b < 2; b++) {
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ptOffX, 1.95 + b * 0.02, ptOffZ),
      new THREE.Vector3(ptOffX * 0.75, 1.92, ptOffZ * 0.8),
      new THREE.Vector3(0.50, 1.95 + b * 0.02, 0.08),
    ]);
    const braid = makeTube(bCurve, 20, 0.024, MAT.copperBraid);
    tag(braid, "pulse-tube-cryocooler", new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.6, 0.3, 0.1), `PTBraid50K_${b}`);
    root.add(braid);
  }

  // ── 5. 50K Flange (Solid 360° Mirror Gold Stage Plate) ───────
  createGoldStagePlate(root, "50k-flange", 0.94, 1.95, 2.75, "Stage50K", 28);

  [-0.25, 0.25].forEach((ox, idx) => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.08), MAT.copperOFHC);
    (block as unknown as Record<string, unknown>).__origMat = MAT.copperOFHC;
    tag(block, "50k-flange", new THREE.Vector3(ox, 1.97, -0.20), new THREE.Vector3(ox, 2.77, -0.20), `50kThermalBlock_${idx}`);
    root.add(block);
  });

  // ── 6. 4K Flange (Solid 360° Mirror Gold Stage Plate) ────────
  createGoldStagePlate(root, "4k-flange", 0.84, 1.25, 1.92, "Stage4K", 24);

  // HEMT Low-Noise Amplifiers (Mounted under 4K Stage)
  [-0.30, 0.30].forEach((offset, idx) => {
    const hemtBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.08), MAT.hemtChassis);
    (hemtBox as unknown as Record<string, unknown>).__origMat = MAT.hemtChassis;
    tag(hemtBox, "4k-flange", new THREE.Vector3(offset, 1.22, 0.32), new THREE.Vector3(offset * 2.2, 1.88, 0.72), `HEMTChassis_${idx}`);
    root.add(hemtBox);

    const hemtLid = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.012, 0.078), MAT.goldBright);
    (hemtLid as unknown as Record<string, unknown>).__origMat = MAT.goldBright;
    tag(hemtLid, "4k-flange", new THREE.Vector3(offset, 1.252, 0.32), new THREE.Vector3(offset * 2.2, 1.912, 0.72), `HEMTLid_${idx}`);
    root.add(hemtLid);

    [-0.05, 0.05].forEach((smaX, k) => {
      const sma = makeCylinder(0.014, 0.014, 0.035, 10, MAT.smaGold);
      sma.rotation.x = Math.PI / 2;
      tag(sma, "4k-flange", new THREE.Vector3(offset + smaX, 1.22, 0.36), new THREE.Vector3(offset * 2.2 + smaX, 1.88, 0.76), `HEMTSMA_${idx}_${k}`);
      root.add(sma);
    });
  });

  // ── 7. Still Flange (800 mK Stage Plate) ──────────────────────
  createGoldStagePlate(root, "still-flange", 0.74, 0.50, 0.95, "StillStage", 22);

  const stillVessel = makeCylinder(0.20, 0.20, 0.18, 28, MAT.silverMirror);
  tag(stillVessel, "still-flange", new THREE.Vector3(0, 0.39, 0), new THREE.Vector3(0, 0.84, 0), "StillVessel");
  root.add(stillVessel);

  const stillHeater = makeCylinder(0.208, 0.208, 0.035, 28, MAT.goldHardware);
  tag(stillHeater, "still-flange", new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0, 0.80, 0), "StillHeaterCollar");
  root.add(stillHeater);

  // Still Chimney / Central Pumping Tube
  const stillChimney = makeCylinder(0.036, 0.036, 1.5, 20, MAT.silverMirror);
  tag(stillChimney, "still-flange", new THREE.Vector3(0, 1.20, 0), new THREE.Vector3(0, 1.65, 0), "StillChimney");
  root.add(stillChimney);

  // ── 8. Cold Plate (100 mK Stage Plate) ────────────────────────
  createGoldStagePlate(root, "cold-plate", 0.64, -0.15, 0.08, "ColdPlate", 20);

  const jtHelix = new HelixCurve(0.065, 0.045, 6, new THREE.Vector3(0.18, 0.02, 0.08));
  const jtCoil = makeTube(jtHelix, 120, 0.016, MAT.helicalSilver);
  tag(jtCoil, "cold-plate", new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.3, 0.2, 0.1), "JouleThomsonCoil");
  root.add(jtCoil);

  // ── 9. Dilution Unit & Ribbed Copper Heat Exchanger Bellows ──
  // Prominent vertical ribbed copper cooling column with 20 stacked cooling disc fins
  const hexX = -0.32;
  const hexZ = 0.22;
  const hexTube = makeCylinder(0.075, 0.075, 1.20, 24, MAT.copperOFHC);
  tag(hexTube, "dilution-unit", new THREE.Vector3(hexX, 0.24, hexZ), new THREE.Vector3(hexX * 1.5, 0.48, hexZ * 1.5), "RibbedHexColumn");
  root.add(hexTube);

  for (let f = 0; f < 20; f++) {
    const finY = -0.32 + f * 0.058;
    const fin = makeDisc(0.125, 0.015, MAT.copperRibbed, 32);
    tag(fin, "dilution-unit", new THREE.Vector3(hexX, finY, hexZ), new THREE.Vector3(hexX * 1.5, finY + 0.24, hexZ * 1.5), `CopperFin_${f}`);
    root.add(fin);
  }

  // Copper connecting elbows
  const elbow1 = makeCylinder(0.024, 0.024, 0.18, 12, MAT.copperTubing);
  elbow1.rotation.z = Math.PI / 2;
  tag(elbow1, "dilution-unit", new THREE.Vector3(hexX + 0.09, 0.74, hexZ), new THREE.Vector3(hexX * 1.5 + 0.09, 0.98, hexZ * 1.5), "HexTopElbow");
  root.add(elbow1);

  const elbow2 = makeCylinder(0.024, 0.024, 0.18, 12, MAT.copperTubing);
  elbow2.rotation.z = Math.PI / 2;
  tag(elbow2, "dilution-unit", new THREE.Vector3(hexX + 0.09, -0.30, hexZ), new THREE.Vector3(hexX * 1.5 + 0.09, -0.06, hexZ * 1.5), "HexBotElbow");
  root.add(elbow2);

  // Sintered silver step heat exchangers
  for (let s = 0; s < 4; s++) {
    const sBox = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), MAT.silverMirror);
    (sBox as unknown as Record<string, unknown>).__origMat = MAT.silverMirror;
    const sy = -0.45 - s * 0.08;
    tag(sBox, "dilution-unit", new THREE.Vector3(0.12, sy, -0.10 + s * 0.05), new THREE.Vector3(0.24, sy, -0.15 + s * 0.05), `StepHex_${s}`);
    root.add(sBox);
  }

  // ── 10. Mixing Chamber Flange (<10 mK Lowest Thermal Stage) ──
  createGoldStagePlate(root, "mixing-chamber-flange", 0.56, -0.85, -0.85, "MXCPlate", 20);

  const mcBody = makeCylinder(0.18, 0.18, 0.22, 28, MAT.goldBright);
  tag(mcBody, "mixing-chamber-flange", new THREE.Vector3(0, -0.98, 0), new THREE.Vector3(0, -0.98, 0), "MXCBody");
  root.add(mcBody);

  // ── 10B. Underneath Mixing Chamber: Forest of Gold Attenuators ──
  // 24 downward-pointing gold cylindrical SMA attenuator barrels
  for (let a = 0; a < 24; a++) {
    const aAng = (a / 24) * Math.PI * 2;
    const ax = Math.cos(aAng) * 0.44;
    const az = Math.sin(aAng) * 0.44;
    const attBody = makeCylinder(0.015, 0.015, 0.09, 12, MAT.smaGold);
    tag(attBody, "mixing-chamber-flange", new THREE.Vector3(ax, -0.92, az), new THREE.Vector3(ax * 1.5, -0.92, az * 1.5), `AttenuatorBody_${a}`);
    root.add(attBody);

    const attPin = makeCylinder(0.005, 0.005, 0.025, 8, MAT.polishedSteel);
    tag(attPin, "mixing-chamber-flange", new THREE.Vector3(ax, -0.975, az), new THREE.Vector3(ax * 1.5, -0.975, az * 1.5), `AttenuatorPin_${a}`);
    root.add(attPin);
  }

  // 8 inner cryogenic microwave filters
  for (let f = 0; f < 8; f++) {
    const fAng = (f / 8) * Math.PI * 2 + Math.PI / 8;
    const fx = Math.cos(fAng) * 0.28;
    const fz = Math.sin(fAng) * 0.28;
    const filter = makeCylinder(0.018, 0.018, 0.08, 12, MAT.silverMirror);
    tag(filter, "mixing-chamber-flange", new THREE.Vector3(fx, -0.91, fz), new THREE.Vector3(fx * 1.5, -0.91, fz * 1.5), `LowPassFilter_${f}`);
    root.add(filter);
  }

  // 2 Cryogenic Circulators / Isolators
  [-0.20, 0.20].forEach((cx, cIdx) => {
    const circBox = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.09), MAT.brassCoupling);
    (circBox as unknown as Record<string, unknown>).__origMat = MAT.brassCoupling;
    tag(circBox, "mixing-chamber-flange", new THREE.Vector3(cx, -0.91, 0.20), new THREE.Vector3(cx * 1.5, -0.91, 0.30), `Circulator_${cIdx}`);
    root.add(circBox);
  });

  // ── 11. Experimental Space & Superconducting Qubit Module (<10 mK) ──
  // 4 vertical gold mounting pillars suspending QPU module from the mixing chamber
  [
    [-0.18, -0.12],
    [0.18, -0.12],
    [-0.18, 0.12],
    [0.18, 0.12],
  ].forEach(([px, pz], pIdx) => {
    const post = makeCylinder(0.014, 0.014, 0.38, 12, MAT.goldHardware);
    tag(post, "experimental-space", new THREE.Vector3(px, -1.06, pz), new THREE.Vector3(px * 1.5, -1.56, pz * 1.5), `QPUPost_${pIdx}`);
    root.add(post);

    const postCollar = makeCylinder(0.022, 0.022, 0.03, 12, MAT.goldBright);
    tag(postCollar, "experimental-space", new THREE.Vector3(px, -1.22, pz), new THREE.Vector3(px * 1.5, -1.72, pz * 1.5), `QPUPostCollar_${pIdx}`);
    root.add(postCollar);
  });

  // Upper Auxiliary Gold Breakout Box
  const upperBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.18), MAT.goldHardware);
  (upperBox as unknown as Record<string, unknown>).__origMat = MAT.goldHardware;
  tag(upperBox, "experimental-space", new THREE.Vector3(0, -1.16, 0.08), new THREE.Vector3(0, -1.76, 0.16), "QPUUpperBox");
  root.add(upperBox);

  // Main Heavy CNC Gold Shielded Enclosure Housing Box
  const qpuHousing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.12), MAT.goldBright);
  (qpuHousing as unknown as Record<string, unknown>).__origMat = MAT.goldBright;
  tag(qpuHousing, "experimental-space", new THREE.Vector3(0, -1.36, 0.08), new THREE.Vector3(0, -1.96, 0.16), "QPUHousing");
  root.add(qpuHousing);

  // Beveled outer lid frame on front face
  const qpuFrame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.016), MAT.goldRim);
  (qpuFrame as unknown as Record<string, unknown>).__origMat = MAT.goldRim;
  tag(qpuFrame, "experimental-space", new THREE.Vector3(0, -1.36, 0.144), new THREE.Vector3(0, -1.96, 0.224), "QPUFrameLid");
  root.add(qpuFrame);

  // 12 Perimeter socket screws on QPU lid
  [-0.15, -0.05, 0.05, 0.15].forEach((bx) => {
    [-0.15, 0.15].forEach((by) => {
      const screw = makeCylinder(0.007, 0.007, 0.012, 8, MAT.polishedSteel);
      screw.rotation.x = Math.PI / 2;
      tag(screw, "experimental-space", new THREE.Vector3(bx, -1.36 + by, 0.154), new THREE.Vector3(bx, -1.96 + by, 0.234), `QPUScrewH_${bx}_${by}`);
      root.add(screw);
    });
  });
  [-0.15, 0.15].forEach((bx) => {
    [-0.05, 0.05].forEach((by) => {
      const screw = makeCylinder(0.007, 0.007, 0.012, 8, MAT.polishedSteel);
      screw.rotation.x = Math.PI / 2;
      tag(screw, "experimental-space", new THREE.Vector3(bx, -1.36 + by, 0.154), new THREE.Vector3(bx, -1.96 + by, 0.234), `QPUScrewV_${bx}_${by}`);
      root.add(screw);
    });
  });

  // Dark Sapphire Semiconductor Quantum Processor Chip Die
  const chipDie = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.014), MAT.sapphireDie);
  (chipDie as unknown as Record<string, unknown>).__origMat = MAT.sapphireDie;
  tag(chipDie, "experimental-space", new THREE.Vector3(0, -1.36, 0.150), new THREE.Vector3(0, -1.96, 0.230), "QubitChipDie");
  root.add(chipDie);

  // 2D 16-Qubit Crossbar Circuit Grid on chip die
  for (let g = -3; g <= 3; g++) {
    const gridH = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.0025, 0.001), MAT.goldCircuits);
    (gridH as unknown as Record<string, unknown>).__origMat = MAT.goldCircuits;
    tag(gridH, "experimental-space", new THREE.Vector3(0, -1.36 + g * 0.022, 0.158), new THREE.Vector3(0, -1.96 + g * 0.022, 0.238), `QubitGridH_${g}`);
    root.add(gridH);

    const gridV = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.15, 0.001), MAT.goldCircuits);
    (gridV as unknown as Record<string, unknown>).__origMat = MAT.goldCircuits;
    tag(gridV, "experimental-space", new THREE.Vector3(g * 0.022, -1.36, 0.158), new THREE.Vector3(g * 0.022, -1.96, 0.238), `QubitGridV_${g}`);
    root.add(gridV);
  }

  // Microscopic Radial Gold Wirebonds connecting chip perimeter to package walls
  for (let wb = 0; wb < 16; wb++) {
    const wAng = (wb / 16) * Math.PI * 2;
    const innerX = Math.cos(wAng) * 0.082;
    const innerY = Math.sin(wAng) * 0.082;
    const outerX = Math.cos(wAng) * 0.145;
    const outerY = Math.sin(wAng) * 0.145;

    const wbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(innerX, -1.36 + innerY, 0.158),
      new THREE.Vector3((innerX + outerX) * 0.5, -1.36 + (innerY + outerY) * 0.5, 0.166),
      new THREE.Vector3(outerX, -1.36 + outerY, 0.150),
    ]);
    const wirebond = makeTube(wbCurve, 8, 0.0018, MAT.goldCircuits);
    tag(wirebond, "experimental-space", new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.6, 0.08), `WireBond_${wb}`);
    root.add(wirebond);
  }

  // 16 Miniature Gold SMA Microwave Coaxial Ports with curved copper lines
  // Left side ports & copper coax bends
  for (let p = 0; p < 6; p++) {
    const py = -0.13 + p * 0.052;
    const smaL = makeCylinder(0.012, 0.012, 0.035, 10, MAT.smaGold);
    smaL.rotation.z = Math.PI / 2;
    tag(smaL, "experimental-space", new THREE.Vector3(-0.195, -1.36 + py, 0.08), new THREE.Vector3(-0.195, -1.96 + py, 0.16), `SMALeft_${p}`);
    root.add(smaL);

    const cCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.21, -1.36 + py, 0.08),
      new THREE.Vector3(-0.31, -1.30 + py * 1.1, 0.06),
      new THREE.Vector3(-0.35, -0.92, 0.04 + py * 0.03),
    ]);
    const cLine = makeTube(cCurve, 16, 0.008, MAT.copperTubing);
    tag(cLine, "experimental-space", new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.6, 0), `QPUCoaxL_${p}`);
    root.add(cLine);
  }

  // Right side ports & copper coax bends
  for (let p = 0; p < 6; p++) {
    const py = -0.13 + p * 0.052;
    const smaR = makeCylinder(0.012, 0.012, 0.035, 10, MAT.smaGold);
    smaR.rotation.z = Math.PI / 2;
    tag(smaR, "experimental-space", new THREE.Vector3(0.195, -1.36 + py, 0.08), new THREE.Vector3(0.195, -1.96 + py, 0.16), `SMARight_${p}`);
    root.add(smaR);

    const cCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.21, -1.36 + py, 0.08),
      new THREE.Vector3(0.31, -1.30 + py * 1.1, 0.06),
      new THREE.Vector3(0.35, -0.92, 0.04 + py * 0.03),
    ]);
    const cLine = makeTube(cCurve, 16, 0.008, MAT.copperTubing);
    tag(cLine, "experimental-space", new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.6, 0), `QPUCoaxR_${p}`);
    root.add(cLine);
  }

  // Top ports
  for (let p = 0; p < 4; p++) {
    const px = -0.10 + p * 0.065;
    const smaT = makeCylinder(0.012, 0.012, 0.035, 10, MAT.smaGold);
    tag(smaT, "experimental-space", new THREE.Vector3(px, -1.17, 0.08), new THREE.Vector3(px, -1.77, 0.16), `SMATop_${p}`);
    root.add(smaT);
  }

  // Bottom ports
  for (let p = 0; p < 4; p++) {
    const px = -0.10 + p * 0.065;
    const smaB = makeCylinder(0.012, 0.012, 0.035, 10, MAT.smaGold);
    tag(smaB, "experimental-space", new THREE.Vector3(px, -1.55, 0.08), new THREE.Vector3(px, -2.15, 0.16), `SMABot_${p}`);
    root.add(smaB);
  }

  // ── 12. Dense Multi-Color Quantum Wiring Loom (28 Cables in 4 Quadrants) ──
  const totalCables = 28;
  for (let c = 0; c < totalCables; c++) {
    const baseAngle = (c / totalCables) * Math.PI * 2;
    const isBlue = c % 3 === 0;
    const isCopper = c % 3 === 1;
    const mat = isBlue ? MAT.coaxBlue : isCopper ? MAT.coaxCopper : MAT.coaxSilver;
    const compTag = "room-temperature-flange";

    const r1 = 0.56 + Math.sin(c * 1.5) * 0.05;
    const r2 = 0.50 + Math.cos(c * 1.5) * 0.04;
    const r3 = 0.42;
    const r4 = 0.32;
    const r5 = 0.22;

    const pts = [
      new THREE.Vector3(Math.cos(baseAngle) * r1, 2.62, Math.sin(baseAngle) * r1),
      new THREE.Vector3(Math.cos(baseAngle + 0.08) * (r1 + 0.08), 2.28, Math.sin(baseAngle + 0.08) * (r1 + 0.08)),
      new THREE.Vector3(Math.cos(baseAngle) * r2, 1.95, Math.sin(baseAngle) * r2),
      new THREE.Vector3(Math.cos(baseAngle - 0.08) * (r2 + 0.06), 1.58, Math.sin(baseAngle - 0.08) * (r2 + 0.06)),
      new THREE.Vector3(Math.cos(baseAngle) * r3, 1.25, Math.sin(baseAngle) * r3),
      new THREE.Vector3(Math.cos(baseAngle + 0.05) * (r3 + 0.05), 0.82, Math.sin(baseAngle + 0.05) * (r3 + 0.05)),
      new THREE.Vector3(Math.cos(baseAngle) * r4, 0.50, Math.sin(baseAngle) * r4),
      new THREE.Vector3(Math.cos(baseAngle) * r4, -0.15, Math.sin(baseAngle) * r4),
      new THREE.Vector3(Math.cos(baseAngle) * r5, -0.85, Math.sin(baseAngle) * r5),
      new THREE.Vector3(Math.cos(baseAngle) * 0.16, -1.30, Math.sin(baseAngle) * 0.16),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = makeTube(curve, 64, 0.011, mat);
    const ePos = new THREE.Vector3(Math.cos(baseAngle) * 0.65, 0, Math.sin(baseAngle) * 0.65);
    tag(cable, compTag, new THREE.Vector3(0, 0, 0), ePos, `CoaxLoom_${c}`);
    root.add(cable);

    // Gold bulkheads and attenuators in series at each plate
    [1.95, 1.25, 0.50, -0.15, -0.85].forEach((plateY, pIdx) => {
      const ring = makeCylinder(0.018, 0.018, 0.024, 10, MAT.goldHardware);
      const ringPos = new THREE.Vector3(
        Math.cos(baseAngle) * (r1 - pIdx * 0.065),
        plateY,
        Math.sin(baseAngle) * (r1 - pIdx * 0.065)
      );
      tag(ring, compTag, ringPos, ringPos.clone().add(ePos), `CoaxBulkhead_${c}_${pIdx}`);
      root.add(ring);
    });
  }

  // Cable harness clamps / combs (between stages)
  [1.60, 0.85, 0.18, -0.52].forEach((clampY, kIdx) => {
    const comb = makeCylinder(0.38 - kIdx * 0.04, 0.38 - kIdx * 0.04, 0.018, 32, MAT.goldHardware, true);
    tag(comb, "room-temperature-flange", new THREE.Vector3(0, clampY, 0), new THREE.Vector3(0, clampY, 0), `CableComb_${kIdx}`);
    root.add(comb);
  });
}

/* ─── Explosion Staging ──────────────────────────────────── */
function stageExplosion(factor: number): Record<string, number> {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const remap = (v: number, lo: number, hi: number) => clamp((v - lo) / (hi - lo), 0, 1);
  return {
    "vacuum-enclosure-and-radiation-shields": remap(factor, 0, 0.25),
    "outer-vacuum-can": remap(factor, 0, 0.25),
    "radiation-shields": remap(factor, 0.15, 0.45),
    "room-temperature-flange": remap(factor, 0.2, 0.5),
    "room-temp-flange": remap(factor, 0.2, 0.5),
    "pulse-tube-cryocooler": remap(factor, 0.2, 0.55),
    "pulse-tube": remap(factor, 0.2, 0.55),
    "50k-flange": remap(factor, 0.3, 0.6),
    "stage-50k": remap(factor, 0.3, 0.6),
    "4k-flange": remap(factor, 0.35, 0.65),
    "stage-4k": remap(factor, 0.35, 0.65),
    "still-flange": remap(factor, 0.4, 0.68),
    "still-stage": remap(factor, 0.4, 0.68),
    "cold-plate": remap(factor, 0.45, 0.72),
    "dilution-unit": remap(factor, 0.48, 0.76),
    "mixing-chamber-flange": remap(factor, 0.5, 0.78),
    "mixing-chamber": remap(factor, 0.5, 0.78),
    "experimental-space": remap(factor, 0.75, 1.0),
    "qpu-package": remap(factor, 0.75, 1.0),
  };
}

/* ─── 3D Splines for Signal Flow Tracing ─────────────────── */
function getDownlinkCurve(explodeFactor: number): THREE.CatmullRomCurve3 {
  const ef = stageExplosion(explodeFactor);
  const f300 = ef["room-temperature-flange"] ?? 0;
  const f50 = ef["50k-flange"] ?? 0;
  const f4 = ef["4k-flange"] ?? 0;
  const fstill = ef["still-flange"] ?? 0;
  const fcp = ef["cold-plate"] ?? 0;
  const fmxc = ef["mixing-chamber-flange"] ?? 0;
  const fexp = ef["experimental-space"] ?? 0;

  const pts = [
    new THREE.Vector3(-0.35, 2.65 + f300 * 0.75, -0.22),
    new THREE.Vector3(-0.38, 2.30 + f50 * 0.70, -0.24),
    new THREE.Vector3(-0.35, 1.95 + f50 * 0.70, -0.22),
    new THREE.Vector3(-0.35, 1.25 + f4 * 0.60, -0.22),
    new THREE.Vector3(-0.32, 0.50 + fstill * 0.40, -0.21),
    new THREE.Vector3(-0.28, -0.15 + fcp * 0.20, -0.20),
    new THREE.Vector3(-0.22, -0.85 + fmxc * 0.0, -0.16),
    new THREE.Vector3(-0.06, -1.32 + fexp * -0.5, 0.06),
    new THREE.Vector3(0.0, -1.36 + fexp * -0.5, 0.08),
  ];
  return new THREE.CatmullRomCurve3(pts);
}

function getUplinkCurve(explodeFactor: number): THREE.CatmullRomCurve3 {
  const ef = stageExplosion(explodeFactor);
  const f300 = ef["room-temperature-flange"] ?? 0;
  const f50 = ef["50k-flange"] ?? 0;
  const f4 = ef["4k-flange"] ?? 0;
  const fstill = ef["still-flange"] ?? 0;
  const fcp = ef["cold-plate"] ?? 0;
  const fmxc = ef["mixing-chamber-flange"] ?? 0;
  const fexp = ef["experimental-space"] ?? 0;

  const pts = [
    new THREE.Vector3(0.0, -1.36 + fexp * -0.5, 0.08),
    new THREE.Vector3(0.08, -1.32 + fexp * -0.5, 0.08),
    new THREE.Vector3(0.18, -0.88 + fmxc * 0.0, 0.18),
    new THREE.Vector3(0.24, -0.15 + fcp * 0.20, 0.20),
    new THREE.Vector3(0.28, 0.50 + fstill * 0.40, 0.24),
    new THREE.Vector3(0.30, 1.22 + f4 * 0.60, 0.32),
    new THREE.Vector3(0.32, 1.95 + f50 * 0.70, 0.24),
    new THREE.Vector3(0.35, 2.65 + f300 * 0.75, 0.22),
  ];
  return new THREE.CatmullRomCurve3(pts);
}

/* ─── Main Component ─────────────────────────────────────── */
export default function CryostatScene({
  selectedId,
  hiddenIds,
  explodeFactor,
  showLabels,
  autoRotate,
  isolated,
  activeSignalStep,
  signalProgress,
  signalPovMode = "chase",
  onSelectComponent,
  onHover,
  cameraPreset = "home",
  renderMode = "presentation",
  shieldsOpen = true,
  shieldMode = "cutaway",
  inspectTrigger = 0,
  panelOpen = false,
  presetTrigger = 0,
}: SceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rootRef = useRef<THREE.Group | null>(null);
  const rafRef = useRef<number | null>(null);

  const ambLightRef = useRef<THREE.AmbientLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);

  // Signal Flow References
  const dlPulseRef = useRef<THREE.Mesh | null>(null);
  const dlCoronaRef = useRef<THREE.Mesh | null>(null);
  const dlTrailsRef = useRef<THREE.Mesh[]>([]);
  const dlShockwavesRef = useRef<THREE.Mesh[]>([]);
  const dlLightRef = useRef<THREE.PointLight | null>(null);

  const ulPulseRef = useRef<THREE.Mesh | null>(null);
  const ulCoronaRef = useRef<THREE.Mesh | null>(null);
  const ulTrailsRef = useRef<THREE.Mesh[]>([]);
  const ulLightRef = useRef<THREE.PointLight | null>(null);

  const qpuRingRef = useRef<THREE.Mesh | null>(null);
  const qpuOuterRingRef = useRef<THREE.Mesh | null>(null);
  const qpuSparklesRef = useRef<THREE.Mesh[]>([]);
  const qpuLightRef = useRef<THREE.PointLight | null>(null);

  const activeSignalStepRef = useRef<SignalFlowStep | null>(null);
  const signalProgressRef = useRef<number>(0);
  const signalPovModeRef = useRef<SignalPovMode>("chase");
  const explodeFactorRef = useRef<number>(0);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const showLabelsRef = useRef<boolean>(showLabels);
  const panelOpenRef = useRef<boolean>(panelOpen);
  const onSelectRef = useRef(onSelectComponent);
  onSelectRef.current = onSelectComponent;
  const labelObjectsRef = useRef<{ obj: CSS2DObject; compId: string; assembledY: number; explodedY: number; el: HTMLButtonElement; color: string }[]>([]);
  const highlightMatCacheRef = useRef<Map<THREE.Material, THREE.Material>>(new Map());

  const shieldsOpenRef = useRef<boolean>(shieldsOpen);
  const shieldModeRef = useRef<ShieldMode>(shieldMode);
  const shieldGroupRef = useRef<THREE.Group | null>(null);
  const shieldYRef = useRef<number>(shieldsOpen ? -5.6 : 0.0);

  useEffect(() => { autoRotateRef.current = autoRotate; }, [autoRotate]);
  useEffect(() => { showLabelsRef.current = showLabels; }, [showLabels]);
  useEffect(() => { panelOpenRef.current = panelOpen; }, [panelOpen]);

  useEffect(() => {
    shieldsOpenRef.current = shieldsOpen;
  }, [shieldsOpen]);

  useEffect(() => {
    shieldModeRef.current = shieldMode;
  }, [shieldMode]);

  useEffect(() => {
    activeSignalStepRef.current = activeSignalStep;
  }, [activeSignalStep]);

  useEffect(() => {
    signalProgressRef.current = signalProgress;
  }, [signalProgress]);

  useEffect(() => {
    signalPovModeRef.current = signalPovMode;
  }, [signalPovMode]);

  useEffect(() => {
    explodeFactorRef.current = explodeFactor;
  }, [explodeFactor]);

  // Camera Presets Map — Full-Chandelier Hero Framing (300 K down to <10 mK QPU)
  const isMobileInitial = typeof window !== "undefined" && window.innerWidth < 768;
  const getHomeTargetX = () => (!isMobileInitial && panelOpenRef.current ? 0.85 : 0);
  const PRESET_VECTORS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
    home: {
      pos: isMobileInitial
        ? new THREE.Vector3(2.2, 1.05, 8.8)
        : new THREE.Vector3(2.6, 1.35, 8.1),
      target: new THREE.Vector3(getHomeTargetX(), 0.62, 0),
    },
    top: { pos: new THREE.Vector3(0.01, 6.2, 1.2), target: new THREE.Vector3(0, 2.55, 0) },
    bottom: { pos: new THREE.Vector3(0.3, -4.1, 1.4), target: new THREE.Vector3(0, -1.25, 0) },
    front: {
      pos: isMobileInitial ? new THREE.Vector3(0, 0.75, 8.6) : new THREE.Vector3(getHomeTargetX(), 0.68, 7.9),
      target: new THREE.Vector3(getHomeTargetX(), 0.62, 0),
    },
    back: {
      pos: isMobileInitial ? new THREE.Vector3(0, 0.75, -8.6) : new THREE.Vector3(0, 0.68, -7.9),
      target: new THREE.Vector3(0, 0.62, 0),
    },
    left: {
      pos: isMobileInitial ? new THREE.Vector3(-8.6, 0.75, 0) : new THREE.Vector3(-7.9, 0.68, 0),
      target: new THREE.Vector3(0, 0.62, 0),
    },
    right: {
      pos: isMobileInitial ? new THREE.Vector3(8.6, 0.75, 0) : new THREE.Vector3(7.9, 0.68, 0),
      target: new THREE.Vector3(0, 0.62, 0),
    },
    isometric: {
      pos: isMobileInitial ? new THREE.Vector3(5.2, 3.8, 5.8) : new THREE.Vector3(4.8, 3.4, 5.4),
      target: new THREE.Vector3(getHomeTargetX() * 0.6, 0.55, 0),
    },
  };

  const camTargetPos = useRef(PRESET_VECTORS.home.pos.clone());
  const camTargetLookAt = useRef(PRESET_VECTORS.home.target.clone());
  const camLerping = useRef(false);
  const prevSignalActiveRef = useRef(false);

  /* ── Three.js Lifecycle ──────────────────────────────────── */
  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const width = mountEl.clientWidth || window.innerWidth;
    const height = mountEl.clientHeight || window.innerHeight;
    const isPortrait = width < height && width < 768;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a10);
    sceneRef.current = scene;

    const initialFov = isPortrait ? 50 : 44;
    const camera = new THREE.PerspectiveCamera(initialFov, width / height, 0.05, 65);
    camera.position.copy(PRESET_VECTORS.home.pos);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true,
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true });
      } catch (err) {
        console.warn("WebGL not supported:", err);
        return;
      }
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.90;
    rendererRef.current = renderer;
    mountEl.appendChild(renderer.domElement);

    // Interactive 3D Stage Callout Labels (CSS2DRenderer)
    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(width, height);
    labelRenderer.domElement.style.position = "absolute";
    labelRenderer.domElement.style.inset = "0";
    labelRenderer.domElement.style.pointerEvents = "none";
    labelRenderer.domElement.style.zIndex = "5";
    mountEl.appendChild(labelRenderer.domElement);

    // Balanced Environment Map (keeps 24K gold rich instead of blown-out white)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    (scene as unknown as { environmentIntensity: number }).environmentIntensity = 0.54;
    pmremGenerator.dispose();

    // Subtle HDR Selective Bloom ONLY on true signal pulses & QPU sparks
    const studioComposer: StudioComposerBundle = createStudioComposer(renderer, scene, camera, width, height, {
      bloomStrength: 0.07,
      bloomRadius: 0.22,
      bloomThreshold: 1.3,
    });

    // Subtle cleanroom cryogenic flux particles drifting softly
    const fluxParticles = createAmbientFluxParticles(120, { x: 9, y: 8.5, z: 9 });
    fluxParticles.points.position.set(0, -1.6, 0);
    scene.add(fluxParticles.points);

    // Balanced Museum Studio Lighting (Zero harsh hotspots)
    const ambLight = new THREE.AmbientLight(0xdbeafe, 0.36);
    scene.add(ambLight);
    ambLightRef.current = ambLight;

    const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.80);
    keyLight.position.set(5.5, 7.5, 6.5);
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.85);
    fillLight.position.set(-6, 2.5, -3.5);
    scene.add(fillLight);
    fillLightRef.current = fillLight;

    // Subtle Cyan Rim Separation Light
    const rimLight1 = new THREE.DirectionalLight(0x38bdf8, 0.90);
    rimLight1.position.set(-4.5, 0.5, 4.5);
    scene.add(rimLight1);
    rimLightRef.current = rimLight1;

    const rimLight2 = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    rimLight2.position.set(3, -2.5, -4.5);
    scene.add(rimLight2);

    // Warm Golden Mixing Chamber Core Accent
    const coreLight = new THREE.PointLight(0xf59e0b, 0.95, 5.5);
    coreLight.position.set(0, -0.85, 0.6);
    scene.add(coreLight);

    // Soft Top Flange Rim Accent
    const topLight = new THREE.PointLight(0xe0f2fe, 0.70, 5.0);
    topLight.position.set(0, 4.4, 1.2);
    scene.add(topLight);

    // OrbitControls: Full-Sphere 360° Inspection
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = 0.35;
    controls.maxDistance = 16.0;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI - 0.05;
    controls.zoomSpeed = 1.0;
    controls.rotateSpeed = 0.8;
    controls.panSpeed = 0.8;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.target.copy(PRESET_VECTORS.home.target);
    controls.update();
    controlsRef.current = controls;

    // Cancel auto-lerp immediately when user grabs the camera
    controls.addEventListener("start", () => {
      camLerping.current = false;
    });

    // Build Cryostat Model
    const root = new THREE.Group();
    buildCryostat(root);
    scene.add(root);
    rootRef.current = root;

    // Build Interactive Clickable Stage Callout Labels
    const STAGE_CALLOUTS: { compId: string; label: string; temp: string; x: number; y: number; explodedY: number; z: number; color: string }[] = [
      { compId: "room-temperature-flange", label: "Top Flange", temp: "300 K", x: -1.52, y: 2.65, explodedY: 3.55, z: 0, color: "#f87171" },
      { compId: "50k-flange", label: "50 K Shield", temp: "50 K", x: -1.44, y: 1.95, explodedY: 2.75, z: 0, color: "#fb923c" },
      { compId: "4k-flange", label: "HEMT / 4 K", temp: "4 K", x: -1.36, y: 1.25, explodedY: 1.92, z: 0, color: "#facc15" },
      { compId: "still-flange", label: "Still Stage", temp: "0.8 K", x: -1.26, y: 0.50, explodedY: 0.95, z: 0, color: "#4ade80" },
      { compId: "cold-plate", label: "Cold Plate", temp: "100 mK", x: -1.16, y: -0.15, explodedY: 0.08, z: 0, color: "#22d3ee" },
      { compId: "mixing-chamber-flange", label: "Mixing Chamber", temp: "<10 mK", x: -1.12, y: -0.85, explodedY: -0.85, z: 0, color: "#38bdf8" },
      { compId: "experimental-space", label: "QPU Chip", temp: "<10 mK", x: 1.04, y: -1.36, explodedY: -1.96, z: 0.16, color: "#a78bfa" },
    ];
    const labels: typeof labelObjectsRef.current = [];
    STAGE_CALLOUTS.forEach((sc) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.style.pointerEvents = "auto";
      btn.style.display = "inline-flex";
      btn.style.alignItems = "center";
      btn.style.padding = "4px 10px";
      btn.style.borderRadius = "999px";
      btn.style.fontFamily = "'JetBrains Mono', monospace";
      btn.style.fontSize = "10px";
      btn.style.fontWeight = "600";
      btn.style.color = "#f1f5f9";
      btn.style.background = "rgba(8, 12, 20, 0.88)";
      btn.style.border = `1px solid ${sc.color}77`;
      btn.style.backdropFilter = "blur(8px)";
      btn.style.cursor = "pointer";
      btn.style.whiteSpace = "nowrap";
      btn.style.boxShadow = "0 4px 14px rgba(0,0,0,0.48)";
      btn.style.transition = "transform 0.15s ease, border-color 0.15s ease, background 0.15s ease";
      btn.innerHTML = `<span style="width:6px;height:6px;border-radius:50%;background:${sc.color};display:inline-block;margin-right:6px;flex-shrink:0"></span><span>${sc.label}</span><span style="color:${sc.color};margin-left:8px;font-weight:700">${sc.temp}</span>`;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onSelectRef.current(sc.compId);
      });
      const obj = new CSS2DObject(btn);
      obj.position.set(sc.x, sc.y, sc.z);
      root.add(obj);
      labels.push({ obj, compId: sc.compId, assembledY: sc.y, explodedY: sc.explodedY, el: btn, color: sc.color });
    });
    labelObjectsRef.current = labels;

    const shieldGroup = (root.getObjectByName("ShieldGroup") as THREE.Group) || null;
    shieldGroupRef.current = shieldGroup;
    if (shieldGroup) {
      shieldGroup.position.y = shieldsOpenRef.current ? -9.0 : 0.0;
      shieldYRef.current = shieldGroup.position.y;
    }

    // Signal Flow Visuals
    const signalGroup = new THREE.Group();
    scene.add(signalGroup);

    const dlMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    const dlPulse = new THREE.Mesh(new THREE.SphereGeometry(0.042, 24, 24), dlMat);
    dlPulse.visible = false;
    signalGroup.add(dlPulse);
    dlPulseRef.current = dlPulse;

    const dlCoronaMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    const dlCorona = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 24), dlCoronaMat);
    dlCorona.visible = false;
    signalGroup.add(dlCorona);
    dlCoronaRef.current = dlCorona;

    const dlTrails: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const trailMat = new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: Math.max(0.08, 0.65 - i * 0.10),
        blending: THREE.AdditiveBlending,
      });
      const trail = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.008, 0.034 - i * 0.005), 14, 14), trailMat);
      trail.visible = false;
      signalGroup.add(trail);
      dlTrails.push(trail);
    }
    dlTrailsRef.current = dlTrails;

    const dlShockwaves: THREE.Mesh[] = [];
    for (let s = 0; s < 2; s++) {
      const waveMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.08, 24), waveMat);
      ring.visible = false;
      signalGroup.add(ring);
      dlShockwaves.push(ring);
    }
    dlShockwavesRef.current = dlShockwaves;

    const dlLight = new THREE.PointLight(0x00e5ff, 3.2, 1.8);
    dlLight.visible = false;
    signalGroup.add(dlLight);
    dlLightRef.current = dlLight;

    const ulMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const ulPulse = new THREE.Mesh(new THREE.SphereGeometry(0.032, 24, 24), ulMat);
    ulPulse.visible = false;
    signalGroup.add(ulPulse);
    ulPulseRef.current = ulPulse;

    const ulCoronaMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.50,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    const ulCorona = new THREE.Mesh(new THREE.SphereGeometry(0.062, 24, 24), ulCoronaMat);
    ulCorona.visible = false;
    signalGroup.add(ulCorona);
    ulCoronaRef.current = ulCorona;

    const ulTrails: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const trailMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: Math.max(0.08, 0.60 - i * 0.10),
        blending: THREE.AdditiveBlending,
      });
      const trail = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.008, 0.028 - i * 0.004), 14, 14), trailMat);
      trail.visible = false;
      signalGroup.add(trail);
      ulTrails.push(trail);
    }
    ulTrailsRef.current = ulTrails;

    const ulLight = new THREE.PointLight(0xf59e0b, 2.8, 1.8);
    ulLight.visible = false;
    signalGroup.add(ulLight);
    ulLightRef.current = ulLight;

    const qpuRingGeo = new THREE.RingGeometry(0.06, 0.14, 32);
    const qpuRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const qpuRing = new THREE.Mesh(qpuRingGeo, qpuRingMat);
    qpuRing.position.set(0, -1.36, 0.165);
    qpuRing.visible = false;
    signalGroup.add(qpuRing);
    qpuRingRef.current = qpuRing;

    const qpuOuterRingGeo = new THREE.RingGeometry(0.16, 0.22, 32);
    const qpuOuterRingMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const qpuOuterRing = new THREE.Mesh(qpuOuterRingGeo, qpuOuterRingMat);
    qpuOuterRing.position.set(0, -1.36, 0.165);
    qpuOuterRing.visible = false;
    signalGroup.add(qpuOuterRing);
    qpuOuterRingRef.current = qpuOuterRing;

    const sparkles: THREE.Mesh[] = [];
    const sparkleGeo = new THREE.SphereGeometry(0.012, 10, 10);
    for (let i = 0; i < 12; i++) {
      const spMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x00f5ff : 0xfacc15,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Mesh(sparkleGeo, spMat);
      sp.visible = false;
      signalGroup.add(sp);
      sparkles.push(sp);
    }
    qpuSparklesRef.current = sparkles;

    const qpuLight = new THREE.PointLight(0x00f5ff, 3.5, 2.5);
    qpuLight.position.set(0, -1.36, 0.165);
    qpuLight.visible = false;
    signalGroup.add(qpuLight);
    qpuLightRef.current = qpuLight;

    // Raycasting Interaction with Touch Drag Guard
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(root.children, true);
      const valid = intersects.find((hit) => {
        const meta = (hit.object as unknown as Record<string, unknown>)[META_KEY] as MeshMeta | undefined;
        return meta && hit.object.visible;
      });

      if (valid) {
        const meta = (valid.object as unknown as Record<string, unknown>)[META_KEY] as MeshMeta;
        const comp = HARDWARE_COMPONENTS.find(
          (c) => c.id === (COMPONENT_ALIASES[meta.componentId] ?? meta.componentId)
        );
        onHover({
          x: e.clientX,
          y: e.clientY,
          name: comp ? comp.name : valid.object.name,
          temp: comp?.temperature,
        });
      } else {
        onHover(null);
      }
    };

    const onPointerOut = () => onHover(null);

    const onPointerClick = (e: MouseEvent) => {
      // If user was dragging to orbit/rotate on touchscreen, suppress click selection
      const dragDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dragDist > 10) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(root.children, true);
      const valid = intersects.find((hit) => {
        const meta = (hit.object as unknown as Record<string, unknown>)[META_KEY] as MeshMeta | undefined;
        return meta && hit.object.visible;
      });

      if (valid) {
        const meta = (valid.object as unknown as Record<string, unknown>)[META_KEY] as MeshMeta;
        const canonical = COMPONENT_ALIASES[meta.componentId] ?? meta.componentId;
        onSelectComponent(canonical);
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerout", onPointerOut);
    renderer.domElement.addEventListener("click", onPointerClick);

    // Resize Observer with responsive mobile FOV
    const ro = new ResizeObserver(() => {
      if (!mountEl) return;
      const w = mountEl.clientWidth;
      const h = mountEl.clientHeight;
      camera.aspect = w / h;
      if (w < 768 && w < h) {
        camera.fov = 52;
      } else {
        camera.fov = 46;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      labelRenderer.setSize(w, h);
      studioComposer.setSize(w, h);
    });
    ro.observe(mountEl);

    // Animation Loop
    let frame = 0;
    function animate() {
      rafRef.current = requestAnimationFrame(animate);
      frame++;

      if (autoRotateRef.current && !camLerping.current) {
        root.rotation.y += 0.0028;
      }

      // Exploded View Interpolation
      const currentExplode = explodeFactorRef.current;
      const stageFactors = stageExplosion(currentExplode);

      root.traverse((obj) => {
        const meta = (obj as unknown as Record<string, unknown>)[META_KEY] as MeshMeta | undefined;
        if (!meta) return;
        const f = stageFactors[meta.componentId] ?? currentExplode;
        obj.position.lerpVectors(meta.assembledPos, meta.explodedPos, f);
        // Hide dangling wire looms & radial bulkhead dots during deep explode so stacked plates read cleanly
        if (
          obj.name.startsWith("CoaxLoom_") ||
          obj.name.startsWith("CoaxBulkhead_") ||
          obj.name.startsWith("CableComb_")
        ) {
          obj.visible = currentExplode < 0.35;
        }
      });

      // Keep 3D stage callout labels synced with explodeFactor & showLabels toggle
      const labelsVisible = showLabelsRef.current && !activeSignalStepRef.current;
      labelObjectsRef.current.forEach((entry) => {
        entry.obj.visible = labelsVisible;
        if (labelsVisible) {
          const f = stageFactors[entry.compId] ?? currentExplode;
          entry.obj.position.y = THREE.MathUtils.lerp(entry.assembledY, entry.explodedY, f);
        }
      });

      // Signal Flow Telemetry & Chase Cam
      const step = activeSignalStepRef.current;
      const progress = signalProgressRef.current;
      const povMode = signalPovModeRef.current;
      const dlCurve = getDownlinkCurve(currentExplode);
      const ulCurve = getUplinkCurve(currentExplode);

      if (step) {
        if (!prevSignalActiveRef.current) {
          prevSignalActiveRef.current = true;
        }

        if (step.phase === "downlink") {
          const stepRanges: Record<string, [number, number]> = {
            "step-1-room-temp": [0.0, 0.35],
            "step-2-attenuation": [0.35, 0.70],
            "step-3-cryo-filtering": [0.70, 1.0],
          };
          const [tStart, tEnd] = stepRanges[step.id] ?? [0, 1];
          const tGlobal = THREE.MathUtils.lerp(tStart, tEnd, progress);
          const p = dlCurve.getPointAt(Math.min(0.999, Math.max(0.001, tGlobal)));

          if (dlPulseRef.current) {
            dlPulseRef.current.visible = true;
            dlPulseRef.current.position.copy(p);
          }
          if (dlCoronaRef.current) {
            dlCoronaRef.current.visible = true;
            dlCoronaRef.current.position.copy(p);
            const s = 1.0 + Math.sin(frame * 0.25) * 0.25;
            dlCoronaRef.current.scale.set(s, s, s);
          }
          if (dlLightRef.current) {
            dlLightRef.current.visible = true;
            dlLightRef.current.position.copy(p);
          }

          dlTrailsRef.current.forEach((tr, idx) => {
            const lagT = Math.max(0.001, tGlobal - (idx + 1) * 0.016);
            tr.visible = true;
            tr.position.copy(dlCurve.getPointAt(lagT));
          });

          dlShockwavesRef.current.forEach((ring, idx) => {
            const ringPhase = ((frame + idx * 20) % 40) / 40;
            const ringT = Math.max(0.001, tGlobal - ringPhase * 0.05);
            ring.visible = true;
            ring.position.copy(dlCurve.getPointAt(ringT));
            const rScale = 0.8 + ringPhase * 2.2;
            ring.scale.set(rScale, rScale, rScale);
            (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.7 - ringPhase * 0.7);
          });

          if (ulPulseRef.current) ulPulseRef.current.visible = false;
          if (ulCoronaRef.current) ulCoronaRef.current.visible = false;
          if (ulLightRef.current) ulLightRef.current.visible = false;
          ulTrailsRef.current.forEach((tr) => (tr.visible = false));
          if (qpuRingRef.current) qpuRingRef.current.visible = false;
          if (qpuOuterRingRef.current) qpuOuterRingRef.current.visible = false;
          if (qpuLightRef.current) qpuLightRef.current.visible = false;
          qpuSparklesRef.current.forEach((sp) => (sp.visible = false));

          if (povMode === "chase") {
            camTargetLookAt.current.lerp(p, 0.08);
            if (tGlobal < 0.22) {
              camTargetPos.current.set(p.x + 1.8, p.y + 0.65, p.z + 2.2);
            } else if (tGlobal < 0.75) {
              camTargetPos.current.set(p.x + 1.45, p.y + 0.35, p.z + 1.85);
            } else {
              camTargetPos.current.set(p.x + 0.90, p.y + 0.18, p.z + 1.30);
            }
            camLerping.current = true;
          }

        } else if (step.phase === "interaction") {
          if (qpuRingRef.current) {
            qpuRingRef.current.visible = true;
            const s1 = 1.0 + Math.sin(frame * 0.16) * 0.35;
            qpuRingRef.current.scale.set(s1, s1, s1);
            qpuRingRef.current.rotation.z += 0.03;
          }
          if (qpuOuterRingRef.current) {
            qpuOuterRingRef.current.visible = true;
            const s2 = 1.0 + Math.cos(frame * 0.14) * 0.40;
            qpuOuterRingRef.current.scale.set(s2, s2, s2);
            qpuOuterRingRef.current.rotation.z -= 0.025;
          }
          if (qpuLightRef.current) {
            qpuLightRef.current.visible = true;
            qpuLightRef.current.intensity = 3.2 + Math.sin(frame * 0.2) * 1.0;
          }

          qpuSparklesRef.current.forEach((sp, k) => {
            sp.visible = true;
            const angle = (k / 12) * Math.PI * 2 + frame * 0.04;
            const rad = 0.08 + Math.sin(frame * 0.15 + k) * 0.05;
            sp.position.set(Math.cos(angle) * rad, -1.36 + Math.sin(frame * 0.2 + k) * 0.02, 0.16 + Math.sin(angle) * rad);
          });

          if (dlPulseRef.current) dlPulseRef.current.visible = false;
          if (dlCoronaRef.current) dlCoronaRef.current.visible = false;
          if (dlLightRef.current) dlLightRef.current.visible = false;
          dlTrailsRef.current.forEach((tr) => (tr.visible = false));
          dlShockwavesRef.current.forEach((rw) => (rw.visible = false));
          if (ulPulseRef.current) ulPulseRef.current.visible = false;
          if (ulCoronaRef.current) ulCoronaRef.current.visible = false;
          if (ulLightRef.current) ulLightRef.current.visible = false;
          ulTrailsRef.current.forEach((tr) => (tr.visible = false));

          if (povMode === "chase") {
            camTargetLookAt.current.set(0, -1.36, 0.16);
            camTargetPos.current.set(0.75, -1.28, 1.15);
            camLerping.current = true;
          }

        } else if (step.phase === "uplink") {
          const stepRanges: Record<string, [number, number]> = {
            "step-6-isolation": [0.0, 0.35],
            "step-7-hemt": [0.35, 0.70],
            "step-8-digitisation": [0.70, 1.0],
          };
          const [tStart, tEnd] = stepRanges[step.id] ?? [0, 1];
          const tGlobal = THREE.MathUtils.lerp(tStart, tEnd, progress);
          const p = ulCurve.getPointAt(Math.min(0.999, Math.max(0.001, tGlobal)));

          const isAmplified = tGlobal >= 0.40;
          const ampFactor = isAmplified ? 1.6 : 0.85;

          if (ulPulseRef.current) {
            ulPulseRef.current.visible = true;
            ulPulseRef.current.position.copy(p);
            ulPulseRef.current.scale.setScalar(ampFactor);
          }
          if (ulCoronaRef.current) {
            ulCoronaRef.current.visible = true;
            ulCoronaRef.current.position.copy(p);
            ulCoronaRef.current.scale.setScalar(ampFactor * (1.1 + Math.sin(frame * 0.2) * 0.25));
          }
          if (ulLightRef.current) {
            ulLightRef.current.visible = true;
            ulLightRef.current.position.copy(p);
            ulLightRef.current.intensity = isAmplified ? 3.8 : 1.4;
          }

          ulTrailsRef.current.forEach((tr, idx) => {
            const lagT = Math.max(0.001, tGlobal - (idx + 1) * 0.016);
            tr.visible = true;
            tr.position.copy(ulCurve.getPointAt(lagT));
            tr.scale.setScalar(ampFactor * 0.9);
          });

          if (dlPulseRef.current) dlPulseRef.current.visible = false;
          if (dlCoronaRef.current) dlCoronaRef.current.visible = false;
          if (dlLightRef.current) dlLightRef.current.visible = false;
          dlTrailsRef.current.forEach((tr) => (tr.visible = false));
          dlShockwavesRef.current.forEach((rw) => (rw.visible = false));
          if (qpuRingRef.current) qpuRingRef.current.visible = false;
          if (qpuOuterRingRef.current) qpuOuterRingRef.current.visible = false;
          if (qpuLightRef.current) qpuLightRef.current.visible = false;
          qpuSparklesRef.current.forEach((sp) => (sp.visible = false));

          if (povMode === "chase") {
            camTargetLookAt.current.lerp(p, 0.075);
            camTargetPos.current.set(p.x + 1.35, p.y + 0.38, p.z + 1.75);
            camLerping.current = true;
          }
        }
      } else {
        if (dlPulseRef.current) dlPulseRef.current.visible = false;
        if (dlCoronaRef.current) dlCoronaRef.current.visible = false;
        if (dlLightRef.current) dlLightRef.current.visible = false;
        dlTrailsRef.current.forEach((tr) => (tr.visible = false));
        dlShockwavesRef.current.forEach((rw) => (rw.visible = false));
        if (ulPulseRef.current) ulPulseRef.current.visible = false;
        if (ulCoronaRef.current) ulCoronaRef.current.visible = false;
        if (ulLightRef.current) ulLightRef.current.visible = false;
        ulTrailsRef.current.forEach((tr) => (tr.visible = false));
        if (qpuRingRef.current) qpuRingRef.current.visible = false;
        if (qpuOuterRingRef.current) qpuOuterRingRef.current.visible = false;
        if (qpuLightRef.current) qpuLightRef.current.visible = false;
        qpuSparklesRef.current.forEach((sp) => (sp.visible = false));
      }

      // Smooth animated shield elevator movement (opening/closing)
      const targetShieldY = shieldsOpenRef.current ? -9.0 : 0.0;
      shieldYRef.current += (targetShieldY - shieldYRef.current) * 0.08;
      if (shieldGroupRef.current) {
        shieldGroupRef.current.position.y = shieldYRef.current;

        const isCutaway = shieldModeRef.current === "cutaway";
        const fullCan = shieldGroupRef.current.getObjectByName("OuterVacuumCan");
        const cutawayCan = shieldGroupRef.current.getObjectByName("OuterVacuumCanCutaway");
        const s50 = shieldGroupRef.current.getObjectByName("Shield50K");
        const cut50 = shieldGroupRef.current.getObjectByName("Shield50KCutaway");
        const s4 = shieldGroupRef.current.getObjectByName("Shield4K");
        const cut4 = shieldGroupRef.current.getObjectByName("Shield4KCutaway");

        if (fullCan) fullCan.visible = !isCutaway;
        if (cutawayCan) cutawayCan.visible = isCutaway;
        if (s50) s50.visible = !isCutaway;
        if (cut50) cut50.visible = isCutaway;
        if (s4) s4.visible = !isCutaway;
        if (cut4) cut4.visible = isCutaway;
      }

      controls.update();

      if (camLerping.current && povMode !== "free") {
        camera.position.lerp(camTargetPos.current, 0.065);
        controls.target.lerp(camTargetLookAt.current, 0.065);
        if (
          camera.position.distanceTo(camTargetPos.current) < 0.012 &&
          controls.target.distanceTo(camTargetLookAt.current) < 0.012
        ) {
          camLerping.current = false;
        }
      }

      fluxParticles.update(performance.now() * 0.001, 0.1);
      studioComposer.render();
      labelRenderer.render(scene, camera);
    }

    animate();

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerout", onPointerOut);
      renderer.domElement.removeEventListener("click", onPointerClick);
      studioComposer.dispose();
      fluxParticles.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (mountEl.contains(renderer.domElement)) {
        mountEl.removeChild(renderer.domElement);
      }
      if (mountEl.contains(labelRenderer.domElement)) {
        mountEl.removeChild(labelRenderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Camera Preset Updates ───────────────────────────────── */
  useEffect(() => {
    if (presetTrigger === 0 && cameraPreset === "home") return;
    const target = PRESET_VECTORS[cameraPreset] ?? PRESET_VECTORS.home;
    camTargetPos.current.copy(target.pos);
    camTargetLookAt.current.copy(target.target);
    camLerping.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraPreset, presetTrigger]);

  /* ── Component Inspection Zoom Trigger ───────────────────── */
  useEffect(() => {
    if (!selectedId || inspectTrigger === 0) return;
    const canonical = COMPONENT_ALIASES[selectedId] ?? selectedId;
    const comp = HARDWARE_COMPONENTS.find((c) => c.id === canonical);
    if (!comp) return;

    const [tx, ty, tz] = comp.cameraTarget.position;
    const d = comp.cameraTarget.distance * 0.85;

    camTargetLookAt.current.set(tx, ty, tz);
    camTargetPos.current.set(tx + d * 0.48, ty + d * 0.22, tz + d * 0.78);
    camLerping.current = true;
  }, [selectedId, inspectTrigger]);

  /* ── Dynamic Render Mode Updates ─────────────────────────── */
  useEffect(() => {
    if (!rendererRef.current) return;
    if (renderMode === "presentation") {
      rendererRef.current.toneMappingExposure = 0.90;
      if (ambLightRef.current) ambLightRef.current.intensity = 0.36;
      if (keyLightRef.current) keyLightRef.current.intensity = 1.80;
      if (rimLightRef.current) rimLightRef.current.intensity = 0.90;
    } else if (renderMode === "engineering") {
      rendererRef.current.toneMappingExposure = 1.02;
      if (ambLightRef.current) ambLightRef.current.intensity = 0.50;
      if (keyLightRef.current) keyLightRef.current.intensity = 2.05;
      if (rimLightRef.current) rimLightRef.current.intensity = 1.15;
    } else if (renderMode === "inspection") {
      rendererRef.current.toneMappingExposure = 0.96;
      if (ambLightRef.current) ambLightRef.current.intensity = 0.28;
      if (keyLightRef.current) keyLightRef.current.intensity = 2.25;
      if (rimLightRef.current) rimLightRef.current.intensity = 1.25;
    }
  }, [renderMode]);

  /* ── Shield Mode & Enclosure Visibility ──────────────────── */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const shieldGroup = (root.getObjectByName("ShieldGroup") as THREE.Group) || null;
    shieldGroupRef.current = shieldGroup;

    if (shieldGroup) {
      const isCutaway = shieldMode === "cutaway";
      const fullCan = shieldGroup.getObjectByName("OuterVacuumCan");
      const cutawayCan = shieldGroup.getObjectByName("OuterVacuumCanCutaway");
      const s50 = shieldGroup.getObjectByName("Shield50K");
      const cut50 = shieldGroup.getObjectByName("Shield50KCutaway");
      const s4 = shieldGroup.getObjectByName("Shield4K");
      const cut4 = shieldGroup.getObjectByName("Shield4KCutaway");

      if (fullCan) fullCan.visible = !isCutaway;
      if (cutawayCan) cutawayCan.visible = isCutaway;
      if (s50) s50.visible = !isCutaway;
      if (cut50) cut50.visible = isCutaway;
      if (s4) s4.visible = !isCutaway;
      if (cut4) cut4.visible = isCutaway;
    }
  }, [shieldMode, shieldsOpen]);

  /* ── Selection Highlight Updates (Preserves Rich Gold!) ──── */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const canonicalSelected = selectedId
      ? COMPONENT_ALIASES[selectedId] ?? selectedId
      : null;

    // Update floating 3D callout label active pill styling
    labelObjectsRef.current.forEach((entry) => {
      const isSel = canonicalSelected !== null && entry.compId === canonicalSelected;
      entry.el.style.borderColor = isSel ? entry.color : `${entry.color}66`;
      entry.el.style.background = isSel ? "rgba(14, 24, 38, 0.96)" : "rgba(8, 12, 20, 0.84)";
      entry.el.style.transform = isSel ? "scale(1.06)" : "scale(1)";
      entry.el.style.boxShadow = isSel
        ? `0 0 18px ${entry.color}55, 0 4px 16px rgba(0,0,0,0.6)`
        : "0 4px 14px rgba(0,0,0,0.45)";
    });

    root.traverse((obj) => {
      const meta = (obj as unknown as Record<string, unknown>)[META_KEY] as MeshMeta | undefined;
      const origMat = (obj as unknown as Record<string, unknown>).__origMat as THREE.Material | undefined;
      if (!meta) return;

      const canonicalMetaId = COMPONENT_ALIASES[meta.componentId] ?? meta.componentId;
      const isSelected = canonicalSelected !== null && canonicalMetaId === canonicalSelected;
      const mesh = obj as THREE.Mesh;

      if (isSelected) {
        if (canonicalMetaId === "vacuum-enclosure-and-radiation-shields") {
          if (mesh.name === "OuterVacuumCan" || mesh.name === "OuterVacuumCanCutaway") {
            mesh.material = MAT.selectedBlueGlass;
          } else if (origMat) {
            mesh.material = origMat;
          }
        } else if (origMat && origMat instanceof THREE.MeshStandardMaterial) {
          let cached = highlightMatCacheRef.current.get(origMat);
          if (!cached) {
            const cloned = origMat.clone();
            cloned.emissive = new THREE.Color(0x06b6d4);
            cloned.emissiveIntensity = 0.24;
            cached = cloned;
            highlightMatCacheRef.current.set(origMat, cached);
          }
          mesh.material = cached;
        } else {
          mesh.material = MAT.selectedBlue;
        }
      } else if (origMat) {
        mesh.material = origMat;
      }
    });
  }, [selectedId]);

  /* ── Component Isolation & Visibility ─────────────────────── */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const canonicalSelected = selectedId
      ? COMPONENT_ALIASES[selectedId] ?? selectedId
      : null;

    root.traverse((obj) => {
      const meta = (obj as unknown as Record<string, unknown>)[META_KEY] as MeshMeta | undefined;
      if (!meta) return;

      const canonicalMetaId = COMPONENT_ALIASES[meta.componentId] ?? meta.componentId;
      const isHidden = hiddenIds.has(canonicalMetaId);
      const isIsolated = isolated && canonicalSelected !== null && canonicalMetaId !== canonicalSelected;

      obj.visible = !isHidden && !isIsolated;
    });
  }, [hiddenIds, isolated, selectedId]);

  /* ── Camera Focus on Selection ───────────────────────────── */
  useEffect(() => {
    if (!cameraRef.current || !controlsRef.current) return;

    if (!selectedId) {
      camTargetLookAt.current.copy(PRESET_VECTORS.home.target);
      camTargetPos.current.copy(PRESET_VECTORS.home.pos);
      camLerping.current = true;
      return;
    }

    const canonical = COMPONENT_ALIASES[selectedId] ?? selectedId;

    if (canonical === "room-temperature-flange") {
      camTargetLookAt.current.set(getHomeTargetX() * 0.4, 2.65, 0);
      camTargetPos.current.set(1.5, 3.85, 3.2);
      camLerping.current = true;
      return;
    }

    if (canonical === "vacuum-enclosure-and-radiation-shields") {
      camTargetLookAt.current.set(getHomeTargetX(), 0.55, 0);
      camTargetPos.current.set(2.6, 1.35, 8.2);
      camLerping.current = true;
      return;
    }

    const comp = HARDWARE_COMPONENTS.find((c) => c.id === canonical);
    if (!comp) return;

    const [tx, ty, tz] = comp.cameraTarget.position;
    const d = Math.max(2.9, comp.cameraTarget.distance * 1.25);

    camTargetLookAt.current.set(tx + getHomeTargetX() * 0.35, ty, tz);
    camTargetPos.current.set(tx + d * 0.58, ty + d * 0.25, tz + d * 0.88);
    camLerping.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative cursor-grab active:cursor-grabbing outline-none"
    />
  );
}
