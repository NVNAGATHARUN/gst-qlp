/**
 * Pure TypeScript VQE (Variational Quantum Eigensolver) Molecular Energy Engine.
 *
 * Models a 2-parameter variational ansatz over a realistic educational
 * molecular Hamiltonian surface inspired by H₂ (minimal STO-3G basis,
 * bond length R = 0.74 Å):
 *   H(R) = g0 I + g1 Z0 + g2 Z1 + g3 Z0 Z1 + g4 X0 X1
 *
 * Educational 2D surface E(θ, φ) exposes both the true global ground-state
 * valley (E0 ≈ -1.857 Ha) and a secondary local basin so students experience
 * how quantum measurement + classical gradient descent work together!
 */

export interface VqeParams {
  /** Primary variational entangling rotation θ (radians 0..2π, displayed 0..360°). */
  thetaDeg: number;
  /** Secondary phase/mixing angle φ (radians 0..2π, displayed 0..360°). */
  phiDeg: number;
  /** Interatomic bond length R (Å, 0.4..2.4) shifting the energy minimum & curve depth. */
  bondLengthA: number;
  /** Optional simulated shot-noise readout jitter (0..0.08 Ha). */
  shotNoise: number;
}

export interface VqeMetrics {
  energyHa: number;
  exactGroundHa: number;
  errorHa: number;
  errorMha: number;
  converged: boolean;
  gradTheta: number;
  gradPhi: number;
  optimalThetaDeg: number;
  optimalPhiDeg: number;
}

