import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Award, ArrowLeft, Play, RotateCcw, CheckCircle2, AlertTriangle,
  Layers, Code, ShieldCheck, Sparkles, Bug, Eye, Zap, RefreshCw,
  Cpu, FileCheck, HelpCircle, Compass, Bot, ChevronDown, ChevronUp,
  Check, X, Activity, Gauge, Info, ExternalLink, Lightbulb
} from 'lucide-react';
import { InlineMath, BlockMath } from 'react-katex';
import 'katex/dist/katex.min.css';

import {
  getChallenge,
  evaluateChallenge,
  type ChallengeDefinition,
  type AssessmentResult,
} from '../api/challenges';
import type { CircuitIR, GateOperation, SupportedGate, NormalizedSimulationResult } from '../types/quantum';
import { simulateCircuit } from '../api/quantum';
import BlochSphere3D from '../components/BlochSphere3D';
import { useQuantumSession } from '../providers/QuantumSessionProvider';
import { useAuth } from '../providers/AuthProvider';
import { fetchProgressSummary, type StudentProgressSummary } from '../api/progress';

/* ─── Categorized Tactile Gate Palette Definitions ─────────── */
interface GatePaletteItem {
  gate: SupportedGate;
  label: string;
  name: string;
  category: 'Superposition' | 'Pauli' | 'Phase' | 'Entangling' | 'Non-Unitary';
  desc: string;
  formula: string;
  colorBorder: string;
  colorBg: string;
  colorText: string;
  colorGlow: string;
}

const PALETTE_GATES: GatePaletteItem[] = [
  {
    gate: 'H',
    label: 'H',
    name: 'Hadamard',
    category: 'Superposition',
    desc: 'Creates equal superposition: |0⟩ → (|0⟩+|1⟩)/√2',
    formula: '1/√2 [[1, 1], [1, -1]]',
    colorBorder: 'border-cyan-500/50',
    colorBg: 'bg-cyan-950/40 hover:bg-cyan-900/60',
    colorText: 'text-cyan-300',
    colorGlow: 'shadow-[0_0_12px_rgba(6,182,212,0.4)]',
  },
  {
    gate: 'X',
    label: 'X',
    name: 'Pauli-X (NOT)',
    category: 'Pauli',
    desc: 'Bit-flip: inverts |0⟩ ↔ |1⟩',
    formula: '[[0, 1], [1, 0]]',
    colorBorder: 'border-emerald-500/50',
    colorBg: 'bg-emerald-950/40 hover:bg-emerald-900/60',
    colorText: 'text-emerald-300',
    colorGlow: 'shadow-[0_0_12px_rgba(16,185,129,0.4)]',
  },
  {
    gate: 'Y',
    label: 'Y',
    name: 'Pauli-Y',
    category: 'Pauli',
    desc: 'Bit and phase flip: |0⟩ → i|1⟩, |1⟩ → -i|0⟩',
    formula: '[[0, -i], [i, 0]]',
    colorBorder: 'border-emerald-500/50',
    colorBg: 'bg-emerald-950/40 hover:bg-emerald-900/60',
    colorText: 'text-emerald-300',
    colorGlow: 'shadow-[0_0_12px_rgba(16,185,129,0.4)]',
  },
  {
    gate: 'Z',
    label: 'Z',
    name: 'Pauli-Z (Phase)',
    category: 'Pauli',
    desc: 'Phase-flip: |0⟩ → |0⟩, |1⟩ → -|1⟩ (Flips |Φ⁺⟩ ↔ |Φ⁻⟩)',
    formula: '[[1, 0], [0, -1]]',
    colorBorder: 'border-amber-500/50',
    colorBg: 'bg-amber-950/40 hover:bg-amber-900/60',
    colorText: 'text-amber-300',
    colorGlow: 'shadow-[0_0_12px_rgba(245,158,11,0.4)]',
  },
  {
    gate: 'S',
    label: 'S',
    name: 'Phase (√Z)',
    category: 'Phase',
    desc: 'Quarter phase rotation (π/2): |1⟩ → i|1⟩',
    formula: 'diag(1, i)',
    colorBorder: 'border-purple-500/50',
    colorBg: 'bg-purple-950/40 hover:bg-purple-900/60',
    colorText: 'text-purple-300',
    colorGlow: 'shadow-[0_0_12px_rgba(168,85,247,0.4)]',
  },
  {
    gate: 'T',
    label: 'T',
    name: 'π/8 (√S)',
    category: 'Phase',
    desc: 'Eighth phase rotation (π/4): |1⟩ → e^(iπ/4)|1⟩',
    formula: 'diag(1, e^(iπ/4))',
    colorBorder: 'border-purple-500/50',
    colorBg: 'bg-purple-950/40 hover:bg-purple-900/60',
    colorText: 'text-purple-300',
    colorGlow: 'shadow-[0_0_12px_rgba(168,85,247,0.4)]',
  },
  {
    gate: 'CX',
    label: 'CX',
    name: 'CNOT',
    category: 'Entangling',
    desc: 'Controlled-NOT: inverts target qubit when control is |1⟩',
    formula: '|0⟩⟨0|⊗I + |1⟩⟨1|⊗X',
    colorBorder: 'border-indigo-500/50',
    colorBg: 'bg-indigo-950/40 hover:bg-indigo-900/60',
    colorText: 'text-indigo-300',
    colorGlow: 'shadow-[0_0_12px_rgba(99,102,241,0.4)]',
  },
  {
    gate: 'CZ',
    label: 'CZ',
    name: 'Controlled-Z',
    category: 'Entangling',
    desc: 'Applies phase flip (-1) only to state |11⟩',
    formula: '|0⟩⟨0|⊗I + |1⟩⟨1|⊗Z',
    colorBorder: 'border-indigo-500/50',
    colorBg: 'bg-indigo-950/40 hover:bg-indigo-900/60',
    colorText: 'text-indigo-300',
    colorGlow: 'shadow-[0_0_12px_rgba(99,102,241,0.4)]',
  },
  {
    gate: 'SWAP',
    label: 'SWAP',
    name: 'Swap',
    category: 'Entangling',
    desc: 'Exchanges quantum states between two wires',
    formula: '[[1,0,0,0],[0,0,1,0],[0,1,0,0],[0,0,0,1]]',
    colorBorder: 'border-indigo-500/50',
    colorBg: 'bg-indigo-950/40 hover:bg-indigo-900/60',
    colorText: 'text-indigo-300',
    colorGlow: 'shadow-[0_0_12px_rgba(99,102,241,0.4)]',
  },
  {
    gate: 'MEASURE',
    label: 'M',
    name: 'Measure',
    category: 'Non-Unitary',
    desc: 'Projective Z-basis collapse into classical register',
    formula: '{P₀, P₁}',
    colorBorder: 'border-rose-500/50',
    colorBg: 'bg-rose-950/40 hover:bg-rose-900/60',
    colorText: 'text-rose-300',
    colorGlow: 'shadow-[0_0_12px_rgba(244,63,94,0.4)]',
  },
  {
    gate: 'RESET',
    label: '|0⟩',
    name: 'Reset',
    category: 'Non-Unitary',
    desc: 'Non-unitary reset: forces qubit back to |0⟩',
    formula: '|0⟩⟨ψ|',
    colorBorder: 'border-slate-500/50',
    colorBg: 'bg-slate-900/60 hover:bg-slate-800/80',
    colorText: 'text-slate-300',
    colorGlow: 'shadow-[0_0_12px_rgba(148,163,184,0.4)]',
  },
];

