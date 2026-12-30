/**
 * Pure TypeScript quantum spin-1/2 simulation engine for the
 * Tinkercad-style 3D Stern-Gerlach Chain Virtual Lab.
 *
 * Zero React or Three.js dependencies so every probability and
 * collapse transition can be unit-tested independently.
 */

export type Complex = [number, number]; // [re, im]

export interface SpinState {
  alpha: Complex; // amplitude for |↑z⟩
  beta: Complex;  // amplitude for |↓z⟩
}

export type BlockMode = 'none' | 'down' | 'up';

export interface MagnetStage {
  id: string;
  /** Rotation angle around the Y-axis in degrees (0 = SG-Z, 90 = SG-X, 180 = -SG-Z). */
  axisAngleDeg: number;
  /** Which deflected arm is physically blocked after leaving this magnet. */
  blocked: BlockMode;
  /** Optional custom label; derived from axisAngleDeg if omitted. */
  label?: string;
}

export interface StageAnalysis {
  stage: MagnetStage;
  index: number;
  label: string;
  /** Fraction of the *initial oven beam* entering this magnet (0..1). */
  incomingFraction: number;
  /** Conditional probability of deflecting to the + (up) arm given entry. */
  pUpConditional: number;
  /** Conditional probability of deflecting to the - (down) arm given entry. */
  pDownConditional: number;
  /** Fraction of the initial oven beam exiting this stage (surviving blocker). */
  outgoingFraction: number;
  /** Exact outgoing pure state if a single arm survives; null if unpolarized/mixed. */
  outgoingState: SpinState | null;
  /** Bloch vector of the outgoing beam (length 0 if maximally mixed, 1 if pure). */
  blochOut: { x: number; y: number; z: number };
  /** Whether this stage is blocked in a way that absorbs 100% of the beam. */
  beamDead: boolean;
}

export interface ChainAnalysis {
  stages: StageAnalysis[];
  /** Probability that a random oven atom reaches the final detector screen. */
  finalSurvivalFraction: number;
  /** Exact expected fraction of *detected* atoms in the + arm of the last magnet. */
  finalUpGivenDetected: number;
  /** Exact expected fraction of *detected* atoms in the - arm of the last magnet. */
  finalDownGivenDetected: number;
  /** True if the classic Z → X → Z surprise is currently configured. */
  isQuantumSurprise: boolean;
  /** Human-readable explanation summary of the active chain. */
  summary: string;
}

