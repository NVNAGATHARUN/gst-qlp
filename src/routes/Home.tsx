import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Atom,
  BookOpen,
  Check,
  Code2,
  Cpu,
  FlaskConical,
  Lock,
  Mountain,
  Play,
  Radio,
  Search,
  Sparkles,
  Waves,
  Zap,
} from "lucide-react";
import { QuantumOrb, CircuitMotif, WaveMotif } from "../components/QuantumArtwork";
import { V3_CURRICULUM } from "../content/curriculum";
import { useAuth } from "../providers/AuthProvider";
import { useLessonProgress } from "../hooks/useLessonProgress";

/** 8 distinct glowing visual themes + custom SVGs so every module card feels unique. */
const MODULE_VISUALS: {
  bg: string;
  accent: string;
  label: string;
  render: () => React.ReactNode;
}[] = [
  {
    bg: "linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #0f172a 100%)",
    accent: "#a5b4fc",
    label: "FOUNDATIONS",
    render: () => (
      <div className="flex flex-col items-center justify-center h-full text-center">
        <div className="text-3xl font-extrabold tracking-tight text-indigo-200 font-serif">
          α<span className="text-cyan-300"> + </span>βi
        </div>
        <span className="text-[9px] font-mono tracking-widest text-indigo-300/80 mt-1">
          HILBERT SPACE · |ψ⟩
        </span>
      </div>
    ),
  },
  {
    bg: "linear-gradient(135deg, #083344 0%, #0e7490 52%, #0f172a 100%)",
    accent: "#67e8f9",
    label: "QUANTUM STATES",
    render: () => (
      <div className="ql-mini-orb scale-95">
        <QuantumOrb compact />
      </div>
    ),
  },
  {
    bg: "linear-gradient(135deg, #2e1065 0%, #6d28d9 52%, #0f172a 100%)",
    accent: "#c4b5fd",
    label: "GATES & CIRCUITS",
    render: () => <CircuitMotif />,
  },
  {
    bg: "linear-gradient(135deg, #064e3b 0%, #0f766e 52%, #0f172a 100%)",
    accent: "#6ee7b7",
    label: "INTERFERENCE",
    render: () => <WaveMotif />,
  },
  {
    bg: "linear-gradient(135deg, #4c0519 0%, #be123c 48%, #1e1b4b 100%)",
    accent: "#fda4af",
    label: "ENTANGLEMENT",
    render: () => (
      <svg viewBox="0 0 180 80" className="w-40 h-20 opacity-90">
        <circle cx="62" cy="40" r="24" fill="none" stroke="#fda4af" strokeWidth="2.5" opacity="0.85" />
        <circle cx="118" cy="40" r="24" fill="none" stroke="#67e8f9" strokeWidth="2.5" opacity="0.85" />
        <path d="M 62 40 Q 90 10 118 40 Q 90 70 62 40" fill="none" stroke="#fde047" strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="62" cy="40" r="4.5" fill="#fda4af" />
        <circle cx="118" cy="40" r="4.5" fill="#67e8f9" />
      </svg>
    ),
  },
  {
    bg: "linear-gradient(135deg, #172554 0%, #1d4ed8 48%, #4c1d95 100%)",
    accent: "#93c5fd",
    label: "ALGORITHMS",
    render: () => (
      <svg viewBox="0 0 180 80" className="w-44 h-20">
        {[18, 20, 19, 64, 17, 22, 18].map((h, idx) => (
          <rect
            key={idx}
            x={22 + idx * 20}
            y={70 - h}
            width="12"
            height={h}
            rx="3"
            fill={idx === 3 ? "#fbbf24" : "#60a5fa"}
            opacity={idx === 3 ? 1 : 0.65}
          />
        ))}
        <line x1="16" y1="54" x2="164" y2="54" stroke="#f43f5e" strokeWidth="1.4" strokeDasharray="4 3" />
      </svg>
    ),
  },
  {
    bg: "linear-gradient(135deg, #451a03 0%, #b45309 50%, #1e1b4b 100%)",
    accent: "#fcd34d",
    label: "HYBRID NISQ",
    render: () => (
      <svg viewBox="0 0 180 80" className="w-44 h-20">
        <path
          d="M 14 24 Q 48 16 74 44 T 118 62 T 166 28"
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="110" cy="60" r="6" fill="#34d399" stroke="#fff" strokeWidth="1.6" />
        <line x1="110" y1="60" x2="110" y2="74" stroke="#34d399" strokeWidth="1.3" strokeDasharray="2 2" />
      </svg>
    ),
  },
  {
    bg: "linear-gradient(135deg, #0c4a6e 0%, #334155 48%, #020617 100%)",
    accent: "#38bdf8",
    label: "REAL HARDWARE",
    render: () => (
      <svg viewBox="0 0 180 80" className="w-44 h-20">
        {[14, 27, 40, 53].map((y, idx) => (
          <g key={y}>
            <rect x={44 + idx * 9} y={y} width={92 - idx * 18} height="6" rx="3" fill={idx === 3 ? "#fbbf24" : "#38bdf8"} opacity={0.45 + idx * 0.16} />
          </g>
        ))}
        <circle cx="90" cy="68" r="5" fill="#fbbf24" />
        <line x1="90" y1="14" x2="90" y2="68" stroke="#67e8f9" strokeWidth="1.2" opacity="0.5" />
      </svg>
    ),
  },
];

