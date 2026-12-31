import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Cpu, Layers, Sparkles } from "lucide-react";
import { V3_CURRICULUM } from "../content/curriculum";
import { useAuth } from "../providers/AuthProvider";
import { useTheme } from "../providers/ThemeProvider";
import { useLessonProgress } from "../hooks/useLessonProgress";
import { useFlashcards } from "../providers/FlashcardProvider";
import FlashcardDeckView from "../components/flashcards/FlashcardDeckView";
import QuantumHeroCanvas from "../components/QuantumHeroCanvas";

const QUICK_LABS = [
  { label: "Stern–Gerlach", to: "/experiments/stern-gerlach" },
  { label: "Mach–Zehnder", to: "/experiments/mach-zehnder" },
  { label: "Double-Slit", to: "/experiments/double-slit" },
  { label: "BB84 QKD", to: "/experiments/bb84" },
  { label: "Cavity QED", to: "/experiments/cavity-qed" },
  { label: "Bell / CHSH", to: "/experiments/bell-state" },
  { label: "Grover's Search", to: "/experiments/grover" },
  { label: "Teleportation", to: "/experiments/teleportation" },
  { label: "Decoherence", to: "/experiments/decoherence" },
  { label: "VQE Landscape", to: "/experiments/vqe" },
  { label: "QAOA Optimizer", to: "/experiments/qaoa" },
  { label: "QFT Phase Wheel", to: "/experiments/qft" },
];

