import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Atom,
  BookOpen,
  Code2,
  Cpu,
  FlaskConical,
  Layers,
  Lock,
  Mountain,
  Orbit,
  Radio,
  Search,
  Share2,
  Sparkles,
  Waves,
  Zap,
} from "lucide-react";
import { V3_CURRICULUM } from "../content/curriculum";
import { useAuth } from "../providers/AuthProvider";
import { useLessonProgress } from "../hooks/useLessonProgress";
import { useFlashcards } from "../providers/FlashcardProvider";
import FlashcardDeckView from "../components/flashcards/FlashcardDeckView";
import GlassTiltCard from "../components/GlassTiltCard";

const FEATURED_3D_LABS = [
  {
    num: "01",
    to: "/experiments/stern-gerlach",
    title: "Stern–Gerlach 3D",
    desc: "Rotatable magnets & SG-Z → SG-X → SG-Z collapse.",
    meta: "SPIN · BORN RULE",
    icon: Atom,
  },
  {
    num: "02",
    to: "/experiments/mach-zehnder",
    title: "Mach–Zehnder 3D",
    desc: "Dial phase φ & watch which-way collapse vanish.",
    meta: "OPTICS · PHASE",
    icon: Waves,
  },
  {
    num: "03",
    to: "/experiments/double-slit",
    title: "Double-Slit 3D",
    desc: "Live wave tank & electron fringe buildup.",
    meta: "DUALITY · DIFFRACTION",
    icon: Sparkles,
  },
  {
    num: "04",
    to: "/experiments/bb84",
    title: "BB84 QKD 3D",
    desc: "Drop Eve on the fiber & catch the 25% QBER.",
    meta: "CRYPTO · NO-CLONING",
    icon: Lock,
  },
  {
    num: "05",
    to: "/experiments/cavity-qed",
    title: "Cavity QED 3D",
    desc: "Two-level atom Rabi coupling & Malus wheel.",
    meta: "CAVITY · MALUS",
    icon: Zap,
  },
  {
    num: "06",
    to: "/experiments/bell-state",
    title: "Bell / CHSH 3D",
    desc: "Entangled photons breaking S = 2.0 toward 2√2.",
    meta: "ENTANGLEMENT",
    icon: Radio,
  },
  {
    num: "07",
    to: "/experiments/grover",
    title: "Grover's Search 3D",
    desc: "Signed oracle flips & quadratic √N speedup.",
    meta: "ALGORITHM · √N",
    icon: Search,
  },
  {
    num: "08",
    to: "/experiments/teleportation",
    title: "Teleportation 3D",
    desc: "Bell feed-forward & live No-FTL test.",
    meta: "PROTOCOL · FEED-FWD",
    icon: Cpu,
  },
  {
    num: "09",
    to: "/experiments/decoherence",
    title: "Decoherence 3D",
    desc: "T₁ / T₂ Bloch spiral decay enforcing T₂ ≤ 2T₁.",
    meta: "NISQ · T₁ / T₂",
    icon: Activity,
  },
  {
    num: "10",
    to: "/experiments/vqe",
    title: "VQE Landscape 3D",
    desc: "Roll a trial qubit down H₂ molecular valleys.",
    meta: "HYBRID · H₂",
    icon: Mountain,
  },
  {
    num: "11",
    to: "/experiments/qaoa",
    title: "QAOA Optimizer 3D",
    desc: "Exact p=1 Max-Cut graph partitioning on AP grids.",
    meta: "QAIC · MAX-CUT",
    icon: Share2,
  },
  {
    num: "12",
    to: "/experiments/qft",
    title: "QFT Phase Wheel 3D",
    desc: "Exact N=2ⁿ frequency wheels & inverse QFT⁻¹.",
    meta: "PHASING · EXACT",
    icon: Orbit,
  },
];

