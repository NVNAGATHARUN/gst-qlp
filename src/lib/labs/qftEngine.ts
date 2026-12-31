/**
 * qftEngine.ts — Exact Quantum Fourier Transform (QFT) & Inverse QFT engine.
 *
 * For input basis state |x⟩ on n qubits (N = 2^n):
 *   QFT|x⟩ = (1/√N) Σ_{k=0}^{N-1} exp(2π i x k / N) |k⟩
 *
 * Every output bin has identical magnitude 1/√N, so 100% of the information
 * lives in the winding phase φ_k = 2π x k / N.
 */

export interface QftBin {
  k: number;
  bits: string;
  re: number;
  im: number;
  magnitude: number;
  prob: number;
  phaseRad: number; // [0, 2π)
  phaseDeg: number; // [0, 360)
}

export interface QftResult {
  nQubits: number;
  N: number;
  inputX: number;
  inputBits: string;
  inverseApplied: boolean;
  bins: QftBin[];
  roundTripFidelity: number;
  phaseStepDeg: number;
}

const TAU = Math.PI * 2;

export function computeQft(nQubits: number, inputX: number, inverseApplied = false): QftResult {
  const n = Math.max(2, Math.min(4, nQubits));
  const N = 1 << n;
  const x = ((inputX % N) + N) % N;
  const norm = 1 / Math.sqrt(N);

  const qftRe = new Float64Array(N);
  const qftIm = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const theta = (TAU * x * k) / N;
    qftRe[k] = norm * Math.cos(theta);
    qftIm[k] = norm * Math.sin(theta);
  }

  let outRe = qftRe;
  let outIm = qftIm;
  let fidelity = 1;

  if (inverseApplied) {
    outRe = new Float64Array(N);
    outIm = new Float64Array(N);
    for (let j = 0; j < N; j++) {
      let sr = 0;
      let si = 0;
      for (let k = 0; k < N; k++) {
        const theta = (-TAU * j * k) / N;
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        sr += qftRe[k] * c - qftIm[k] * s;
        si += qftRe[k] * s + qftIm[k] * c;
      }
      outRe[j] = norm * sr;
      outIm[j] = norm * si;
    }
    fidelity = outRe[x] * outRe[x] + outIm[x] * outIm[x];
  }

  const bins: QftBin[] = [];
  for (let k = 0; k < N; k++) {
    const re = outRe[k];
    const im = outIm[k];
    const mag = Math.hypot(re, im);
    let ang = Math.atan2(im, re);
    if (ang < 0) ang += TAU;
    bins.push({
      k,
      bits: k.toString(2).padStart(n, '0'),
      re,
      im,
      magnitude: mag,
      prob: mag * mag,
      phaseRad: mag > 1e-6 ? ang : 0,
      phaseDeg: mag > 1e-6 ? (ang * 180) / Math.PI : 0,
    });
  }

  return {
    nQubits: n,
    N,
    inputX: x,
    inputBits: x.toString(2).padStart(n, '0'),
    inverseApplied,
    bins,
    roundTripFidelity: fidelity,
    phaseStepDeg: (360 * x) / N,
  };
}

export function buildQftQasm(nQubits: number, inputX: number, inverseApplied = false): string {
  const n = Math.max(2, Math.min(4, nQubits));
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    `qubit[${n}] q;`,
    `bit[${n}] c;`,
    '',
    `// Prepare input basis state |${inputX}⟩ = |${inputX.toString(2).padStart(n, '0')}⟩`,
  ];
  for (let i = 0; i < n; i++) {
    if ((inputX >> i) & 1) lines.push(`x q[${i}];`);
  }
  lines.push('', '// Forward QFT');
  for (let j = n - 1; j >= 0; j--) {
    lines.push(`h q[${j}];`);
    for (let k = j - 1; k >= 0; k--) {
      const angle = Math.PI / (1 << (j - k));
      lines.push(`cp(${angle.toFixed(4)}) q[${k}], q[${j}];`);
    }
  }
  if (inverseApplied) {
    lines.push('', '// Inverse QFT (recovers |x⟩ exactly)');
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < j; k++) {
        const angle = -Math.PI / (1 << (j - k));
        lines.push(`cp(${angle.toFixed(4)}) q[${k}], q[${j}];`);
      }
      lines.push(`h q[${j}];`);
    }
  }
  lines.push('', 'c = measure q;');
  return lines.join('\n');
}
