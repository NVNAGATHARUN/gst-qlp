import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import Vqe3DWorkbench, {
  type Vqe3DHandle,
  type VqeCameraPreset,
} from '../../components/virtual-lab/Vqe3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget from '../../components/labs/BlochMomentWidget';
import LabMissionPanel, { type LabMission } from '../../components/virtual-lab/LabMissionPanel';
import {
  VQE_PRESETS,
  buildVqeQasm,
  computeVqeMetrics,
  exactGroundEnergy,
  stepVqeOptimize,
  type VqeParams,
} from '../../lib/labs/vqeEngine';

type RightTab = 'optimize' | 'learn' | 'code';

function ConvergenceChart({ history, exactE0 }: { history: number[]; exactE0: number }) {
  const W = 280;
  const H = 128;
  const PL = 34;
  const PR = 10;
  const PT = 10;
  const PB = 20;
  const iw = W - PL - PR;
  const ih = H - PT - PB;

  if (history.length < 2) {
    return (
      <div className="h-[128px] flex items-center justify-center text-[11px] text-slate-500">
        Click Auto-Optimize or drag θ/φ to trace convergence…
      </div>
    );
  }

  const maxE = Math.max(exactE0 + 0.25, ...history);
  const minE = Math.min(exactE0 - 0.05, ...history);
  const toX = (i: number) => PL + (i / Math.max(1, history.length - 1)) * iw;
  const toY = (e: number) => PT + (1 - (e - minE) / Math.max(0.05, maxE - minE)) * ih;

  const path = history.map((e, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(e).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="VQE energy convergence curve">
      <line x1={PL} y1={toY(exactE0)} x2={W - PR} y2={toY(exactE0)} stroke="#34d399" strokeWidth="1.2" strokeDasharray="3 2" />
      <text x={PL - 4} y={toY(exactE0) + 3} fill="#34d399" fontSize="7" textAnchor="end" fontFamily="monospace">
        E₀
      </text>
      <path d={path} fill="none" stroke="#fbbf24" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx={toX(history.length - 1)} cy={toY(history[history.length - 1])} r="3.6" fill="#fbbf24" stroke="#060a14" strokeWidth="1.2" />
      <text x={W - PR} y={H - 5} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
        optimizer steps →
      </text>
    </svg>
  );
}

export default function VQE() {
  const benchRef = useRef<Vqe3DHandle>(null);

  const [activePresetId, setActivePresetId] = useState<string>('equilibrium');
  const [params, setParams] = useState<VqeParams>(() => ({ ...VQE_PRESETS[0].params }));
  const [optimizing, setOptimizing] = useState(false);
  const [history, setHistory] = useState<number[]>(() => [computeVqeMetrics(VQE_PRESETS[0].params).energyHa]);
  const [cameraPreset, setCameraPreset] = useState<VqeCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('optimize');
  const [lowGraphics, setLowGraphics] = useState(false);
  const [copiedQasm, setCopiedQasm] = useState(false);
  const [touchedStretch, setTouchedStretch] = useState(false);
  const [touchedNoise, setTouchedNoise] = useState(false);

  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const metrics = useMemo(() => computeVqeMetrics(params), [params]);
  const activePreset = useMemo(
    () => VQE_PRESETS.find((p) => p.id === activePresetId) ?? VQE_PRESETS[0],
    [activePresetId]
  );

  // Classical gradient-descent optimization loop
  useEffect(() => {
    if (!optimizing) return;
    const id = window.setInterval(() => {
      setParams((prev) => {
        const nextBase = stepVqeOptimize(prev, 1800);
        const jitter = prev.shotNoise > 0 ? (Math.random() - 0.5) * prev.shotNoise : 0;
        const m = computeVqeMetrics(nextBase);
        setHistory((h) => {
          const out = [...h, m.energyHa + jitter];
          return out.length > 70 ? out.slice(out.length - 70) : out;
        });
        if (m.errorMha < 3 && prev.shotNoise === 0) {
          setOptimizing(false);
        }
        return nextBase;
      });
    }, 110);
    return () => window.clearInterval(id);
  }, [optimizing]);

  const applyPreset = (id: string) => {
    const p = VQE_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setOptimizing(false);
    setActivePresetId(p.id);
    setParams({ ...p.params });
    if (p.params.bondLengthA >= 1.2) setTouchedStretch(true);
    if (p.params.shotNoise > 0.01) setTouchedNoise(true);
    setHistory([computeVqeMetrics(p.params).energyHa]);
    benchRef.current?.clearTrail();
    setSelectedPrediction(null);
    setPredictionRevealed(false);
  };

  const updateParam = useCallback((patch: Partial<VqeParams>) => {
    setOptimizing(false);
    setParams((prev) => {
      const next = { ...prev, ...patch };
      if (next.bondLengthA >= 1.2) setTouchedStretch(true);
      if (next.shotNoise > 0.01) setTouchedNoise(true);
      setHistory((h) => {
        const out = [...h, computeVqeMetrics(next).energyHa];
        return out.length > 70 ? out.slice(out.length - 70) : out;
      });
      return next;
    });
  }, []);

  const handleCamera = (preset: VqeCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const qasmSnippet = useMemo(() => buildVqeQasm(params.thetaDeg, params.phiDeg), [params.thetaDeg, params.phiDeg]);
  const copyQasm = () => {
    navigator.clipboard?.writeText(qasmSnippet).catch(() => {});
    setCopiedQasm(true);
    window.setTimeout(() => setCopiedQasm(false), 1600);
  };

  const missions: LabMission[] = useMemo(
    () => [
      {
        id: 'reach-ground',
        title: 'Reach H₂ ground state (< 15 mHa error)',
        hint: 'Click Auto-Optimize or roll θ & φ down into the green valley.',
        done: metrics.converged,
      },
      {
        id: 'stretch-bond',
        title: 'Stretch the molecule (R ≥ 1.20 Å)',
        hint: 'Drag the Bond Length R slider to see the Morse curve rise.',
        done: touchedStretch,
      },
      {
        id: 'nisq-noise',
        title: 'Test shot-noise jitter on the optimizer',
        hint: 'Try Preset 3 or raise Shot Noise > 0.01 Ha.',
        done: touchedNoise,
      },
    ],
    [metrics.converged, touchedStretch, touchedNoise]
  );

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
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Mountain size={11} /> 3D VQE Lab
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              VQE 3D Molecular Energy Landscape
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {VQE_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                activePresetId === p.id
                  ? 'bg-amber-600/90 border-amber-300 text-white shadow-sm'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Controls + Classroom Bar */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setOptimizing((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
              optimizing
                ? 'bg-rose-600/90 border-rose-400 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white'
            }`}
          >
            {optimizing ? <Pause size={13} /> : <Play size={13} />}
            {optimizing ? 'Stop' : 'Auto-Optimize'}
          </button>
          <button
            onClick={() => applyPreset(activePresetId)}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Reset marble position"
          >
            <RotateCcw size={14} />
          </button>
          <LabClassroomBar
            labTitle="VQE 3D Molecular Energy Landscape"
            labSubtitle="Variational Principle ⟨ψ|H|ψ⟩ ≥ E₀, H₂ Morse curve & hybrid optimization"
            getShareParams={() => ({
              preset: activePresetId,
              th: Math.round(params.thetaDeg),
              ph: Math.round(params.phiDeg),
              r: params.bondLengthA,
              noise: params.shotNoise,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const num = (k: string) => {
                const v = sp.get(k);
                return v !== null && Number.isFinite(Number(v)) ? Number(v) : undefined;
              };
              const patch: Partial<VqeParams> = {
                ...(num('th') !== undefined ? { thetaDeg: num('th')! } : {}),
                ...(num('ph') !== undefined ? { phiDeg: num('ph')! } : {}),
                ...(num('r') !== undefined ? { bondLengthA: Math.max(0.4, Math.min(2.4, num('r')!)) } : {}),
                ...(num('noise') !== undefined ? { shotNoise: Math.max(0, Math.min(0.08, num('noise')!)) } : {}),
              };
              if (Object.keys(patch).length > 0) setParams((prev) => ({ ...prev, ...patch }));
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Ansatz θ / φ', value: `${params.thetaDeg.toFixed(0)}° / ${params.phiDeg.toFixed(0)}°` },
                { label: 'Bond Length (R)', value: `${params.bondLengthA.toFixed(2)} Å` },
                { label: 'Shot Noise', value: `${params.shotNoise.toFixed(3)} Ha` },
              ],
              results: [
                { label: 'Energy E(θ, φ)', value: `${metrics.energyHa.toFixed(4)} Ha` },
                { label: 'Exact Ground E₀', value: `${metrics.exactGroundHa.toFixed(4)} Ha` },
                { label: 'Error ΔE', value: `${metrics.errorMha.toFixed(1)} mHa` },
                { label: 'Converged?', value: metrics.converged ? 'YES (< 15 mHa)' : 'Keep optimizing' },
              ],
            })}
          />
        </div>
      </header>

      {/* Main 3-Column Workbench */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[264px_1fr_330px] gap-3 p-3 min-h-0">
        {/* LEFT: Variational Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              Variational Ansatz Angles
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Angle θ</span>
                <span className="font-mono font-bold text-amber-300">{params.thetaDeg.toFixed(0)}°</span>
              </div>
              <input
                type="range" min={0} max={360} step={2} value={params.thetaDeg}
                onChange={(e) => updateParam({ thetaDeg: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Phase φ</span>
                <span className="font-mono font-bold text-cyan-300">{params.phiDeg.toFixed(0)}°</span>
              </div>
              <input
                type="range" min={0} max={360} step={2} value={params.phiDeg}
                onChange={(e) => updateParam({ phiDeg: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
              Molecule Geometry (H₂)
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Bond Length R</span>
                <span className="font-mono font-bold text-emerald-300">{params.bondLengthA.toFixed(2)} Å</span>
              </div>
              <input
                type="range" min={0.4} max={2.2} step={0.05} value={params.bondLengthA}
                onChange={(e) => updateParam({ bondLengthA: Number(e.target.value) })}
                className="w-full accent-emerald-400 cursor-pointer"
              />
              <div className="text-[10px] text-slate-400 mt-1">
                Exact E₀ = <span className="font-mono text-emerald-300">{exactGroundEnergy(params.bondLengthA).toFixed(3)} Ha</span>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Shot Noise</span>
                <span className="font-mono font-bold text-rose-300">{params.shotNoise.toFixed(3)} Ha</span>
              </div>
              <input
                type="range" min={0} max={0.08} step={0.005} value={params.shotNoise}
                onChange={(e) => updateParam({ shotNoise: Number(e.target.value) })}
                className="w-full accent-rose-400 cursor-pointer"
              />
            </div>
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

        {/* CENTER: Studio 3D Energy Landscape */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <Vqe3DWorkbench ref={benchRef} params={params} lowGraphics={lowGraphics} />

            {/* Floating HUD */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/86 backdrop-blur-md border border-amber-500/40 rounded-xl px-3 py-1.5 text-[11px] font-bold">
                <span className="font-mono text-amber-300">E = {metrics.energyHa.toFixed(3)} Ha</span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-emerald-300">E₀ = {metrics.exactGroundHa.toFixed(3)} Ha</span>
                <span className="text-slate-600">|</span>
                <span className={`font-mono ${metrics.converged ? 'text-emerald-300' : 'text-rose-300'}`}>
                  ΔE = {metrics.errorMha.toFixed(0)} mHa
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'valley', 'top', 'side'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => handleCamera(view)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === view ? 'bg-amber-500/25 text-amber-200' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/78 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Educational minimal-basis H₂ landscape · Hit <strong>Auto-Optimize</strong> to watch the marble descend to <strong>E₀</strong>!
            </div>
          </div>

          {/* Predict Before Optimizing */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Optimizing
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
                    let style = 'bg-slate-900 border-slate-700 text-slate-200 hover:border-amber-400/60';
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

        {/* RIGHT: 3-Tab Inspector + Interactive Missions */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3 overflow-y-auto">
          <div className="grid grid-cols-3 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: 'optimize', label: 'Energy', icon: Activity },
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

          {rightTab === 'optimize' && (
            <div className="flex flex-col gap-3">
              <BlochMomentWidget
                compact
                title="Trial Ansatz |ψ(θ, φ)⟩"
                positionLabel={metrics.converged ? 'Ground State' : 'Optimizing'}
                thetaDeg={params.thetaDeg}
                phiDeg={params.phiDeg}
                purity={1}
                stateLabel={`E = ${metrics.energyHa.toFixed(3)} Ha · R = ${params.bondLengthA.toFixed(2)} Å`}
                accentColor={metrics.converged ? '#34d399' : '#22d3ee'}
                explanation="The classical optimizer rotates your trial qubit (θ, φ) on the Bloch sphere to minimize the H₂ molecular Hamiltonian energy."
              />
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Convergence Trace
                  </span>
                  <span className="font-mono text-[10px] text-emerald-300">
                    {metrics.converged ? '✓ Converged' : 'Optimizing'}
                  </span>
                </div>
                <ConvergenceChart history={history} exactE0={metrics.exactGroundHa} />
              </div>

              <LabMissionPanel labId="vqe-3d" missions={missions} />
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  Hybrid Quantum–Classical Loop
                </div>
                <p className="text-slate-300">
                  The <strong>quantum chip</strong> prepares |ψ(θ, φ)⟩ and measures energy; the <strong>classical CPU</strong> slides (θ, φ) downhill toward the lowest valley E₀!
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
                  Why Chemistry Loves VQE
                </div>
                <p className="text-slate-300">
                  Finding molecular ground states unlocks battery materials, catalysts, and drug discovery — with shallow circuits suited for today’s noisy NISQ hardware.
                </p>
              </div>
            </div>
          )}

          {rightTab === 'code' && (
            <div className="flex flex-col gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    OpenQASM 3.0 Ansatz
                  </span>
                  <button
                    onClick={copyQasm}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 hover:text-white"
                  >
                    <Copy size={11} /> {copiedQasm ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <pre className="text-[9.5px] font-mono text-cyan-100/90 overflow-x-auto max-h-56 leading-relaxed">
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
                to="/experiments/decoherence"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
              >
                <Sparkles size={14} /> Noise &amp; Decoherence 3D
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