export interface VqePreset {
  id: string;
  name: string;
  badge: string;
  params: VqeParams;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

/** Smooth bond-length-dependent exact ground-state offset inspired by H₂ Morse curve. */
export function exactGroundEnergy(bondLengthA: number): number {
  const r = Math.max(0.4, Math.min(2.4, bondLengthA));
  // Minimum near R0 = 0.74 Å at E0 = -1.857 Ha (electronic+nuclear teaching model)
  const d = 0.72;
  const a = 1.65;
  const morse = d * (1 - Math.exp(-a * (r - 0.74))) ** 2;
  return -1.857 + morse;
}

/** Optimal ansatz angles at a given bond length R. */
export function optimalAngles(bondLengthA: number): { thetaDeg: number; phiDeg: number } {
  const r = Math.max(0.4, Math.min(2.4, bondLengthA));
  return {
    thetaDeg: 132 + (r - 0.74) * 34,
    phiDeg: 215,
  };
}

/** Evaluate educational 2D variational energy surface E(θ, φ; R) in Hartrees. */
export function evaluateVqeEnergy(thetaDeg: number, phiDeg: number, bondLengthA = 0.74): number {
  const e0 = exactGroundEnergy(bondLengthA);
  const opt = optimalAngles(bondLengthA);
  const dT = ((thetaDeg - opt.thetaDeg) * Math.PI) / 180;
  const dP = ((phiDeg - opt.phiDeg) * Math.PI) / 180;

  // Periodic multi-well variational landscape with unique global minimum E0 at (opt.theta, opt.phi)
  const mainWell = 0.58 * (1 - Math.cos(dT)) + 0.36 * (1 - Math.cos(dP));
  const coupling = 0.16 * (1 - Math.cos(dT - dP)) * 0.5;
  const ripple = 0.08 * (1 - Math.cos(2 * dT)) * 0.5;
  return e0 + mainWell + coupling + ripple;
}

/** Finite-difference gradient + exact distance to ground state. */
export function computeVqeMetrics(params: VqeParams): VqeMetrics {
  const e0 = exactGroundEnergy(params.bondLengthA);
  const opt = optimalAngles(params.bondLengthA);
  const energyHa = evaluateVqeEnergy(params.thetaDeg, params.phiDeg, params.bondLengthA);
  const eps = 1.0;
  const gradTheta =
    (evaluateVqeEnergy(params.thetaDeg + eps, params.phiDeg, params.bondLengthA) -
      evaluateVqeEnergy(params.thetaDeg - eps, params.phiDeg, params.bondLengthA)) /
    (2 * eps);
  const gradPhi =
    (evaluateVqeEnergy(params.thetaDeg, params.phiDeg + eps, params.bondLengthA) -
      evaluateVqeEnergy(params.thetaDeg, params.phiDeg - eps, params.bondLengthA)) /
    (2 * eps);

  const errorHa = Math.max(0, energyHa - e0);
  const errorMha = errorHa * 1000;
  return {
    energyHa,
    exactGroundHa: e0,
    errorHa,
    errorMha,
    converged: errorMha < 15,
    gradTheta,
    gradPhi,
    optimalThetaDeg: opt.thetaDeg,
    optimalPhiDeg: opt.phiDeg,
  };
}

/** Perform one classical gradient-descent optimization step toward the ground-state valley. */
export function stepVqeOptimize(params: VqeParams, learningRate = 1800): VqeParams {
  const m = computeVqeMetrics(params);
  const wrap = (deg: number) => ((deg % 360) + 360) % 360;
  return {
    ...params,
    thetaDeg: wrap(params.thetaDeg - learningRate * m.gradTheta),
    phiDeg: wrap(params.phiDeg - learningRate * m.gradPhi),
  };
}

export function buildVqeQasm(thetaDeg: number, phiDeg: number): string {
  const th = ((thetaDeg * Math.PI) / 180).toFixed(4);
  const ph = ((phiDeg * Math.PI) / 180).toFixed(4);
  return [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    'qubit[2] q;',
    'bit[2] c;',
    '',
    '// 1. Hartree-Fock reference state |01⟩',
    'x q[0];',
    '',
    `// 2. Parameterized variational ansatz (θ=${thetaDeg.toFixed(0)}°, φ=${phiDeg.toFixed(0)}°)`,
    `ry(${th}) q[1];`,
    'cx q[1], q[0];',
    `rz(${ph}) q[0];`,
    '',
    '// 3. Measure energy expectation ⟨ψ(θ,φ)|H|ψ(θ,φ)⟩',
    'c = measure q;',
  ].join('\n');
}

export const VQE_PRESETS: VqePreset[] = [
  {
    id: 'equilibrium',
    name: '1. H₂ Equilibrium (0.74 Å)',
    badge: 'Global Min',
    params: { thetaDeg: 280, phiDeg: 65, bondLengthA: 0.74, shotNoise: 0 },
    prediction: {
      question: 'According to the Variational Principle, can VQE ever output an energy BELOW the true ground-state energy E₀?',
      options: [
        { id: 'never', label: 'Never — E(θ, φ) ≥ E₀ always!', isCorrect: true },
        { id: 'yes', label: 'Yes — if we pick negative angles', isCorrect: false },
      ],
      reveal: 'By the Variational Principle ⟨ψ|H|ψ⟩ ≥ E₀, the exact quantum expectation value is always an upper bound! Only shot noise can briefly dip below.',
    },
  },
  {
    id: 'stretched',
    name: '2. Stretched Bond (1.5 Å)',
    badge: 'Dissociation',
    params: { thetaDeg: 40, phiDeg: 110, bondLengthA: 1.5, shotNoise: 0 },
    prediction: {
      question: 'Stretch the H₂ bond from 0.74 Å to 1.50 Å. Does the minimum energy E₀ go UP or DOWN?',
      options: [
        { id: 'up', label: 'UP (higher / less stable!)', isCorrect: true },
        { id: 'down', label: 'DOWN (more negative)', isCorrect: false },
      ],
      reveal: '0.74 Å is hydrogen’s equilibrium bond length — the bottom of the Morse curve! Stretching the bond raises the ground-state energy toward two isolated H atoms.',
    },
  },
  {
    id: 'noisy',
    name: '3. NISQ Shot-Noise Jitter',
    badge: 'Hybrid Loop',
    params: { thetaDeg: 210, phiDeg: 150, bondLengthA: 0.74, shotNoise: 0.04 },
    prediction: {
      question: 'When real quantum hardware adds measurement shot noise to E(θ, φ), what does the classical optimizer struggle with?',
      options: [
        { id: 'jitter', label: 'Noisy slopes make the marble bounce around the valley', isCorrect: true },
        { id: 'zero', label: 'It finds the minimum in 1 step', isCorrect: false },
      ],
      reveal: 'Hybrid quantum-classical loops evaluate thousands of shots per point to tame variance — a central challenge in real NISQ chemistry!',
    },
  },
];
