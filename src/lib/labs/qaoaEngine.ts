/**
 * qaoaEngine.ts — Exact p=1 QAOA Max-Cut statevector engine for Q-Immerse.
 *
 * Computes the EXACT quantum evolution:
 *   |ψ(γ, β)⟩ = exp(-i β H_M) · exp(-i γ H_C) |+⟩^{⊗n}
 * where:
 *   H_C = Σ_{(u,v)∈E} ½(I - Z_u Z_v)   (counts edges cut between 0 and 1 partitions)
 *   H_M = Σ_i X_i                      (transverse-field mixer)
 *
 * Zero approximations — exact complex amplitude evolution over all 2^n bitstrings.
 */

export type QaoaGraphId = 'triangle_3' | 'cycle_4' | 'star_4' | 'ap_grid_4';

export interface QaoaNode {
  id: number;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface QaoaGraphDef {
  id: QaoaGraphId;
  name: string;
  context: string;
  n: number;
  nodes: QaoaNode[];
  edges: [number, number][];
  maxCut: number;
}

export const QAOA_GRAPHS: QaoaGraphDef[] = [
  {
    id: 'triangle_3',
    name: 'Triangle (K₃)',
    context: '3-node frustrated conflict graph — impossible to cut all 3 edges at once.',
    n: 3,
    nodes: [
      { id: 0, label: 'q0', x: 0, y: 1.05, z: 0 },
      { id: 1, label: 'q1', x: -1.1, y: -0.75, z: 0 },
      { id: 2, label: 'q2', x: 1.1, y: -0.75, z: 0 },
    ],
    edges: [[0, 1], [1, 2], [0, 2]],
    maxCut: 2,
  },
  {
    id: 'cycle_4',
    name: 'Cycle Ring (C₄)',
    context: '4-node ring — alternating partition {0,2} vs {1,3} cuts all 4 edges.',
    n: 4,
    nodes: [
      { id: 0, label: 'q0', x: -1.05, y: 0.9, z: 0.2 },
      { id: 1, label: 'q1', x: 1.05, y: 0.9, z: -0.2 },
      { id: 2, label: 'q2', x: 1.05, y: -0.9, z: 0.2 },
      { id: 3, label: 'q3', x: -1.05, y: -0.9, z: -0.2 },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0]],
    maxCut: 4,
  },
  {
    id: 'star_4',
    name: 'Hospital Hub (S₄)',
    context: 'Central triage hub (q0) serving 3 wards — isolating hub satisfies all 3 links.',
    n: 4,
    nodes: [
      { id: 0, label: 'Hub', x: 0, y: 0.15, z: 0.35 },
      { id: 1, label: 'ICU', x: -1.25, y: 0.85, z: -0.2 },
      { id: 2, label: 'ER', x: 1.25, y: 0.85, z: -0.2 },
      { id: 3, label: 'OT', x: 0, y: -1.15, z: -0.2 },
    ],
    edges: [[0, 1], [0, 2], [0, 3]],
    maxCut: 3,
  },
  {
    id: 'ap_grid_4',
    name: 'AP Grid (Diamond)',
    context: '4-substation coastal grid partitioning problem (inspired by QAIC Energy track).',
    n: 4,
    nodes: [
      { id: 0, label: 'S0', x: 0, y: 1.15, z: 0.15 },
      { id: 1, label: 'S1', x: -1.2, y: 0, z: 0 },
      { id: 2, label: 'S2', x: 1.2, y: 0, z: 0 },
      { id: 3, label: 'S3', x: 0, y: -1.15, z: 0.15 },
    ],
    edges: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3]],
    maxCut: 4,
  },
];

export interface QaoaParams {
  graphId: QaoaGraphId;
  gamma: number; // 0 .. π
  beta: number;  // 0 .. π/2
}

export interface QaoaBitstringStat {
  index: number;
  bits: string;
  cut: number;
  prob: number;
  isOptimal: boolean;
}

export interface QaoaMetrics {
  graph: QaoaGraphDef;
  expectedCut: number;
  approxRatio: number; // ⟨C⟩ / C_max
  optimalProb: number; // total probability mass on max-cut states
  bestBitstring: QaoaBitstringStat;
  distribution: QaoaBitstringStat[];
}

export function getGraph(id: QaoaGraphId): QaoaGraphDef {
  return QAOA_GRAPHS.find((g) => g.id === id) ?? QAOA_GRAPHS[0];
}

