/**
 * Pure TypeScript Jaynes–Cummings Open-System Cavity QED +
 * Photon Polarization (Malus's Law) Physics Engine.
 *
 * Models the single-excitation manifold {|e,0⟩, |g,1⟩} under coherent
 * coupling g, atom–cavity detuning Δ, spontaneous decay γ, and mirror leakage κ:
 *   d c_e / dt = -(i Δ/2 + γ/2) c_e - i g c_g
 *   d c_g / dt = -(-i Δ/2 + κ/2) c_g - i g c_e
 *
 * Plus linear output photon polarization θ_p passing through an analyzer θ_a:
 *   T = cos²(θ_p − θ_a)
 */

export interface CavityParams {
  /** Atom–cavity coupling strength g (rad/s, 0.1 .. 2.5). */
  g: number;
  /** Atom–cavity frequency detuning Δ (rad/s, -2.5 .. +2.5). */
  detuning: number;
  /** Atomic spontaneous emission rate γ (0 .. 2.0). */
  gamma: number;
  /** Cavity mirror photon leakage rate κ (0 .. 2.0). */
  kappa: number;
  /** Simulation playback speed (0.25 .. 2.5). */
  speed: number;
  /** Cavity photon linear polarization angle θ_p (degrees 0..180). */
  photonPolDeg: number;
  /** Output polarizer analyzer angle θ_a (degrees 0..180). */
  analyzerDeg: number;
}

export interface CavityState {
  ceRe: number;
  ceIm: number;
  cgRe: number;
  cgIm: number;
  t: number;
}

export interface CavityMetrics {
  /** Excited atom probability |c_e|² (0 photon in cavity). */
  pExcited: number;
  /** Ground atom + 1 cavity photon probability |c_g|². */
  pPhoton: number;
  /** Cumulative dissipated/leaked energy 1 - Pe - Pg1. */
  pLost: number;
  /** Generalized Rabi frequency √(4g² + Δ²). */
  rabiFreq: number;
  /** Max energy fraction transferable under current detuning: 4g²/(4g²+Δ²). */
  maxTransfer: number;
  /** Cooperativity C = 4g² / (κ γ). */
  cooperativity: number;
  /** Strong vs weak coupling regime. */
  regime: 'strong' | 'intermediate' | 'weak';
  /** Malus's law transmission fraction cos²(θ_p − θ_a). */
  malusTransmission: number;
}

export interface CavityPreset {
  id: string;
  name: string;
  badge: string;
  params: CavityParams;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

export function createInitialState(startExcited = true): CavityState {
  return startExcited
    ? { ceRe: 1, ceIm: 0, cgRe: 0, cgIm: 0, t: 0 }
    : { ceRe: 0, ceIm: 0, cgRe: 1, cgIm: 0, t: 0 };
}

/** Derivatives of the effective Schrödinger equation for {|e,0⟩, |g,1⟩}. */
function deriv(
  ceRe: number,
  ceIm: number,
  cgRe: number,
  cgIm: number,
  g: number,
  det: number,
  gamma: number,
  kappa: number
): [number, number, number, number] {
  const hd = det * 0.5;
  const hg = gamma * 0.5;
  const hk = kappa * 0.5;

  // d c_e/dt = -(hg + i hd)(ceRe + i ceIm) - i g (cgRe + i cgIm)
  const dceRe = -hg * ceRe + hd * ceIm + g * cgIm;
  const dceIm = -hg * ceIm - hd * ceRe - g * cgRe;

  // d c_g/dt = -(hk - i hd)(cgRe + i cgIm) - i g (ceRe + i ceIm)
  const dcgRe = -hk * cgRe - hd * cgIm + g * ceIm;
  const dcgIm = -hk * cgIm + hd * cgRe - g * ceRe;

  return [dceRe, dceIm, dcgRe, dcgIm];
}

/** Advance cavity quantum state by dt using 4th-order Runge-Kutta (RK4). */
export function stepCavityState(state: CavityState, params: CavityParams, dt: number): CavityState {
  const { g, detuning, gamma, kappa } = params;
  const k1 = deriv(state.ceRe, state.ceIm, state.cgRe, state.cgIm, g, detuning, gamma, kappa);
  const k2 = deriv(
    state.ceRe + 0.5 * dt * k1[0],
    state.ceIm + 0.5 * dt * k1[1],
    state.cgRe + 0.5 * dt * k1[2],
    state.cgIm + 0.5 * dt * k1[3],
    g, detuning, gamma, kappa
  );
  const k3 = deriv(
    state.ceRe + 0.5 * dt * k2[0],
    state.ceIm + 0.5 * dt * k2[1],
    state.cgRe + 0.5 * dt * k2[2],
    state.cgIm + 0.5 * dt * k2[3],
    g, detuning, gamma, kappa
  );
  const k4 = deriv(
    state.ceRe + dt * k3[0],
    state.ceIm + dt * k3[1],
    state.cgRe + dt * k3[2],
    state.cgIm + dt * k3[3],
    g, detuning, gamma, kappa
  );

  return {
    ceRe: state.ceRe + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    ceIm: state.ceIm + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    cgRe: state.cgRe + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
    cgIm: state.cgIm + (dt / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]),
    t: state.t + dt,
  };
}

