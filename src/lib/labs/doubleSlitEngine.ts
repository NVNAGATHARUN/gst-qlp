/**
 * Pure TypeScript Fraunhofer Double-Slit & Wave-Particle Duality Engine
 * for Q-Immerse's 3D Tinkercad-style Virtual Quantum Lab.
 *
 * Zero React or Three.js dependencies so every interference pattern,
 * single-slit envelope, and decoherence transition can be unit-tested.
 */

export type DSMode = 'quantum-particles' | 'waves' | 'classical-bullets';
export type SlitOpenMode = 'both' | 'left' | 'right';
export type ParticleKind = 'electrons' | 'photons';

export interface DSConfig {
  mode: DSMode;
  slitMode: SlitOpenMode;
  /** Center-to-center slit separation in scaled micrometers (1.2 .. 4.8). */
  slitSeparation: number;
  /** Width of each individual slit opening in scaled micrometers (0.3 .. 1.3). */
  slitWidth: number;
  /** Visible spectrum wavelength in nanometers (400 .. 680). */
  wavelengthNm: number;
  /**
   * Which-slit detector strength:
   *   0 = OFF (full quantum interference, visibility V = 1)
   *   1 = FULL observation (complete decoherence, V = 0, stripes vanish!)
   */
  detectorStrength: number;
  particleKind: ParticleKind;
}

export interface DSAnalysis {
  /** Fringe visibility V = 1 - detectorStrength when both slits open. */
  visibility: number;
  /** Whether true two-slit interference stripes are physically active. */
  isInterfering: boolean;
  /** Peak-to-center contrast summary string. */
  regimeLabel: string;
  /** Plain-English explanation of the current configuration. */
  explanation: string;
  /** Approximate spacing between adjacent bright fringes (scaled units). */
  fringeSpacing: number;
  /** Hex color representing the current wavelength. */
  colorHex: string;
  /** RGB tuple 0..1 for GLSL shader uniforms. */
  colorRgb: [number, number, number];
}

export interface DSPreset {
  id: string;
  name: string;
  badge: string;
  config: DSConfig;
  prediction?: {
    question: string;
    options: { id: string; label: string; isCorrect: boolean }[];
    reveal: string;
  };
}