export interface LabPreset {
  id: string;
  name: string;
  badge: string;
  description: string;
  ovenMode: 'unpolarized' | 'up_z' | 'plus_x';
  stages: MagnetStage[];
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

// ── Complex arithmetic helpers ─────────────────────────────────────────────
const cAdd = (a: Complex, b: Complex): Complex => [a[0] + b[0], a[1] + b[1]];
const cMul = (a: Complex, b: Complex): Complex => [
  a[0] * b[0] - a[1] * b[1],
  a[0] * b[1] + a[1] * b[0],
];
const cConj = (a: Complex): Complex => [a[0], -a[1]];
const cAbs2 = (a: Complex): number => a[0] * a[0] + a[1] * a[1];

const degToRad = (deg: number) => (deg * Math.PI) / 180;

/** Returns the +1 and -1 eigenstates of spin along axis n(θ) = (sin θ, 0, cos θ). */
export function axisEigenstates(axisAngleDeg: number): { plus: SpinState; minus: SpinState } {
  const half = degToRad(axisAngleDeg) / 2;
  const c = Math.cos(half);
  const s = Math.sin(half);
  return {
    plus: { alpha: [c, 0], beta: [s, 0] },
    minus: { alpha: [-s, 0], beta: [c, 0] },
  };
}

/** Born-rule probability |⟨basis|state⟩|². */
export function overlapProbability(basis: SpinState, state: SpinState): number {
  const inner = cAdd(cMul(cConj(basis.alpha), state.alpha), cMul(cConj(basis.beta), state.beta));
  return Math.max(0, Math.min(1, cAbs2(inner)));
}

/** Bloch vector for a pure spin-1/2 state. */
export function stateToBloch(state: SpinState): { x: number; y: number; z: number } {
  const ab = cMul(cConj(state.alpha), state.beta); // α* β
  return {
    x: 2 * ab[0],
    y: 2 * ab[1],
    z: cAbs2(state.alpha) - cAbs2(state.beta),
  };
}

/** Human-friendly label for a magnet orientation angle. */
export function formatAxisLabel(axisAngleDeg: number): string {
  const norm = (((axisAngleDeg % 360) + 540) % 360) - 180; // [-180, 180]
  if (Math.abs(norm) < 1) return 'SG-Z';
  if (Math.abs(norm - 90) < 1) return 'SG-X';
  if (Math.abs(norm + 90) < 1) return 'SG-(−X)';
  if (Math.abs(Math.abs(norm) - 180) < 1) return 'SG-(−Z)';
  return `SG-${Math.round(norm)}°`;
}

/**
 * Computes the exact probabilities and surviving quantum state across a
 * chained sequence of Stern-Gerlach magnets and beam blockers.
 */
export function analyzeChain(
  stages: MagnetStage[],
  ovenMode: 'unpolarized' | 'up_z' | 'plus_x' = 'unpolarized'
): ChainAnalysis {
  let currentFraction = 1;
  let currentState: SpinState | null =
    ovenMode === 'up_z'
      ? { alpha: [1, 0], beta: [0, 0] }
      : ovenMode === 'plus_x'
        ? { alpha: [Math.SQRT1_2, 0], beta: [Math.SQRT1_2, 0] }
        : null; // maximally mixed thermal beam from silver oven

  const results: StageAnalysis[] = [];

  stages.forEach((stage, index) => {
    const label = stage.label || formatAxisLabel(stage.axisAngleDeg);
    const { plus, minus } = axisEigenstates(stage.axisAngleDeg);

    let pUp = 0.5;
    let pDown = 0.5;
    if (currentState !== null) {
      pUp = overlapProbability(plus, currentState);
      pDown = 1 - pUp;
    }

    const incomingFraction = currentFraction;
    let outgoingFraction = 0;
    let outgoingState: SpinState | null = null;
    let blochOut = { x: 0, y: 0, z: 0 };

    if (incomingFraction > 1e-6) {
      if (stage.blocked === 'down') {
        outgoingFraction = incomingFraction * pUp;
        outgoingState = outgoingFraction > 1e-6 ? plus : null;
      } else if (stage.blocked === 'up') {
        outgoingFraction = incomingFraction * pDown;
        outgoingState = outgoingFraction > 1e-6 ? minus : null;
      } else {
        // Both arms open — if this is an intermediate magnet, the beam becomes an incoherent 50/50 or weighted mix
        outgoingFraction = incomingFraction;
        if (pUp > 0.999) {
          outgoingState = plus;
        } else if (pDown > 0.999) {
          outgoingState = minus;
        } else {
          outgoingState = null;
        }
      }

      if (outgoingState) {
        blochOut = stateToBloch(outgoingState);
      } else if (stage.blocked === 'none') {
        const bp = stateToBloch(plus);
        const bm = stateToBloch(minus);
        blochOut = {
          x: pUp * bp.x + pDown * bm.x,
          y: pUp * bp.y + pDown * bm.y,
          z: pUp * bp.z + pDown * bm.z,
        };
      }
    }

    results.push({
      stage,
      index,
      label,
      incomingFraction,
      pUpConditional: incomingFraction > 1e-6 ? pUp : 0,
      pDownConditional: incomingFraction > 1e-6 ? pDown : 0,
      outgoingFraction,
      outgoingState,
      blochOut,
      beamDead: incomingFraction <= 1e-6 || outgoingFraction <= 1e-6,
    });

    currentFraction = outgoingFraction;
    currentState = outgoingState;
  });

  const last = results[results.length - 1];
  const finalSurvivalFraction = last ? last.incomingFraction : 1;
  const finalUpGivenDetected = last && last.incomingFraction > 1e-6 ? last.pUpConditional : 0.5;
  const finalDownGivenDetected = last && last.incomingFraction > 1e-6 ? last.pDownConditional : 0.5;

  // Detect Z → X → Z surprise pattern
  const isQuantumSurprise =
    stages.length >= 3 &&
    Math.abs(((stages[0].axisAngleDeg % 180) + 180) % 180) < 10 &&
    Math.abs((((stages[1].axisAngleDeg - 90) % 180) + 180) % 180) < 10 &&
    Math.abs(((stages[2].axisAngleDeg % 180) + 180) % 180) < 10 &&
    stages[0].blocked !== 'none' &&
    stages[1].blocked !== 'none';

  let summary =
    stages.length === 0
      ? 'Drag or click a Stern–Gerlach magnet onto the rail to split the silver atom beam.'
      : isQuantumSurprise
        ? 'Quantum Surprise active: Measuring along X erased the prior Z result, so the blocked spin-down state reappears in Stage 3!'
        : last && last.beamDead
          ? 'No atoms reach the detector screen because a previous stage filtered out 100% of the beam.'
          : `${Math.round(finalUpGivenDetected * 100)}% ↑ and ${Math.round(finalDownGivenDetected * 100)}% ↓ expected at the final magnet (${labelFor(last?.label)}).`;

  return {
    stages: results,
    finalSurvivalFraction,
    finalUpGivenDetected,
    finalDownGivenDetected,
    isQuantumSurprise,
    summary,
  };
}

function labelFor(s?: string) {
  return s ?? 'Detector';
}

/**
 * Simulates a single silver atom traveling through the active chain,
 * returning the arm decision ('up' | 'down') and whether it was blocked at each stage.
 */
export interface AtomTrajectoryResult {
  decisions: Array<{
    stageIndex: number;
    arm: 'up' | 'down';
    blockedHere: boolean;
    axisAngleDeg: number;
  }>;
  reachedScreen: boolean;
  finalArm: 'up' | 'down';
  finalAxisDeg: number;
}

export function sampleAtomTrajectory(
  stages: MagnetStage[],
  ovenMode: 'unpolarized' | 'up_z' | 'plus_x' = 'unpolarized'
): AtomTrajectoryResult {
  let state: SpinState =
    ovenMode === 'up_z'
      ? { alpha: [1, 0], beta: [0, 0] }
      : ovenMode === 'plus_x'
        ? { alpha: [Math.SQRT1_2, 0], beta: [Math.SQRT1_2, 0] }
        : Math.random() < 0.5
          ? { alpha: [1, 0], beta: [0, 0] }
          : { alpha: [0, 0], beta: [1, 0] };

  const decisions: AtomTrajectoryResult['decisions'] = [];

  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i];
    const { plus, minus } = axisEigenstates(stage.axisAngleDeg);
    const pUp = overlapProbability(plus, state);
    const arm: 'up' | 'down' = Math.random() < pUp ? 'up' : 'down';
    const isLast = i === stages.length - 1;
    const blockedHere = !isLast && stage.blocked === arm;