/** Clean monochrome-cyan geometric schematics for the 8 curriculum modules. */
function ModuleBlueprint({ index }: { index: number }) {
  const stroke = "rgba(34,211,238,0.82)";
  const dim = "rgba(148,163,184,0.28)";
  switch (index % 8) {
    case 0:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          <circle cx="90" cy="36" r="26" fill="none" stroke={dim} strokeDasharray="3 3" />
          <line x1="56" y1="36" x2="124" y2="36" stroke={dim} />
          <line x1="90" y1="6" x2="90" y2="66" stroke={dim} />
          <line x1="90" y1="36" x2="112" y2="18" stroke={stroke} strokeWidth="2" />
          <circle cx="112" cy="18" r="3.5" fill="#22d3ee" />
          <text x="125" y="20" fill="#cbd5e1" fontSize="9" fontFamily="JetBrains Mono, monospace">α+iβ</text>
        </svg>
      );
    case 1:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          <circle cx="90" cy="36" r="26" fill="none" stroke={dim} strokeWidth="1.2" />
          <ellipse cx="90" cy="36" rx="26" ry="8" fill="none" stroke={dim} strokeDasharray="3 3" />
          <ellipse cx="90" cy="36" rx="10" ry="26" fill="none" stroke="rgba(34,211,238,0.24)" />
          <line x1="90" y1="36" x2="108" y2="19" stroke={stroke} strokeWidth="2" />
          <circle cx="108" cy="19" r="3.5" fill="#22d3ee" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          <line x1="22" y1="24" x2="158" y2="24" stroke={dim} strokeWidth="1.2" />
          <line x1="22" y1="48" x2="158" y2="48" stroke={dim} strokeWidth="1.2" />
          <rect x="44" y="12" width="24" height="24" rx="5" fill="#0d1726" stroke={stroke} strokeWidth="1.5" />
          <text x="56" y="28" textAnchor="middle" fill="#22d3ee" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">H</text>
          <line x1="96" y1="24" x2="96" y2="48" stroke={stroke} strokeWidth="1.5" />
          <circle cx="96" cy="24" r="3.5" fill="#22d3ee" />
          <circle cx="96" cy="48" r="8" fill="#0d1726" stroke={stroke} strokeWidth="1.5" />
          <line x1="91" y1="48" x2="101" y2="48" stroke={stroke} strokeWidth="1.4" />
          <line x1="96" y1="43" x2="96" y2="53" stroke={stroke} strokeWidth="1.4" />
          <rect x="122" y="12" width="24" height="24" rx="5" fill="#0d1726" stroke="rgba(148,163,184,0.5)" strokeWidth="1.2" />
          <text x="134" y="28" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">Z</text>
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          <path d="M12 36 Q32 8 52 36 T92 36 T132 36 T172 36" fill="none" stroke={stroke} strokeWidth="2" />
          <path d="M12 36 Q32 54 52 36 T92 36 T132 36 T172 36" fill="none" stroke={dim} strokeWidth="1.3" strokeDasharray="3 3" />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          <circle cx="58" cy="36" r="18" fill="rgba(34,211,238,0.08)" stroke={stroke} strokeWidth="1.5" />
          <circle cx="122" cy="36" r="18" fill="rgba(16,185,129,0.08)" stroke="rgba(16,185,129,0.75)" strokeWidth="1.5" />
          <path d="M76 36 C90 22, 90 50, 104 36" fill="none" stroke={stroke} strokeWidth="1.8" />
          <text x="58" y="40" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontFamily="JetBrains Mono, monospace">A</text>
          <text x="122" y="40" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontFamily="JetBrains Mono, monospace">B</text>
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          {[14, 18, 12, 48, 16, 14].map((h, idx) => (
            <rect
              key={idx}
              x={38 + idx * 18}
              y={60 - h}
              width="12"
              height={h}
              rx="3"
              fill={idx === 3 ? "#22d3ee" : "rgba(148,163,184,0.22)"}
            />
          ))}
          <line x1="30" y1="60" x2="152" y2="60" stroke={dim} />
        </svg>
      );
    case 6:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          <path d="M18 20 Q56 14 78 44 Q98 68 122 38 Q144 16 164 26" fill="none" stroke={stroke} strokeWidth="2" />
          <circle cx="98" cy="54" r="4" fill="#f59e0b" />
          <line x1="98" y1="58" x2="98" y2="68" stroke="rgba(245,158,11,0.5)" strokeDasharray="2 2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 180 72" width="160" height="64" aria-hidden="true">
          <rect x="64" y="10" width="52" height="5" rx="2.5" fill="#f59e0b" />
          <rect x="70" y="23" width="40" height="4" rx="2" fill="rgba(245,158,11,0.75)" />
          <rect x="76" y="36" width="28" height="4" rx="2" fill="rgba(34,211,238,0.65)" />
          <rect x="82" y="49" width="16" height="4" rx="2" fill="#22d3ee" />
          <line x1="74" y1="15" x2="86" y2="49" stroke={dim} />
          <line x1="106" y1="15" x2="94" y2="49" stroke={dim} />
        </svg>
      );
  }
}

