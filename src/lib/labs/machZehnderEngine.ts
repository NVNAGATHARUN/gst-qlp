/**
 * Pure TypeScript quantum optics engine for the
 * 3D Mach-Zehnder Interferometer Virtual Lab.
 *
 * Uses exact 2x2 unitary evolution over the two spatial paths:
 *   |0⟩ = lower/horizontal path (exiting toward Detector D0 after BS2)
 *   |1⟩ = upper/vertical path   (exiting toward Detector D1 after BS2)
 *
 * Convention matches the standard quantum circuit H -> P(φ) -> H
 * so students directly see the equivalence with Q-Immerse Circuit Studio:
 *   - φ = 0°   -> 100% D0 (constructive), 0% D1 (destructive)
 *   - φ = 180° -> 0% D0 (destructive),   100% D1 (constructive)
 *   - φ = 90°  -> 50% D0, 50% D1
 */

export type ViewMode = 'wave' | 'beam' | 'photon';
export type BlockedArm = 'none' | 'upper' | 'lower';

export interface MZConfig {
  /** Phase shift applied in the upper arm, in degrees (0..360). */
  phaseDeg: number;
  /** Whether the second 50:50 beam splitter (BS2) is inserted in the optical path. */
  bs2Present: boolean;
  /** Whether an opaque shutter physically blocks one arm. */
  blockedArm: BlockedArm;
  /**
   * Non-destructive which-way path sensor strength (0 = OFF / coherent,
   * 1 = FULL path knowledge / complete decoherence).
   */
  whichWayStrength: number;
}

export interface MZAnalysis {
  /** Probability of emitted photon reaching D0 (0..1). */
  pD0: number;
  /** Probability of emitted photon reaching D1 (0..1). */
  pD1: number;
  /** Probability of emitted photon being absorbed by an arm blocker (0..1). */
  pBlocked: number;
  /** Probability of reaching either detector (1 - pBlocked). */
  survivalFraction: number;
  /** Conditional probability of D0 given the photon reached a detector. */
  pD0GivenDetected: number;
  /** Conditional probability of D1 given the photon reached a detector. */
  pD1GivenDetected: number;
  /** Interferometric fringe visibility V (1 = full quantum waves, 0 = flat classical). */
  visibility: number;
  /** Beam intensity in the upper arm after BS1 (0..1). */
  upperArmIntensity: number;
  /** Beam intensity in the lower arm after BS1 (0..1). */
  lowerArmIntensity: number;
  /** Quantum coherence magnitude |ρ_01| remaining before BS2 (0..0.5). */
  coherence: number;
  /** Purity Tr(ρ²) of the path state right before BS2 (0.5 = mixed, 1.0 = pure). */
  purity: number;
  /** True when full two-path interference is observable. */
  isInterfering: boolean;
  /** Short plain-English status explaining the exact current outcome. */
  explanation: string;
  /** Compact phase badge string. */
  regimeLabel: string;
}