    decisions.push({
      stageIndex: i,
      arm,
      blockedHere,
      axisAngleDeg: stage.axisAngleDeg,
    });

    if (blockedHere) {
      return {
        decisions,
        reachedScreen: false,
        finalArm: arm,
        finalAxisDeg: stage.axisAngleDeg,
      };
    }

    state = arm === 'up' ? plus : minus;
  }

  const last = decisions[decisions.length - 1];
  return {
    decisions,
    reachedScreen: true,
    finalArm: last ? last.arm : 'up',
    finalAxisDeg: last ? last.axisAngleDeg : 0,
  };
}

/** Generates an equivalent OpenQASM 3 snippet for the physical Stern-Gerlach chain. */
export function chainToOpenQASM3(
  stages: MagnetStage[],
  ovenMode: 'unpolarized' | 'up_z' | 'plus_x' = 'unpolarized'
): string {
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    '',
    'qubit[1] q;',
    `bit[${Math.max(1, stages.length)}] c;`,
    '',
  ];

  if (ovenMode === 'plus_x') {
    lines.push('// Initial state: |+⟩');
    lines.push('h q[0];');
  } else if (ovenMode === 'unpolarized') {
    lines.push('// Note: thermal oven is a 50/50 mix; showing |↑z⟩ branch');
  } else {
    lines.push('// Initial state: |↑z⟩');
  }

  stages.forEach((stage, i) => {
    const thetaRad = degToRad(stage.axisAngleDeg);
    const thetaStr = thetaRad.toFixed(3);
    lines.push('');
    lines.push(`// Stage ${i + 1}: ${formatAxisLabel(stage.axisAngleDeg)} (${Math.round(stage.axisAngleDeg)}°)`);
    if (Math.abs(stage.axisAngleDeg) > 0.5) {
      lines.push(`ry(-${thetaStr}) q[0];`);
    }
    lines.push(`c[${i}] = measure q[0];`);
    if (i < stages.length - 1 && Math.abs(stage.axisAngleDeg) > 0.5) {
      lines.push(`ry(${thetaStr}) q[0];`);
    }
    if (i < stages.length - 1 && stage.blocked !== 'none') {
      lines.push(`// Physical blocker discards |${stage.blocked === 'down' ? '↓' : '↑'}⟩ arm`);
    }
  });

  return lines.join('\n');
}

