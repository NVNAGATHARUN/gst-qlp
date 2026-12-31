/**
 * ecosystemData.ts — Verified mapping of Q-Immerse labs to:
 *   1. Amaravati Quantum Valley (AQV) / QAIC real-world problem sectors
 *   2. AICTE Minor Degree in Quantum Technologies & NQM 46 UG Teaching Labs outcomes
 *   3. Bilingual English ↔ Telugu quantum computing glossary
 */

export interface UseCaseMapping {
  id: string;
  sector: string;
  qaicScale: string;
  problemTitle: string;
  apContext: string;
  qImmerseLab: string;
  labRoute: string;
  algorithm: string;
  badgeColor: string;
  studentOutcome: string;
}

export const QAIC_USE_CASES: UseCaseMapping[] = [
  {
    id: 'uc-qkd-infra',
    sector: 'Cybersecurity & Quantum-Safe',
    qaicScale: '57 QAIC projects',
    problemTitle: 'Quantum-Safe Grid & Telecom Links',
    apContext:
      'Protecting power substations, state data centers, and emergency communications against future "harvest now, decrypt later" attacks.',
    qImmerseLab: 'BB84 QKD 3D',
    labRoute: '/experiments/bb84',
    algorithm: 'BB84 Protocol & No-Cloning',
    badgeColor: '#22d3ee',
    studentOutcome: 'Simulate eavesdropping, trigger the 25% QBER alarm, and contrast QKD with Post-Quantum Cryptography (PQC).',
  },
  {
    id: 'uc-health-ops',
    sector: 'Healthcare & Life Sciences',
    qaicScale: '53 QAIC projects',
    problemTitle: 'Hospital Operations & Resource Scheduling',
    apContext:
      'Optimizing operating-theatre slots, nurse rosters, and diagnostic scanner allocation across district hospitals (a real GPREC QAIC study topic).',
    qImmerseLab: 'QAOA 3D Graph Optimizer',
    labRoute: '/experiments/qaoa',
    algorithm: 'QAOA (Max-Cut / QUBO)',
    badgeColor: '#10b981',
    studentOutcome: 'Model conflicting shift/slot constraints as a graph and tune (γ, β) layers to maximize satisfied constraints.',
  },
  {
    id: 'uc-energy-grid',
    sector: 'Energy & Power Systems',
    qaicScale: '21 QAIC projects',
    problemTitle: 'Cyclone Grid Resilience & Restoration',
    apContext:
      'Computing fast fault-isolation and load-rebalancing topologies after severe coastal cyclones across Andhra Pradesh.',
    qImmerseLab: 'QAOA 3D Graph Optimizer',
    labRoute: '/experiments/qaoa',
    algorithm: 'Combinatorial QAOA',
    badgeColor: '#f59e0b',
    studentOutcome: 'Visualize substation partitions in 3D and compare quantum approximation ratios against optimal classical cuts.',
  },
  {
    id: 'uc-pharma-vqe',
    sector: 'Pharmaceuticals & Drug Discovery',
    qaicScale: '9 QAIC projects',
    problemTitle: 'Molecular Ground-State Energy Intuition',
    apContext:
      'Preparing future computational chemists and B.Tech students for hybrid molecular simulation pipelines at AQV & research hubs.',
    qImmerseLab: 'VQE Energy Landscape 3D',
    labRoute: '/experiments/vqe',
    algorithm: 'Variational Quantum Eigensolver',
    badgeColor: '#f59e0b',
    studentOutcome: 'Sweep bond length R, minimize ⟨ψ(θ)|H|ψ(θ)⟩ downhill, and inspect shot-noise limits on NISQ hardware.',
  },
  {
    id: 'uc-sensing-optics',
    sector: 'Metrology & Quantum Sensing',
    qaicScale: 'NQM Core Pillar',
    problemTitle: 'Interferometric Phase Precision',
    apContext:
      'Understanding how tiny optical phase shifts power precision sensing, quantum LiDAR, and photonic testing benches.',
    qImmerseLab: 'Mach–Zehnder & Double-Slit 3D',
    labRoute: '/experiments/mach-zehnder',
    algorithm: 'Interference & Wave–Particle Duality',
    badgeColor: '#60a5fa',
    studentOutcome: 'Dial phase φ to measure P(D₀) = cos²(φ/2) and verify how which-path detection destroys fringe visibility.',
  },
  {
    id: 'uc-shor-qft',
    sector: 'Education, Skilling & Crypto',
    qaicScale: '24 QAIC projects',
    problemTitle: 'Quantum Fourier Period Finding & RSA Risk',
    apContext:
      'Building deep intuition for why phase-encoded Fourier transforms underpin Shor’s algorithm and drive PQC migration.',
    qImmerseLab: 'QFT 3D Phase Wheel',
    labRoute: '/experiments/qft',
    algorithm: 'Quantum Fourier Transform (n = 2–4)',
    badgeColor: '#a78bfa',
    studentOutcome: 'Observe phase winding frequencies directly in 3D and run exact QFT⁻¹ reconstruction back to |x⟩.',
  },
];

