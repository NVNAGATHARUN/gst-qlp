/**
 * Pure TypeScript Grover's Search (Amplitude Amplification) Physics Engine.
 *
 * Supports n = 2, 3, 4 qubits (N = 4, 8, 16 basis states).
 * Tracks exact state vector amplitudes across alternating:
 *   1. Oracle phase flip:      O |ω⟩ = −|ω⟩
 *   2. Diffusion (mean invert): D α_i = 2μ − α_i
 *
 * Also models the 2D geometric rotation angle θ = arcsin(1/√N) so learners
 * see BOTH amplitude pillars and the exact rotation toward |ω⟩ — including
 * what happens when you OVER-ROTATE past the optimal k* ≈ ⌊(π/4)√N⌋!
 */

export type GroverPhase = 'init' | 'oracle' | 'diffusion';

export interface GroverStepSnapshot {
  /** Iteration index (0 = uniform superposition H^⊗n|0⟩). */
  iteration: number;
  /** Sub-step within the iteration. */
  phase: GroverPhase;
  /** Signed real amplitudes α_i for each basis state i = 0..N-1. */
  amplitudes: number[];
  /** Mean amplitude μ across all N states before/after this step. */
  mean: number;
  /** Target state probability |α_ω|². */
  targetProb: number;
  /** Angle ψ of the state vector relative to the unmarked subspace (radians). */
  angleRad: number;
}

export interface GroverPreset {
  id: string;
  name: string;
  badge: string;
  numQubits: 2 | 3 | 4;
  targetIndex: number;
  initialIteration: number;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

export function numStates(numQubits: number): number {
  return 1 << numQubits;
}

export function bitstring(index: number, numQubits: number): string {
  return index.toString(2).padStart(numQubits, '0');
}

/** Optimal Grover iteration count k* = floor((π/4) √N). */
export function optimalIterations(numQubits: number): number {
  const N = numStates(numQubits);
  return Math.max(1, Math.floor((Math.PI / 4) * Math.sqrt(N)));
}

/** Exact half-step angle θ = arcsin(1/√N). */
export function groverHalfAngle(numQubits: number): number {
  const N = numStates(numQubits);
  return Math.asin(1 / Math.sqrt(N));
}

/** Average classical brute-force queries to find 1 marked item out of N (without replacement). */
export function classicalExpectedQueries(numQubits: number): number {
  const N = numStates(numQubits);
  return (N + 1) / 2;
}

/** Closed-form target probability after k full Grover iterations. */
export function exactTargetProbability(numQubits: number, k: number): number {
  const theta = groverHalfAngle(numQubits);
  return Math.sin((2 * k + 1) * theta) ** 2;
}

export function createUniformState(numQubits: number): GroverStepSnapshot {
  const N = numStates(numQubits);
  const amp = 1 / Math.sqrt(N);
  const amplitudes = new Array<number>(N).fill(amp);
  return {
    iteration: 0,
    phase: 'init',
    amplitudes,
    mean: amp,
    targetProb: 1 / N,
    angleRad: groverHalfAngle(numQubits),
  };
}

export function applyOracle(state: GroverStepSnapshot, targetIndex: number): GroverStepSnapshot {
  const amplitudes = state.amplitudes.slice();
  const safeTarget = Math.max(0, Math.min(amplitudes.length - 1, targetIndex));
  amplitudes[safeTarget] = -amplitudes[safeTarget];
  const mean = amplitudes.reduce((acc, a) => acc + a, 0) / amplitudes.length;
  return {
    iteration: state.iteration + 1,
    phase: 'oracle',
    amplitudes,
    mean,
    targetProb: amplitudes[safeTarget] * amplitudes[safeTarget],
    angleRad: Math.asin(Math.max(-1, Math.min(1, Math.abs(amplitudes[safeTarget])))),
  };
}

export function applyDiffusion(state: GroverStepSnapshot, targetIndex: number): GroverStepSnapshot {
  const N = state.amplitudes.length;
  const mean = state.amplitudes.reduce((acc, a) => acc + a, 0) / N;
  const amplitudes = state.amplitudes.map((a) => 2 * mean - a);
  const safeTarget = Math.max(0, Math.min(N - 1, targetIndex));
  const nextMean = amplitudes.reduce((acc, a) => acc + a, 0) / N;
  return {
    iteration: state.iteration,
    phase: 'diffusion',
    amplitudes,
    mean: nextMean,
    targetProb: amplitudes[safeTarget] * amplitudes[safeTarget],
    angleRad: Math.asin(Math.max(-1, Math.min(1, amplitudes[safeTarget]))),
  };
}

/** Generate full exact sequence of snapshots up to maxIterations full rounds. */
export function buildGroverSequence(
  numQubits: number,
  targetIndex: number,
  maxIterations: number
): GroverStepSnapshot[] {
  const seq: GroverStepSnapshot[] = [];
  let cur = createUniformState(numQubits);
  seq.push(cur);
  for (let i = 0; i < maxIterations; i++) {
    cur = applyOracle(cur, targetIndex);
    seq.push(cur);
    cur = applyDiffusion(cur, targetIndex);
    seq.push(cur);
  }
  return seq;
}

/** Sample a single measurement outcome from a state's Born probabilities. */
export function sampleMeasurement(amplitudes: number[], rng: () => number = Math.random): number {
  const r = rng();
  let cum = 0;
  for (let i = 0; i < amplitudes.length; i++) {
    cum += amplitudes[i] * amplitudes[i];
    if (r <= cum) return i;
  }
  return amplitudes.length - 1;
}

/** Generate an OpenQASM 3 snippet for 2–3 qubit Grover search (single iteration). */
export function buildGroverQasm(numQubits: 2 | 3, targetIndex: number): string {
  const bits = bitstring(targetIndex, numQubits);
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    `qubit[${numQubits}] q;`,
    `bit[${numQubits}] c;`,
    '',
    '// 1. Uniform superposition',
    ...Array.from({ length: numQubits }, (_, i) => `h q[${i}];`),
    '',
    `// 2. Oracle marking |${bits}⟩`,
  ];