/** Curated starter presets matching Tinkercad-style guided experiments. */
export const LAB_PRESETS: LabPreset[] = [
  {
    id: 'classic',
    name: '1. Classic Quantization',
    badge: 'Beginner',
    description: 'Send unpolarized silver atoms through one vertical SG-Z magnet. Expect a continuous smear — or two sharp bands?',
    ovenMode: 'unpolarized',
    stages: [{ id: 's1', axisAngleDeg: 0, blocked: 'none' }],
    prediction: {
      question: 'What pattern will silver atoms form on the detector screen after one SG-Z magnet?',
      options: [
        { id: 'smear', label: 'A continuous vertical smear', isCorrect: false },
        { id: 'two', label: 'Two sharp, separate spots (↑ and ↓)', isCorrect: true },
        { id: 'center', label: 'One spot right in the middle', isCorrect: false },
      ],
      reveal: 'Spin is quantized! Silver atoms deflect into exactly two discrete spots (↑ and ↓), never in between — proving classical magnet intuition fails at the quantum scale.',
    },
  },
  {
    id: 'repeat',
    name: '2. Repeat Measurement',
    badge: 'Beginner',
    description: 'Block all Spin-Down (↓) atoms after the first SG-Z, then measure along Z a second time.',
    ovenMode: 'unpolarized',
    stages: [
      { id: 's1', axisAngleDeg: 0, blocked: 'down' },
      { id: 's2', axisAngleDeg: 0, blocked: 'none' },
    ],
    prediction: {
      question: 'Every atom entering the second SG-Z came from the ↑ arm. What will we see?',
      options: [
        { id: 'half', label: '50% ↑ and 50% ↓ again', isCorrect: false },
        { id: 'all_up', label: '100% ↑ (no ↓ atoms)', isCorrect: true },
        { id: 'all_down', label: '100% ↓', isCorrect: false },
      ],
      reveal: 'Repeating the exact same measurement preserves the state! Because we filtered to |↑z⟩, the second SG-Z yields 100% ↑.',
    },
  },
  {
    id: 'surprise',
    name: '3. Quantum Surprise (Z → X → Z)',
    badge: 'Flagship',
    description: 'Block ↓ after SG-Z, insert a rotated SG-X magnet (blocking −X), then measure along Z again!',
    ovenMode: 'unpolarized',
    stages: [
      { id: 's1', axisAngleDeg: 0, blocked: 'down' },
      { id: 's2', axisAngleDeg: 90, blocked: 'down' },
      { id: 's3', axisAngleDeg: 0, blocked: 'none' },
    ],
    prediction: {
      question: 'We already blocked every Spin-Down (↓) atom in Stage 1. After passing through SG-X, what reaches the final SG-Z screen?',
      options: [
        { id: 'only_up', label: 'Only Spin-Up ↑ (0% ↓)', isCorrect: false },
        { id: 'both', label: '50% ↑ and 50% ↓ — ↓ returns!', isCorrect: true },
        { id: 'none', label: 'Zero atoms reach the screen', isCorrect: false },
      ],
      reveal: 'The iconic quantum surprise! Measuring along X collapsed each atom into |+x⟩, which is an equal superposition of |↑z⟩ and |↓z⟩ — so the blocked spin-down atoms come right back!',
    },
  },
  {
    id: 'sandbox',
    name: '4. Free Sandbox (Empty)',
    badge: 'Tinkercad Mode',
    description: 'Start with a clean optical rail and snap together your own chain of Stern–Gerlach magnets and beam blockers.',
    ovenMode: 'unpolarized',
    stages: [],
  },
];
