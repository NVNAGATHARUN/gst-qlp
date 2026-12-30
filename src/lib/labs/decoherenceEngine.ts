/**
 * Pure TypeScript Open-System Qubit Decoherence (T1 / T2 / Depolarizing) Engine.
 *
 * Exact analytical solution of the single-qubit Bloch equations:
 *   dr_x/dt = -ω0 r_y - (1/T2 + γ_dep) r_x
 *   dr_y/dt =  ω0 r_x - (1/T2 + γ_dep) r_y
 *   dr_z/dt = -(1/T1) (r_z - 1) - γ_dep r_z
 *
 * Enforces the physical positivity bound T2 ≤ 2·T1 (pure dephasing 1/T_φ ≥ 0).
 */

export interface DecoherenceParams {
  /** Initial polar angle θ (0° = |0⟩ north pole, 180° = |1⟩ south pole). */
  thetaDeg: number;
  /** Initial azimuthal phase φ (0° = |+⟩, 90° = |+i⟩). */
  phiDeg: number;
  /** Energy relaxation time T1 (µs). Use large value (e.g. 200) for near-ideal. */
  t1Us: number;
  /** Transverse dephasing time T2 (µs). Automatically clamped to ≤ 2·T1. */
  t2Us: number;
  /** Extra isotropic depolarizing rate γ_dep (1/µs, 0..0.4). */
  depolRate: number;
  /** Detuning / Larmor precession frequency ω0 (rad/µs, 0..6). */
  precessionFreq: number;
  /** Playback speed multiplier (0.25..2.5). */
  speed: number;
}

export interface BlochState3D {
  x: number;
  y: number;
  z: number;
  tUs: number;
  blochLength: number;
  purity: number;
  coherence: number;
  pZero: number;
  pOne: number;
  effectiveT2Us: number;
  pureDephasingRate: number;
  wasClamped: boolean;
}