export default function Home() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { isCompleted } = useLessonProgress();
  const { dueCount, masteredCount, cards, getCardsForFilter } = useFlashcards();

  const [theta, setTheta] = useState(56);

  const modules = V3_CURRICULUM.filter(
    (m) => m.status === "available" && m.lessons.length,
  );
  const lessons = modules.flatMap((m) => m.lessons);
  const completed = lessons.filter((l) => isCompleted(l.moduleId, l.id)).length;
  const prob0 = Math.round(Math.cos((theta * Math.PI) / 360) ** 2 * 100);
  const prob1 = 100 - prob0;

  const dailyDeck = useMemo(() => {
    const due = getCardsForFilter({ deckId: "due" });
    return (due.length > 0 ? due : cards).slice(0, 6);
  }, [getCardsForFilter, cards]);

  return (
    <div className="qs-home">
      {/* ── Full-Bleed Live Interactive 3D Quantum Hero ─────────────────────── */}
      <section className="qs-hero" aria-label="Q-Immerse 3D introduction">
        <QuantumHeroCanvas thetaDeg={theta} isDark={theme === "dark"} />

        <div className="qs-hero-inner">
          <motion.div
            className="qs-hero-copy"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="qs-eyebrow">
              <Sparkles size={12} />
              {user ? `Welcome back, ${user.full_name.split(" ")[0]}` : "Interactive Quantum Studio"}
            </span>

            <h1 className="qs-hero-title">
              See quantum mechanics. <em>Feel</em> the math.
            </h1>

            <p className="qs-hero-sub">
              Step straight inside 12 real-time 3D physics labs, watch live Bloch sphere moments evolve with every slider, inspect a 15 mK cryostat, and lock it into memory with FSRS flashcards.
            </p>

            <div className="qs-hero-ctas">
              <Link to="/experiments" className="qs-btn-primary">
                Enter 3D Labs <ArrowRight size={16} />
              </Link>
              <Link to="/quantum-lens" className="qs-btn-ghost">
                <Cpu size={15} /> Inspect 15 mK Cryostat
              </Link>
            </div>

            {/* Mobile/Compact Bloch dial inline under CTAs */}
            <div className="qs-bloch-dock lg:hidden">
              <div className="qs-bloch-row">
                <span>LIVE BLOCH STATE |ψ⟩</span>
                <strong>θ = {theta}°</strong>
              </div>
              <input
                aria-label="Live Bloch polar angle theta"
                type="range"
                min={0}
                max={180}
                step={1}
                value={theta}
                onChange={(e) => setTheta(Number(e.target.value))}
                className="qs-bloch-slider"
              />
              <div className="qs-bloch-eq">
                <span>P(|0⟩) = {prob0}%</span>
                <span>P(|1⟩) = {prob1}%</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Floating bottom-right interactive Bloch dial (Desktop) */}
        <motion.div
          className="qs-bloch-dock hidden lg:flex"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="qs-bloch-row">
            <span>LIVE BLOCH VECTOR |ψ⟩</span>
            <strong>θ = {theta}°</strong>
          </div>
          <input
            aria-label="Rotation angle theta"
            type="range"
            min={0}
            max={180}
            step={1}
            value={theta}
            onChange={(e) => setTheta(Number(e.target.value))}
            className="qs-bloch-slider"
          />
          <div className="qs-bloch-eq">
            <span>P(|0⟩) = <strong>{prob0}%</strong></span>
            <span>P(|1⟩) = <strong>{prob1}%</strong></span>
          </div>
        </motion.div>
      </section>

      {/* ── Quiet Whisper Metric Strip ──────────────────────────────────────── */}
      <div className="qs-whisper">
        <span><strong>12</strong> Studio 3D Labs</span>
        <span><strong>8</strong> Modules · <strong>{lessons.length}</strong> Lessons ({completed} done)</span>
        <span><strong>{cards.length}</strong> FSRS Cards ({masteredCount} mastered)</span>
        <span><strong>Qiskit · Cirq · PennyLane</strong> Ready</span>
      </div>

      {/* ── 3 Flagship Asymmetric Editorial Pillars ─────────────────────────── */}
      <section className="qs-band" aria-label="Core capabilities">
        <div className="qs-band-head">
          <div>
            <p className="qs-kicker">THREE PILLARS</p>
            <h2>Built like a lab. Calm like a studio.</h2>
          </div>
          <Link to="/experiments" className="qs-text-link">
            Browse all 12 labs <ArrowRight size={15} />
          </Link>
        </div>

        <div className="qs-pillars">
          {/* Pillar 1: 12 3D Labs Quick-Launch */}
          <motion.article
            className="qs-pillar"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45 }}
          >
            <div>
              <p className="qs-kicker">01 · VIRTUAL PHYSICS</p>
              <h3>12 Interactive 3D Labs</h3>
              <p>
                From Stern–Gerlach spin collapse and Double-Slit interference to Grover, QAOA, and QFT — with a live Bloch sphere moment showing the exact quantum state at every stage.
              </p>
            </div>
            <div className="qs-lab-pills">
              {QUICK_LABS.map((lab) => (
                <Link key={lab.to} to={lab.to} className="qs-lab-pill">
                  {lab.label} <ArrowUpRight size={12} opacity={0.6} />
                </Link>
              ))}
            </div>
          </motion.article>

          {/* Pillar 2: 15 mK Cryostat Artwork */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45, delay: 0.08 }}
          >
            <Link to="/quantum-lens" className="qs-pillar qs-pillar-media" style={{ height: "100%", textDecoration: "none" }}>
              <img src="/images/qimmerse-cryostat-hero.jpg" alt="15 mK superconducting dilution refrigerator" />
              <div className="qs-pillar-scrim" />
              <div className="qs-pillar-media-body">
                <p className="qs-kicker" style={{ color: "#38bdf8" }}>02 · REAL HARDWARE</p>
                <h3>15 mK Cryostat Atlas</h3>
                <p>
                  Explore all 10 cutaway thermal stages, trace control microwave pulses, and isolate the superconducting QPU chip in 3D.
                </p>
              </div>
            </Link>
          </motion.div>

          {/* Pillar 3: Wide Studio & IBM QPU Strip */}
          <motion.article
            className="qs-pillar qs-pillar-wide"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
          >
            <div>
              <p className="qs-kicker">03 · MULTI-FRAMEWORK & REAL QPU</p>
              <h3>Write once. Verify across Qiskit, Cirq &amp; PennyLane.</h3>
              <p>
                Compare ideal statevectors with realistic Heron-class noise models, export ready-to-run Qiskit Runtime scripts for your IBM Quantum Open Plan, and ask Aria AI inside any circuit.
              </p>
            </div>
            <div className="qs-hero-ctas" style={{ paddingTop: 0 }}>
              <Link to="/labs/studio" className="qs-btn-primary">
                Open Circuit Studio <ArrowRight size={15} />
              </Link>
              <Link to="/qpu-runner" className="qs-btn-ghost">
                IBM QPU Runner
              </Link>
            </div>
          </motion.article>
        </div>
      </section>

      {/* ── Calm Split: Live Flashcard + Minimal 8-Module Index ─────────────── */}
      <section className="qs-band" aria-label="Daily recall and learning path">
        <div className="qs-split">
          <div>
            <div className="qs-band-head" style={{ marginBottom: 18 }}>
              <div>
                <p className="qs-kicker">ACTIVE RECALL</p>
                <h2>Flip one card now.</h2>
              </div>
              <Link to="/flashcards" className="qs-text-link">
                <Layers size={14} /> {dueCount > 0 ? `${dueCount} due` : "Studio"}
              </Link>
            </div>
            <div className="qs-card-stage">
              <FlashcardDeckView cards={dailyDeck} compact enableKeyboard={false} />
            </div>
          </div>

          <div>
            <div className="qs-band-head" style={{ marginBottom: 18 }}>
              <div>
                <p className="qs-kicker">CURRICULUM</p>
                <h2>8-Module Path.</h2>
              </div>
              <Link to="/learn" className="qs-text-link">
                Open path <ArrowRight size={14} />
              </Link>
            </div>
            <div className="qs-curriculum-list">
              {modules.map((m) => {
                const lesson =
                  m.lessons.find((l) => !isCompleted(m.id, l.id)) || m.lessons[0];
                return (
                  <Link
                    key={m.id}
                    to={`/learn/${m.id}/${lesson.id}`}
                    className="qs-curr-row"
                  >
                    <span className="qs-curr-num">{m.number}</span>
                    <span className="qs-curr-title">{m.title}</span>
                    <span className="qs-curr-meta">{m.lessons.length} lessons →</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── Minimal Closing Invitation ──────────────────────────────────────── */}
      <section className="qs-closing" aria-label="Get started">
        <p className="qs-kicker">AQV · QAIC · AICTE · NQM ALIGNED</p>
        <h2>Ready to understand quantum computing from the inside out?</h2>
        <div className="qs-hero-ctas" style={{ justifyContent: "center" }}>
          <Link to="/use-cases" className="qs-btn-primary">
            Explore Use-Cases &amp; NQM <ArrowRight size={15} />
          </Link>
          <Link to="/challenges" className="qs-btn-ghost">
            Try Challenges
          </Link>
        </div>
      </section>
    </div>
  );
}
