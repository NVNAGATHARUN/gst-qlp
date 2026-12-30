/**
 * Pure TypeScript 3-Qubit Quantum Teleportation Physics Engine.
 *
 * Models the exact teleportation protocol:
 *   |ψ⟩ = cos(θ/2)|0⟩ + e^(iφ) sin(θ/2)|1⟩
 *
 * Steps:
 *   0: 'prepare'  — Alice holds |ψ⟩, Bell pair |Φ+⟩ not yet distributed
 *   1: 'entangle' — Shared Bell pair |Φ+⟩ = (|00⟩ + |11⟩)/√2 links Alice & Bob
 *   2: 'bell'     — Alice applies CNOT + H and measures (m0, m1) ∈ {00, 01, 10, 11}.
 *                   Her original |ψ⟩ is DESTROYED (No-Cloning Theorem!).
 *   3: 'classical'— Two classical bits (m0, m1) travel to Bob at c.
 *   4: 'correct'  — Bob applies X^(m1) Z^(m0) to recover |ψ⟩ with Fidelity = 1.0!
 */

export type TeleportStep = 'prepare' | 'entangle' | 'bell' | 'classical' | 'correct';

export interface Complex {
  re: number;
  im: number;
}

export interface BlochVec {
  x: number;
  y: number;
  z: number;
}

export interface TeleportOutcome {
  m0: 0 | 1; // H-branch bit (controls Z correction)
  m1: 0 | 1; // CNOT target bit (controls X correction)
  needsZ: boolean;
  needsX: boolean;
  bobBefore: BlochVec;
  bobAfter: BlochVec;
  fidelityBefore: number;
  fidelityAfter: number;
}