export interface MZPreset {
  id: string;
  name: string;
  badge: string;
  config: MZConfig;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

const degToRad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Exact density-matrix evaluation of the Mach-Zehnder interferometer.
 *
 * State right after BS1 (|0⟩ entering):
 *   |+⟩ = (|0⟩ + |1⟩) / √2  =>  ρ = 0.5 [[1, 1], [1, 1]]
 * Phase shifter on upper arm |1⟩ adds e^{iφ} to |1⟩:
 *   ρ_01 -> 0.5 * e^{-iφ}
 * Which-way detector with strength s ∈ [0,1] damps off-diagonals by V = 1 - s:
 *   ρ_01 -> 0.5 * V * e^{-iφ}
 * BS2 (Hadamard) interferes both paths:
 *   P(D0) = 0.5 * (1 + V cos φ)
 *   P(D1) = 0.5 * (1 - V cos φ)
 */
export function analyzeMachZehnder(config: MZConfig): MZAnalysis {
  const phi = degToRad(config.phaseDeg);
  const strength = Math.max(0, Math.min(1, config.whichWayStrength));
  const rawVisibility = 1 - strength;

  const upperArmIntensity = config.blockedArm === 'upper' ? 0 : 0.5;
  const lowerArmIntensity = config.blockedArm === 'lower' ? 0 : 0.5;

  // Case 1: One arm is physically blocked
  if (config.blockedArm !== 'none') {
    const pBlocked = 0.5;
    const survivalFraction = 0.5;
    if (config.bs2Present) {
      // Single surviving arm hits 50:50 BS2 -> splits equally (0.25 each)
      return {
        pD0: 0.25,
        pD1: 0.25,
        pBlocked,
        survivalFraction,
        pD0GivenDetected: 0.5,
        pD1GivenDetected: 0.5,
        visibility: 0,
        upperArmIntensity,
        lowerArmIntensity,
        coherence: 0,
        purity: 1,
        isInterfering: false,
        regimeLabel: 'Single Path Blocked',
        explanation:
          `The ${config.blockedArm} arm is physically blocked, absorbing 50% of photons. With only one path left, no interference can happen — the surviving 50% splits evenly at BS2 (25% D0, 25% D1).`,
      };
    } else {
      // Without BS2, the unblocked arm travels straight to its corresponding detector
      const pD0 = config.blockedArm === 'upper' ? 0.5 : 0;
      const pD1 = config.blockedArm === 'lower' ? 0.5 : 0;
      return {
        pD0,
        pD1,
        pBlocked,
        survivalFraction,
        pD0GivenDetected: pD0 / survivalFraction,
        pD1GivenDetected: pD1 / survivalFraction,
        visibility: 0,
        upperArmIntensity,
        lowerArmIntensity,
        coherence: 0,
        purity: 1,
        isInterfering: false,
        regimeLabel: 'Direct Path Only',
        explanation:
          `With BS2 removed and the ${config.blockedArm} arm blocked, every surviving photon goes straight to ${config.blockedArm === 'upper' ? 'D0' : 'D1'}.`,
      };
    }
  }

  // Case 2: Second beam splitter (BS2) removed — arms never recombine
  if (!config.bs2Present) {
    return {
      pD0: 0.5,
      pD1: 0.5,
      pBlocked: 0,
      survivalFraction: 1,
      pD0GivenDetected: 0.5,
      pD1GivenDetected: 0.5,
      visibility: 0,
      upperArmIntensity: 0.5,
      lowerArmIntensity: 0.5,
      coherence: 0.5 * rawVisibility,
      purity: 0.5 * (1 + rawVisibility * rawVisibility),
      isInterfering: false,
      regimeLabel: 'BS2 Removed',
      explanation:
        'Without BS2 to recombine the two beams, each photon simply takes one path and hits D0 or D1 with a fixed 50% / 50% chance. Changing the phase dial φ has zero effect!',
    };
  }

  // Case 3: Both arms open & BS2 inserted — partial or full interference
  const pD0 = 0.5 * (1 + rawVisibility * Math.cos(phi));
  const pD1 = 0.5 * (1 - rawVisibility * Math.cos(phi));
  const coherence = 0.5 * rawVisibility;
  const purity = 0.5 * (1 + rawVisibility * rawVisibility);

  let regimeLabel = 'Partial Interference';
  let explanation = '';

  if (strength >= 0.99) {
    regimeLabel = 'Which-Way Collapse';
    explanation =
      'The which-way sensor reveals which path every photon took. Learning the path destroys the phase link between the arms — so the detectors lock to 50% / 50% regardless of φ!';
  } else if (strength > 0.05) {
    regimeLabel = `Partial Decoherence (V=${rawVisibility.toFixed(2)})`;
    explanation =
      `Partial path sensing gives away ${Math.round(strength * 100)}% of the path information, shrinking interference visibility to ${Math.round(rawVisibility * 100)}%.`;
  } else if (Math.abs(Math.cos(phi) - 1) < 0.04) {
    regimeLabel = 'Constructive → D0';
    explanation =
      'Both paths arrive IN PHASE at D0 (waves add up to 100%) and OUT OF PHASE at D1 (waves cancel to 0%). Every single photon chooses D0!';
  } else if (Math.abs(Math.cos(phi) + 1) < 0.04) {
    regimeLabel = 'Phase Flip → D1';
    explanation =
      'A 180° (π) phase shift flips the interference! Now both paths add up at D1 (100%) and cancel completely at D0 (0%) — the exact optical version of a Z gate.';
  } else if (Math.abs(Math.cos(phi)) < 0.08) {
    regimeLabel = '90° Quadrature (50/50)';
    explanation =
      'At φ = 90° (or 270°), constructive and destructive components balance equally, sending 50% to D0 and 50% to D1.';
  } else {
    regimeLabel = 'Quantum Interference';
    explanation =
      `Phase φ = ${Math.round(config.phaseDeg)}° tilts the interference balance to ${Math.round(pD0 * 100)}% D0 and ${Math.round(pD1 * 100)}% D1.`;
  }

  return {
    pD0,
    pD1,
    pBlocked: 0,
    survivalFraction: 1,
    pD0GivenDetected: pD0,
    pD1GivenDetected: pD1,
    visibility: rawVisibility,
    upperArmIntensity: 0.5,
    lowerArmIntensity: 0.5,
    coherence,
    purity,
    isInterfering: rawVisibility > 0.05,
    explanation,
    regimeLabel,
  };
}

export interface PhotonPathSample {
  /** Which arm the classical/collapsed trajectory visibly lights up if blocked or sensed. */
  chosenArm: 'upper' | 'lower';
  /** Whether a shutter absorbed this photon. */
  blocked: boolean;
  /** Whether the which-way sensor clicked on the upper arm. */
  sensorTriggered: boolean;
  /** Final detector click ('D0' or 'D1'). */
  detector: 'D0' | 'D1';
}

export function samplePhoton(config: MZConfig): PhotonPathSample {
  const analysis = analyzeMachZehnder(config);

  if (config.blockedArm !== 'none') {
    const blockedArm = config.blockedArm;
    const hitBlocked = Math.random() < 0.5;
    if (hitBlocked) {
      return {
        chosenArm: blockedArm,
        blocked: true,
        sensorTriggered: blockedArm === 'upper' && config.whichWayStrength > 0.5,
        detector: 'D0',
      };
    }
    const survivingArm = blockedArm === 'upper' ? 'lower' : 'upper';
    const sensorTriggered = survivingArm === 'upper' && Math.random() < config.whichWayStrength;
    if (config.bs2Present) {
      return {
        chosenArm: survivingArm,
        blocked: false,
        sensorTriggered,
        detector: Math.random() < 0.5 ? 'D0' : 'D1',
      };
    }
    return {
      chosenArm: survivingArm,
      blocked: false,
      sensorTriggered,
      detector: survivingArm === 'lower' ? 'D0' : 'D1',
    };
  }

  const chosenArm: 'upper' | 'lower' = Math.random() < 0.5 ? 'upper' : 'lower';
  const sensorTriggered = chosenArm === 'upper' && Math.random() < config.whichWayStrength;
  const detector: 'D0' | 'D1' = Math.random() < analysis.pD0 ? 'D0' : 'D1';

  return {
    chosenArm,
    blocked: false,
    sensorTriggered,
    detector,
  };
}

/** Generate points for the live interference fringe curve D0(φ) and D1(φ). */
export function computeFringeCurve(config: MZConfig, steps = 72): Array<{ phi: number; d0: number; d1: number }> {
  const pts: Array<{ phi: number; d0: number; d1: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const phi = (i / steps) * 360;
    const res = analyzeMachZehnder({ ...config, phaseDeg: phi });
    pts.push({ phi, d0: res.pD0, d1: res.pD1 });
  }
  return pts;
}

/** Generates the exact equivalent OpenQASM 3 circuit for Circuit Studio. */
export function mzToOpenQASM3(config: MZConfig): string {
  const phiRad = degToRad(config.phaseDeg).toFixed(3);
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    '',
    'qubit[1] q;',
    `bit[${config.whichWayStrength > 0.05 ? 2 : 1}] c;`,
    '',
    '// BS1: 50:50 Beam Splitter creates superposition',
    'h q[0];',
    '',
    `// Phase shifter in upper arm: φ = ${Math.round(config.phaseDeg)}°`,
    `rz(${phiRad}) q[0];`,
  ];