/* ─── Math Formatter for Natural Human Readability ─────────── */
function FormattedMathText({ text }: { text: string }) {
  const parts = text.split(/(\|Phi[+-]>|\|Psi[+-]>|\(\|00>\s*[+-]\s*\|11>\)\/sqrt\(2\)|\|[01]{1,2}>)/g);
  return (
    <span className="leading-relaxed">
      {parts.map((part, i) => {
        if (part === '|Phi+>') {
          return (
            <span key={i} className="inline-flex items-center px-1.5 py-0.5 font-mono text-cyan-300 font-bold bg-cyan-950/70 rounded-md border border-cyan-500/40 mx-0.5 text-xs shadow-sm">
              <InlineMath math="|\Phi^+\rangle" />
            </span>
          );
        }
        if (part === '|Phi->') {
          return (
            <span key={i} className="inline-flex items-center px-1.5 py-0.5 font-mono text-amber-300 font-bold bg-amber-950/70 rounded-md border border-amber-500/40 mx-0.5 text-xs shadow-sm">
              <InlineMath math="|\Phi^-\rangle" />
            </span>
          );
        }
        if (part === '|Psi+>') {
          return (
            <span key={i} className="inline-flex items-center px-1.5 py-0.5 font-mono text-indigo-300 font-bold bg-indigo-950/70 rounded-md border border-indigo-500/40 mx-0.5 text-xs shadow-sm">
              <InlineMath math="|\Psi^+\rangle" />
            </span>
          );
        }
        if (part === '|Psi->') {
          return (
            <span key={i} className="inline-flex items-center px-1.5 py-0.5 font-mono text-purple-300 font-bold bg-purple-950/70 rounded-md border border-purple-500/40 mx-0.5 text-xs shadow-sm">
              <InlineMath math="|\Psi^-\rangle" />
            </span>
          );
        }
        if (part.includes('/sqrt(2)')) {
          const isMinus = part.includes('-');
          return (
            <span key={i} className="inline-flex items-center px-2 py-0.5 font-mono text-emerald-300 font-bold bg-emerald-950/70 rounded-md border border-emerald-500/40 mx-0.5 text-xs shadow-sm">
              <InlineMath math={isMinus ? "\\frac{|00\\rangle - |11\\rangle}{\\sqrt{2}}" : "\\frac{|00\\rangle + |11\\rangle}{\\sqrt{2}}"} />
            </span>
          );
        }
        if (/^\|[01]{1,2}>$/.test(part)) {
          const bits = part.slice(1, -1);
          return (
            <span key={i} className="inline-flex items-center px-1 py-0.5 font-mono text-cyan-200 font-semibold bg-surface-secondary rounded border border-border mx-0.5 text-xs">
              <InlineMath math={`|${bits}\\rangle`} />
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

export default function ChallengeRunner() {
  const { challengeId } = useParams<{ challengeId: string }>();
  const { recordCircuitRun } = useQuantumSession();
  const { token, isAuthenticated, openAuthModal } = useAuth();

  const [challenge, setChallenge] = useState<ChallengeDefinition | null>(null);
  const [circuit, setCircuit] = useState<CircuitIR>({
    version: '1.0',
    qubits: 2,
    classicalBits: 2,
    operations: [],
  });
  const [selectedGate, setSelectedGate] = useState<SupportedGate>('H');
  const [simResult, setSimResult] = useState<NormalizedSimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [assessment, setAssessment] = useState<AssessmentResult | null>(null);
  const [nextStep, setNextStep] = useState<StudentProgressSummary['recommendation'] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // UI Interactive Enhancements
  const [showHint, setShowHint] = useState<boolean>(false);
  const [stateTab, setStateTab] = useState<'amplitudes' | 'probabilities' | 'bloch'>('amplitudes');
  const [selectedBlochQubit, setSelectedBlochQubit] = useState<number>(0);
  const [dismissAuthBanner, setDismissAuthBanner] = useState<boolean>(false);

  // Drag and Drop state
  const [dragOverCell, setDragOverCell] = useState<{ qubit: number; step: number } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [draggedGate, setDraggedGate] = useState<SupportedGate | null>(null);

  // Prediction challenge inputs
  const [predP0, setPredP0] = useState<string>('0.50');
  const [predP1, setPredP1] = useState<string>('0.50');

  // Load challenge
  useEffect(() => {
    if (!challengeId) return;
    getChallenge(challengeId)
      .then((ch) => {
        setChallenge(ch);
        setCircuit(JSON.parse(JSON.stringify(ch.starter_circuit)));
        setAssessment(null);
        setNextStep(null);
        setShowHint(false);
      })
      .catch((err) => setErrorMsg(err.message || 'Challenge not found'));
  }, [challengeId]);

  // Run simulation preview
  const handleSimulate = async () => {
    if (!circuit) return;
    setIsSimulating(true);
    try {
      const res = await simulateCircuit(circuit, 1024);
      setSimResult(res);
      recordCircuitRun(circuit);
    } catch {
      // preview error handled
    } finally {
      setIsSimulating(false);
    }
  };

  useEffect(() => {
    if (circuit.operations.length > 0) {
      handleSimulate();
    }
  }, [circuit.operations.length]);

  // Submit and evaluate against assessment engine
  const handleRunEvaluation = async () => {
    if (!challengeId) return;
    setIsEvaluating(true);
    setErrorMsg(null);
    try {
      const predDict = challenge?.type === 'predict'
        ? { '0': parseFloat(predP0) || 0, '1': parseFloat(predP1) || 0 }
        : undefined;

      const res = await evaluateChallenge(challengeId, circuit, predDict, token);
      setAssessment(res);
      if (token) {
        const summary = await fetchProgressSummary(token);
        setNextStep(summary?.recommendation ?? null);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Evaluation failed');
    } finally {
      setIsEvaluating(false);
    }
  };

  // Wire gate placement & drag-and-drop
  const placeGateAt = (gateToPlace: SupportedGate, qIdx: number, stepIdx: number) => {
    // Filter out any op that already occupies this exact wire and step
    const filteredOps = circuit.operations.filter(
      (o) => !(o.step === stepIdx && (o.targets.includes(qIdx) || (o.controls && o.controls.includes(qIdx))))
    );

    const isMulti = gateToPlace === 'CX' || gateToPlace === 'CZ' || gateToPlace === 'SWAP';
    const targetQubit = isMulti ? (qIdx === circuit.qubits - 1 ? qIdx - 1 : qIdx + 1) : qIdx;
    const controlQubit = isMulti ? qIdx : undefined;

    const newOp: GateOperation = {
      id: `ch-op-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      gate: gateToPlace,
      targets: isMulti ? [targetQubit] : [qIdx],
      controls: controlQubit !== undefined ? [controlQubit] : [],
      step: stepIdx,
      params: gateToPlace.startsWith('R') ? { theta: 1.5708 } : undefined,
    };

    setCircuit({ ...circuit, operations: [...filteredOps, newOp] });
  };

  const moveGate = (opId: string, toQubit: number, toStep: number) => {
    const existingOp = circuit.operations.find((o) => o.id === opId);
    if (!existingOp) return;

    // Remove the moved op and anything at target cell
    const otherOps = circuit.operations.filter(
      (o) => o.id !== opId && !(o.step === toStep && (o.targets.includes(toQubit) || (o.controls && o.controls.includes(toQubit))))
    );

    const isMulti = existingOp.gate === 'CX' || existingOp.gate === 'CZ' || existingOp.gate === 'SWAP';
    const targetQubit = isMulti ? (toQubit === circuit.qubits - 1 ? toQubit - 1 : toQubit + 1) : toQubit;
    const controlQubit = isMulti ? toQubit : undefined;

    const movedOp: GateOperation = {
      ...existingOp,
      targets: isMulti ? [targetQubit] : [toQubit],
      controls: controlQubit !== undefined ? [controlQubit] : [],
      step: toStep,
    };

    setCircuit({ ...circuit, operations: [...otherOps, movedOp] });
  };

  const handleCellClick = (qIdx: number, stepIdx: number) => {
    const existingIdx = circuit.operations.findIndex(
      (o) => o.step === stepIdx && (o.targets.includes(qIdx) || (o.controls && o.controls.includes(qIdx)))
    );

    if (existingIdx >= 0) {
      const newOps = circuit.operations.filter((_, i) => i !== existingIdx);
      setCircuit({ ...circuit, operations: newOps });
      return;
    }

    placeGateAt(selectedGate, qIdx, stepIdx);
  };

  const handleResetStarter = () => {
    if (challenge) {
      setCircuit(JSON.parse(JSON.stringify(challenge.starter_circuit)));
      setSimResult(null);
      setAssessment(null);
      setNextStep(null);
    }
  };

  const handleAskAria = () => {
    window.dispatchEvent(
      new CustomEvent('quantum-lens:studio-context', {
        detail: {
          circuit,
          challengeId,
          challengeTitle: challenge?.title,
          assessment,
        },
      })
    );
    window.dispatchEvent(new Event('quantum-lens:open-mentor'));
  };

  if (!challenge) {
    return (
      <div className="max-w-4xl mx-auto py-20 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto shadow-lg">
          <AlertTriangle className="w-8 h-8 text-amber-400" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-white tracking-tight">Challenge Not Found</h2>
          <p className="text-sm text-slate-400">The requested quantum challenge catalog entry could not be resolved.</p>
        </div>
        <Link
          to="/labs/challenges"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-lg transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Challenge Catalog</span>
        </Link>
      </div>
    );
  }

  const primaryBlochVector = simResult?.reducedStates?.[selectedBlochQubit]?.blochVector ?? { x: 0, y: 0, z: 1 };
  const currentPurity = simResult?.reducedStates?.[selectedBlochQubit]?.purity ?? 1.0;
  const isQubitEntangled = simResult?.reducedStates?.[selectedBlochQubit]?.isEntangled ?? false;

  const totalSlots = Math.max(8, circuit.operations.reduce((m, o) => Math.max(m, o.step), 0) + 3);
  const currentGateCount = circuit.operations.length;
  const currentDepth = Math.max(0, ...circuit.operations.map((o) => o.step + 1));
  const activeGateDef = PALETTE_GATES.find((g) => g.gate === selectedGate) || PALETTE_GATES[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 font-sans">
      {/* ── Breadcrumb & Top Navigation Bar ───────────────────────────────── */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2 font-medium">
          <Link to="/" className="hover:text-cyan-400 transition-colors">Workspace</Link>
          <span>›</span>
          <Link to="/labs/challenges" className="hover:text-cyan-400 transition-colors">Challenges</Link>
          <span>›</span>
          <span className="text-white font-semibold truncate max-w-[200px] sm:max-w-none">{challenge.title}</span>
        </div>

        <button
          onClick={handleAskAria}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-950/60 hover:bg-purple-900/80 border border-purple-500/40 text-purple-300 font-semibold transition-all shadow-md active:scale-95"
        >
          <Bot className="w-3.5 h-3.5 text-purple-400" />
          <span>Ask Aria for a Hint</span>
        </button>
      </div>

      {/* ── Hero Title & Execution Action Header ─────────────────────────── */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-b from-[#131926] to-[#0c1017] border border-cyan-500/20 shadow-2xl flex flex-wrap items-center justify-between gap-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex items-start gap-4 z-10">
          <Link
            to="/labs/challenges"
            title="Back to Catalog"
            className="mt-1 p-2.5 rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 font-bold">
                {challenge.type} Challenge
              </span>
              <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-indigo-950/80 border border-indigo-500/40 text-indigo-300 font-semibold">
                {challenge.difficulty}
              </span>
              <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                ID: {challenge.id}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {challenge.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              {challenge.subtitle || "Verify and optimize quantum circuit properties against phase and fidelity bounds."}
            </p>
          </div>
        </div>

        {/* Hero CTA Button: Run Test Suite */}
        <div className="z-10 flex-shrink-0">
          <button
            onClick={handleRunEvaluation}
            disabled={isEvaluating}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 via-cyan-600 to-teal-500 hover:from-blue-500 hover:to-teal-400 text-white font-black text-xs sm:text-sm tracking-wide flex items-center gap-2.5 shadow-[0_0_25px_rgba(6,182,212,0.4)] hover:shadow-[0_0_35px_rgba(6,182,212,0.6)] active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
          >
            {isEvaluating ? (
              <RefreshCw className="w-4 h-4 animate-spin text-white" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-white" />
            )}
            <span>{isEvaluating ? 'Grading Unit Tests...' : 'RUN TEST SUITE & GRADE'}</span>
          </button>
        </div>
      </div>

      {/* ── Anonymous Notice Banner ───────────────────────────────────────── */}
      {!isAuthenticated && !dismissAuthBanner && (
        <div className="p-3.5 sm:p-4 rounded-xl border border-cyan-500/30 bg-cyan-950/20 backdrop-blur-md text-xs text-slate-300 flex items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2.5">
            <Info className="w-4 h-4 text-cyan-400 flex-shrink-0" />
            <span>Your circuit can be graded anonymously. Sign in to save your verified certificate to your learner mastery profile.</span>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => openAuthModal('login')}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
            >
              Sign In
            </button>
            <button
              onClick={() => setDismissAuthBanner(true)}
              className="p-1 text-slate-400 hover:text-white transition-colors"
              title="Dismiss"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ── Main Two-Column Layout ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ════ LEFT COLUMN: Pedagogy, Objective, Constraints & Results (5 cols) ════ */}
        <div className="lg:col-span-5 space-y-5">
          {/* Challenge Objective Card */}
          <div className="p-5 rounded-2xl bg-[#111622] border border-white/10 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2 tracking-wide">
                <FileCheck className="w-4 h-4 text-cyan-400" />
                <span>Challenge Objective</span>
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10">
                Phase-Sensitive
              </span>
            </div>

            <div className="text-xs text-slate-200 leading-relaxed font-normal">
              <FormattedMathText text={challenge.instructions} />
            </div>

            {/* Target Requirement Callout */}
            <div className="p-3 rounded-xl bg-[#161d2d] border border-cyan-500/30 space-y-1.5 shadow-inner">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block font-semibold">
                Target Verification Requirement
              </span>
              <p className="text-xs font-bold text-cyan-300 font-mono tracking-tight">
                {challenge.target_description}
              </p>
            </div>

            {/* Collapsible Pedagogical Concept Bridge & Hint */}
            <div className="pt-1">
              <button
                onClick={() => setShowHint((prev) => !prev)}
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-purple-950/30 hover:bg-purple-950/50 border border-purple-500/30 text-xs font-bold text-purple-300 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>Understanding the Physics (Hint)</span>
                </div>
                {showHint ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showHint && (
                <div className="mt-2.5 p-3.5 rounded-xl bg-[#151221] border border-purple-500/20 text-xs text-purple-200/90 leading-relaxed space-y-2 animate-in fade-in duration-200">
                  <p>
                    <strong className="text-white">Why measurement counts deceive you:</strong> Standard Born rule measurements in the computational basis &#123;|0⟩, |1⟩&#125; only reveal the squared magnitudes |α|² and |β|².
                  </p>
                  <p>
                    Both <span className="text-cyan-300 font-bold font-mono">|Φ⁺⟩ = (|00⟩ + |11⟩)/√2</span> and <span className="text-amber-300 font-bold font-mono">|Φ⁻⟩ = (|00⟩ - |11⟩)/√2</span> produce an identical <strong>50% / 50%</strong> histogram. However, their relative phase difference is <strong className="text-amber-300">180° (π radians)</strong>.
                  </p>
                  <p className="text-[11px] text-purple-300/80 italic border-t border-purple-500/20 pt-2">
                    💡 Hint: Which gate introduces a -1 phase factor only when a qubit is in state |1⟩ without flipping its bit value? Check the Pauli-Z gate!
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Verification Constraints Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#111622] border border-white/10 shadow-xl space-y-3">
            <span className="font-bold text-white block text-xs tracking-wider uppercase flex items-center justify-between">
              <span>Verification Constraints</span>
              <Gauge className="w-3.5 h-3.5 text-cyan-400" />
            </span>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              {/* Gate Count Budget */}
              <div className="p-3 rounded-xl bg-[#161d2d] border border-white/5 space-y-1.5">
                <div className="flex justify-between items-center text-[10px]">
                  <span className="text-slate-400">Gate Count</span>
                  <span className={`font-bold ${challenge.max_gates && currentGateCount > challenge.max_gates ? 'text-rose-400' : 'text-cyan-300'}`}>
                    {currentGateCount} / {challenge.max_gates ?? '∞'}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      challenge.max_gates && currentGateCount > challenge.max_gates
                        ? 'bg-rose-500'
                        : 'bg-cyan-500'
                    }`}
                    style={{
                      width: `${challenge.max_gates ? Math.min(100, (currentGateCount / challenge.max_gates) * 100) : 40}%`,
                    }}
                  />
                </div>
              </div>

              {/* Circuit Depth Budget */}
              <div className="p-3 rounded-xl bg-[#161d2d] border border-white/5 space-y-1.5">
                <div className="flex justify-between items-center text-[10px]">
                  <span className="text-slate-400">Circuit Depth</span>
                  <span className={`font-bold ${challenge.max_depth && currentDepth > challenge.max_depth ? 'text-rose-400' : 'text-indigo-300'}`}>
                    {currentDepth} / {challenge.max_depth ?? '∞'}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      challenge.max_depth && currentDepth > challenge.max_depth
                        ? 'bg-rose-500'
                        : 'bg-indigo-500'
                    }`}
                    style={{
                      width: `${challenge.max_depth ? Math.min(100, (currentDepth / challenge.max_depth) * 100) : 40}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Prediction Input Form (For Predict Challenges) */}
          {challenge.type === 'predict' && (
            <div className="p-5 rounded-2xl bg-[#111622] border border-white/10 shadow-xl space-y-3 text-xs">
              <span className="font-bold text-white block text-xs flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-cyan-400" />
                <span>Submit Measurement Prediction</span>
              </span>
              <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="space-y-1">
                  <span className="text-slate-400 text-[11px]">P(|0⟩):</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={predP0}
                    onChange={(e) => setPredP0(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#161d2d] border border-white/10 text-white font-bold text-xs focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 text-[11px]">P(|1⟩):</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={predP1}
                    onChange={(e) => setPredP1(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#161d2d] border border-white/10 text-white font-bold text-xs focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Assessment Grading Results Card */}
          {assessment && (
            <div
              className={`p-5 sm:p-6 rounded-2xl border space-y-4 shadow-2xl transition-all ${
                assessment.passed
                  ? 'bg-[#0c1f17] border-emerald-500/40 text-emerald-100 shadow-[0_0_30px_rgba(16,185,129,0.2)]'
                  : 'bg-[#1f1412] border-amber-500/40 text-amber-100 shadow-[0_0_30px_rgba(245,158,11,0.2)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {assessment.passed ? (
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    </div>
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5 text-amber-400" />
                    </div>
                  )}
                  <div>
                    <h3 className="font-black text-sm sm:text-base text-white">
                      {assessment.passed ? 'Challenge Passed!' : 'Phase Mismatch Detected'}
                    </h3>
                    <span className="text-[11px] text-slate-300">
                      {assessment.passed ? 'Unitary fidelity target achieved.' : 'Circuit counts match, but relative phase is inverted.'}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="font-mono text-sm font-black px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 text-white">
                    {assessment.score}%
                  </span>
                </div>
              </div>

              {/* State Fidelity Meter */}
              {assessment.fidelity !== null && assessment.fidelity !== undefined && (
                <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1.5">
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-slate-300">Statevector Fidelity:</span>
                    <span className={`font-bold ${(assessment.fidelity ?? 0) >= 0.99 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {((assessment.fidelity ?? 0) * 100).toFixed(2)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-black/60 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${(assessment.fidelity ?? 0) >= 0.99 ? 'bg-emerald-400' : 'bg-amber-400'}`}
                      style={{ width: `${Math.min(100, (assessment.fidelity ?? 0) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Unit Test Cases Breakdown */}
              <div className="space-y-2 pt-1">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                  Unit Test Suite ({assessment.test_cases.length} verification checks)
                </span>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {assessment.test_cases.map((tc, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-[#141a24] border border-white/10 text-white text-xs space-y-1.5 font-mono shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-[11px] truncate max-w-[200px]">{tc.name}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${tc.passed ? 'text-emerald-300 bg-emerald-950/80 border border-emerald-500/40' : 'text-rose-300 bg-rose-950/80 border border-rose-500/40'}`}>
                          {tc.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex flex-col gap-0.5 pt-1 border-t border-white/5">
                        <div className="truncate"><span className="text-slate-500">Expected:</span> {tc.expected}</div>
                        <div className="truncate"><span className="text-slate-500">Actual:</span> <span className={tc.passed ? 'text-emerald-400' : 'text-rose-400 font-semibold'}>{tc.actual}</span></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Feedback messages */}
              {assessment.feedback.length > 0 && (
                <div className="text-xs space-y-1.5 pt-2 border-t border-white/10 text-slate-200">
                  {assessment.feedback.map((f, i) => (
                    <div key={i} className="flex items-start gap-1.5">
                      <span className="text-cyan-400">•</span>
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Adaptive Progress Recommendation */}
          {assessment && nextStep && (
            <div className="p-5 rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-950/30 to-blue-950/20 space-y-3 shadow-xl">
              <span className="text-[10px] uppercase font-mono tracking-widest text-cyan-400 font-bold block">
                {nextStep.misconception_id
                  ? `${nextStep.misconception_id} · Targeted Remediation`
                  : 'Personalized Next Step'}
              </span>
              <h3 className="text-sm font-bold text-white">{nextStep.title}</h3>
              <p className="text-xs leading-relaxed text-slate-300">{nextStep.reason}</p>
              <Link
                to={nextStep.route}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-md transition-all active:scale-95"
              >
                <span>Continue Adaptive Journey</span>
                <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
              </Link>
            </div>
          )}
        </div>

        {/* ════ RIGHT COLUMN: Quantum Circuit Studio & Real-Time Phase Inspector (7 cols) ════ */}
        <div className="lg:col-span-7 space-y-5">
          {/* Circuit Canvas Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-[#111622] border border-white/10 shadow-2xl space-y-5">
            {/* Workbench Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Interactive Circuit Workbench</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetStarter}
                  className="px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Reset to starter circuit"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Starter</span>
                </button>
                <button
                  onClick={handleSimulate}
                  disabled={isSimulating}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
                >
                  <Play className={`w-3.5 h-3.5 fill-current ${isSimulating ? 'animate-spin' : ''}`} />
                  <span>{isSimulating ? 'Simulating...' : 'Simulate'}</span>
                </button>
              </div>
            </div>

            {/* Categorized Tactile Gate Palette */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold block flex items-center gap-2">
                  <span>Gate Palette</span>
                  <span className="text-cyan-400 font-normal">·</span>
                  <span className="text-cyan-300">{activeGateDef.name} ({activeGateDef.label})</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-cyan-950/60 border border-cyan-500/30 text-cyan-300">Drag & Drop Ready</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono hidden sm:inline flex items-center gap-1">
                  <span>🖐️ Drag gate to wire, or click to place</span>
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {PALETTE_GATES.map((g) => {
                  const isSelected = selectedGate === g.gate;
                  return (
                    <button
                      key={g.gate}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', g.gate);
                        e.dataTransfer.setData('application/quantum-gate', g.gate);
                        e.dataTransfer.effectAllowed = 'copyMove';
                        setSelectedGate(g.gate);
                        setIsDragging(true);
                        setDraggedGate(g.gate);
                      }}
                      onDragEnd={() => {
                        setIsDragging(false);
                        setDraggedGate(null);
                        setDragOverCell(null);
                      }}
                      onClick={() => setSelectedGate(g.gate)}
                      title={`${g.name} — ${g.desc} (Drag onto wire or click to select)`}
                      className={`h-9 min-w-9 px-3 rounded-xl border font-mono text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-grab active:cursor-grabbing select-none ${
                        isSelected
                          ? `${g.colorBorder} ${g.colorBg} ${g.colorText} ${g.colorGlow} ring-2 ring-cyan-400/50 scale-105 z-10`
                          : 'border-white/10 bg-[#161d2d]/80 hover:border-white/30 text-slate-200 hover:scale-102'
                      }`}
                    >
                      <span className="font-black text-sm">{g.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Gate Quick Insight Callout */}
              <div className="p-2.5 rounded-xl bg-[#161d2d]/60 border border-white/5 flex items-center justify-between text-[11px] text-slate-300">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${activeGateDef.colorText} bg-current`} />
                  <span className="font-semibold text-white">{activeGateDef.name}:</span>
                  <span className="text-slate-400">{activeGateDef.desc}</span>
                </div>
                <span className="font-mono text-[10px] text-slate-500 hidden sm:inline">{activeGateDef.formula}</span>
              </div>
            </div>

            {/* Circuit Wire Board with Real Multi-Qubit Vertical Bus Connections */}
            <div className="overflow-x-auto py-2">
              <div className="min-w-[420px] space-y-4">
                {/* Step Timeline Indicator Header */}
                <div className="flex items-center gap-3 pl-14 pr-2">
                  <div className="w-full flex items-center justify-between font-mono text-[10px] text-slate-500">
                    {Array.from({ length: totalSlots }).map((_, stepIdx) => (
                      <span key={stepIdx} className="w-9 text-center">
                        s{stepIdx}
                      </span>
                    ))}
                  </div>
                </div>

                {Array.from({ length: circuit.qubits }).map((_, qIdx) => (
                  <div key={qIdx} className="flex items-center gap-3 relative group">
                    {/* Qubit Label Pill */}
                    <div className="w-11 h-11 rounded-xl bg-[#161d2d] border border-white/15 flex flex-col items-center justify-center text-xs font-mono font-black text-cyan-300 shadow-md shrink-0">
                      <span>q{qIdx}</span>
                      <span className="text-[9px] text-slate-400 font-normal">|0⟩</span>
                    </div>

                    {/* Wire Track */}
                    <div className="flex-1 flex items-center relative h-11">
                      {/* Horizontal Wire Line */}
                      <div className="absolute inset-x-0 h-[2px] bg-slate-700/80 group-hover:bg-cyan-500/40 transition-colors shadow-sm" />

                      {/* Slots */}
                      <div className="relative w-full flex items-center justify-between gap-1">
                        {Array.from({ length: totalSlots }).map((_, stepIdx) => {
                          const op = circuit.operations.find(
                            (o) => o.step === stepIdx && (o.targets.includes(qIdx) || (o.controls && o.controls.includes(qIdx)))
                          );
                          const isControl = op?.controls?.includes(qIdx);
                          const isOver = dragOverCell?.qubit === qIdx && dragOverCell?.step === stepIdx;

                          // Check if this step is part of a multi-qubit gate (e.g. CNOT control -> target bus)
                          const multiOp = circuit.operations.find(
                            (o) => o.step === stepIdx && o.controls && o.controls.length > 0
                          );
                          const hasBusLine = multiOp && (multiOp.controls?.includes(qIdx) || multiOp.targets.includes(qIdx));
                          const isUpperWire = multiOp && Math.min(...(multiOp.controls || []), ...multiOp.targets) === qIdx;

                          const gateDef = op ? PALETTE_GATES.find((g) => g.gate === op.gate) : null;

                          return (
                            <div
                              key={stepIdx}
                              className="relative flex items-center justify-center w-9 h-11"
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'copy';
                                if (dragOverCell?.qubit !== qIdx || dragOverCell?.step !== stepIdx) {
                                  setDragOverCell({ qubit: qIdx, step: stepIdx });
                                }
                              }}
                              onDragEnter={(e) => {
                                e.preventDefault();
                                setDragOverCell({ qubit: qIdx, step: stepIdx });
                              }}
                              onDragLeave={() => {
                                if (dragOverCell?.qubit === qIdx && dragOverCell?.step === stepIdx) {
                                  setDragOverCell(null);
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                setDragOverCell(null);
                                setIsDragging(false);
                                setDraggedGate(null);

                                const moveId = e.dataTransfer.getData('application/quantum-move-id');
                                if (moveId) {
                                  moveGate(moveId, qIdx, stepIdx);
                                  return;
                                }

                                const gate = (e.dataTransfer.getData('application/quantum-gate') || e.dataTransfer.getData('text/plain')) as SupportedGate;
                                if (gate && PALETTE_GATES.some((p) => p.gate === gate)) {
                                  placeGateAt(gate, qIdx, stepIdx);
                                }
                              }}
                            >
                              {/* Vertical bus line connecting control to target */}
                              {hasBusLine && isUpperWire && (
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 w-[2px] h-[48px] bg-indigo-500 z-0 pointer-events-none shadow-[0_0_8px_rgba(99,102,241,0.8)]" />
                              )}

                              <button
                                draggable={!!op}
                                onDragStart={(e) => {
                                  if (op) {
                                    e.dataTransfer.setData('text/plain', op.gate);
                                    e.dataTransfer.setData('application/quantum-move-id', op.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                    setIsDragging(true);
                                    setDraggedGate(op.gate);
                                  }
                                }}
                                onDragEnd={() => {
                                  setIsDragging(false);
                                  setDraggedGate(null);
                                  setDragOverCell(null);
                                }}
                                onClick={() => handleCellClick(qIdx, stepIdx)}
                                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all z-10 font-mono text-xs font-black shadow-md ${
                                  op ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                                } ${
                                  isOver
                                    ? 'ring-2 ring-cyan-400 bg-cyan-500/30 border-cyan-300 scale-110 shadow-[0_0_16px_rgba(6,182,212,0.9)] z-20'
                                    : op
                                      ? isControl
                                        ? 'bg-indigo-600 text-white border-white shadow-[0_0_12px_rgba(99,102,241,0.6)]'
                                        : `${gateDef?.colorBg ?? 'bg-[#182030]'} ${gateDef?.colorBorder ?? 'border-cyan-500'} ${gateDef?.colorText ?? 'text-cyan-300'} hover:border-rose-500 hover:text-rose-400`
                                      : 'border-white/5 bg-[#141a26]/40 hover:border-cyan-500/40 hover:bg-[#1a2333]'
                                }`}
                                title={
                                  op
                                    ? `Drag to move or click to remove ${op.gate} at step ${stepIdx}`
                                    : `Drop gate or click to place ${selectedGate} on q${qIdx} at step ${stepIdx}`
                                }
                              >
                                {isOver && !op ? (
                                  <span className="text-cyan-300 font-bold text-xs animate-pulse">
                                    {draggedGate || '+'}
                                  </span>
                                ) : op ? (
                                  isControl ? (
                                    <div className="w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_6px_#fff]" />
                                  ) : (
                                    <span>{op.gate === 'CX' ? '⊕' : op.gate}</span>
                                  )
                                ) : (
                                  <span className="opacity-0 group-hover:opacity-40 text-slate-500 text-xs font-bold">+</span>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Multi-View State & Phase Studio (The Core Pedagogical Breakthrough) ── */}
          <div className="p-5 sm:p-6 rounded-2xl bg-[#111622] border border-white/10 shadow-2xl space-y-4">
            {/* Tab Selector Header */}
            <div className="flex flex-wrap items-center justify-between border-b border-white/10 pb-3 gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Quantum State & Phase Studio</span>
              </div>

              {/* View Switcher Pills */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-black/40 border border-white/10 text-xs">
                <button
                  onClick={() => setStateTab('amplitudes')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    stateTab === 'amplitudes'
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🔬 Phase Wheel & Amplitudes
                </button>
                <button
                  onClick={() => setStateTab('probabilities')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    stateTab === 'probabilities'
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  📊 Probabilities
                </button>
                <button
                  onClick={() => setStateTab('bloch')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    stateTab === 'bloch'
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🌐 3D Bloch & Purity
                </button>
              </div>
            </div>

            {/* TAB 1: Complex Amplitudes & Phase Dial (Resolves the Bell Phase Mystery!) */}
            {stateTab === 'amplitudes' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    Statevector Basis Decompositions <span className="text-slate-500 font-mono">(|ψ⟩ = Σ cᵢ|i⟩)</span>
                  </span>
                  <span className="text-[11px] font-mono text-cyan-400 font-semibold">
                    Interactive Phase Clock (θ = arg(cᵢ))
                  </span>
                </div>

                {simResult?.statevector ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {simResult.statevector.map((st) => {
                      const phaseDeg = (st.phase * 180) / Math.PI;
                      const rad = 11;
                      const cx = 16;
                      const cy = 16;
                      const arrowX = cx + rad * Math.cos(st.phase);
                      const arrowY = cy - rad * Math.sin(st.phase);
                      const isZero = st.magnitude < 0.01;
                      const isNegativePhase = Math.abs(Math.abs(st.phase) - Math.PI) < 0.15;

                      return (
                        <div
                          key={st.basis}
                          className={`p-3.5 rounded-xl border space-y-2.5 transition-all ${
                            isZero
                              ? 'bg-[#141a24]/40 border-white/5 opacity-50'
                              : isNegativePhase
                              ? 'bg-[#211412] border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                              : 'bg-[#141a26] border-cyan-500/40 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-sm font-black text-white">
                              |{st.basis}⟩
                            </span>
                            <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${isZero ? 'bg-black/40 text-slate-500' : 'bg-cyan-950 text-cyan-300 border border-cyan-800'}`}>
                              {(st.probability * 100).toFixed(1)}%
                            </span>
                          </div>

                          {/* Amplitude & Complex Components */}
                          <div className="space-y-1 font-mono text-[11px]">
                            <div className="flex justify-between text-slate-300">
                              <span className="text-slate-500">Amp:</span>
                              <span className="font-bold">{st.magnitude.toFixed(3)}</span>
                            </div>
                            <div className="flex justify-between text-slate-400 text-[10px]">
                              <span className="text-slate-500">Re+iIm:</span>
                              <span className="truncate">
                                {st.real >= 0 ? '+' : ''}{st.real.toFixed(2)}{st.imag >= 0 ? '+' : ''}{st.imag.toFixed(2)}i
                              </span>
                            </div>
                          </div>

                          {/* Circular SVG Phase Dial */}
                          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                            <div className="relative w-8 h-8 rounded-full bg-black/60 border border-white/15 flex items-center justify-center flex-shrink-0">
                              <svg className="w-8 h-8 pointer-events-none" viewBox="0 0 32 32">
                                <circle cx="16" cy="16" r="12" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                                {!isZero && (
                                  <>
                                    <line
                                      x1="16"
                                      y1="16"
                                      x2={arrowX}
                                      y2={arrowY}
                                      stroke={isNegativePhase ? '#f59e0b' : '#06b6d4'}
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                    />
                                    <circle cx={arrowX} cy={arrowY} r="2.5" fill={isNegativePhase ? '#f59e0b' : '#06b6d4'} />
                                  </>
                                )}
                              </svg>
                            </div>

                            <div className="text-right font-mono text-[10px]">
                              <span className={`font-bold block ${isNegativePhase ? 'text-amber-400' : 'text-cyan-300'}`}>
                                {isZero ? 'N/A' : `${phaseDeg >= 0 ? '+' : ''}${phaseDeg.toFixed(0)}°`}
                              </span>
                              <span className="text-slate-500 text-[9px]">
                                {isZero ? '0.00' : `${(st.phase / Math.PI).toFixed(2)}π rad`}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-slate-400 font-mono">
                    Click "Simulate" to compute statevector amplitudes and phase dials.
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Born Rule Probabilities */}
            {stateTab === 'probabilities' && (
              <div className="space-y-3">
                <span className="text-xs text-slate-300 block font-mono">
                  Measurement Outcome Distribution <span className="text-slate-500">(Z-Basis Projective Statistics)</span>
                </span>
                {simResult?.probabilities ? (
                  <div className="space-y-3">
                    {Object.entries(simResult.probabilities).map(([st, prob]) => {
                      const pct = (prob * 100).toFixed(1);
                      return (
                        <div key={st} className="p-3 rounded-xl bg-[#141a26] border border-white/5 space-y-1.5">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="font-bold text-white flex items-center gap-2">
                              <span>|{st}⟩</span>
                              <span className="text-[10px] text-slate-500 font-normal">State Outcome</span>
                            </span>
                            <span className="text-cyan-300 font-bold">{pct}%</span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-black/50 border border-white/10 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-cyan-600 to-blue-500 rounded-full transition-all duration-300 shadow-[0_0_10px_rgba(6,182,212,0.5)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-slate-400">Simulate circuit to inspect probabilities.</div>
                )}
              </div>
            )}

            {/* TAB 3: 3D Bloch Spheres & Entanglement Diagnostics */}
            {stateTab === 'bloch' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
                    {Array.from({ length: circuit.qubits }).map((_, q) => (
                      <button
                        key={q}
                        onClick={() => setSelectedBlochQubit(q)}
                        className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                          selectedBlochQubit === q
                            ? 'bg-cyan-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Qubit {q}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="text-slate-400">Purity:</span>
                    <span className="font-bold text-cyan-300">{currentPurity.toFixed(2)}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${isQubitEntangled ? 'bg-purple-950 text-purple-300 border border-purple-800' : 'bg-emerald-950 text-emerald-300 border border-emerald-800'}`}>
                      {isQubitEntangled ? 'Maximally Entangled' : 'Pure State'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-7 h-56 bg-black/50 rounded-2xl border border-white/10 overflow-hidden relative flex items-center justify-center">
                    <BlochSphere3D state={primaryBlochVector} health={100} history={[]} />
                  </div>

                  <div className="md:col-span-5 space-y-2.5 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#141a26] border border-white/5 space-y-1.5 font-mono">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Bloch Coordinates (Qubit {selectedBlochQubit})
                      </span>
                      <div className="grid grid-cols-3 gap-2 text-center pt-1">
                        <div className="p-1.5 rounded bg-black/40">
                          <span className="text-slate-500 block text-[9px]">X:</span>
                          <span className="font-bold text-white">{primaryBlochVector.x.toFixed(2)}</span>
                        </div>
                        <div className="p-1.5 rounded bg-black/40">
                          <span className="text-slate-500 block text-[9px]">Y:</span>
                          <span className="font-bold text-white">{primaryBlochVector.y.toFixed(2)}</span>
                        </div>
                        <div className="p-1.5 rounded bg-black/40">
                          <span className="text-slate-500 block text-[9px]">Z:</span>
                          <span className="font-bold text-white">{primaryBlochVector.z.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-500/20 text-[11px] text-purple-300 leading-relaxed">
                      💡 <strong>Why is the vector length near zero?</strong> When qubits are entangled in a Bell state, single-qubit reduced states are <em>maximally mixed</em> ($\rho = I/2$). The pure state exists only in the correlated two-qubit Hilbert space.
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