/** Malus's Law transmission T = cos²(θ_p − θ_a). */
export function malusTransmission(photonPolDeg: number, analyzerDeg: number): number {
  const rad = ((photonPolDeg - analyzerDeg) * Math.PI) / 180;
  return Math.cos(rad) ** 2;
}

export function computeCavityMetrics(state: CavityState, params: CavityParams): CavityMetrics {
  const pExcited = Math.max(0, Math.min(1, state.ceRe * state.ceRe + state.ceIm * state.ceIm));
  const pPhoton = Math.max(0, Math.min(1, state.cgRe * state.cgRe + state.cgIm * state.cgIm));
  const pLost = Math.max(0, Math.min(1, 1 - pExcited - pPhoton));

  const rabiFreq = Math.sqrt(4 * params.g * params.g + params.detuning * params.detuning);
  const maxTransfer = (4 * params.g * params.g) / Math.max(1e-6, 4 * params.g * params.g + params.detuning * params.detuning);

  const denom = Math.max(1e-4, params.kappa * params.gamma);
  const cooperativity = (4 * params.g * params.g) / denom;

  let regime: CavityMetrics['regime'] = 'intermediate';
  if (params.g > (params.gamma + params.kappa) * 0.55) regime = 'strong';
  else if (params.g < (params.gamma + params.kappa) * 0.35) regime = 'weak';

  return {
    pExcited,
    pPhoton,
    pLost,
    rabiFreq,
    maxTransfer,
    cooperativity,
    regime,
    malusTransmission: malusTransmission(params.photonPolDeg, params.analyzerDeg),
  };
}

export function polarizationLabel(deg: number): string {
  const norm = ((Math.round(deg) % 180) + 180) % 180;
  if (norm === 0) return 'H (0°)';
  if (norm === 45) return 'D (45°)';
  if (norm === 90) return 'V (90°)';
  if (norm === 135) return 'A (135°)';
  return `${norm}°`;
}

export const CAVITY_PRESETS: CavityPreset[] = [
  {
    id: 'strong',
    name: '1. Strong Coupling',
    badge: 'Rabi Swaps',
    params: { g: 1.4, detuning: 0, gamma: 0.04, kappa: 0.05, speed: 1.0, photonPolDeg: 0, analyzerDeg: 0 },
    prediction: {
      question: 'When mirror coupling g is much larger than leakage (κ, γ), what happens to a single photon?',
      options: [
        { id: 'escape', label: 'It leaks out immediately', isCorrect: false },
        { id: 'swap', label: 'Atom & photon swap energy back and forth!', isCorrect: true },
      ],
      reveal: 'In the Strong Coupling regime, the photon is re-absorbed before it can escape — producing coherent Vacuum Rabi Oscillations between |e,0⟩ and |g,1⟩!',
    },
  },
  {
    id: 'weak',
    name: '2. Weak / Leaky Cavity',
    badge: 'Purcell Decay',
    params: { g: 0.5, detuning: 0, gamma: 0.2, kappa: 1.6, speed: 1.0, photonPolDeg: 0, analyzerDeg: 0 },
    prediction: {
      question: 'Now make the mirrors very leaky (κ = 1.6 > g = 0.5). Does energy bounce back?',
      options: [
        { id: 'still', label: 'Yes, same Rabi swaps', isCorrect: false },
        { id: 'decay', label: 'No — the photon escapes before re-absorption!', isCorrect: true },
      ],
      reveal: 'In the Weak Coupling (Purcell) regime, the photon leaks out faster than the atom can pull it back, destroying the oscillations!',
    },
  },
  {
    id: 'detuned',
    name: '3. Detuned Mirrors (Δ=2)',
    badge: 'Resonance',
    params: { g: 1.0, detuning: 2.0, gamma: 0.04, kappa: 0.04, speed: 1.0, photonPolDeg: 45, analyzerDeg: 45 },
    prediction: {
      question: 'We move the right mirror slightly out of resonance (Δ = 2.0). Can the atom still transfer 100% of its energy?',
      options: [
        { id: 'yes', label: 'Yes, still reaches 100%', isCorrect: false },
        { id: 'partial', label: 'No — transfer caps at only 50%!', isCorrect: true },
      ],
      reveal: 'Energy transfer obeys 4g² / (4g² + Δ²). At g=1 and Δ=2, at most 50% ever converts to a cavity photon — and oscillations speed up to Ω = √(4g² + Δ²)!',
    },
  },
  {
    id: 'crossed-pol',
    name: '4. Crossed Polarizer (90°)',
    badge: 'Malus Law',
    params: { g: 1.3, detuning: 0, gamma: 0.04, kappa: 0.35, speed: 1.0, photonPolDeg: 0, analyzerDeg: 90 },
    prediction: {
      question: 'Cavity photons leave with Horizontal polarization (0°). We rotate the output polarizer to Vertical (90°). What gets through?',
      options: [
        { id: 'half', label: '50% passes through', isCorrect: false },
        { id: 'zero', label: '0% — completely blocked by Malus’s Law!', isCorrect: true },
      ],
      reveal: 'By Malus’s Law, T = cos²(θ_p − θ_a) = cos²(90°) = 0%! Rotate the analyzer wheel to 45° and 50% passes right back through.',
    },
  },
];