export interface AicteAlignmentRow {
  labNum: string;
  title: string;
  route: string;
  aicteUnit: string;
  nqmPillar: string;
  modelType: 'Exact' | 'Educational';
  keyOutcome: string;
}

export const AICTE_NQM_MATRIX: AicteAlignmentRow[] = [
  { labNum: '01', title: 'Stern–Gerlach 3D', route: '/experiments/stern-gerlach', aicteUnit: 'Unit I · Quantum States & Spin', nqmPillar: 'Computing', modelType: 'Exact', keyOutcome: 'Verify non-commuting sequential measurements [Sx, Sz] ≠ 0.' },
  { labNum: '02', title: 'Mach–Zehnder 3D', route: '/experiments/mach-zehnder', aicteUnit: 'Unit I · Superposition & Phase', nqmPillar: 'Sensing', modelType: 'Exact', keyOutcome: 'Connect relative phase φ to H–Z–H interference.' },
  { labNum: '03', title: 'Double-Slit 3D', route: '/experiments/double-slit', aicteUnit: 'Unit I · Wave–Particle Duality', nqmPillar: 'Sensing', modelType: 'Educational', keyOutcome: 'Contrast classical bullets, coherent waves, and which-slit collapse.' },
  { labNum: '04', title: 'BB84 QKD 3D', route: '/experiments/bb84', aicteUnit: 'Unit IV · Quantum Communication', nqmPillar: 'Communication', modelType: 'Exact', keyOutcome: 'Detect Eve interception via the ~25% sifted QBER threshold.' },
  { labNum: '05', title: 'Cavity QED 3D', route: '/experiments/cavity-qed', aicteUnit: 'Unit II · Light–Matter Coupling', nqmPillar: 'Devices', modelType: 'Educational', keyOutcome: 'Verify Malus’s Law cos²(θ) and strong coupling g ≫ κ, γ.' },
  { labNum: '06', title: 'Bell / CHSH 3D', route: '/experiments/bell-state', aicteUnit: 'Unit III · Entanglement & Nonlocality', nqmPillar: 'Communication', modelType: 'Exact', keyOutcome: 'Exceed the classical CHSH bound S = 2 toward 2√2 ≈ 2.828.' },
  { labNum: '07', title: "Grover's Search 3D", route: '/experiments/grover', aicteUnit: 'Unit III · Quantum Algorithms', nqmPillar: 'Computing', modelType: 'Exact', keyOutcome: 'Measure optimal iterations k ≈ (π/4)√N and over-rotation drop.' },
  { labNum: '08', title: 'Teleportation 3D', route: '/experiments/teleportation', aicteUnit: 'Unit IV · Quantum Protocols', nqmPillar: 'Communication', modelType: 'Exact', keyOutcome: 'Confirm 1.000 corrected fidelity & No-FTL 50/50 marginals.' },
  { labNum: '09', title: 'Noise & Decoherence 3D', route: '/experiments/decoherence', aicteUnit: 'Unit V · NISQ Error Models', nqmPillar: 'Computing', modelType: 'Educational', keyOutcome: 'Enforce T₂ ≤ 2T₁ and distinguish T₁ relaxation from pure dephasing.' },
  { labNum: '10', title: 'VQE Landscape 3D', route: '/experiments/vqe', aicteUnit: 'Unit V · Hybrid Algorithms', nqmPillar: 'Materials', modelType: 'Educational', keyOutcome: 'Minimize H₂ ansatz energy E(θ, φ; R) ≥ E₀ classically.' },
  { labNum: '11', title: 'QAOA 3D Graph Optimizer', route: '/experiments/qaoa', aicteUnit: 'Unit V · Combinatorial Optimization', nqmPillar: 'Computing', modelType: 'Exact', keyOutcome: 'Tune p=1 (γ, β) layers to maximize Max-Cut approximation ratio.' },
  { labNum: '12', title: 'QFT 3D Phase Wheel', route: '/experiments/qft', aicteUnit: 'Unit III · Fourier & Phase Estimation', nqmPillar: 'Computing', modelType: 'Exact', keyOutcome: 'Inspect phase winding 2πxk/N and exact QFT⁻¹ reconstruction.' },
];

export interface BilingualTerm {
  id: string;
  en: string;
  te: string;
  translit: string;
  simpleEn: string;
  simpleTe: string;
}

