/**
 * Pure TypeScript BB84 Quantum Key Distribution (QKD) protocol engine
 * for Q-Immerse's 3D Tinkercad-style Virtual Quantum Lab.
 *
 * Zero React or Three.js dependencies so every eavesdropper collapse,
 * sifting step, and theoretical QBER bound can be unit-tested independently.
 */

export type Basis = '+' | '×';
export type Bit = 0 | 1;

export interface BB84Config {
  /** Fraction of transmitted photons Eve intercepts and resends (0..1). */
  eveInterceptRate: number;
  /** If true, Alice sends the manual bit/basis chosen by the learner. */
  aliceManual: boolean;
  aliceBit: Bit;
  aliceBasis: Basis;
  /** If true, Bob measures in his manually chosen basis. */
  bobManual: boolean;
  bobBasis: Basis;
}

export interface BB84Round {
  id: number;
  aliceBit: Bit;
  aliceBasis: Basis;
  aliceAngleDeg: number;
  eveIntercepted: boolean;
  eveBasis: Basis | null;
  eveBit: Bit | null;
  eveWrongBasis: boolean;
  /** Polarization angle of the photon entering Bob's analyzer (altered if Eve guessed wrong!). */
  photonAngleToBobDeg: number;
  bobBasis: Basis;
  bobBit: Bit;
  /** True when Alice and Bob picked the same basis (kept for the sifted key). */
  basisMatched: boolean;
  /** True when bases matched AND Eve disturbed the bit so Bob != Alice. */
  isError: boolean;
}

export interface BB84Stats {
  totalSent: number;
  eveCount: number;
  siftedCount: number;
  errorCount: number;
  /** Measured Quantum Bit Error Rate among sifted bits (0..1). */
  measuredQber: number;
  /** Exact theoretical expected QBER = 0.25 * eveInterceptRate. */
  expectedQber: number;
  /** Security status label & flag (11% BB84 teaching abort threshold). */
  status: 'waiting' | 'secure' | 'warning' | 'compromised';
  keyAlice: Bit[];
  keyBob: Bit[];
  errorFlags: boolean[];
}

export interface BB84Preset {
  id: string;
  name: string;
  badge: string;
  config: BB84Config;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

/** Threshold highlighted in BB84 teaching & Shor–Preskill bound (~11%). */
export const QBER_THRESHOLD = 0.11;

/** Converts (basis, bit) to physical linear polarization angle in degrees. */
export function polarizationAngleDeg(basis: Basis, bit: Bit): number {
  if (basis === '+') return bit === 0 ? 0 : 90;
  return bit === 0 ? 45 : 135;
}

export function polarizationSymbol(basis: Basis, bit: Bit): string {
  if (basis === '+') return bit === 0 ? '→' : '↑';
  return bit === 0 ? '↗' : '↖';
}

const randBit = (): Bit => (Math.random() < 0.5 ? 0 : 1);
const randBasis = (): Basis => (Math.random() < 0.5 ? '+' : '×');

/** Simulates one full single-photon BB84 round (Alice → optional Eve → Bob). */
export function simulateBB84Round(id: number, config: BB84Config): BB84Round {
  const aliceBit: Bit = config.aliceManual ? config.aliceBit : randBit();
  const aliceBasis: Basis = config.aliceManual ? config.aliceBasis : randBasis();
  const aliceAngleDeg = polarizationAngleDeg(aliceBasis, aliceBit);

  // Traveling photon state before Eve
  let carrierBit: Bit = aliceBit;
  let carrierBasis: Basis = aliceBasis;

  const eveIntercepted = Math.random() < Math.max(0, Math.min(1, config.eveInterceptRate));
  let eveBasis: Basis | null = null;
  let eveBit: Bit | null = null;
  let eveWrongBasis = false;

  if (eveIntercepted) {
    eveBasis = randBasis();
    if (eveBasis === carrierBasis) {
      eveBit = carrierBit;
    } else {
      // Wrong basis: Eve gets a random result AND re-emits in her wrong basis!
      eveWrongBasis = true;
      eveBit = randBit();
      carrierBit = eveBit;
      carrierBasis = eveBasis;
    }
  }

  const photonAngleToBobDeg = polarizationAngleDeg(carrierBasis, carrierBit);
  const bobBasis: Basis = config.bobManual ? config.bobBasis : randBasis();
  const bobBit: Bit = bobBasis === carrierBasis ? carrierBit : randBit();

  const basisMatched = aliceBasis === bobBasis;
  const isError = basisMatched && aliceBit !== bobBit;

  return {
    id,
    aliceBit,
    aliceBasis,
    aliceAngleDeg,
    eveIntercepted,
    eveBasis,
    eveBit,
    eveWrongBasis,
    photonAngleToBobDeg,
    bobBasis,
    bobBit,
    basisMatched,
    isError,
  };
}

/** Computes aggregate sifted key & QBER security metrics from recorded rounds. */
export function computeBB84Stats(rounds: BB84Round[], config: BB84Config): BB84Stats {
  const totalSent = rounds.length;
  let eveCount = 0;
  let siftedCount = 0;
  let errorCount = 0;
  const keyAlice: Bit[] = [];
  const keyBob: Bit[] = [];
  const errorFlags: boolean[] = [];

  for (const r of rounds) {
    if (r.eveIntercepted) eveCount += 1;
    if (r.basisMatched) {
      siftedCount += 1;
      keyAlice.push(r.aliceBit);
      keyBob.push(r.bobBit);
      errorFlags.push(r.isError);
      if (r.isError) errorCount += 1;
    }
  }

  const measuredQber = siftedCount > 0 ? errorCount / siftedCount : 0;
  const expectedQber = 0.25 * Math.max(0, Math.min(1, config.eveInterceptRate));

  let status: BB84Stats['status'] = 'waiting';
  if (siftedCount >= 4) {
    if (measuredQber > QBER_THRESHOLD) status = 'compromised';
    else if (measuredQber > 0.04) status = 'warning';
    else status = 'secure';
  } else if (siftedCount > 0) {
    status = measuredQber > 0 ? 'warning' : 'secure';
  }

  return {
    totalSent,
    eveCount,
    siftedCount,
    errorCount,
    measuredQber,
    expectedQber,
    status,
    keyAlice,
    keyBob,
    errorFlags,
  };
}

/** Generates an OpenQASM 3 snippet depicting one single-photon BB84 round. */
export function bb84RoundToOpenQASM3(round: BB84Round | null, eveActive: boolean): string {
  const aBit = round?.aliceBit ?? 0;
  const aBasis = round?.aliceBasis ?? '+';
  const bBasis = round?.bobBasis ?? '+';
  const eBasis = round?.eveBasis ?? '×';

  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    '',
    'qubit[1] q;',
    `bit[${eveActive ? 2 : 1}] c;`,
    '',
    `// Alice prepares bit=${aBit} in basis '${aBasis}'`,
  ];
  if (aBit === 1) lines.push('x q[0];');
  if (aBasis === '×') lines.push('h q[0];');