export interface TeleportPreset {
  id: string;
  name: string;
  badge: string;
  thetaDeg: number;
  phiDeg: number;
  sendClassicalBits: boolean;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

export function blochFromAngles(thetaDeg: number, phiDeg: number): BlochVec {
  const th = (thetaDeg * Math.PI) / 180;
  const ph = (phiDeg * Math.PI) / 180;
  return {
    x: Math.sin(th) * Math.cos(ph),
    y: Math.sin(th) * Math.sin(ph),
    z: Math.cos(th),
  };
}

export function stateAmplitudes(thetaDeg: number, phiDeg: number): [Complex, Complex] {
  const half = (thetaDeg * Math.PI) / 360;
  const ph = (phiDeg * Math.PI) / 180;
  return [
    { re: Math.cos(half), im: 0 },
    { re: Math.sin(half) * Math.cos(ph), im: Math.sin(half) * Math.sin(ph) },
  ];
}

/** Fidelity F = |⟨ψ|φ⟩|² = (1 + r_ψ · r_φ) / 2 for pure Bloch vectors. */
export function blochFidelity(a: BlochVec, b: BlochVec): number {
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  return Math.max(0, Math.min(1, (1 + dot) * 0.5));
}

/** Pauli rotation applied to Bob's Bloch vector by X^m1 Z^m0. */
function applyPauliToBloch(r: BlochVec, m0: 0 | 1, m1: 0 | 1): BlochVec {
  let x = r.x;
  let y = r.y;
  let z = r.z;
  // Z flips x, y
  if (m0 === 1) {
    x = -x;
    y = -y;
  }
  // X flips y, z
  if (m1 === 1) {
    y = -y;
    z = -z;
  }
  return { x, y, z };
}

/**
 * Evaluate exact teleportation outcome for a given input state and Bell measurement result.
 * Because Z^m0 X^m1 is self-inverse up to global phase:
 *   Bob's raw post-measurement state = X^m1 Z^m0 |ψ⟩
 *   Bob's corrected state = Z^m0 X^m1 (X^m1 Z^m0 |ψ⟩) = |ψ⟩
 */
export function computeTeleportOutcome(
  thetaDeg: number,
  phiDeg: number,
  m0: 0 | 1,
  m1: 0 | 1,
  applyCorrection: boolean
): TeleportOutcome {
  const alice = blochFromAngles(thetaDeg, phiDeg);
  // Raw state on Bob's qubit immediately after Alice's Bell measurement
  const bobBefore = applyPauliToBloch(alice, m0, m1);
  // Note: applying Z^m0 then X^m1 restores alice exactly
  const bobAfter = applyCorrection ? alice : bobBefore;

  return {
    m0,
    m1,
    needsZ: m0 === 1,
    needsX: m1 === 1,
    bobBefore,
    bobAfter,
    fidelityBefore: blochFidelity(alice, bobBefore),
    fidelityAfter: blochFidelity(alice, bobAfter),
  };
}

/** Randomly sample one of the 4 equally likely (25% each) Bell measurement outcomes. */
export function sampleBellMeasurement(rng: () => number = Math.random): { m0: 0 | 1; m1: 0 | 1 } {
  const r = Math.floor(rng() * 4);
  return {
    m0: ((r >> 1) & 1) as 0 | 1,
    m1: (r & 1) as 0 | 1,
  };
}

/** Average fidelity across all 4 equally likely Bell outcomes without classical correction = 0.5 (mixed). */
export function averageUncorrectedFidelity(thetaDeg: number, phiDeg: number): number {
  let sum = 0;
  for (const m0 of [0, 1] as const) {
    for (const m1 of [0, 1] as const) {
      sum += computeTeleportOutcome(thetaDeg, phiDeg, m0, m1, false).fidelityBefore;
    }
  }
  return sum / 4;
}

export function buildTeleportQasm(thetaDeg: number, phiDeg: number): string {
  const th = ((thetaDeg * Math.PI) / 180).toFixed(4);
  const ph = ((phiDeg * Math.PI) / 180).toFixed(4);
  return [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    'qubit[3] q;',
    'bit[2] c;',
    '',
    `// 1. Alice prepares secret state |ψ⟩ (θ=${thetaDeg}°, φ=${phiDeg}°)`,
    `ry(${th}) q[0];`,
    `rz(${ph}) q[0];`,
    '',
    '// 2. Create entangled Bell pair |Φ+⟩ between q[1] (Alice) & q[2] (Bob)',
    'h q[1];',
    'cx q[1], q[2];',
    '',
    '// 3. Alice performs Bell-basis measurement',
    'cx q[0], q[1];',
    'h q[0];',
    'c[0] = measure q[0];',
    'c[1] = measure q[1];',
    '',
    '// 4. Classical feed-forward corrections at Bob',
    'if (c[1] == 1) x q[2];',
    'if (c[0] == 1) z q[2];',
  ].join('\n');
}

export const TELEPORT_PRESETS: TeleportPreset[] = [
  {
    id: 'plus',
    name: '1. Teleport |+⟩ (Equator)',
    badge: 'Superposition',
    thetaDeg: 90,
    phiDeg: 0,
    sendClassicalBits: true,
    prediction: {
      question: 'Alice teleports |+⟩ = (|0⟩ + |1⟩)/√2. After sending the 2 classical bits, what happens to Alice’s original qubit?',
      options: [
        { id: 'both', label: 'Both Alice and Bob keep a copy of |+⟩', isCorrect: false },
        { id: 'destroyed', label: 'Alice’s copy is destroyed — only Bob has |+⟩!', isCorrect: true },
      ],
      reveal: 'By the No-Cloning Theorem, quantum teleportation moves the state rather than copying it. Measuring destroys Alice’s qubit while Bob reconstructs |+⟩ at 100% fidelity!',
    },
  },
  {
    id: 'arbitrary',
    name: '2. Secret State (θ=55°, φ=120°)',
    badge: 'Full Bloch',
    thetaDeg: 55,
    phiDeg: 120,
    sendClassicalBits: true,
    prediction: {
      question: 'Can Bob reconstruct an arbitrary 3D Bloch angle (θ=55°, φ=120°) with only 2 classical bits?',
      options: [
        { id: 'yes', label: 'Yes — exact 100% fidelity!', isCorrect: true },
        { id: 'approx', label: 'No — only roughly ~75%', isCorrect: false },
      ],
      reveal: 'Even though (θ, φ) are continuous real numbers, the shared Bell pair carries the quantum correlations — 2 classical bits suffice for an exact 100% match!',
    },
  },
  {
    id: 'no-classical',
    name: '3. No-FTL Trap (Skip 2 Bits)',
    badge: 'Relativity',
    thetaDeg: 70,
    phiDeg: 40,
    sendClassicalBits: false,
    prediction: {
      question: 'Alice measures her Bell pair, but we BLOCK the 2 classical bits. Can Bob still read the secret state faster than light?',
      options: [
        { id: 'ftl', label: 'Yes — entanglement sends it instantly', isCorrect: false },
        { id: 'random', label: 'No — Bob sees random noise (avg 50%)!', isCorrect: true },
      ],
      reveal: 'Without knowing which of the 4 Pauli twists happened, Bob’s qubit averages to a maximally mixed state (I/2) — 50% average fidelity, zero faster-than-light messaging!',
    },
  },
  {
    id: 'minus-i',
    name: '4. Phase State |−i⟩',
    badge: 'Phase Twist',
    thetaDeg: 90,
    phiDeg: 270,
    sendClassicalBits: true,
    prediction: {
      question: 'Teleporting |−i⟩ (pure phase on the equator). Which single-qubit corrections might Bob need?',
      options: [
        { id: 'xz', label: 'Identity, X, Z, or XZ depending on (m0, m1)', isCorrect: true },
        { id: 'none', label: 'Never needs a Z gate', isCorrect: false },
      ],
      reveal: 'All four Bell results occur equally (25% each). When m0=1, Bob’s Z gate flips the phase right back to φ = 270° (|−i⟩)!',
    },
  },
];
