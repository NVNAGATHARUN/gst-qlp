import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers, ShieldCheck, Sliders, Sparkles } from 'lucide-react';
import { useFlashcards } from '../../providers/FlashcardProvider';

type LabCategory = 'All' | 'Optics & Wave' | 'Spin & Qubits' | 'Entanglement & Crypto' | 'Algorithms & NISQ';

interface LabEntry {
  id: string;
  num: string;
  title: string;
  tag: string;
  category: Exclude<LabCategory, 'All'>;
  desc: string;
  difficulty: 'Beginner' | 'Intermediate';
  concepts: string[];
}

const EXPERIMENTS: LabEntry[] = [
  {
    id: 'stern-gerlach',
    num: '01',
    title: 'Stern–Gerlach 3D',
    tag: '3D Virtual Lab · Spin',
    category: 'Spin & Qubits',
    desc: 'Build a chain of rotatable magnets on a 3D optical rail. Block arms, fire silver atoms, and experience the SG-Z → SG-X → SG-Z quantum surprise.',
    difficulty: 'Beginner',
    concepts: ['Spin Quantization', 'Measurement Collapse', 'Superposition'],
  },
  {
    id: 'mach-zehnder',
    num: '02',
    title: 'Mach–Zehnder 3D',
    tag: '3D Virtual Lab · Optics',
    category: 'Optics & Wave',
    desc: 'Dial optical phase φ on a photorealistic 3D quantum table. Switch between live 3D waves, laser beams, and single photons — then toggle the which-way sensor.',
    difficulty: 'Beginner',
    concepts: ['Wave Interference', 'Phase Flip (Z Gate)', 'Observer Effect'],
  },
  {
    id: 'double-slit',
    num: '03',
    title: 'Double-Slit 3D',
    tag: '3D Wave Tank · Duality',
    category: 'Optics & Wave',
    desc: 'Compare bullets, live GPU ripple waves, and single electrons building interference stripes dot-by-dot. Move the slit jaws and collapse fringes live.',
    difficulty: 'Beginner',
    concepts: ['Wave–Particle Duality', 'Diffraction', 'Which-Slit Collapse'],
  },
  {
    id: 'bb84',
    num: '04',
    title: 'BB84 QKD 3D',
    tag: '3D Optical Fiber · Crypto',
    category: 'Entanglement & Crypto',
    desc: 'Send polarized photons between Alice and Bob across an optical fiber. Drop Eve in the middle in 3D and catch spying via the 25% QBER alarm.',
    difficulty: 'Intermediate',
    concepts: ['No-Cloning Theorem', 'Basis Sifting', 'QBER Security'],
  },
  {
    id: 'cavity-qed',
    num: '05',
    title: 'Cavity QED & Polarization 3D',
    tag: '3D Optical Cavity · Malus',
    category: 'Optics & Wave',
    desc: 'Trap a glowing two-level atom between concave mirrors with a standing wave. Slide detuning Δ, leak photons through a polarizer wheel, and verify Malus’s Law.',
    difficulty: 'Intermediate',
    concepts: ['Rabi Oscillations', 'Malus’s Law', 'Strong Coupling'],
  },
  {
    id: 'bell-state',
    num: '06',
    title: 'Bell / CHSH 3D',
    tag: '3D Entanglement · Nobel 2022',
    category: 'Entanglement & Crypto',
    desc: 'Fire entangled photon pairs from a spinning SPDC crystal linked by wave tethers. Rotate Alice & Bob in 3D and watch S break the classical limit of 2.0.',
    difficulty: 'Intermediate',
    concepts: ['Entanglement', 'CHSH S > 2', 'No-Communication'],
  },
  {
    id: 'grover',
    num: '07',
    title: "Grover's Search 3D",
    tag: '3D Arena · √N Speedup',
    category: 'Algorithms & NISQ',
    desc: 'Watch signed amplitude pillars plunge below zero on Oracle flips and skyrocket during Diffusion. Trigger over-rotation and race classical linear search.',
    difficulty: 'Intermediate',
    concepts: ['Amplitude Amplification', 'Over-Rotation', 'Quadratic Speedup'],
  },
  {
    id: 'teleportation',
    num: '08',
    title: 'Quantum Teleportation 3D',
    tag: '3D Protocol · No-Cloning',
    category: 'Entanglement & Crypto',
    desc: 'Share a Bell pair between Alice & Bob’s 3D Bloch spheres, collapse Alice’s qubit with Bell measurement, send 2 classical bits, and test No-FTL live.',
    difficulty: 'Intermediate',
    concepts: ['No-Cloning', 'Bell Measurement', 'No-FTL Relativity'],
  },
  {
    id: 'decoherence',
    num: '09',
    title: 'Noise & Decoherence 3D (T₁ / T₂)',
    tag: '3D Bloch · NISQ Reality',
    category: 'Spin & Qubits',
    desc: 'Watch a Bloch vector spiral inward toward ρ = I/2 under live T₁ energy loss, T₂ pure dephasing & depolarizing noise — enforcing T₂ ≤ 2T₁ in real time.',
    difficulty: 'Intermediate',
    concepts: ['T₁ / T₂ Decay', 'Purity Tr(ρ²)', 'NISQ Noise'],
  },
  {
    id: 'vqe',
    num: '10',
    title: 'VQE Energy Landscape 3D',
    tag: '3D Hybrid NISQ · H₂',
    category: 'Algorithms & NISQ',
    desc: 'Roll a variational qubit marble downhill across a glowing 3D H₂ molecular energy surface, stretch the bond length, test shot noise & auto-optimize to E₀.',
    difficulty: 'Intermediate',
    concepts: ['Variational Principle', 'Hybrid Optimization', 'Ground State'],
  },
  {
    id: 'qaoa',
    num: '11',
    title: 'QAOA 3D Graph Optimizer',
    tag: '3D Optimization · Max-Cut',
    category: 'Algorithms & NISQ',
    desc: 'Solve AP power-grid and hospital scheduling partitions with exact p=1 QAOA statevector simulation. Tune (γ, β) and watch emerald cut edges light up in 3D.',
    difficulty: 'Intermediate',
    concepts: ['Max-Cut QUBO', 'Cost & Mixer', 'QAIC Use-Cases'],
  },
  {
    id: 'qft',
    num: '12',
    title: 'QFT 3D Phase Wheel',
    tag: '3D Fourier · Phase Winding',
    category: 'Algorithms & NISQ',
    desc: 'See where the Quantum Fourier Transform hides information: rotating 3D phasor clock arrows around a glowing circle, plus live QFT⁻¹ reconstruction to 100%.',
    difficulty: 'Intermediate',
    concepts: ['Phase Winding', 'Exact QFT⁻¹', 'Period Finding'],
  },
];