const FEATURED_3D_LABS = [
  {
    title: "Stern–Gerlach 3D",
    tag: "SPIN-½ · BORN RULE",
    desc: "Fire silver atoms through cascading magnetic stages & brass protractors.",
    to: "/experiments/stern-gerlach",
    icon: Atom,
    gradient: "from-cyan-500/25 via-sky-500/10 to-slate-950/90",
    border: "border-cyan-400/35 hover:border-cyan-300",
    badge: "text-cyan-300",
  },
  {
    title: "Mach–Zehnder 3D",
    tag: "INTERFEROMETRY",
    desc: "Toggle beam splitters, shift phase φ & collapse fringes with a path sensor.",
    to: "/experiments/mach-zehnder",
    icon: Waves,
    gradient: "from-indigo-500/25 via-blue-500/10 to-slate-950/90",
    border: "border-indigo-400/35 hover:border-indigo-300",
    badge: "text-indigo-300",
  },
  {
    title: "Double-Slit 3D",
    tag: "HUYGENS SHADER",
    desc: "Custom GLSL wave tank across the visible spectrum with live slit shutters.",
    to: "/experiments/double-slit",
    icon: Sparkles,
    gradient: "from-violet-500/25 via-fuchsia-500/10 to-slate-950/90",
    border: "border-violet-400/35 hover:border-violet-300",
    badge: "text-violet-300",
  },
  {
    title: "BB84 QKD 3D",
    tag: "QUANTUM CRYPTO",
    desc: "Rotate polarizer wheels & catch Eve live with the 11% QBER security gauge.",
    to: "/experiments/bb84",
    icon: Lock,
    gradient: "from-rose-500/25 via-pink-500/10 to-slate-950/90",
    border: "border-rose-400/35 hover:border-rose-300",
    badge: "text-rose-300",
  },
  {
    title: "Cavity QED 3D",
    tag: "OPTICAL CAVITY · MALUS",
    desc: "Trapped atom Rabi swaps between concave mirrors + polarizer wheel.",
    to: "/experiments/cavity-qed",
    icon: Zap,
    gradient: "from-amber-500/25 via-orange-500/10 to-slate-950/90",
    border: "border-amber-400/35 hover:border-amber-300",
    badge: "text-amber-300",
  },
  {
    title: "Bell / CHSH 3D",
    tag: "NOBEL 2022 · S > 2",
    desc: "Entangled SPDC crystal pairs breaking the classical correlation bound.",
    to: "/experiments/bell-state",
    icon: Sparkles,
    gradient: "from-fuchsia-500/25 via-purple-500/10 to-slate-950/90",
    border: "border-fuchsia-400/35 hover:border-fuchsia-300",
    badge: "text-fuchsia-300",
  },
  {
    title: "Grover’s Search 3D",
    tag: "√N SPEEDUP",
    desc: "Amplitude pillars plunge below zero on Oracle flips & shoot up on Diffusion.",
    to: "/experiments/grover",
    icon: Search,
    gradient: "from-purple-500/25 via-violet-500/10 to-slate-950/90",
    border: "border-purple-400/35 hover:border-purple-300",
    badge: "text-purple-300",
  },
  {
    title: "Teleportation 3D",
    tag: "NO-CLONING · NO-FTL",
    desc: "Dual 3D Bloch spheres linked by Bell pairs & classical feed-forward pulses.",
    to: "/experiments/teleportation",
    icon: Radio,
    gradient: "from-emerald-500/25 via-teal-500/10 to-slate-950/90",
    border: "border-emerald-400/35 hover:border-emerald-300",
    badge: "text-emerald-300",
  },
  {
    title: "Decoherence 3D (T₁/T₂)",
    tag: "NISQ BLOCH REALITY",
    desc: "Watch a glowing Bloch vector spiral inward & lose purity under live noise.",
    to: "/experiments/decoherence",
    icon: Activity,
    gradient: "from-red-500/25 via-rose-500/10 to-slate-950/90",
    border: "border-rose-400/35 hover:border-rose-300",
    badge: "text-rose-300",
  },
  {
    title: "VQE Energy 3D",
    tag: "MOLECULAR GROUND STATE",
    desc: "Roll a variational qubit state downhill across a glowing 3D H₂ surface.",
    to: "/experiments/vqe",
    icon: Mountain,
    gradient: "from-yellow-500/25 via-amber-500/10 to-slate-950/90",
    border: "border-yellow-400/35 hover:border-yellow-300",
    badge: "text-yellow-300",
  },
];

