/**
 * Pure TypeScript Bell Inequality & CHSH Entanglement Engine
 * for Q-Immerse's 3D Tinkercad-style Virtual Quantum Lab.
 *
 * Zero React or Three.js dependencies so every quantum correlation,
 * local hidden-variable triangle bound, and CHSH S-value can be
 * verified analytically and via Monte Carlo.
 */

export type BellStateId = 'phi_plus' | 'phi_minus' | 'psi_plus' | 'psi_minus';
export type BellPhysicsMode = 'quantum' | 'classical';

export interface BellConfig {
  bellState: BellStateId;
  physicsMode: BellPhysicsMode;
  /** Alice's measurement angle in the XZ plane (degrees). */
  angleA: number;
  /** Bob's measurement angle in the XZ plane (degrees). */
  angleB: number;
  /** Entanglement visibility / purity parameter V ∈ [0, 1] (Werner state). */
  visibility: number;
}

export interface BellPairSample {
  id: number;
  /** Outcome for Alice: +1 (|0⟩ / ↑) or -1 (|1⟩ / ↓). */
  aliceOutcome: 1 | -1;
  /** Outcome for Bob: +1 (|0⟩ / ↑) or -1 (|1⟩ / ↓). */
  bobOutcome: 1 | -1;
  /** True when aliceOutcome === bobOutcome (00 or 11). */
  same: boolean;
  /** Bell-basis angle difference at emission. */
  angleA: number;
  angleB: number;
}

export interface BellAnalysis {
  /** Expected correlation E(θA, θB) = P(same) - P(diff) ∈ [-1, +1]. */
  correlationE: number;
  /** Probability both detectors yield the same outcome (00 or 11). */
  pSame: number;
  /** Probability detectors yield opposite outcomes (01 or 10). */
  pDiff: number;
  /** Exact classical hidden-variable correlation at these same angles (for visual comparison). */
  classicalE: number;
  /** Exact theoretical CHSH S-value at the canonical optimal settings (0°,90°; 45°,−45°). */
  optimalChshS: number;
  /** True if the active visibility violates Bell's inequality (S > 2). */
  canViolateBell: boolean;
  /** Plain-English explanation of the current state & angles. */
  explanation: string;
}

export interface ChshSettingResult {
  key: 'ab' | 'abp' | 'apb' | 'apbp';
  label: string;
  angleA: number;
  angleB: number;
  sign: 1 | -1;
  same: number;
  diff: number;
  measuredE: number;
  theoryE: number;
}