export const BILINGUAL_GLOSSARY: BilingualTerm[] = [
  { id: 'qubit', en: 'Qubit', te: 'క్యూబిట్ (క్వాంటం బిట్)', translit: 'Kyūbiṭ', simpleEn: 'Basic unit of quantum information that can be in a coherent superposition of |0⟩ and |1⟩.', simpleTe: 'ఒకేసారి |0⟩ మరియు |1⟩ స్థితుల సంయోగాన్ని (సూపర్‌పొజిషన్) కలిగి ఉండే క్వాంటం సమాచార ప్రమాణం.' },
  { id: 'superposition', en: 'Superposition', te: 'సూపర్‌పొజిషన్ (అధిస్థానం)', translit: 'Sūpar-poziṣan', simpleEn: 'A linear combination of basis states with complex amplitudes — not a hidden classical coin.', simpleTe: 'క్లాసికల్ నాణెం లాగా కాకుండా, సంక్లిష్ట ఆంప్లిట్యూడ్‌లతో కూడిన క్వాంటం స్థితుల సంయోగం.' },
  { id: 'entanglement', en: 'Entanglement', te: 'ఎంటాంగిల్‌మెంట్ (క్వాంటం బంధం)', translit: 'Eṇṭāṅgil-meṇṭ', simpleEn: 'Shared non-separable correlation between qubits; measuring one correlates instantaneously with the other.', simpleTe: 'రెండు క్యూబిట్‌ల మధ్య విడదీయలేని సంబంధం; ఒకదానిని కొలిస్తే మరొకదాని ఫలితం అనుసంధానమై ఉంటుంది.' },
  { id: 'phase', en: 'Relative Phase', te: 'సాపేక్ష దశ (రిలేటివ్ ఫేజ్)', translit: 'Sāpēkṣa daśa', simpleEn: 'The angle difference between |0⟩ and |1⟩ amplitudes that drives quantum interference.', simpleTe: '|0⟩ మరియు |1⟩ ఆంప్లిట్యూడ్‌ల మధ్య ఉండే కోణ వ్యత్యాసం — ఇది క్వాంటం ఇంటర్‌ఫెరెన్స్‌ను నడుపుతుంది.' },
  { id: 'interference', en: 'Interference', te: 'వ్యతికరణం (ఇంటర్‌ఫెరెన్స్)', translit: 'Vyatikaraṇaṁ', simpleEn: 'Amplitudes add constructively for right answers and cancel destructively for wrong ones.', simpleTe: 'సరైన సమాధానాల ఆంప్లిట్యూడ్‌లు కలిసి బలపడతాయి, తప్పు సమాధానాలు రద్దవుతాయి.' },
  { id: 'decoherence', en: 'Decoherence', te: 'డీకోహరెన్స్ (సమన్వయ నష్టం)', translit: 'Ḍīkōharens', simpleEn: 'Loss of fragile quantum phase information due to environmental noise (T₁ and T₂ decay).', simpleTe: 'చుట్టుపక్కల నాయిస్ కారణంగా క్యూబిట్ తన క్వాంటం దశ మరియు స్థితిని కోల్పోవడం.' },
  { id: 'qkd', en: 'Quantum Key Distribution', te: 'క్వాంటం కీ పంపిణీ (QKD)', translit: 'Kwāṇṭaṁ kī paṁpiṇī', simpleEn: 'Sharing secret encryption keys using physics so eavesdroppers inevitably disturb the photons.', simpleTe: 'భౌతిక శాస్త్ర నియమాల ఆధారంగా సురక్షిత కీలను పంచే విధానం; ఎవరైనా గమనిస్తే వెంటనే తెలుస్తుంది.' },
  { id: 'vqe', en: 'Variational Eigensolver (VQE)', te: 'వేరియేషనల్ ఐగెన్‌సాల్వర్', translit: 'Vēriyēṣanal aigensālvar', simpleEn: 'Hybrid quantum–classical loop minimizing molecular energy ⟨ψ(θ)|H|ψ(θ)⟩.', simpleTe: 'అణువుల కనిష్ట శక్తిని కనుగొనడానికి క్వాంటం మరియు క్లాసికల్ కంప్యూటర్లను కలిపి వాడే అల్గారిథమ్.' },
  { id: 'cryostat', en: 'Dilution Refrigerator', te: 'డైల్యూషన్ రిఫ్రిజిరేటర్', translit: 'Ḍailyūṣan riphrijirēṭar', simpleEn: 'Chandelier cooling superconducting qubits from 300 K down below 15 millikelvin.', simpleTe: 'క్వాంటం చిప్‌ను 300 K నుండి 15 మిల్లీకెల్విన్ కంటే తక్కువ ఉష్ణోగ్రతకు చల్లబరిచే పరికరం.' },
  { id: 'no-cloning', en: 'No-Cloning Theorem', te: 'నో-క్లోనింగ్ సిద్ధాంతం', translit: 'Nō-klōniṅg siddhāntaṁ', simpleEn: 'Unknown quantum states cannot be copied perfectly due to linearity of quantum mechanics.', simpleTe: 'తెలియని క్వాంటం స్థితిని ఖచ్చితంగా కాపీ (క్లోన్) చేయడం అసాధ్యం.' },
];