/** Smooth perceptual mapping from wavelength (400–680 nm) to visible sRGB color. */
export function wavelengthToRgb(nm: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;

  if (nm < 440) {
    r = -(nm - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (nm < 490) {
    r = 0;
    g = (nm - 440) / (490 - 440);
    b = 1;
  } else if (nm < 510) {
    r = 0;
    g = 1;
    b = -(nm - 510) / (510 - 490);
  } else if (nm < 580) {
    r = (nm - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (nm < 645) {
    r = 1;
    g = -(nm - 645) / (645 - 580);
    b = 0;
  } else {
    r = 1;
    g = 0;
    b = 0;
  }

  // Boost dark violet/red slightly so beams glow attractively on dark optical tables
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return [clamp(r * 0.92 + 0.08), clamp(g * 0.92 + 0.08), clamp(b * 0.92 + 0.08)];
}

export function wavelengthToHex(nm: number): string {
  const [r, g, b] = wavelengthToRgb(nm);
  const h = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function sinc(x: number): number {
  if (Math.abs(x) < 1e-6) return 1;
  return Math.sin(x) / x;
}

/** Normalized screen position mapping: yNorm in [-1, 1] -> screen sinθ scale. */
const SCREEN_ANGLE_SCALE = 1.15;

/**
 * Computes relative intensity I(yNorm) ∈ [0, 1] on the detector wall
 * for the active mode, slit state, geometry, wavelength, and observer strength.
 */
export function intensityAt(yNorm: number, config: DSConfig): number {
  const d = config.slitSeparation;
  const a = config.slitWidth;
  // Convert 400..680nm into scaled simulation wavelength (0.38..0.82)
  const lambda = 0.38 + ((config.wavelengthNm - 400) / 280) * 0.44;

  // Classical macroscopic bullets: two crisp Gaussian spots behind the open slits
  if (config.mode === 'classical-bullets') {
    const slitOffset = Math.min(0.62, d * 0.145);
    const sigma = Math.max(0.065, a * 0.095);
    const gLeft = Math.exp(-0.5 * ((yNorm + slitOffset) / sigma) ** 2);
    const gRight = Math.exp(-0.5 * ((yNorm - slitOffset) / sigma) ** 2);
    if (config.slitMode === 'left') return gLeft;
    if (config.slitMode === 'right') return gRight;
    return Math.max(0, Math.min(1, 0.5 * (gLeft + gRight) * 1.65));
  }

  // Single-slit Fraunhofer envelope shifted slightly for closed-slit intuition
  if (config.slitMode === 'left' || config.slitMode === 'right') {
    const shift = config.slitMode === 'left' ? -d * 0.06 : d * 0.06;
    const sinTheta = (yNorm - shift) * SCREEN_ANGLE_SCALE;
    const u = (Math.PI * a * sinTheta) / lambda;
    const env = sinc(u);
    return env * env;
  }

  // Both slits open: exact continuous partial-coherence interference
  const sinTheta = yNorm * SCREEN_ANGLE_SCALE;
  const u = (Math.PI * a * sinTheta) / lambda;
  const phi = (Math.PI * d * sinTheta) / lambda;
  const envelope = sinc(u) ** 2;
  const V = config.mode === 'waves' ? 1 : Math.max(0, Math.min(1, 1 - config.detectorStrength));
  return envelope * 0.5 * (1 + V * Math.cos(2 * phi));
}

/**
 * Returns the classical incoherent sum I_left + I_right (normalized)
 * so learners can visually compare "Both Open" against "Left + Right"!
 */
export function classicalSumAt(yNorm: number, config: DSConfig): number {
  const left = intensityAt(yNorm, { ...config, slitMode: 'left', mode: 'quantum-particles' });
  const right = intensityAt(yNorm, { ...config, slitMode: 'right', mode: 'quantum-particles' });
  return 0.5 * (left + right);
}

/** Generates a normalized probability density curve across the detector screen. */
export function computeIntensityCurve(
  config: DSConfig,
  samples = 121
): Array<{ y: number; intensity: number; classicalSum: number }> {
  const pts: Array<{ y: number; intensity: number; classicalSum: number }> = [];
  for (let i = 0; i < samples; i++) {
    const y = -1 + (2 * i) / (samples - 1);
    pts.push({
      y,
      intensity: intensityAt(y, config),
      classicalSum: classicalSumAt(y, config),
    });
  }
  return pts;
}

/** Computes summary physics metrics & plain-English explanation. */
export function analyzeDoubleSlit(config: DSConfig): DSAnalysis {
  const colorRgb = wavelengthToRgb(config.wavelengthNm);
  const colorHex = wavelengthToHex(config.wavelengthNm);
  const lambda = 0.38 + ((config.wavelengthNm - 400) / 280) * 0.44;
  const fringeSpacing = lambda / Math.max(0.5, config.slitSeparation);

  if (config.mode === 'classical-bullets') {
    return {
      visibility: 0,
      isInterfering: false,
      regimeLabel: 'Classical Bullets',
      explanation:
        'Macroscopic bullets travel in straight lines through either the left or right slit, piling into two bands directly behind the openings — zero interference.',
      fringeSpacing: 0,
      colorHex: '#fbbf24',
      colorRgb: [0.98, 0.75, 0.14],
    };
  }

  if (config.slitMode !== 'both') {
    return {
      visibility: 0,
      isInterfering: false,
      regimeLabel: `Single Slit (${config.slitMode === 'left' ? 'Left' : 'Right'} Open)`,
      explanation:
        `With only the ${config.slitMode} slit open, there is no second path to interfere with — particles spread into one wide central diffraction band.`,
      fringeSpacing,
      colorHex,
      colorRgb,
    };
  }

  if (config.mode === 'waves') {
    return {
      visibility: 1,
      isInterfering: true,
      regimeLabel: 'Coherent Wave Interference',
      explanation:
        'Continuous wave ripples emerge from both slits at the same frequency. Crests meeting crests add up into bright stripes; crests meeting troughs cancel into dark nodes!',
      fringeSpacing,
      colorHex,
      colorRgb,
    };
  }

  const V = Math.max(0, Math.min(1, 1 - config.detectorStrength));
  if (config.detectorStrength >= 0.99) {
    return {
      visibility: 0,
      isInterfering: false,
      regimeLabel: 'Which-Slit Collapse',
      explanation:
        'The slit detector reveals which opening each particle passed through. Knowing the path erases interference — the stripes collapse into a smooth two-slit sum!',
      fringeSpacing,
      colorHex,
      colorRgb,
    };
  }

  if (config.detectorStrength > 0.04) {
    return {
      visibility: V,
      isInterfering: true,
      regimeLabel: `Partial Observation (V=${V.toFixed(2)})`,
      explanation:
        `The detector gathers ${Math.round(config.detectorStrength * 100)}% path information, washing out the dark nodes and reducing stripe contrast to ${Math.round(V * 100)}%.`,
      fringeSpacing,
      colorHex,
      colorRgb,
    };
  }

  return {
    visibility: 1,
    isInterfering: true,
    regimeLabel: 'Quantum Interference Stripes',
    explanation:
      `Even fired ONE AT A TIME, each ${config.particleKind === 'electrons' ? 'electron' : 'photon'} interferes with itself across both slits — slowly painting bright and dark stripes on the screen!`,
    fringeSpacing,
    colorHex,
    colorRgb,
  };
}

export interface ScreenHitSample {
  /** Normalized horizontal landing spot across the detector plate (-1 .. +1). */
  yNorm: number;
  /** Which slit the particle is tagged to if a detector or bullet mode applies. */
  slit: 'left' | 'right';
  /** True if the which-slit detector clicked on this particle. */
  detectedAtSlit: boolean;
}

/** Exact rejection sampler from the analytical Fraunhofer / Bullet distribution. */
export function sampleScreenHit(config: DSConfig): ScreenHitSample {
  let yNorm = 0;
  for (let tries = 0; tries < 60; tries++) {
    const candidate = Math.random() * 2 - 1;
    const p = intensityAt(candidate, config);
    if (Math.random() <= p) {
      yNorm = candidate;
      break;
    }
  }
  const slit: 'left' | 'right' =
    config.slitMode === 'left'
      ? 'left'
      : config.slitMode === 'right'
        ? 'right'
        : Math.random() < 0.5
          ? 'left'
          : 'right';
  const detectedAtSlit =
    config.mode === 'quantum-particles' &&
    config.slitMode === 'both' &&
    Math.random() < config.detectorStrength;

  return { yNorm, slit, detectedAtSlit };
}

export const DS_PRESETS: DSPreset[] = [
  {
    id: 'quantum-build',
    name: '1. Quantum Particles',
    badge: 'Flagship',
    config: {
      mode: 'quantum-particles',
      slitMode: 'both',
      slitSeparation: 2.6,
      slitWidth: 0.6,
      wavelengthNm: 495,
      detectorStrength: 0,
      particleKind: 'electrons',
    },
    prediction: {
      question: 'We fire electrons ONE AT A TIME through two open slits (no detector). After 300 hits, what pattern builds up?',
      options: [
        { id: 'two', label: 'Two neat bands directly behind the slits', isCorrect: false },
        { id: 'stripes', label: 'Many alternating bright & dark stripes!', isCorrect: true },
        { id: 'random', label: 'A completely flat uniform spread', isCorrect: false },
      ],
      reveal: 'The deepest mystery of quantum physics! Each single electron arrives as one tiny dot, yet over time the dots accumulate into wave-like interference stripes — because its probability wave travels through BOTH slits.',
    },
  },
  {
    id: 'watch-slit',
    name: '2. Turn On Detector',
    badge: 'Observer Effect',
    config: {
      mode: 'quantum-particles',
      slitMode: 'both',
      slitSeparation: 2.6,
      slitWidth: 0.6,
      wavelengthNm: 495,
      detectorStrength: 1,
      particleKind: 'electrons',
    },
    prediction: {
      question: 'We turn ON a laser sensor at the slits to see WHICH slit each electron uses. What happens to the stripes?',
      options: [
        { id: 'same', label: 'Stripes stay exactly the same', isCorrect: false },
        { id: 'vanish', label: 'Stripes vanish into one smooth mound!', isCorrect: true },
      ],
      reveal: 'The moment you learn which slit the electron passed through, the interference term vanishes completely — leaving only the smooth classical sum of the left and right single-slit envelopes!',
    },
  },
  {
    id: 'bullets',
    name: '3. Classical Bullets',
    badge: 'Compare',
    config: {
      mode: 'classical-bullets',
      slitMode: 'both',
      slitSeparation: 2.6,
      slitWidth: 0.6,
      wavelengthNm: 585,
      detectorStrength: 0,
      particleKind: 'electrons',
    },
    prediction: {
      question: 'Unlike quantum electrons, where do solid classical bullets land after passing through two slits?',
      options: [
        { id: 'bands', label: 'Two solid bands behind each slit', isCorrect: true },
        { id: 'fringes', label: 'Alternating interference stripes', isCorrect: false },
      ],
      reveal: 'Solid bullets never interfere — they simply add together into two peaks lined up behind the left and right openings. Compare this straight to Preset #1!',
    },
  },
  {
    id: 'single-slit',
    name: '4. Close One Slit',
    badge: 'Feynman Test',
    config: {
      mode: 'quantum-particles',
      slitMode: 'left',
      slitSeparation: 2.6,
      slitWidth: 0.6,
      wavelengthNm: 635,
      detectorStrength: 0,
      particleKind: 'photons',
    },
    prediction: {
      question: 'With the RIGHT slit shut, what appears on the screen when only the LEFT slit is open?',
      options: [
        { id: 'stripes', label: 'The same narrow interference stripes', isCorrect: false },
        { id: 'spread', label: 'One broad central diffraction band', isCorrect: true },
      ],
      reveal: 'One slit produces pure single-slit diffraction (no fine interference stripes). Opening the second slit creates places where the probability actually DROPS TO ZERO — something classical particles can never do!',
    },
  },
];