  // Flip qubits where target bit is 0 (LSB = q[0] convention mapped left-to-right for readability)
  for (let i = 0; i < numQubits; i++) {
    if (bits[i] === '0') lines.push(`x q[${i}];`);
  }
  if (numQubits === 2) {
    lines.push('cz q[0], q[1];');
  } else {
    lines.push('h q[2];');
    lines.push('ccx q[0], q[1], q[2];');
    lines.push('h q[2];');
  }
  for (let i = 0; i < numQubits; i++) {
    if (bits[i] === '0') lines.push(`x q[${i}];`);
  }

  lines.push('', '// 3. Diffusion (inversion about the mean)');
  for (let i = 0; i < numQubits; i++) lines.push(`h q[${i}];`);
  for (let i = 0; i < numQubits; i++) lines.push(`x q[${i}];`);
  if (numQubits === 2) {
    lines.push('cz q[0], q[1];');
  } else {
    lines.push('h q[2];');
    lines.push('ccx q[0], q[1], q[2];');
    lines.push('h q[2];');
  }
  for (let i = 0; i < numQubits; i++) lines.push(`x q[${i}];`);
  for (let i = 0; i < numQubits; i++) lines.push(`h q[${i}];`);

  lines.push('', 'c = measure q;');
  return lines.join('\n');
}

export const GROVER_PRESETS: GroverPreset[] = [
  {
    id: '2q-exact',
    name: '1. 2-Qubit Exact (1 Step)',
    badge: '100% Hit',
    numQubits: 2,
    targetIndex: 3,
    initialIteration: 0,
    prediction: {
      question: 'Searching 4 items (N = 4). How many Oracle + Diffusion rounds does Grover need for 100% certainty?',
      options: [
        { id: 'one', label: 'Just 1 round!', isCorrect: true },
        { id: 'three', label: '3 rounds (same as classical)', isCorrect: false },
      ],
      reveal: 'For N = 4, sin²(3·arcsin(1/2)) = sin²(90°) = 100%! A single Grover iteration finds the target with certainty, vs. ~2.5 classical checks.',
    },
  },
  {
    id: '3q-optimal',
    name: '2. 3-Qubit Search (N=8)',
    badge: '94.5% Hit',
    numQubits: 3,
    targetIndex: 5,
    initialIteration: 0,
    prediction: {
      question: 'With 8 database items (N = 8), after 2 Grover rounds roughly how likely are we to measure |101⟩?',
      options: [
        { id: 'half', label: 'About 50%', isCorrect: false },
        { id: 'high', label: 'Over 94%!', isCorrect: true },
      ],
      reveal: 'Just 2 quantum queries boost |101⟩ from 12.5% all the way to 94.5% — cutting average brute-force search from 4.5 checks to 2!',
    },
  },
  {
    id: '3q-overrotate',
    name: '3. Over-Rotation Trap',
    badge: 'Misconception',
    numQubits: 3,
    targetIndex: 5,
    initialIteration: 2,
    prediction: {
      question: 'We are already at 94.5% (Round 2). If we run 2 MORE rounds (Round 4), what happens to the answer?',
      options: [
        { id: 'better', label: 'It gets even closer to 100%', isCorrect: false },
        { id: 'worse', label: 'It DROPS dramatically!', isCorrect: true },
      ],
      reveal: 'Grover is a rotation, not a magnet! Rotating past 90° swings the state vector right back toward the wrong answers — dropping probability from 94.5% to ~33% at Round 3 and ~1.2% at Round 4!',
    },
  },
  {
    id: '4q-speedup',
    name: '4. 4-Qubit Arena (N=16)',
    badge: '√N Speedup',
    numQubits: 4,
    targetIndex: 11,
    initialIteration: 0,
    prediction: {
      question: 'Among 16 states (N = 16), classical search averages 8.5 queries. How many rounds peak Grover’s amplitude?',
      options: [
        { id: 'three', label: '3 rounds (96.1%!)', isCorrect: true },
        { id: 'eight', label: '8 rounds', isCorrect: false },
      ],
      reveal: '⌊(π/4)√16⌋ = 3! In only 3 Oracle + Diffusion iterations, the marked pillar towers at 96.1% while the other 15 states collapse to 0.26% each.',
    },
  },
];