export interface BellPreset {
  id: string;
  name: string;
  badge: string;
  config: BellConfig;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

export const BELL_STATE_META: Record<
  BellStateId,
  { ket: string; formula: string; summary: string }
> = {
  phi_plus: {
    ket: '|Φ⁺⟩',
    formula: '(|00⟩ + |11⟩) / √2',
    summary: 'Always produces matching outcomes (00 or 11) when measured at the same angle.',
  },
  psi_minus: {
    ket: '|Ψ⁻⟩',
    formula: '(|01⟩ − |10⟩) / √2',
    summary: 'Famous spin singlet: ALWAYS produces opposite outcomes (01 or 10) at any matching angle!',
  },
  phi_minus: {
    ket: '|Φ⁻⟩',
    formula: '(|00⟩ − |11⟩) / √2',
    summary: 'Matches along Z, anti-correlates along X — reveals the hidden minus phase.',
  },
  psi_plus: {
    ket: '|Ψ⁺⟩',
    formula: '(|01⟩ + |10⟩) / √2',
    summary: 'Opposite along Z, matches along X — symmetric entangled pair.',
  },
};

const degToRad = (d: number) => (d * Math.PI) / 180;

/** Canonical CHSH angle quartet giving S = 2√2 ≈ 2.828 for |Φ⁺⟩ and |Ψ⁻⟩. */
export const CHSH_SETTINGS: Array<{
  key: ChshSettingResult['key'];
  label: string;
  angleA: number;
  angleB: number;
  sign: 1 | -1;
}> = [
  { key: 'ab', label: 'E(0°, 45°)', angleA: 0, angleB: 45, sign: 1 },
  { key: 'abp', label: 'E(0°, −45°)', angleA: 0, angleB: -45, sign: 1 },
  { key: 'apb', label: 'E(90°, 45°)', angleA: 90, angleB: 45, sign: 1 },
  { key: 'apbp', label: 'E(90°, −45°)', angleA: 90, angleB: -45, sign: -1 },
];

/** Wrap angle difference cleanly into [0, π]. */
function wrappedDeltaRad(angleDeg: number): number {
  let d = Math.abs(angleDeg) % 360;
  if (d > 180) d = 360 - d;
  return degToRad(d);
}

/** Exact quantum correlation E_Q(θA, θB) for the selected Bell state and visibility V. */
export function quantumCorrelation(
  bellState: BellStateId,
  angleA: number,
  angleB: number,
  visibility: number
): number {
  const V = Math.max(0, Math.min(1, visibility));
  if (bellState === 'phi_plus') return V * Math.cos(degToRad(angleA - angleB));
  if (bellState === 'psi_minus') return -V * Math.cos(degToRad(angleA - angleB));
  if (bellState === 'phi_minus') return V * Math.cos(degToRad(angleA + angleB));
  return -V * Math.cos(degToRad(angleA + angleB));
}

/**
 * Exact local hidden-variable triangle correlation for uniform classical
 * spin directions in the XZ plane: E_cl(Δθ) = ±(1 − 2|Δθ|/π).
 * Always satisfies CHSH S ≤ 2.000!
 */
export function classicalCorrelation(
  bellState: BellStateId,
  angleA: number,
  angleB: number,
  visibility: number
): number {
  const V = Math.max(0, Math.min(1, visibility));
  const rawAngle =
    bellState === 'phi_plus' || bellState === 'psi_minus'
      ? angleA - angleB
      : angleA + angleB;
  const delta = wrappedDeltaRad(rawAngle);
  const base = 1 - (2 * delta) / Math.PI;
  const sign = bellState === 'psi_minus' || bellState === 'psi_plus' ? -1 : 1;
  return V * sign * base;
}

/** Active correlation according to physicsMode ('quantum' vs 'classical'). */
export function activeCorrelation(config: BellConfig): number {
  return config.physicsMode === 'quantum'
    ? quantumCorrelation(config.bellState, config.angleA, config.angleB, config.visibility)
    : classicalCorrelation(config.bellState, config.angleA, config.angleB, config.visibility);
}

/** Compute theoretical CHSH S-value for the canonical 4-angle test. */
export function computeTheoryChshS(
  bellState: BellStateId,
  physicsMode: BellPhysicsMode,
  visibility: number
): number {
  let sum = 0;
  for (const s of CHSH_SETTINGS) {
    const e =
      physicsMode === 'quantum'
        ? quantumCorrelation(bellState, s.angleA, s.angleB, visibility)
        : classicalCorrelation(bellState, s.angleA, s.angleB, visibility);
    sum += s.sign * e;
  }
  return Math.abs(sum);
}

export function analyzeBellConfig(config: BellConfig): BellAnalysis {
  const correlationE = activeCorrelation(config);
  const pSame = Math.max(0, Math.min(1, 0.5 * (1 + correlationE)));
  const pDiff = 1 - pSame;
  const classicalE = classicalCorrelation(config.bellState, config.angleA, config.angleB, config.visibility);
  const optimalChshS = computeTheoryChshS(config.bellState, config.physicsMode, config.visibility);
  const canViolateBell = optimalChshS > 2.0001;
  const meta = BELL_STATE_META[config.bellState];

  let explanation = '';
  if (config.physicsMode === 'classical') {
    explanation =
      'Classical hidden-variable pairs obey a strict straight-line correlation bound. No matter how you tune Alice & Bob, their combined CHSH score can NEVER exceed S = 2.00!';
  } else if (!canViolateBell) {
    explanation =
      `Entanglement visibility (${Math.round(config.visibility * 100)}%) has fallen below the 70.7% Bell threshold. Noise washes out the quantum advantage, keeping S = ${optimalChshS.toFixed(2)} ≤ 2.00.`;
  } else if (Math.abs(correlationE) > 0.96) {
    explanation =
      `${meta.ket} shows near-perfect ${correlationE > 0 ? 'matching' : 'opposite'} outcomes (${Math.round(
        Math.max(pSame, pDiff) * 100
      )}%). Each individual side still looks 50/50 random — no FTL messaging!`;
  } else if (Math.abs(Math.abs(correlationE) - Math.SQRT1_2) < 0.08) {
    explanation =
      `At this 45° relative angle, quantum mechanics gives |E| ≈ 0.707 (${Math.round(
        Math.max(pSame, pDiff) * 100
      )}%), beating the classical 0.500 (75%) limit! Combine all 4 CHSH settings to see S = ${optimalChshS.toFixed(2)} > 2.00.`;
  } else {
    explanation =
      `Correlation E = ${correlationE >= 0 ? '+' : ''}${correlationE.toFixed(2)} (${Math.round(
        pSame * 100
      )}% same, ${Math.round(pDiff * 100)}% opposite). Run the full 4-setting CHSH test to prove Bell violation!`;
  }

  return {
    correlationE,
    pSame,
    pDiff,
    classicalE,
    optimalChshS,
    canViolateBell,
    explanation,
  };
}

/**
 * Sample one entangled pair outcome preserving strictly 50/50 local marginals
 * (honoring the No-Communication Theorem on every single shot!).
 */
export function sampleBellPair(id: number, config: BellConfig): BellPairSample {
  const e = activeCorrelation(config);
  const pSame = Math.max(0, Math.min(1, 0.5 * (1 + e)));
  const aliceOutcome: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  const same = Math.random() < pSame;
  const bobOutcome: 1 | -1 = same ? aliceOutcome : ((aliceOutcome * -1) as 1 | -1);

  return {
    id,
    aliceOutcome,
    bobOutcome,
    same,
    angleA: config.angleA,
    angleB: config.angleB,
  };
}

/** Run an instant full 4-setting CHSH experiment (default 250 pairs per setting = 1,000 total). */
export function runFullChshExperiment(
  config: BellConfig,
  shotsPerSetting = 250
): { settings: ChshSettingResult[]; measuredS: number; theoryS: number } {
  let measuredSum = 0;
  let theorySum = 0;

  const settings: ChshSettingResult[] = CHSH_SETTINGS.map((s) => {
    const subCfg: BellConfig = { ...config, angleA: s.angleA, angleB: s.angleB };
    const theoryE = activeCorrelation(subCfg);
    let same = 0;
    let diff = 0;
    for (let i = 0; i < shotsPerSetting; i++) {
      const p = sampleBellPair(i, subCfg);
      if (p.same) same += 1;
      else diff += 1;
    }
    const measuredE = (same - diff) / shotsPerSetting;
    measuredSum += s.sign * measuredE;
    theorySum += s.sign * theoryE;
    return {
      key: s.key,
      label: s.label,
      angleA: s.angleA,
      angleB: s.angleB,
      sign: s.sign,
      same,
      diff,
      measuredE,
      theoryE,
    };
  });

  return {
    settings,
    measuredS: Math.abs(measuredSum),
    theoryS: Math.abs(theorySum),
  };
}

/** Generate correlation curve E(Δθ) comparing Quantum cosine vs Classical triangle. */
export function computeCorrelationCurve(
  bellState: BellStateId,
  visibility: number,
  steps = 72
): Array<{ delta: number; quantum: number; classical: number }> {
  const pts: Array<{ delta: number; quantum: number; classical: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const delta = (i / steps) * 180;
    pts.push({
      delta,
      quantum: quantumCorrelation(bellState, 0, delta, visibility),
      classical: classicalCorrelation(bellState, 0, delta, visibility),
    });
  }
  return pts;
}

/** Generates OpenQASM 3 for the selected Bell state + Alice/Bob measurement angles. */
export function bellToOpenQASM3(config: BellConfig): string {
  const radA = degToRad(config.angleA).toFixed(3);
  const radB = degToRad(config.angleB).toFixed(3);
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    '',
    'qubit[2] q;',
    'bit[2] c;',
    '',
    `// Prepare Bell state ${BELL_STATE_META[config.bellState].ket} = ${BELL_STATE_META[config.bellState].formula}`,
    'h q[0];',
    'cx q[0], q[1];',
  ];
  if (config.bellState === 'phi_minus') lines.push('z q[0];');
  if (config.bellState === 'psi_plus') lines.push('x q[1];');
  if (config.bellState === 'psi_minus') {
    lines.push('x q[1];');
    lines.push('z q[0];');
  }
  lines.push('');
  lines.push(`// Alice measures at θA = ${Math.round(config.angleA)}°`);
  if (Math.abs(config.angleA) > 0.5) lines.push(`ry(-${radA}) q[0];`);
  lines.push('c[0] = measure q[0];');
  lines.push('');
  lines.push(`// Bob measures at θB = ${Math.round(config.angleB)}°`);
  if (Math.abs(config.angleB) > 0.5) lines.push(`ry(-${radB}) q[1];`);
  lines.push('c[1] = measure q[1];');
  return lines.join('\n');
}