const CATEGORIES: LabCategory[] = [
  'All',
  'Optics & Wave',
  'Spin & Qubits',
  'Entanglement & Crypto',
  'Algorithms & NISQ',
];

function LabSchematic({ id }: { id: string }) {
  const c = '#22d3ee';
  const d = 'rgba(148,163,184,0.3)';
  switch (id) {
    case 'stern-gerlach':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <rect x="44" y="16" width="32" height="18" rx="4" fill="rgba(244,63,94,0.16)" stroke="#fb7185" />
          <rect x="44" y="52" width="32" height="18" rx="4" fill="rgba(34,211,238,0.14)" stroke={c} />
          <line x1="8" y1="43" x2="60" y2="43" stroke={c} strokeWidth="1.6" strokeDasharray="4 3" />
          <path d="M60 43 Q96 42 138 20" fill="none" stroke="#fb7185" strokeWidth="1.8" />
          <path d="M60 43 Q96 44 138 66" fill="none" stroke={c} strokeWidth="1.8" />
        </svg>
      );
    case 'mach-zehnder':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <path d="M12 64 L44 64 L44 22 L112 22 L112 64 L142 64" fill="none" stroke={c} strokeWidth="1.5" />
          <path d="M44 64 L112 64" fill="none" stroke={d} strokeWidth="1.4" strokeDasharray="3 3" />
          <line x1="36" y1="72" x2="52" y2="56" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="104" y1="72" x2="120" y2="56" stroke="#f8fafc" strokeWidth="2.5" />
          <circle cx="78" cy="22" r="5" fill="#f59e0b" />
        </svg>
      );
    case 'double-slit':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <rect x="44" y="6" width="5" height="24" fill={d} />
          <rect x="44" y="38" width="5" height="10" fill={d} />
          <rect x="44" y="56" width="5" height="24" fill={d} />
          <path d="M49 34 Q78 20 112 18 M49 52 Q78 66 112 68" fill="none" stroke={c} strokeWidth="1.4" />
          {[14, 28, 43, 58, 72].map((y, i) => (
            <rect key={y} x="128" y={y - 5} width="10" height="10" rx="2" fill={c} opacity={i === 2 ? 0.95 : i === 1 || i === 3 ? 0.55 : 0.25} />
          ))}
        </svg>
      );
    case 'bb84':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <line x1="14" y1="43" x2="136" y2="43" stroke={d} strokeWidth="2" />
          <circle cx="24" cy="43" r="10" fill="rgba(34,211,238,0.12)" stroke={c} />
          <circle cx="75" cy="43" r="9" fill="rgba(244,63,94,0.16)" stroke="#fb7185" />
          <circle cx="126" cy="43" r="10" fill="rgba(16,185,129,0.14)" stroke="#10b981" />
        </svg>
      );
    case 'cavity-qed':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <path d="M28 14 Q16 43 28 72" fill="none" stroke="#f8fafc" strokeWidth="2.5" />
          <path d="M122 14 Q134 43 122 72" fill="none" stroke="#f8fafc" strokeWidth="2.5" />
          <path d="M28 43 Q52 16 75 43 T122 43" fill="none" stroke={c} strokeWidth="1.8" />
          <circle cx="75" cy="43" r="7" fill="#f59e0b" />
        </svg>
      );
    case 'bell-state':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <polygon points="75,28 88,43 75,58 62,43" fill="rgba(34,211,238,0.18)" stroke={c} strokeWidth="1.5" />
          <line x1="62" y1="43" x2="18" y2="26" stroke={c} strokeWidth="1.6" />
          <line x1="88" y1="43" x2="132" y2="60" stroke="#10b981" strokeWidth="1.6" />
          <circle cx="18" cy="26" r="5" fill={c} />
          <circle cx="132" cy="60" r="5" fill="#10b981" />
        </svg>
      );
    case 'grover':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          {[14, 18, 12, 62, 16, 14].map((h, i) => (
            <rect
              key={i}
              x={22 + i * 19}
              y={74 - h}
              width="12"
              height={h}
              rx="3"
              fill={i === 3 ? c : 'rgba(148,163,184,0.22)'}
            />
          ))}
        </svg>
      );
    case 'teleportation':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <circle cx="32" cy="48" r="18" fill="none" stroke={c} strokeWidth="1.4" />
          <circle cx="118" cy="48" r="18" fill="none" stroke="#10b981" strokeWidth="1.4" />
          <path d="M40 32 Q75 4 110 32" fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeDasharray="4 3" />
          <line x1="50" y1="48" x2="100" y2="48" stroke={d} />
        </svg>
      );
    case 'decoherence':
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <circle cx="78" cy="43" r="30" fill="none" stroke={d} />
          <ellipse cx="78" cy="43" rx="30" ry="9" fill="none" stroke={d} strokeDasharray="3 3" />
          <path d="M104 43 Q96 58 78 52 Q64 46 72 34 Q82 26 84 36" fill="none" stroke="#f59e0b" strokeWidth="1.8" />
          <circle cx="78" cy="43" r="3.5" fill={c} />
        </svg>
      );
    default:
      return (
        <svg className="qi-exp-banner-svg" viewBox="0 0 150 86" aria-hidden="true">
          <path d="M12 24 Q42 18 60 54 Q78 76 104 40 Q124 14 142 26" fill="none" stroke={c} strokeWidth="2" />
          <circle cx="76" cy="61" r="5" fill="#f59e0b" />
          <circle cx="76" cy="61" r="11" fill="none" stroke="rgba(245,158,11,0.35)" />
        </svg>
      );
  }
}