  if (config.blockedArm !== 'none') {
    lines.push('');
    lines.push(`// Physical shutter blocks the ${config.blockedArm} path (50% absorbed)`);
  }

  if (config.whichWayStrength >= 0.99) {
    lines.push('');
    lines.push('// Which-way sensor collapses path superposition');
    lines.push('c[1] = measure q[0];');
  } else if (config.whichWayStrength > 0.05) {
    lines.push('');
    lines.push(`// Weak path sensor: ${Math.round(config.whichWayStrength * 100)}% decoherence`);
  }

  if (config.bs2Present) {
    lines.push('');
    lines.push('// BS2: Second Beam Splitter recombines both paths');
    lines.push('h q[0];');
  } else {
    lines.push('');
    lines.push('// BS2 removed: paths do NOT interfere');
  }

  lines.push('');
  lines.push('// Output detectors D0 (|0⟩) and D1 (|1⟩)');
  lines.push('c[0] = measure q[0];');

  return lines.join('\n');
}

export const MZ_PRESETS: MZPreset[] = [
  {
    id: 'constructive',
    name: '1. Constructive (φ = 0°)',
    badge: 'Beginner',
    config: { phaseDeg: 0, bs2Present: true, blockedArm: 'none', whichWayStrength: 0 },
    prediction: {
      question: 'A single photon splits 50/50 at BS1, travels both arms, and recombines at BS2 (with φ = 0°). Where does it land?',
      options: [
        { id: '5050', label: '50% D0 and 50% D1', isCorrect: false },
        { id: 'd0', label: '100% D0 (never D1!)', isCorrect: true },
        { id: 'd1', label: '100% D1', isCorrect: false },
      ],
      reveal: 'Even though each photon acts like a single particle, its two probability waves interfere — adding up completely at D0 (100%) and cancelling to zero at D1!',
    },
  },
  {
    id: 'phase-flip',
    name: '2. Phase Flip (φ = 180°)',
    badge: 'Z-Gate Link',
    config: { phaseDeg: 180, bs2Present: true, blockedArm: 'none', whichWayStrength: 0 },
    prediction: {
      question: 'We slide a thin glass plate into the upper arm to shift phase by 180° (π). What happens to the output?',
      options: [
        { id: 'same', label: 'Still 100% D0', isCorrect: false },
        { id: 'flip', label: 'Flips completely to 100% D1!', isCorrect: true },
        { id: 'random', label: 'Becomes 50% / 50%', isCorrect: false },
      ],
      reveal: 'Changing the invisible phase inside ONE arm flips constructive and destructive interference — every photon switches from D0 to D1! That is exactly what a Z gate does in a quantum circuit.',
    },
  },
  {
    id: 'which-way',
    name: '3. Which-Way Paradox',
    badge: 'Flagship',
    config: { phaseDeg: 0, bs2Present: true, blockedArm: 'none', whichWayStrength: 1 },
    prediction: {
      question: 'Before, 0% of photons hit D1. Now we peek at the upper arm with a Which-Way Sensor. What happens to D1?',
      options: [
        { id: 'zero', label: 'D1 stays at 0%', isCorrect: false },
        { id: 'half', label: 'D1 jumps to 50%!', isCorrect: true },
        { id: 'all', label: 'D1 becomes 100%', isCorrect: false },
      ],
      reveal: 'The quantum observer effect! The instant you gain which-path information, interference vanishes completely — photons snap back to 50% D0 / 50% D1, and the phase dial φ stops working.',
    },
  },
  {
    id: 'blocked',
    name: '4. Block One Arm',
    badge: 'Intuition Test',
    config: { phaseDeg: 0, bs2Present: true, blockedArm: 'upper', whichWayStrength: 0 },
    prediction: {
      question: 'Wait — if we physically BLOCK the upper arm, can photons now reach the previously "forbidden" detector D1?',
      options: [
        { id: 'never', label: 'No, fewer photons means D1 stays 0%', isCorrect: false },
        { id: 'yes', label: 'Yes! D1 lights up (25% of emitted)', isCorrect: true },
      ],
      reveal: 'Blocking one path removes the cancelling wave! So D1 actually turns ON — proving the photon really needed both paths open to cancel at D1.',
    },
  },
];