export const BELL_PRESETS: BellPreset[] = [
  {
    id: 'max-violation',
    name: '1. Bell Violation (45°)',
    badge: 'Nobel 2022',
    config: { bellState: 'phi_plus', physicsMode: 'quantum', angleA: 0, angleB: 45, visibility: 1 },
    prediction: {
      question: 'At Δθ = 45° on |Φ⁺⟩, classical hidden variables cap out at 75% matching outcomes. What does quantum entanglement produce?',
      options: [
        { id: '75', label: '75% — stays inside classical limit', isCorrect: false },
        { id: '85', label: '~85.4% — breaks Bell’s inequality!', isCorrect: true },
        { id: '50', label: '50% pure random', isCorrect: false },
      ],
      reveal: 'Quantum mechanics predicts P(same) = cos²(22.5°) ≈ 85.4% (E ≈ 0.707)! Across the 4 CHSH settings, this gives S = 2√2 ≈ 2.828 — smashing the classical ceiling S ≤ 2.00.',
    },
  },
  {
    id: 'same-angle',
    name: '2. Locked Twin (0°/0°)',
    badge: 'Basics',
    config: { bellState: 'phi_plus', physicsMode: 'quantum', angleA: 0, angleB: 0, visibility: 1 },
    prediction: {
      question: 'Alice & Bob both measure at 0°. Each side individually sees random 0/1 flips. How often do they AGREE?',
      options: [
        { id: '50', label: '50% (just random coins)', isCorrect: false },
        { id: '100', label: '100% — perfectly locked together!', isCorrect: true },
      ],
      reveal: 'Even though Alice’s bit is completely random (50/50) and Bob’s bit is completely random (50/50), comparing them later reveals a 100% match every single time!',
    },
  },
  {
    id: 'classical-cap',
    name: '3. Classical Bound (S≤2)',
    badge: 'Compare',
    config: { bellState: 'phi_plus', physicsMode: 'classical', angleA: 0, angleB: 45, visibility: 1 },
    prediction: {
      question: 'In a universe with pre-agreed local hidden instructions, can S ever exceed 2.00?',
      options: [
        { id: 'no', label: 'No — strictly capped at S ≤ 2.00', isCorrect: true },
        { id: 'yes', label: 'Yes — reaches S = 2.83', isCorrect: false },
      ],
      reveal: 'Bell’s Theorem proves ANY local hidden-variable theory is strictly trapped at S ≤ 2.00. Real experiments (Aspect, Clauser, Zeilinger — 2022 Nobel Prize) consistently measure S > 2!',
    },
  },
  {
    id: 'noisy-limit',
    name: '4. Noise Kills Bell (65%)',
    badge: 'NISQ Realism',
    config: { bellState: 'phi_plus', physicsMode: 'quantum', angleA: 0, angleB: 45, visibility: 0.65 },
    prediction: {
      question: 'When environmental noise lowers entanglement visibility to 65% (below 70.7%), can we still violate Bell’s inequality?',
      options: [
        { id: 'still', label: 'Yes, entanglement always beats 2.0', isCorrect: false },
        { id: 'fail', label: 'No — S drops below 2.00!', isCorrect: true },
      ],
      reveal: 'Real quantum hardware must keep visibility V > 1/√2 ≈ 70.7% to prove Bell violation! At V = 65%, S = 0.65 × 2.828 ≈ 1.84 — below the classical limit.',
    },
  },
];