export default function ExperimentsIndex() {
  const [category, setCategory] = useState<LabCategory>('All');
  const { openQuickDrawer, getLabStats } = useFlashcards();

  const visible =
    category === 'All'
      ? EXPERIMENTS
      : EXPERIMENTS.filter((e) => e.category === category);

  return (
    <div className="qi-page">
      <header className="qi-page-head">
        <div>
          <p className="qi-kicker">STUDIO 3D VIRTUAL LABS</p>
          <h1>Interactive Quantum Physics Workbenches</h1>
          <p className="qi-lead">
            Twelve HDR Three.js experiments built for intuition — complete with live Ask Aria context, FSRS flashcards, AICTE/NQM alignment, Classroom Projector Mode, and printable lab records.
          </p>
        </div>
        <button
          type="button"
          className="qi-btn qi-btn-secondary"
          onClick={() => openQuickDrawer({ deckId: 'labs-3d', title: 'Studio 3D Lab Mastery' })}
        >
          <Layers size={15} /> Drill All Lab Cards
        </button>
      </header>

      <div className="qi-filter-pills" role="tablist" aria-label="Filter labs by topic">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            className={`qi-filter-pill ${category === cat ? 'is-active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="qi-exp-grid">
        {visible.map((ex) => {
          const st = getLabStats(ex.id);
          return (
            <article key={ex.id} className="qi-exp-card">
              <div className="qi-exp-banner">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, zIndex: 1 }}>
                  <span className="qi-lab-num" style={{ fontSize: 11, color: '#94a3b8' }}>
                    LAB {ex.num}
                  </span>
                  <span className={`qi-exp-badge is-${ex.difficulty.toLowerCase()}`}>
                    {ex.difficulty}
                  </span>
                </div>
                <LabSchematic id={ex.id} />
              </div>

              <div className="qi-exp-body">
                <div>
                  <span className="qi-exp-tag">{ex.tag}</span>
                  <h3>{ex.title}</h3>
                </div>
                <p>{ex.desc}</p>
                <div className="qi-exp-concepts">
                  {ex.concepts.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
                <div className="qi-exp-footer">
                  <Link to={`/experiments/${ex.id}`} className="qi-exp-launch">
                    Launch 3D Lab <ArrowRight size={15} />
                  </Link>
                  {st.total > 0 && (
                    <button
                      type="button"
                      className="qi-mod-deck-btn"
                      onClick={() => openQuickDrawer({ labId: ex.id })}
                    >
                      <Layers size={11} /> {st.total} {st.total === 1 ? 'card' : 'cards'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <section className="qi-kpi-strip" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="qi-kpi-card" style={{ cursor: 'default' }}>
          <span className="qi-kpi-icon"><Sparkles size={18} /></span>
          <span>
            <strong>Exact & Educational Models</strong>
            <small>Statevectors, Born rule, CHSH, T₁/T₂ & VQE</small>
          </span>
        </div>
        <div className="qi-kpi-card" style={{ cursor: 'default' }}>
          <span className="qi-kpi-icon"><Sliders size={18} /></span>
          <span>
            <strong>Classroom Ready</strong>
            <small>Projector mode (P), share URLs & PNG snapshots</small>
          </span>
        </div>
        <div className="qi-kpi-card" style={{ cursor: 'default' }}>
          <span className="qi-kpi-icon"><ShieldCheck size={18} /></span>
          <span>
            <strong>Active Recall Built-In</strong>
            <small>Flip lab flashcards right beside any 3D bench</small>
          </span>
        </div>
      </section>
    </div>
  );
}
