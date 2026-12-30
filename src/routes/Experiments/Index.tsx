import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Card, PageHeader, Badge } from '../../components/UI';

const experiments = [
  {
    id: 'stern-gerlach',
    title: 'Stern–Gerlach 3D',
    icon: '🧲',
    tag: '3D Virtual Lab · Spin',
    desc: 'Build a chain of rotatable magnets on a 3D optical rail. Block arms, fire silver atoms, and experience the SG-Z → SG-X → SG-Z quantum surprise.',
    difficulty: 'Beginner',
    color: 'cyan',
    concepts: ['Spin Quantization', 'Measurement Collapse', 'Superposition']
  },
  {
    id: 'mach-zehnder',
    title: 'Mach–Zehnder 3D',
    icon: '🌊',
    tag: '3D Virtual Lab · Optics',
    desc: 'Dial optical phase φ on a photorealistic 3D quantum table. Switch between live 3D waves, laser beams, and single photons — then toggle the which-way sensor to watch interference vanish.',
    difficulty: 'Beginner',
    color: 'gold',
    concepts: ['Wave Interference', 'Phase Flip (Z Gate)', 'Observer Effect']
  },
  {
    id: 'double-slit',
    title: 'Double-Slit 3D',
    icon: '✨',
    tag: '3D Wave Tank · Duality',
    desc: 'Compare bullets, live GPU ripple waves, and single electrons building interference stripes dot-by-dot. Move the slit jaws, shift wavelength color, and click the sensor to collapse the pattern.',
    difficulty: 'Beginner',
    color: 'purple',
    concepts: ['Wave–Particle Duality', 'Diffraction', 'Which-Slit Collapse']
  },
  {
    id: 'bb84',
    title: 'BB84 QKD 3D',
    icon: '🔐',
    tag: '3D Optical Fiber · Crypto',
    desc: 'Send polarized photons between Alice and Bob across an optical fiber. Drop Eve in the middle directly in 3D, watch photon arrows twist, and catch spying via the 11% QBER alarm.',
    difficulty: 'Intermediate',
    color: 'cyan',
    concepts: ['No-Cloning Theorem', 'Basis Sifting', 'QBER Security']
  },
  {
    id: 'cavity-qed',
    title: 'Cavity QED & Polarization 3D',
    icon: '💎',
    tag: '3D Optical Cavity · Malus',
    desc: 'Trap a glowing two-level atom between concave mirrors with a rotating standing wave. Slide detuning Δ, watch photons leak through a rotatable polarizer wheel, and verify Malus’s Law live!',
    difficulty: 'Intermediate',
    color: 'primary',
    concepts: ['Rabi Oscillations', 'Malus’s Law', 'Strong Coupling']
  },
  {
    id: 'bell-state',
    title: 'Bell / CHSH 3D',
    icon: '🔔',
    tag: '3D Entanglement · Nobel 2022',
    desc: 'Fire entangled photon pairs from a spinning SPDC crystal linked by live wave tethers. Rotate Alice & Bob in 3D, run 1,000-pair CHSH tests, and watch S break the classical limit of 2.0!',
    difficulty: 'Intermediate',
    color: 'gold',
    concepts: ['Entanglement', 'CHSH S > 2', 'No-Communication']
  },
  {
    id: 'grover',
    title: "Grover's Search 3D",
    icon: '🔍',
    tag: '3D Arena · √N Speedup',
    desc: 'Watch signed amplitude pillars plunge below zero on Oracle flips and skyrocket across the glowing mean plane during Diffusion. Click any 3D pillar to mark it, trigger over-rotation, and race classical search!',
    difficulty: 'Intermediate',
    color: 'purple',
    concepts: ['Amplitude Amplification', 'Over-Rotation', 'Quadratic Speedup']
  },
  {
    id: 'teleportation',
    title: 'Quantum Teleportation 3D',
    icon: '🛰️',
    tag: '3D Protocol · No-Cloning',
    desc: 'Share an entangled Bell pair between Alice & Bob’s 3D Bloch spheres, collapse Alice’s qubit with a Bell measurement, fire 2 classical bits across the arc, and test the No-FTL trap live!',
    difficulty: 'Intermediate',
    color: 'cyan',
    concepts: ['No-Cloning', 'Bell Measurement', 'No-FTL Relativity']
  },
  {
    id: 'decoherence',
    title: 'Noise & Decoherence 3D (T₁ / T₂)',
    icon: '🫧',
    tag: '3D Bloch · NISQ Reality',
    desc: 'Watch a glowing Bloch vector spiral inward and shrink toward ρ = I/2 under live T₁ energy loss, T₂ pure dephasing & depolarizing noise — enforcing T₂ ≤ 2T₁ in real time!',
    difficulty: 'Intermediate',
    color: 'gold',
    concepts: ['T₁ / T₂ Decay', 'Purity Tr(ρ²)', 'NISQ Noise']
  },
  {
    id: 'vqe',
    title: 'VQE Energy Landscape 3D',
    icon: '⛰️',
    tag: '3D Hybrid NISQ · H₂',
    desc: 'Roll a variational qubit marble downhill across a glowing 3D molecular energy surface, stretch the H₂ bond length, test shot noise & auto-optimize straight to E₀!',
    difficulty: 'Intermediate',
    color: 'gold',
    concepts: ['Variational Principle', 'Hybrid Optimization', 'Ground State']
  },
];