export default function Home() {
  const { user } = useAuth();
  const { isCompleted, isLoading, error } = useLessonProgress();
  const [angle, setAngle] = useState(90);
  const modules = V3_CURRICULUM.filter(
    (m) => m.status === "available" && m.lessons.length,
  );
  const lessons = modules.flatMap((m) => m.lessons);
  const completed = lessons.filter((l) => isCompleted(l.moduleId, l.id)).length;
  const next =
    lessons.find((l) => !isCompleted(l.moduleId, l.id)) || lessons[0];
  const probability = Math.round(Math.cos((angle * Math.PI) / 360) ** 2 * 100);

  return (
    <div className="ql-page ql-overview">
      {/* ── Top Header ─────────────────────────────────────────────────────── */}
      <div className="ql-page-heading">
        <div>
          <p className="ql-eyebrow flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Q-IMMERSE STUDIO 3D &middot; INTERACTIVE QUANTUM PLATFORM
          </p>
          <h1>
            {user
              ? `Welcome back, ${user.full_name.split(" ")[0]}.`
              : "Experience quantum computing in 3D."}
          </h1>
          <p>
            10 Studio 3D virtual labs, a 3D Dilution Refrigerator, live Qiskit simulation, and an AI mentor — all in your browser.
          </p>
        </div>
        <div className="ql-heading-actions">
          <Link
            to="/experiments"
            className="ql-button inline-flex items-center gap-2 font-bold text-white border border-cyan-300/40 shadow-[0_0_24px_rgba(34,211,238,0.28)]"
            style={{ background: "linear-gradient(135deg, #4f46e5 0%, #0891b2 100%)" }}
          >
            <Sparkles size={16} /> Explore 10 3D Labs
          </Link>
          <Link to="/quantum-lens" className="ql-button ql-button-white">
            <Cpu size={15} /> 3D Cryostat
          </Link>
        </div>
      </div>

      {/* ── Luminous Hero Banner ──────────────────────────────────────────── */}
      <section
        className="ql-hero relative overflow-hidden"
        aria-label="Begin your quantum journey"
        style={{
          background:
            "radial-gradient(circle at 80% 35%, rgba(34,211,238,0.22) 0%, rgba(99,102,241,0.22) 32%, rgba(9,14,32,0.98) 72%)",
          borderColor: "rgba(103,232,249,0.22)",
          boxShadow: "0 24px 60px rgba(8,15,40,0.55), inset 0 1px 0 rgba(255,255,255,0.08)",
        }}
      >
        <div className="ql-hero-copy">
          <span className="ql-hero-label">
            <span /> HDR STUDIO 3D &middot; INTERACTIVE PHYSICS
          </span>
          <h2>
            Big ideas.
            <br />
            Small particles.
            <br />
            <em className="bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent not-italic font-extrabold">
              Real 3D intuition.
            </em>
          </h2>
          <p>
            Fire silver atoms, bend single photons, catch eavesdroppers, roll qubits down molecular energy valleys, and inspect a 15 mK cryostat — no setup required.
          </p>
          <div className="ql-hero-actions">
            <Link
              to="/experiments"
              className="ql-button ql-button-mint"
            >
              Launch 3D Labs <ArrowRight size={17} />
            </Link>
            <Link to={`/learn/${next.moduleId}/${next.id}`} className="ql-hero-secondary">
              <Play size={15} /> {completed ? "Continue lessons" : "Start learning path"}
            </Link>
          </div>
          <div className="ql-hero-footnote">
            <span>10 Studio 3D Labs &middot; 8 Modules</span>
            <span>
              Projector mode &amp; Lab PDFs built-in <ArrowDown size={12} />
            </span>
          </div>
        </div>
        <div className="ql-hero-art">
          <span className="ql-art-caption">THE BEAUTY OF POSSIBILITY</span>
          <QuantumOrb />
          <div className="ql-state-caption">
            <span className="ql-state-dot" />
            <span>|ψ⟩ = α|0⟩ + β|1⟩</span>
            <span className="ql-art-small">A WORLD BEYOND 0 AND 1</span>
          </div>
        </div>
      </section>

      {/* ── Quick Metrics Strip ───────────────────────────────────────────── */}
      <section className="ql-overview-strip" aria-label="Workspace at a glance">
        <Link to="/experiments" className="hover:opacity-90 transition-opacity">
          <span className="ql-stat-icon" style={{ background: "rgba(34,211,238,0.14)", color: "#22d3ee" }}>
            <FlaskConical size={19} />
          </span>
          <span>
            <strong>10 Studio 3D Labs</strong>
            <small>HDR bloom · Eco mobile mode</small>
          </span>
        </Link>
        <Link to="/learn" className="hover:opacity-90 transition-opacity">
          <span className="ql-stat-icon" style={{ background: "rgba(99,102,241,0.15)", color: "#a5b4fc" }}>
            <BookOpen size={19} />
          </span>
          <span>
            <strong>{modules.length} learning modules</strong>
            <small>{lessons.length} interactive lessons</small>
          </span>
        </Link>
        <Link to="/labs/studio" className="hover:opacity-90 transition-opacity">
          <span className="ql-stat-icon" style={{ background: "rgba(16,185,129,0.15)", color: "#6ee7b7" }}>
            <Code2 size={19} />
          </span>
          <span>
            <strong>Circuit Studio</strong>
            <small>Qiskit · Cirq · PennyLane</small>
          </span>
        </Link>
        <Link to="/progress">
          <span
            className="ql-progress-ring"
            style={
              {
                "--progress": `${(completed / lessons.length) * 360}deg`,
              } as React.CSSProperties
            }
          >
            {error ? "—" : isLoading ? "…" : completed}
          </span>
          <span>
            <strong>
              {error
                ? "Progress unavailable"
                : `${completed} of ${lessons.length} lessons`}
            </strong>
            <small>
              {user ? "Your learning progress" : "Sign in to track your journey"}
            </small>
          </span>
          <ArrowUpRight size={17} />
        </Link>
      </section>

      {/* ── Flagship Studio 3D Labs Gallery ───────────────────────────────── */}
      <section className="mb-8" aria-label="Featured 3D virtual quantum labs">
        <div className="ql-section-heading mb-4">
          <div>
            <span className="ql-eyebrow">FLAGSHIP EXPERIENCE &middot; INTERACTIVE 3D</span>
            <h2>Step straight inside the quantum lab.</h2>
          </div>
          <Link to="/experiments">
            View all 10 labs <ArrowRight size={15} />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
          {FEATURED_3D_LABS.map((lab) => {
            const Icon = lab.icon;
            return (
              <Link
                key={lab.to}
                to={lab.to}
                className={`group relative rounded-2xl p-4 border bg-gradient-to-br ${lab.gradient} ${lab.border} transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] flex flex-col justify-between min-h-[156px]`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className={`p-2 rounded-xl bg-slate-950/60 border border-white/10 ${lab.badge}`}>
                      <Icon size={16} />
                    </span>
                    <ArrowUpRight
                      size={16}
                      className="text-slate-400 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                    />
                  </div>
                  <div className={`text-[9.5px] font-mono font-bold tracking-wider ${lab.badge} mb-1`}>
                    {lab.tag}
                  </div>
                  <h3 className="text-[14.5px] font-bold text-white leading-snug mb-1">
                    {lab.title}
                  </h3>
                  <p className="text-[11.5px] text-slate-300/90 leading-relaxed line-clamp-2">
                    {lab.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ── Main Two-Column Curriculum + Live Qubit Sandbox ───────────────── */}
      <div className="ql-home-columns">
        <div className="ql-home-primary">
          <div className="ql-section-heading">
            <div>
              <span className="ql-eyebrow">STRUCTURED LEARNING PATH</span>
              <h2>
                {completed ? "Keep your momentum." : "Start with the fundamentals."}
              </h2>
            </div>
            <Link to="/learn">
              View learning path <ArrowRight size={15} />
            </Link>
          </div>
          <div className="ql-course-grid">
            {modules.map((m, i) => {
              const vis = MODULE_VISUALS[i % MODULE_VISUALS.length];
              const done = m.lessons.filter((l) => isCompleted(m.id, l.id)).length;
              const lesson =
                m.lessons.find((l) => !isCompleted(m.id, l.id)) || m.lessons[0];
              return (
                <Link
                  key={m.id}
                  to={`/learn/${m.id}/${lesson.id}`}
                  className="ql-course-card group transition-all duration-300 hover:-translate-y-1 hover:border-white/25"
                >
                  <div
                    className="ql-course-art relative overflow-hidden"
                    style={{ background: vis.bg }}
                  >
                    <span
                      className="ql-course-number"
                      style={{ color: vis.accent, borderColor: "rgba(255,255,255,0.18)" }}
                    >
                      MODULE {m.number}
                    </span>
                    <div className="w-full h-full flex items-center justify-center pt-3">
                      {vis.render()}
                    </div>
                  </div>
                  <div className="ql-course-body">
                    <span className="ql-course-meta" style={{ color: vis.accent }}>
                      {vis.label}
                    </span>
                    <h3>{m.title}</h3>
                    <p>{m.subtitle}</p>
                    <div className="ql-course-bottom">
                      <span>
                        <BookOpen size={13} /> {m.lessons.length} lessons
                      </span>
                      <span className="ql-round-arrow">
                        {done === m.lessons.length ? (
                          <Check size={16} />
                        ) : (
                          <ArrowUpRight size={16} />
                        )}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <aside className="ql-home-secondary">
          {/* Interactive Qubit Angle Preview */}
          <div className="ql-sandbox-card">
            <div className="ql-card-kicker">
              <span className="ql-dot" /> A LITTLE EXPERIMENT{" "}
              <FlaskConical size={15} />
            </div>
            <h3>A qubit. A world of possibility.</h3>
            <p>Rotate the state. Watch the odds change.</p>
            <div className="ql-probability-bars">
              <div>
                <span>|0⟩</span>
                <div>
                  <i style={{ width: `${probability}%` }} />
                </div>
                <strong>{probability}%</strong>
              </div>
              <div>
                <span>|1⟩</span>
                <div>
                  <i style={{ width: `${100 - probability}%` }} />
                </div>
                <strong>{100 - probability}%</strong>
              </div>
            </div>
            <label className="ql-range-label" htmlFor="quick-angle">
              Rotation angle θ <span>{angle}°</span>
            </label>
            <input
              id="quick-angle"
              type="range"
              min="0"
              max="180"
              step="1"
              value={angle}
              onChange={(e) => setAngle(Number(e.target.value))}
            />
            <div className="ql-range-endpoints">
              <span>|0⟩</span>
              <span>|+⟩</span>
              <span>|1⟩</span>
            </div>
            <p className="ql-sandbox-explainer" aria-live="polite">
              {angle === 90
                ? "Equal probabilities. Measuring gives 0 or 1 with a 50% chance."
                : `After a Y rotation, P(0) = cos²(θ/2). Here, that’s ${probability}%.`}
            </p>
            <Link to="/labs/studio">
              Take it to the circuit studio <ArrowRight size={15} />
            </Link>
          </div>

          {/* Cryostat Spotlight */}
          <Link
            to="/quantum-lens"
            className="block rounded-2xl p-5 border border-amber-400/30 bg-gradient-to-br from-amber-500/18 via-slate-900/90 to-slate-950 hover:border-amber-300/60 transition-all hover:-translate-y-0.5"
          >
            <div className="text-[10px] font-mono font-bold tracking-widest text-amber-300 mb-2 flex items-center gap-1.5">
              <Cpu size={13} /> 3D HARDWARE ATLAS
            </div>
            <h3 className="text-base font-bold text-white mb-1">
              Explore the 15 mK Cryostat
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed mb-3">
              Cutaway dilution refrigerator with HDR bloom, signal tracing, and original explanations for all 10 stages.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
              Inspect 3D Model <ArrowUpRight size={14} />
            </span>
          </Link>

          {/* Aria AI Co-pilot Card */}
          <div className="ql-mentor-card">
            <span className="ql-mentor-symbol">
              <Sparkles size={22} />
            </span>
            <span className="ql-course-meta">YOUR THINKING PARTNER</span>
            <h3>
              Good questions lead
              <br />
              to great discoveries.
            </h3>
            <p>
              Stuck on any 3D lab or concept? Click <strong>Ask Aria</strong> inside any experiment for live contextual help.
            </p>
            <button
              className="ql-button ql-button-white"
              onClick={() =>
                window.dispatchEvent(new Event("quantum-lens:open-mentor"))
              }
            >
              Let’s figure it out <ArrowUpRight size={15} />
            </button>
            <small>The quantum engine computes. AI explains.</small>
          </div>
        </aside>
      </div>
    </div>
  );
}
