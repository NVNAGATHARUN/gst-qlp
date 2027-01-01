import React, { useState, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import Teleportation3DWorkbench, {
  type Teleport3DHandle,
  type TeleportCameraPreset,
} from '../../components/virtual-lab/Teleportation3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget from '../../components/labs/BlochMomentWidget';
import StatevectorAmplitudeCard from '../../components/labs/StatevectorAmplitudeCard';
import {
  TELEPORT_PRESETS,
  averageUncorrectedFidelity,
  buildTeleportQasm,
  computeTeleportOutcome,
  sampleBellMeasurement,
  stateAmplitudes,
  type TeleportStep,
} from '../../lib/labs/teleportationEngine';

type RightTab = 'protocol' | 'learn' | 'code';

const STEP_ORDER: TeleportStep[] = ['prepare', 'entangle', 'bell', 'classical', 'correct'];

export default function Teleportation() {
  const benchRef = useRef<Teleport3DHandle>(null);

  const [activePresetId, setActivePresetId] = useState<string>('plus');
  const [thetaDeg, setThetaDeg] = useState<number>(90);
  const [phiDeg, setPhiDeg] = useState<number>(0);
  const [sendClassical, setSendClassical] = useState<boolean>(true);
  const [step, setStep] = useState<TeleportStep>('prepare');
  const [bellResult, setBellResult] = useState<{ m0: 0 | 1; m1: 0 | 1 }>({ m0: 1, m1: 0 });

  const [cameraPreset, setCameraPreset] = useState<TeleportCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('protocol');
  const [lowGraphics, setLowGraphics] = useState(false);
  const [copiedQasm, setCopiedQasm] = useState(false);

  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const activePreset = useMemo(
    () => TELEPORT_PRESETS.find((p) => p.id === activePresetId) ?? TELEPORT_PRESETS[0],
    [activePresetId]
  );

  const outcome = useMemo(
    () => computeTeleportOutcome(thetaDeg, phiDeg, bellResult.m0, bellResult.m1, sendClassical),
    [thetaDeg, phiDeg, bellResult, sendClassical]
  );

  const avgUncorrected = useMemo(
    () => averageUncorrectedFidelity(thetaDeg, phiDeg),
    [thetaDeg, phiDeg]
  );

  const [alpha, beta] = useMemo(() => stateAmplitudes(thetaDeg, phiDeg), [thetaDeg, phiDeg]);

  const applyPreset = (id: string) => {
    const p = TELEPORT_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setActivePresetId(p.id);
    setThetaDeg(p.thetaDeg);
    setPhiDeg(p.phiDeg);
    setSendClassical(p.sendClassicalBits);
    setStep('prepare');
    setSelectedPrediction(null);
    setPredictionRevealed(false);
  };

  const handleStep = useCallback(
    (next: TeleportStep) => {
      if (next === 'bell') {
        setBellResult(sampleBellMeasurement());
      } else if (next === 'classical') {
        benchRef.current?.triggerClassicalPulses();
      } else if (next === 'correct' && sendClassical) {
        benchRef.current?.triggerSuccessBurst();
      }
      setStep(next);
    },
    [sendClassical]
  );

  const advanceStep = () => {
    const idx = STEP_ORDER.indexOf(step);
    if (idx < STEP_ORDER.length - 1) handleStep(STEP_ORDER[idx + 1]);
    else handleStep('prepare');
  };

  const handleCamera = (preset: TeleportCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const qasmSnippet = useMemo(() => buildTeleportQasm(thetaDeg, phiDeg), [thetaDeg, phiDeg]);
  const copyQasm = () => {
    navigator.clipboard?.writeText(qasmSnippet).catch(() => {});
    setCopiedQasm(true);
    window.setTimeout(() => setCopiedQasm(false), 1600);
  };

  const nextStepLabel =
    step === 'prepare'
      ? '1. Entangle |Φ⁺⟩'
      : step === 'entangle'
        ? '2. Bell Measure'
        : step === 'bell'
          ? '3. Send 2 Bits'
          : step === 'classical'
            ? sendClassical
              ? '4. Apply Correction'
              : '4. Read Uncorrected'
            : 'Restart Protocol';

  return (
    <div data-lab-root="true" className="min-h-[calc(100vh-76px)] bg-[#050811] text-slate-100 flex flex-col">
      {/* Top Toolbar */}
      <header className="px-4 py-2.5 border-b border-slate-800/90 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/experiments"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
          >
            <ArrowLeft size={14} /> Labs
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <Radio size={11} /> 3D Teleportation
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Quantum Teleportation 3D Lab
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {TELEPORT_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                activePresetId === p.id
                  ? 'bg-emerald-600/90 border-emerald-300 text-white shadow-sm'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={advanceStep}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
          >
            <Zap size={13} /> {nextStepLabel}
          </button>
          <button
            onClick={() => handleStep('prepare')}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Reset protocol"
          >
            <RotateCcw size={14} />
          </button>
          <LabClassroomBar
            labTitle="Quantum Teleportation 3D Lab"
            labSubtitle="3-qubit state transfer, Bell measurement, No-Cloning & No-FTL verification"
            getShareParams={() => ({
              preset: activePresetId,
              theta: thetaDeg,
              phi: phiDeg,
              classical: sendClassical,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const th = sp.get('theta');
              const ph = sp.get('phi');
              const cl = sp.get('classical');
              if (th !== null && Number.isFinite(Number(th))) setThetaDeg(Math.max(0, Math.min(180, Number(th))));
              if (ph !== null && Number.isFinite(Number(ph))) setPhiDeg(Math.max(0, Math.min(360, Number(ph))));
              if (cl === 'true' || cl === 'false') setSendClassical(cl === 'true');
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Alice State (θ, φ)', value: `(${thetaDeg}°, ${phiDeg}°)` },
                { label: 'Current Step', value: step.toUpperCase() },
                { label: 'Classical Bits Sent?', value: sendClassical ? 'Yes' : 'Blocked (No-FTL test)' },
              ],
              results: [
                { label: 'Bell Outcome (m₀m₁)', value: `${outcome.m0}${outcome.m1}` },
                { label: 'Fidelity Before Fix', value: `${(outcome.fidelityBefore * 100).toFixed(1)}%` },
                { label: 'Fidelity After Step', value: `${(outcome.fidelityAfter * 100).toFixed(1)}%` },
                { label: 'Avg Uncorrected Fidelity', value: `${(avgUncorrected * 100).toFixed(1)}%` },
              ],
            })}
          />
        </div>
      </header>

      {/* Main 3-Column Workbench */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[264px_1fr_330px] gap-3 p-3 min-h-0">
        {/* LEFT: State Preparation Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Alice’s Secret State |ψ⟩
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Polar angle θ</span>
                <span className="font-mono font-bold text-cyan-300">{thetaDeg}°</span>
              </div>
              <input
                type="range" min={0} max={180} step={5} value={thetaDeg}
                onChange={(e) => { setThetaDeg(Number(e.target.value)); setStep('prepare'); }}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Phase angle φ</span>
                <span className="font-mono font-bold text-amber-300">{phiDeg}°</span>
              </div>
              <input
                type="range" min={0} max={360} step={5} value={phiDeg}
                onChange={(e) => { setPhiDeg(Number(e.target.value)); setStep('prepare'); }}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
            <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[10px] text-slate-300 leading-relaxed">
              α = {alpha.re.toFixed(2)}<br />
              β = {beta.re.toFixed(2)} {beta.im >= 0 ? '+' : '−'} {Math.abs(beta.im).toFixed(2)}i
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              Classical Channel (2 Bits)
            </div>
            <label className="flex items-center justify-between gap-2 text-[11.5px] text-slate-200 cursor-pointer">
              <span>Send (m₀, m₁) to Bob</span>
              <input
                type="checkbox"
                checked={sendClassical}
                onChange={(e) => setSendClassical(e.target.checked)}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>
            <p className="text-[10px] text-slate-400 leading-snug">
              Turn this <strong>OFF</strong> to test the No-FTL trap — Bob’s average fidelity drops to <strong>{Math.round(avgUncorrected * 100)}%</strong>!
            </p>
          </div>

          <div className="mt-auto pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>Graphics quality</span>
            <button
              onClick={() => setLowGraphics((v) => !v)}
              className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                lowGraphics
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {lowGraphics ? 'Eco' : 'Studio 3D'}
            </button>
          </div>
        </aside>

        {/* CENTER: Studio 3D Teleportation Bench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <Teleportation3DWorkbench
              ref={benchRef}
              thetaDeg={thetaDeg}
              phiDeg={phiDeg}
              step={step}
              outcome={outcome}
              lowGraphics={lowGraphics}
            />

            {/* Floating HUD */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/86 backdrop-blur-md border border-emerald-500/40 rounded-xl px-3 py-1.5 text-[11px] font-bold">
                <span className="uppercase text-emerald-300">{step}</span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-amber-300">
                  Bits: {step === 'prepare' || step === 'entangle' ? '—' : `${outcome.m0}${outcome.m1}`}
                </span>
                <span className="text-slate-600">|</span>
                <span className={`font-mono ${step === 'correct' && outcome.fidelityAfter > 0.99 ? 'text-emerald-300' : 'text-cyan-300'}`}>
                  Fidelity: {step === 'correct' ? `${Math.round(outcome.fidelityAfter * 100)}%` : step === 'bell' || step === 'classical' ? `${Math.round(outcome.fidelityBefore * 100)}%` : '—'}
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'alice', 'bob', 'top'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => handleCamera(view)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === view ? 'bg-emerald-500/25 text-emerald-200' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Predict Before Observing */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Teleporting
                    </span>
                    <span className="text-[10px] text-slate-500">{activePreset.name}</span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-medium text-slate-100">
                    {activePreset.prediction.question}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {activePreset.prediction.options.map((opt) => {
                    const picked = selectedPrediction === opt.id;
                    let style = 'bg-slate-900 border-slate-700 text-slate-200 hover:border-emerald-400/60';
                    if (predictionRevealed && opt.isCorrect) style = 'bg-emerald-950/80 border-emerald-400 text-emerald-100';
                    else if (predictionRevealed && picked && !opt.isCorrect) style = 'bg-rose-950/80 border-rose-400 text-rose-100';
                    return (
                      <button
                        key={opt.id}
                        onClick={() => { setSelectedPrediction(opt.id); setPredictionRevealed(true); }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-semibold transition-all ${style}`}
                      >
                        {predictionRevealed && opt.isCorrect && <CheckCircle2 size={13} className="text-emerald-400" />}
                        {predictionRevealed && picked && !opt.isCorrect && <XCircle size={13} className="text-rose-400" />}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {predictionRevealed && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 text-xs text-cyan-100/95 leading-relaxed">
                  <strong className="text-cyan-300">Physics Reveal:</strong> {activePreset.prediction.reveal}
                </div>
              )}
            </section>
          )}
        </main>

        {/* RIGHT: 3-Tab Smart Inspector */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3 overflow-y-auto">
          <div className="grid grid-cols-3 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: 'protocol', label: 'Protocol', icon: Activity },
                { id: 'learn', label: 'Learn', icon: BookOpen },
                { id: 'code', label: 'QASM', icon: Code2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setRightTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                    rightTab === tab.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon size={12} /> {tab.label}
                </button>
              );
            })}
          </div>

          {rightTab === 'protocol' && (
            <div className="flex flex-col gap-2">
              <BlochMomentWidget
                compact
                title={step === 'prepare' ? 'Alice Input |ψ⟩' : step === 'correct' && sendClassical ? 'Bob Reconstructed |ψ⟩' : 'Bob Local Qubit'}
                positionLabel={`Step ${STEP_ORDER.indexOf(step)}: ${step.toUpperCase()}`}
                thetaDeg={step === 'prepare' || (step === 'correct' && sendClassical) ? thetaDeg : 0}
                phiDeg={step === 'prepare' || (step === 'correct' && sendClassical) ? phiDeg : 0}
                purity={
                  step === 'prepare'
                    ? 1
                    : step === 'correct' && sendClassical
                      ? 1
                      : step === 'correct' && !sendClassical
                        ? 0
                        : 0
                }
                stateLabel={
                  step === 'prepare'
                    ? `Target |ψ(${Math.round(thetaDeg)}°, ${Math.round(phiDeg)}°)⟩`
                    : step === 'correct' && sendClassical
                      ? `Fidelity = 100% · Exact Copy!`
                      : step === 'correct' && !sendClassical
                        ? 'No classical bits → Random (50/50)'
                        : 'Entangled with Alice (|r| = 0)'
                }
                accentColor={step === 'correct' && sendClassical ? '#34d399' : '#38bdf8'}
                explanation={
                  step === 'prepare'
                    ? 'Alice prepares the unknown quantum state |ψ⟩ at this exact point on the Bloch sphere.'
                    : step === 'correct' && sendClassical
                      ? 'After receiving Alice’s 2 classical bits and applying Z^m0 X^m1, Bob’s Bloch vector snaps identically onto |ψ⟩!'
                      : 'Before Alice’s classical bits arrive, Bob’s qubit alone looks completely random at the center (no faster-than-light signaling!).'
                }
              />
              <StatevectorAmplitudeCard
                title="Target State |ψ⟩ = α|0⟩ + β|1⟩"
                subtitle={`θ = ${Math.round(thetaDeg)}°, φ = ${Math.round(phiDeg)}°`}
                accentColor="#38bdf8"
                entries={[
                  { ket: '|0⟩', re: alpha.re, im: alpha.im, highlight: true },
                  { ket: '|1⟩', re: beta.re, im: beta.im, highlight: true },
                ]}
              />
              {STEP_ORDER.map((s, idx) => {
                const active = step === s;
                const done = STEP_ORDER.indexOf(step) > idx;
                const labels: Record<TeleportStep, string> = {
                  prepare: '0. Prepare |ψ⟩ on Alice',
                  entangle: '1. Share Bell Pair |Φ⁺⟩',
                  bell: '2. Alice Bell Measurement',
                  classical: '3. Send 2 Classical Bits',
                  correct: '4. Bob Pauli Correction',
                };
                return (
                  <button
                    key={s}
                    onClick={() => handleStep(s)}
                    className={`text-left px-3 py-2 rounded-xl border text-[11.5px] font-semibold transition-all ${
                      active
                        ? 'bg-emerald-950/60 border-emerald-400 text-emerald-100'
                        : done
                          ? 'bg-slate-900/75 border-slate-700 text-slate-300'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {labels[s]}
                  </button>
                );
              })}

              <div className="mt-2 p-3 rounded-xl bg-slate-900/75 border border-slate-800 text-[11.5px] text-slate-300 space-y-1">
                <div className="font-bold text-amber-300 text-[10px] uppercase tracking-wider">Bob’s Required Correction</div>
                <div className="font-mono text-cyan-200">
                  Z^{outcome.m0} X^{outcome.m1} → {outcome.needsZ ? 'Z ' : ''}{outcome.needsX ? 'X' : ''}{!outcome.needsZ && !outcome.needsX ? 'Identity (already exact!)' : ''}
                </div>
              </div>
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300 mb-1">
                  No-Cloning Theorem
                </div>
                <p className="text-slate-300">
                  Teleportation never clones a qubit — Alice’s measurement <strong>destroys</strong> her state vector the instant Bob receives the correlated twist.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  No Faster-Than-Light Messaging
                </div>
                <p className="text-slate-300">
                  Without the <strong>2 classical bits</strong> sent at or below the speed of light, Bob only sees a random 50% mix — preserving Einstein’s relativity!
                </p>
              </div>
            </div>
          )}

          {rightTab === 'code' && (
            <div className="flex flex-col gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    OpenQASM 3.0
                  </span>
                  <button
                    onClick={copyQasm}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 hover:text-white"
                  >
                    <Copy size={11} /> {copiedQasm ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <pre className="text-[9.5px] font-mono text-cyan-100/90 overflow-x-auto max-h-60 leading-relaxed">
                  {qasmSnippet}
                </pre>
              </div>
              <Link
                to="/labs/studio"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                <Code2 size={14} /> Open in Circuit Studio
              </Link>
              <Link
                to="/experiments/bell-state"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
              >
                <Sparkles size={14} /> Bell / CHSH 3D Lab
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