const difficultyColor: Record<string, string> = {
  Beginner: 'cyan',
  Intermediate: 'primary',
  Advanced: 'gold',
  purple: 'purple',
};

const cardGradient: Record<string, string> = {
  cyan: 'rgba(34,211,238,0.08)',
  gold: 'rgba(251,191,36,0.08)',
  primary: 'rgba(99,102,241,0.08)',
  purple: 'rgba(167,139,250,0.08)',
};

export default function ExperimentsIndex() {
  return (
    <div className="flex flex-col gap-48">
      <PageHeader
        title="Virtual Quantum Labs"
        subtitle="Ten interactive 3D quantum labs powered by our Studio 3D engine — live Ask Aria AI context, Classroom Projector Mode, shareable URLs, and printable lab records."
        icon="⚗️"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-32">
        {experiments.map((ex, i) => (
          <motion.div
            key={ex.id}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.12, ease: 'easeOut' }}
            className="h-full"
          >
            <Link to={`/experiments/${ex.id}`} className="h-full block">
              <Card className="p-0 h-full flex flex-col group overflow-hidden hover:border-brand-primary/40 transition-all duration-300 hover:shadow-lg hover:shadow-brand-primary/10">
                {/* Card Header */}
                <div className={`p-32 flex flex-col gap-16 relative overflow-hidden`}
                  style={{
                    background: `radial-gradient(ellipse at top left, ${cardGradient[ex.color] ?? 'rgba(99,102,241,0.08)'} 0%, transparent 70%)`
                  }}
                >
                  <div className="flex justify-between items-start">
                    <div className="text-5xl group-hover:scale-110 transition-transform duration-300 origin-left">{ex.icon}</div>
                    <Badge color={difficultyColor[ex.difficulty] as any}>{ex.difficulty}</Badge>
                  </div>
                  <div>
                    <div className="text-[11px] font-mono text-brand-cyan uppercase tracking-widest mb-6 font-semibold">{ex.tag}</div>
                    <h3 className="text-2xl font-orbitron font-bold text-white group-hover:text-brand-cyan transition-colors">{ex.title}</h3>
                  </div>
                </div>

                {/* Card Body */}
                <div className="px-32 pb-32 flex flex-col gap-24 flex-1">
                  <p className="text-slate-300 text-sm leading-relaxed flex-1">{ex.desc}</p>

                  <div className="flex flex-wrap gap-8">
                    {ex.concepts.map(c => (
                      <span key={c} className="text-[10px] font-mono font-medium px-10 py-4 rounded-md bg-brand-primary/10 border border-brand-primary/20 text-slate-200">
                        {c}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-8 text-brand-cyan text-xs font-orbitron font-bold tracking-wider group-hover:text-brand-primary group-hover:gap-12 transition-all pt-12 border-t border-brand-border/50">
                    LAUNCH EXPERIMENT
                    <motion.span
                      animate={{ x: [0, 4, 0] }}
                      transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                    >→</motion.span>
                  </div>
                </div>
              </Card>
            </Link>
          </motion.div>
        ))}
      </div>

      {/* Bottom Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-24">
        {[
          { label: 'Real-time Physics', desc: 'Every simulation uses physically accurate models with adjustable parameters.' },
          { label: 'Educational Overlays', desc: 'In-lab explanations guide you through the quantum principles at every step.' },
          { label: 'Interactive Controls', desc: 'Sliders, buttons and state selectors let you probe every aspect of each experiment.' },
        ].map(f => (
          <div key={f.label} className="flex flex-col gap-8 p-20 rounded-2xl border border-brand-border bg-surface hover:border-brand-border-hover transition-colors">
            <div className="text-xs font-orbitron font-bold text-brand-cyan uppercase tracking-widest">{f.label}</div>
            <p className="text-xs text-slate-300 leading-relaxed">{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