export default function Home() {
  const { user } = useAuth();
  const { isCompleted } = useLessonProgress();
  const {
    dueCount,
    masteredCount,
    streak,
    cards,
    getCardsForFilter,
    getDeckStats,
    openQuickDrawer,
  } = useFlashcards();

  const [angle, setAngle] = useState(90);

  const modules = V3_CURRICULUM.filter(
    (m) => m.status === "available" && m.lessons.length,
  );
  const lessons = modules.flatMap((m) => m.lessons);
  const completed = lessons.filter((l) => isCompleted(l.moduleId, l.id)).length;
  const next =
    lessons.find((l) => !isCompleted(l.moduleId, l.id)) || lessons[0];
  const probability = Math.round(Math.cos((angle * Math.PI) / 360) ** 2 * 100);

  const dailyDeck = useMemo(() => {
    const due = getCardsForFilter({ deckId: "due" });
    return (due.length > 0 ? due : cards).slice(0, 8);
  }, [getCardsForFilter, cards]);

  return (
    <div className="qi-page">
      {/* ── Single Decisive Hero with Generated Cryostat Artwork ───────────── */}
      <motion.section
        className="qi-hero-card"
        aria-label="Q-Immerse overview"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <div
          className="qi-hero-bg"
          style={{ backgroundImage: "url('/images/qimmerse-cryostat-hero.jpg')" }}
          aria-hidden="true"
        />
        <div className="qi-hero-scrim" aria-hidden="true" />

        <div className="qi-hero-content">
          <p className="qi-kicker">
            <span className="qi-live-dot" />
            Q-IMMERSE &middot; QUANTUM LAB OS
          </p>
          <h1>
            {user
              ? `Welcome back, ${user.full_name.split(" ")[0]}.`
              : (
                <>
                  Quantum intuition,{" "}
                  <span>built in 3D.</span>
                </>
              )}
          </h1>
          <p className="qi-hero-desc">
            Explore 12 interactive HDR virtual physics labs, inspect a 15 mK dilution refrigerator, drill FSRS spaced-repetition flashcards with KaTeX math, and ask Aria AI right inside every experiment.
          </p>
          <div className="qi-hero-actions">
            <Link to="/experiments" className="qi-btn qi-btn-primary">
              Explore 12 3D Labs <ArrowRight size={15} />
            </Link>
            <Link to="/flashcards" className="qi-btn qi-btn-secondary">
              <Layers size={15} />
              {dueCount > 0 ? `Review ${dueCount} Cards` : "Flashcards Studio"}
            </Link>
          </div>
          <div className="qi-hero-meta">
            <span><FlaskConical size={13} /> 12 Studio 3D Labs</span>
            <span><Layers size={13} /> {cards.length} FSRS Flashcards</span>
            <span><BookOpen size={13} /> 8 Modules · {lessons.length} Lessons</span>
          </div>
        </div>

        <div className="qi-hero-telemetry">
          <div className="qi-hero-stat">
            <strong>15 mK</strong>
            <small>Cryostat Stage</small>
          </div>
          <span className="qi-hero-sep" />
          <div className="qi-hero-stat">
            <strong>{masteredCount}/{cards.length}</strong>
            <small>Cards Mastered</small>
          </div>
          <span className="qi-hero-sep" />
          <div className="qi-hero-stat">
            <strong>{streak}d</strong>
            <small>Study Streak</small>
          </div>
        </div>
      </motion.section>

      {/* ── Crisp 4-Card KPI Strip ─────────────────────────────────────────── */}
      <motion.section
        className="qi-kpi-strip"
        aria-label="Workspace telemetry"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
      >
        <Link to="/experiments" className="qi-kpi-card">
          <span className="qi-kpi-icon">
            <FlaskConical size={18} />
          </span>
          <span>
            <strong>12 Studio 3D Labs</strong>
            <small>HDR bloom · Projector mode</small>
          </span>
        </Link>
        <Link to="/flashcards" className="qi-kpi-card">
          <span className="qi-kpi-icon" style={{ color: "#fbbf24" }}>
            <Layers size={18} />
          </span>
          <span>
            <strong>{dueCount} cards due today</strong>
            <small>FSRS power-law recall</small>
          </span>
        </Link>
        <Link to="/labs/studio" className="qi-kpi-card">
          <span className="qi-kpi-icon" style={{ color: "#34d399" }}>
            <Code2 size={18} />
          </span>
          <span>
            <strong>Circuit Studio</strong>
            <small>Qiskit · Cirq · PennyLane</small>
          </span>
        </Link>
        <Link to={`/learn/${next.moduleId}/${next.id}`} className="qi-kpi-card">
          <span className="qi-kpi-icon" style={{ color: "#60a5fa" }}>
            <BookOpen size={18} />
          </span>
          <span>
            <strong>{completed} / {lessons.length} lessons</strong>
            <small>{completed ? "Continue curriculum" : "Start Module 01"}</small>
          </span>
        </Link>
      </motion.section>

      {/* ── Flagship Bento: Daily Live Flashcard + Qubit Angle Sandbox ────── */}
      <section className="qi-bento-top" aria-label="Daily recall and qubit sandbox">
        <div className="qi-panel">
          <div className="qi-panel-head">
            <div>
              <p className="qi-kicker" style={{ marginBottom: 4 }}>ACTIVE RECALL · DAILY DRILL</p>
              <h2>Flip a quantum card right now.</h2>
            </div>
            <Link to="/flashcards" className="qi-link-quiet">
              Full Studio <ArrowUpRight size={14} />
            </Link>
          </div>
          <FlashcardDeckView
            cards={dailyDeck}
            compact
            enableKeyboard={false}
          />
        </div>

        <div className="qi-panel" style={{ justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="qi-panel-head">
              <div>
                <p className="qi-kicker" style={{ marginBottom: 4 }}>LIVE STATE SANDBOX</p>
                <h2>Rotate a qubit.</h2>
              </div>
              <Link to="/labs/studio" className="qi-link-quiet">
                Studio <ArrowUpRight size={14} />
              </Link>
            </div>
            <p style={{ fontSize: 13, color: "var(--qi-muted)", margin: 0, lineHeight: 1.6 }}>
              Sweep polar angle θ with an RY rotation and watch the Born-rule measurement odds respond instantly.
            </p>
            <div className="qi-qubit-bars">
              <div className="qi-qubit-row">
                <span>|0⟩</span>
                <div className="qi-qubit-track">
                  <i style={{ width: `${probability}%` }} />
                </div>
                <strong style={{ textAlign: "right" }}>{probability}%</strong>
              </div>
              <div className="qi-qubit-row is-one">
                <span>|1⟩</span>
                <div className="qi-qubit-track">
                  <i style={{ width: `${100 - probability}%` }} />
                </div>
                <strong style={{ textAlign: "right" }}>{100 - probability}%</strong>
              </div>
            </div>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--qi-ink-2)", marginBottom: 6 }}>
                <span>Polar angle θ</span>
                <strong style={{ fontFamily: "var(--qi-mono)", color: "var(--qi-cyan)" }}>{angle}°</strong>
              </div>
              <input
                aria-label="Rotation angle theta"
                type="range"
                min="0"
                max="180"
                step="1"
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
                className="qi-qubit-slider"
              />
            </div>
            <div className="qi-qubit-equation">
              P(0) = cos²(θ/2) = <strong>{(probability / 100).toFixed(2)}</strong>
            </div>
          </div>

          <Link to="/quantum-lens" className="qi-kpi-card" style={{ marginTop: 6 }}>
            <span className="qi-kpi-icon" style={{ color: "#fbbf24" }}>
              <Cpu size={18} />
            </span>
            <span>
              <strong>15 mK Cryostat Atlas</strong>
              <small>Inspect all 10 cutaway stages in 3D</small>
            </span>
            <ArrowUpRight size={15} className="ml-auto text-slate-400" />
          </Link>
        </div>
      </section>

      {/* ── 12 Studio 3D Virtual Labs (Glass Tilt Grid) ───────────────────── */}
      <motion.section
        aria-label="Studio 3D virtual labs"
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="qi-section-head">
          <div>
            <p className="qi-kicker">STUDIO 3D WORKBENCHES</p>
            <h2>Step straight inside the physics.</h2>
            <p>Every lab includes live Ask Aria context, built-in flashcards, projector mode, and printable lab records.</p>
          </div>
          <Link to="/experiments" className="qi-link-quiet">
            Browse full catalog <ArrowRight size={14} />
          </Link>
        </div>

        <div className="qi-labs-grid">
          {FEATURED_3D_LABS.map((lab) => {
            const Icon = lab.icon;
            return (
              <GlassTiltCard key={lab.to} maxTilt={5}>
                <Link to={lab.to} className="qi-lab-tile" style={{ height: "100%" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div className="qi-lab-tile-top">
                      <span className="qi-lab-glyph">
                        <Icon size={16} />
                      </span>
                      <span className="qi-lab-num">LAB {lab.num}</span>
                    </div>
                    <div>
                      <h3>{lab.title}</h3>
                      <p>{lab.desc}</p>
                    </div>
                  </div>
                  <div className="qi-lab-foot">
                    <span>{lab.meta}</span>
                    <ArrowUpRight size={13} />
                  </div>
                </Link>
              </GlassTiltCard>
            );
          })}
        </div>
      </motion.section>

      {/* ── Balanced 4×2 Structured Curriculum (ZERO Orphan Slot!) ─────────── */}
      <section aria-label="Structured learning path">
        <div className="qi-section-head">
          <div>
            <p className="qi-kicker">CANONICAL 8-MODULE PATH</p>
            <h2>{completed ? "Keep your momentum." : "Build from first principles."}</h2>
            <p>Read the theory, test the 3D lab, then lock it into memory with module-linked flashcards.</p>
          </div>
          <Link to="/learn" className="qi-link-quiet">
            Full learning path <ArrowRight size={14} />
          </Link>
        </div>

        <div className="qi-modules-grid">
          {modules.map((m, i) => {
            const lesson =
              m.lessons.find((l) => !isCompleted(m.id, l.id)) || m.lessons[0];
            const deckStats = getDeckStats(m.id);
            return (
              <article key={m.id} className="qi-mod-card">
                <Link to={`/learn/${m.id}/${lesson.id}`} className="qi-mod-visual">
                  <span className="qi-mod-index">MOD {m.number}</span>
                  <ModuleBlueprint index={i} />
                </Link>
                <div className="qi-mod-body">
                  <Link to={`/learn/${m.id}/${lesson.id}`} className="qi-mod-title">
                    {m.title}
                  </Link>
                  <p className="qi-mod-sub">{m.subtitle}</p>
                  <div className="qi-mod-foot">
                    <Link to={`/learn/${m.id}/${lesson.id}`} className="qi-mod-link">
                      {m.lessons.length} lessons <ArrowUpRight size={13} />
                    </Link>
                    {deckStats.total > 0 && (
                      <button
                        type="button"
                        className="qi-mod-deck-btn"
                        onClick={() => openQuickDrawer({ deckId: m.id, title: `${m.number} · ${m.title}` })}
                        title="Open flashcards for this module"
                      >
                        <Layers size={11} /> {deckStats.total} {deckStats.total === 1 ? "card" : "cards"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