  if (eveActive) {
    lines.push('');
    lines.push(`// Eve intercepts & measures in basis '${eBasis}'`);
    if (eBasis === '×') lines.push('h q[0];');
    lines.push('c[1] = measure q[0];');
    if (eBasis === '×') lines.push('h q[0]; // resends in her basis!');
  }

  lines.push('');
  lines.push(`// Bob measures in basis '${bBasis}'`);
  if (bBasis === '×') lines.push('h q[0];');
  lines.push('c[0] = measure q[0];');

  return lines.join('\n');
}

export const BB84_PRESETS: BB84Preset[] = [
  {
    id: 'secure',
    name: '1. Secure Link (No Eve)',
    badge: 'Safe',
    config: {
      eveInterceptRate: 0,
      aliceManual: false,
      aliceBit: 0,
      aliceBasis: '+',
      bobManual: false,
      bobBasis: '+',
    },
    prediction: {
      question: 'When Alice and Bob pick the SAME basis (and nobody listens in), what is their bit error rate (QBER)?',
      options: [
        { id: 'zero', label: '0% — every sifted bit matches!', isCorrect: true },
        { id: 'quarter', label: '25% random errors', isCorrect: false },
        { id: 'half', label: '50% random errors', isCorrect: false },
      ],
      reveal: 'Without an eavesdropper on an ideal channel, matching bases always yield identical bits (QBER = 0%). Alice and Bob discard mismatched bases publicly and keep a secret key.',
    },
  },
  {
    id: 'eve-full',
    name: '2. Eve Intercepts (100%)',
    badge: 'Flagship',
    config: {
      eveInterceptRate: 1,
      aliceManual: false,
      aliceBit: 1,
      aliceBasis: '×',
      bobManual: false,
      bobBasis: '×',
    },
    prediction: {
      question: 'Eve intercepts EVERY photon, measures it in a random basis, and resends it. What happens to the QBER?',
      options: [
        { id: 'hidden', label: '0% — Eve stays invisible', isCorrect: false },
        { id: '25', label: '~25% errors — Eve is caught!', isCorrect: true },
        { id: '100', label: '100% errors', isCorrect: false },
      ],
      reveal: 'Because of the No-Cloning Theorem, Eve cannot copy unknown photons! She guesses the wrong basis 50% of the time, introducing a 50% chance of flipping Bob’s result → 0.5 × 0.5 = 25% QBER (well above the 11% abort limit)!',
    },
  },
  {
    id: 'eve-half',
    name: '3. Sneaky Eve (50%)',
    badge: 'Threshold Test',
    config: {
      eveInterceptRate: 0.5,
      aliceManual: false,
      aliceBit: 0,
      aliceBasis: '+',
      bobManual: false,
      bobBasis: '+',
    },
    prediction: {
      question: 'What if Eve only intercepts HALF of the photons (50%) to try sneaking under the 11% alarm?',
      options: [
        { id: 'safe', label: 'Stays safely under 11%', isCorrect: false },
        { id: 'caught', label: 'Expect ~12.5% — still crosses 11%!', isCorrect: true },
      ],
      reveal: 'Expected QBER = 0.25 × 50% = 12.5%, which still crosses the 11% security threshold! Quantum mechanics guarantees spying always leaves statistical fingerprints.',
    },
  },
  {
    id: 'manual',
    name: '4. Manual Photon Lab',
    badge: 'Tinkercad Mode',
    config: {
      eveInterceptRate: 1,
      aliceManual: true,
      aliceBit: 1,
      aliceBasis: '+',
      bobManual: true,
      bobBasis: '+',
    },
  },
];