export function countCut(bitIndex: number, graph: QaoaGraphDef): number {
  let c = 0;
  for (const [u, v] of graph.edges) {
    const bu = (bitIndex >> u) & 1;
    const bv = (bitIndex >> v) & 1;
    if (bu !== bv) c += 1;
  }
  return c;
}

/** Exact p=1 QAOA complex statevector simulator. */
export function simulateQaoa(params: QaoaParams): QaoaMetrics {
  const graph = getGraph(params.graphId);
  const dim = 1 << graph.n;
  const invSqrt = 1 / Math.sqrt(dim);

  // Start in |+⟩^{⊗n} and apply cost unitary exp(-i γ C(z))
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  const cuts = new Uint8Array(dim);

  for (let z = 0; z < dim; z++) {
    const cut = countCut(z, graph);
    cuts[z] = cut;
    const angle = -params.gamma * cut;
    re[z] = invSqrt * Math.cos(angle);
    im[z] = invSqrt * Math.sin(angle);
  }

  // Apply mixer unitary ∏_j exp(-i β X_j) = ∏_j (cos β I - i sin β X_j)
  const cb = Math.cos(params.beta);
  const sb = Math.sin(params.beta);

  for (let q = 0; q < graph.n; q++) {
    const bit = 1 << q;
    for (let z = 0; z < dim; z++) {
      if ((z & bit) !== 0) continue;
      const z2 = z | bit;
      const r0 = re[z];
      const i0 = im[z];
      const r1 = re[z2];
      const i1 = im[z2];

      // (cb*r0 + sb*i1) + i*(cb*i0 - sb*r1)
      re[z] = cb * r0 + sb * i1;
      im[z] = cb * i0 - sb * r1;
      re[z2] = cb * r1 + sb * i0;
      im[z2] = cb * i1 - sb * r0;
    }
  }

  let expectedCut = 0;
  let optimalProb = 0;
  const distribution: QaoaBitstringStat[] = [];

  for (let z = 0; z < dim; z++) {
    const prob = re[z] * re[z] + im[z] * im[z];
    const cut = cuts[z];
    expectedCut += prob * cut;
    const isOptimal = cut === graph.maxCut;
    if (isOptimal) optimalProb += prob;
    distribution.push({
      index: z,
      bits: z.toString(2).padStart(graph.n, '0'),
      cut,
      prob,
      isOptimal,
    });
  }

  const sorted = [...distribution].sort((a, b) => b.prob - a.prob);
  return {
    graph,
    expectedCut,
    approxRatio: graph.maxCut > 0 ? expectedCut / graph.maxCut : 1,
    optimalProb,
    bestBitstring: sorted[0],
    distribution: sorted,
  };
}

/** Exact grid search for optimal p=1 (γ*, β*) maximizing ⟨C⟩. */
export function findOptimalQaoa(graphId: QaoaGraphId): { gamma: number; beta: number; expectedCut: number } {
  let bestG = 0.6;
  let bestB = 0.4;
  let bestE = -1;
  for (let gi = 0; gi <= 36; gi++) {
    const g = (gi / 36) * Math.PI;
    for (let bi = 0; bi <= 24; bi++) {
      const b = (bi / 24) * (Math.PI / 2);
      const res = simulateQaoa({ graphId, gamma: g, beta: b });
      if (res.expectedCut > bestE) {
        bestE = res.expectedCut;
        bestG = g;
        bestB = b;
      }
    }
  }
  return {
    gamma: Number(bestG.toFixed(3)),
    beta: Number(bestB.toFixed(3)),
    expectedCut: bestE,
  };
}

export function buildQaoaQasm(params: QaoaParams): string {
  const g = getGraph(params.graphId);
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    `qubit[${g.n}] q;`,
    `bit[${g.n}] c;`,
    '',
    '// Initial uniform superposition |+>^n',
  ];
  for (let i = 0; i < g.n; i++) lines.push(`h q[${i}];`);
  lines.push('', `// Cost Hamiltonian layer exp(-i * ${params.gamma.toFixed(3)} * H_C)`);
  for (const [u, v] of g.edges) {
    lines.push(`cx q[${u}], q[${v}];`);
    lines.push(`rz(${(params.gamma).toFixed(4)}) q[${v}];`);
    lines.push(`cx q[${u}], q[${v}];`);
  }
  lines.push('', `// Mixer Hamiltonian layer exp(-i * ${params.beta.toFixed(3)} * H_M)`);
  for (let i = 0; i < g.n; i++) {
    lines.push(`rx(${(2 * params.beta).toFixed(4)}) q[${i}];`);
  }
  lines.push('', 'c = measure q;');
  return lines.join('\n');
}