export interface DecoherencePreset {
  id: string;
  name: string;
  badge: string;
  params: DecoherenceParams;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

/** Compute effective T2 clamped to physical bound T2 ≤ 2·T1. */
export function clampT2(t1Us: number, t2Us: number): { effectiveT2: number; clamped: boolean; tPhiRate: number } {
  const safeT1 = Math.max(0.5, t1Us);
  const maxT2 = 2 * safeT1;
  const clamped = t2Us > maxT2;
  const effectiveT2 = Math.max(0.5, Math.min(t2Us, maxT2));
  const tPhiRate = Math.max(0, 1 / effectiveT2 - 1 / maxT2);
  return { effectiveT2, clamped, tPhiRate };
}

/** Evaluate exact Bloch vector & density-matrix metrics at elapsed time t (µs). */
export function evaluateBlochAt(params: DecoherenceParams, tUs: number): BlochState3D {
  const th = (params.thetaDeg * Math.PI) / 180;
  const ph = (params.phiDeg * Math.PI) / 180;
  const r0x = Math.sin(th) * Math.cos(ph);
  const r0y = Math.sin(th) * Math.sin(ph);
  const r0z = Math.cos(th);

  const safeT1 = Math.max(0.5, params.t1Us);
  const { effectiveT2, clamped, tPhiRate } = clampT2(safeT1, params.t2Us);
  const g1 = params.t1Us >= 199 ? 0 : 1 / safeT1;
  const g2 = params.t2Us >= 399 && params.t1Us >= 199 ? 0 : 1 / effectiveT2;
  const gDep = Math.max(0, params.depolRate);

  const transDecay = Math.exp(-(g2 + gDep) * tUs);
  const angle = params.precessionFreq * tUs;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  const x = transDecay * (r0x * cosA - r0y * sinA);
  const y = transDecay * (r0x * sinA + r0y * cosA);

  const zRate = g1 + gDep;
  let z: number;
  if (zRate < 1e-6) {
    z = r0z;
  } else {
    const zInf = g1 / zRate; // +1 for pure T1, 0 for pure depolarizing
    z = zInf + (r0z - zInf) * Math.exp(-zRate * tUs);
  }

  const lenSq = Math.min(1, x * x + y * y + z * z);
  const blochLength = Math.sqrt(lenSq);
  const purity = (1 + lenSq) * 0.5;
  const coherence = Math.sqrt(x * x + y * y);
  const pZero = Math.max(0, Math.min(1, (1 + z) * 0.5));
  const pOne = 1 - pZero;

  return {
    x,
    y,
    z,
    tUs,
    blochLength,
    purity,
    coherence,
    pZero,
    pOne,
    effectiveT2Us: effectiveT2,
    pureDephasingRate: tPhiRate,
    wasClamped: clamped,
  };
}

/** Generate a normalized noise severity index [0..1.3] to drive 3D GPU particle swarm. */
export function noiseSeverity(params: DecoherenceParams): number {
  const { effectiveT2 } = clampT2(params.t1Us, params.t2Us);
  const g1 = params.t1Us >= 199 ? 0 : 1 / params.t1Us;
  const g2 = params.t2Us >= 399 && params.t1Us >= 199 ? 0 : 1 / effectiveT2;
  return Math.min(1.3, (g1 + g2) * 2.4 + params.depolRate * 2.8);
}

/** Sample a full decay curve from t = 0 to tMax (µs) for SVG oscilloscope plots. */
export function sampleDecayCurve(params: DecoherenceParams, tMaxUs = 30, samples = 80): BlochState3D[] {
  const out: BlochState3D[] = [];
  for (let i = 0; i <= samples; i++) {
    out.push(evaluateBlochAt(params, (i / samples) * tMaxUs));
  }
  return out;
}

export const DECOHERENCE_PRESETS: DecoherencePreset[] = [
  {
    id: 'ideal',
    name: '1. Ideal Precession',
    badge: 'Pure State',
    params: {
      thetaDeg: 90,
      phiDeg: 0,
      t1Us: 200,
      t2Us: 400,
      depolRate: 0,
      precessionFreq: 2.2,
      speed: 1.0,
    },
    prediction: {
      question: 'With negligible noise (T₁, T₂ → ∞), how does the qubit purity Tr(ρ²) evolve as it orbits the equator?',
      options: [
        { id: 'stays-1', label: 'Stays locked at 1.00 (pure)', isCorrect: true },
        { id: 'drops', label: 'Gradually shrinks to 0.50', isCorrect: false },
      ],
      reveal: 'Without environmental coupling, evolution is unitary — the Bloch vector stays on the outer glass shell (|r| = 1, purity = 1.00)!',
    },
  },
  {
    id: 't1-relax',
    name: '2. T₁ Energy Loss (|1⟩→|0⟩)',
    badge: 'Amplitude Damping',
    params: {
      thetaDeg: 180,
      phiDeg: 0,
      t1Us: 8,
      t2Us: 16,
      depolRate: 0,
      precessionFreq: 1.8,
      speed: 1.0,
    },
    prediction: {
      question: 'Start at the excited state |1⟩ (south pole). Under pure T₁ relaxation, where does the Bloch vector eventually end up?',
      options: [
        { id: 'center', label: 'At the center (mixed state)', isCorrect: false },
        { id: 'north', label: 'Back at |0⟩ (north pole — pure!)', isCorrect: true },
      ],
      reveal: 'Amplitude damping models energy leaking into the cold environment. The qubit relaxes all the way to its ground state |0⟩ — purity dips in the middle (0.5 at t ≈ T₁ ln 2) and recovers to 1.0!',
    },
  },
  {
    id: 't2-dephase',
    name: '3. T₂ Pure Dephasing',
    badge: 'Superposition Killer',
    params: {
      thetaDeg: 90,
      phiDeg: 0,
      t1Us: 80,
      t2Us: 6,
      depolRate: 0,
      precessionFreq: 3.0,
      speed: 1.0,
    },
    prediction: {
      question: 'Start at |+⟩ on the equator with short T₂ = 6 µs (long T₁). Watch the glowing spiral — does P(|1⟩) change?',
      options: [
        { id: 'no-p1', label: 'No — it spirals straight inward to the center!', isCorrect: true },
        { id: 'yes-north', label: 'Yes — it climbs straight to |0⟩', isCorrect: false },
      ],
      reveal: 'Pure dephasing scrambles relative phase without exchanging energy! The vector collapses horizontally inward from |+⟩ into a 50/50 classical mix (|r| → 0, purity → 0.50).',
    },
  },
  {
    id: 'nisq-heavy',
    name: '4. Heavy NISQ Noise',
    badge: 'Depolarizing',
    params: {
      thetaDeg: 65,
      phiDeg: 45,
      t1Us: 14,
      t2Us: 8,
      depolRate: 0.14,
      precessionFreq: 2.6,
      speed: 1.0,
    },
    prediction: {
      question: 'When T₁, T₂, and isotropic depolarizing noise all strike at once, what happens to the Bloch sphere purity?',
      options: [
        { id: 'decays-fast', label: 'Vector collapses inside the sphere (mixed)', isCorrect: true },
        { id: 'stays-pure', label: 'Stays on the outer surface', isCorrect: false },
      ],
      reveal: 'Combined NISQ noise shrinks all three Bloch coordinates together. Because T₂ ≤ 2T₁ is strictly enforced, phase coherence vanishes well before energy fully relaxes!',
    },
  },
];
