import React, { useState, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Atom,
  BookOpen,
  CheckCircle2,
  Code2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import Decoherence3DWorkbench, {
  type Decoherence3DHandle,
  type DecoherenceCameraPreset,
} from '../components/virtual-lab/Decoherence3DWorkbench';
import LabClassroomBar from '../components/virtual-lab/LabClassroomBar';
import {
  DECOHERENCE_PRESETS,
  clampT2,
  evaluateBlochAt,
  sampleDecayCurve,
  type BlochState3D,
  type DecoherenceParams,
} from '../lib/labs/decoherenceEngine';

type RightTab = 'decay' | 'learn' | 'link';

const INITIAL_STATE: BlochState3D = evaluateBlochAt(DECOHERENCE_PRESETS[2].params, 0);

function DecayOscilloscope({ params, currentTimeUs }: { params: DecoherenceParams; currentTimeUs: number }) {
  const W = 280;
  const H = 142;
  const PL = 28;
  const PR = 10;
  const PT = 10;
  const PB = 20;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const tMax = 30;

  const curve = useMemo(() => sampleDecayCurve(params, tMax, 75), [params]);
  const toX = (t: number) => PL + (Math.min(tMax, Math.max(0, t)) / tMax) * iw;
  const toY = (v: number) => PT + (1 - Math.max(0, Math.min(1, v))) * ih;

  const purityPath = curve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.tUs).toFixed(1)} ${toY(p.purity).toFixed(1)}`).join(' ');
  const cohPath = curve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.tUs).toFixed(1)} ${toY(p.coherence).toFixed(1)}`).join(' ');
  const pOnePath = curve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.tUs).toFixed(1)} ${toY(p.pOne).toFixed(1)}`).join(' ');
  const playX = toX(currentTimeUs % tMax);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="T1 T2 purity and coherence decay curves">
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={PL} y1={toY(v)} x2={W - PR} y2={toY(v)} stroke="rgba(148,163,184,0.14)" strokeDasharray={v === 0.5 ? '3 3' : undefined} />
          <text x={PL - 4} y={toY(v) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
            {v.toFixed(1)}
          </text>
        </g>
      ))}
      <path d={pOnePath} fill="none" stroke="#fb7185" strokeWidth="1.6" strokeDasharray="3 2" />
      <path d={cohPath} fill="none" stroke="#22d3ee" strokeWidth="2.0" strokeLinecap="round" />
      <path d={purityPath} fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
      <line x1={playX} y1={PT} x2={playX} y2={H - PB} stroke="#e2e8f0" strokeWidth="1.1" strokeDasharray="2 2" opacity="0.7" />
      <text x={W - PR} y={H - 5} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
        time t (0 → {tMax} µs)
      </text>
    </svg>
  );
}

export default function FragilityLab() {
  const benchRef = useRef<Decoherence3DHandle>(null);

  const [activePresetId, setActivePresetId] = useState<string>('t2-dephase');
  const [params, setParams] = useState<DecoherenceParams>(() => ({ ...DECOHERENCE_PRESETS[2].params }));
  const [paused, setPaused] = useState(false);
  const [liveState, setLiveState] = useState<BlochState3D>(INITIAL_STATE);
  const [cameraPreset, setCameraPreset] = useState<DecoherenceCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('decay');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);

  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const activePreset = useMemo(
    () => DECOHERENCE_PRESETS.find((p) => p.id === activePresetId) ?? DECOHERENCE_PRESETS[0],
    [activePresetId]
  );

  const { effectiveT2, clamped, tPhiRate } = useMemo(
    () => clampT2(params.t1Us, params.t2Us),
    [params.t1Us, params.t2Us]
  );

  const restartEvolution = useCallback(() => {
    benchRef.current?.resetTime();
    setPaused(false);
  }, []);

  const applyPreset = (id: string) => {
    const p = DECOHERENCE_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setActivePresetId(p.id);
    setParams({ ...p.params });
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    benchRef.current?.resetTime();
    setPaused(false);
  };

  const updateParam = useCallback((patch: Partial<DecoherenceParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCamera = (preset: DecoherenceCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const applyQuickState = (thetaDeg: number, phiDeg: number) => {
    updateParam({ thetaDeg, phiDeg });
    restartEvolution();
  };

  return (
    <div data-lab-root="true" className="min-h-[calc(100vh-76px)] bg-[#050811] text-slate-100 flex flex-col">
      {/* ── Top Lab Toolbar ── */}
      <header className="px-4 py-2.5 border-b border-slate-800/90 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/experiments"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
          >
            <ArrowLeft size={14} /> Labs
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-[10px] font-bold uppercase tracking-wider text-rose-300">
              <Activity size={11} /> 3D Decoherence
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Noise &amp; Decoherence Bench (T₁ / T₂)
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DECOHERENCE_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                activePresetId === p.id
                  ? 'bg-rose-600/90 border-rose-300 text-white shadow-sm'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Playback + Classroom Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setPaused((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
              paused
                ? 'bg-emerald-600/90 border-emerald-400 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
            }`}
          >
            {paused ? <Play size={13} /> : <Pause size={13} />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            onClick={restartEvolution}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Restart from t = 0 µs"
          >
            <RotateCcw size={14} />
          </button>
          <LabClassroomBar
            labTitle="3D Noise & Decoherence Bench (T1 / T2)"
            labSubtitle="Open-system Bloch relaxation, pure dephasing, T2 ≤ 2T1 & purity decay"
            getShareParams={() => ({
              preset: activePresetId,
              t1: params.t1Us,
              t2: params.t2Us,
              dep: params.depolRate,
              w: params.precessionFreq,
              th: params.thetaDeg,
              ph: params.phiDeg,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const num = (k: string) => {
                const v = sp.get(k);
                return v !== null && Number.isFinite(Number(v)) ? Number(v) : undefined;
              };
              const patch: Partial<DecoherenceParams> = {
                ...(num('t1') !== undefined ? { t1Us: Math.max(1, Math.min(200, num('t1')!)) } : {}),
                ...(num('t2') !== undefined ? { t2Us: Math.max(1, Math.min(400, num('t2')!)) } : {}),
                ...(num('dep') !== undefined ? { depolRate: Math.max(0, Math.min(0.4, num('dep')!)) } : {}),
                ...(num('w') !== undefined ? { precessionFreq: Math.max(0, Math.min(6, num('w')!)) } : {}),
                ...(num('th') !== undefined ? { thetaDeg: Math.max(0, Math.min(180, num('th')!)) } : {}),
                ...(num('ph') !== undefined ? { phiDeg: Math.max(0, Math.min(360, num('ph')!)) } : {}),
              };
              if (Object.keys(patch).length > 0) setParams((prev) => ({ ...prev, ...patch }));
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Initial State (θ, φ)', value: `(${params.thetaDeg}°, ${params.phiDeg}°)` },
                { label: 'T₁ Relaxation', value: params.t1Us >= 199 ? '∞ (Ideal)' : `${params.t1Us} µs` },
                { label: 'Effective T₂', value: params.t2Us >= 399 && params.t1Us >= 199 ? '∞ (Ideal)' : `${effectiveT2.toFixed(1)} µs` },
                { label: 'Depolarizing Rate', value: `${params.depolRate.toFixed(2)} /µs` },
                { label: 'Larmor Freq (ω₀)', value: `${params.precessionFreq.toFixed(1)} rad/µs` },
              ],
              results: [
                { label: 'Elapsed Time (t)', value: `${liveState.tUs.toFixed(2)} µs` },
                { label: 'Bloch Length |r|', value: liveState.blochLength.toFixed(3) },
                { label: 'Purity Tr(ρ²)', value: liveState.purity.toFixed(3) },
                { label: 'Coherence √(x²+y²)', value: liveState.coherence.toFixed(3) },
                { label: 'P(|1⟩) Excited', value: `${(liveState.pOne * 100).toFixed(1)}%` },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Studio Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[264px_1fr_330px] gap-3 p-3 min-h-0">
        {/* LEFT: Noise & Initial State Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Initial Qubit State
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { l: '|+⟩', th: 90, ph: 0 },
                { l: '|+i⟩', th: 90, ph: 90 },
                { l: '|1⟩', th: 180, ph: 0 },
                { l: '|0⟩', th: 0, ph: 0 },
              ].map((s) => (
                <button
                  key={s.l}
                  onClick={() => applyQuickState(s.th, s.ph)}
                  className={`py-1.5 rounded-lg text-[10.5px] font-mono font-bold border ${
                    params.thetaDeg === s.th && params.phiDeg === s.ph
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {s.l}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/30 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-rose-300">
              Physical Noise Channels
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">T₁ Relaxation (µs)</span>
                <span className="font-mono font-bold text-rose-300">{params.t1Us >= 199 ? '∞' : params.t1Us}</span>
              </div>
              <input
                type="range" min={2} max={200} step={2} value={params.t1Us}
                onChange={(e) => updateParam({ t1Us: Number(e.target.value) })}
                className="w-full accent-rose-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">T₂ Dephasing (µs)</span>
                <span className="font-mono font-bold text-cyan-300">
                  {params.t2Us >= 399 && params.t1Us >= 199 ? '∞' : effectiveT2.toFixed(0)}
                </span>
              </div>
              <input
                type="range" min={1} max={120} step={1} value={Math.min(120, params.t2Us)}
                onChange={(e) => updateParam({ t2Us: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              {clamped && (
                <div className="text-[9.5px] text-amber-300 mt-1">
                  Physically clamped to <strong>T₂ ≤ 2T₁ = {(2 * params.t1Us).toFixed(0)} µs</strong>
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Depolarizing (γ_dep)</span>
                <span className="font-mono font-bold text-amber-300">{params.depolRate.toFixed(2)}</span>
              </div>
              <input
                type="range" min={0} max={0.35} step={0.01} value={params.depolRate}
                onChange={(e) => updateParam({ depolRate: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-200 font-semibold">Precession (ω₀)</span>
                <span className="font-mono font-bold text-purple-300">{params.precessionFreq.toFixed(1)}</span>
              </div>
              <input
                type="range" min={0} max={6} step={0.2} value={params.precessionFreq}
                onChange={(e) => updateParam({ precessionFreq: Number(e.target.value) })}
                className="w-full accent-purple-400 cursor-pointer"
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

        {/* CENTER: Studio 3D Bloch Decoherence Stage */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <Decoherence3DWorkbench
              ref={benchRef}
              params={params}
              paused={paused}
              onTelemetryTick={setLiveState}
              lowGraphics={lowGraphics}
            />

            {/* Floating Live HUD */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/86 backdrop-blur-md border border-rose-500/40 rounded-xl px-3 py-1.5 text-[11px] font-bold">
                <span className="font-mono text-slate-300">t = {liveState.tUs.toFixed(1)} µs</span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-amber-300">Purity {liveState.purity.toFixed(2)}</span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-cyan-300">Coh {liveState.coherence.toFixed(2)}</span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-rose-300">P(|1⟩) {Math.round(liveState.pOne * 100)}%</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'equator', 'top', 'side'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => handleCamera(view)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === view ? 'bg-rose-500/25 text-rose-200' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/78 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Watch the glowing vector spiral inside the glass sphere toward the mixed core <strong>ρ = I/2</strong> (or climb to <strong>|0⟩</strong> under T₁)!
            </div>
          </div>

          {/* Predict Before Observing */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Decaying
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
                    let style = 'bg-slate-900 border-slate-700 text-slate-200 hover:border-rose-400/60';
                    if (predictionRevealed && opt.isCorrect) style = 'bg-emerald-950/80 border-emerald-400 text-emerald-100';
                    else if (predictionRevealed && picked && !opt.isCorrect) style = 'bg-rose-950/80 border-rose-400 text-rose-100';
                    return (
                      <button
                        key={opt.id}
                        onClick={() => { setSelectedPrediction(opt.id); setPredictionRevealed(true); restartEvolution(); }}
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
                { id: 'decay', label: 'Decay', icon: Activity },
                { id: 'learn', label: 'Learn', icon: BookOpen },
                { id: 'link', label: 'Connect', icon: Code2 },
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

          {rightTab === 'decay' && (
            <div className="flex flex-col gap-3">
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Decay Curves
                  </span>
                  <div className="flex gap-2 text-[9px] font-bold">
                    <span className="text-amber-300">━ Purity</span>
                    <span className="text-cyan-300">━ Coh</span>
                    <span className="text-rose-300">┄ |1⟩</span>
                  </div>
                </div>
                <DecayOscilloscope params={params} currentTimeUs={liveState.tUs} />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-amber-300">{liveState.blochLength.toFixed(2)}</div>
                  <div className="text-[9px] text-slate-400">|r| Vector</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-cyan-300">{effectiveT2.toFixed(0)}µs</div>
                  <div className="text-[9px] text-slate-400">Eff. T₂</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-emerald-300">
                    {tPhiRate > 1e-4 ? (1 / tPhiRate).toFixed(1) : '∞'}
                  </div>
                  <div className="text-[9px] text-slate-400">T_φ (µs)</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    Positivity Bound T₂ ≤ 2T₁
                  </span>
                  <button onClick={() => setShowMath((v) => !v)} className="text-[10px] font-semibold text-cyan-300 hover:underline">
                    {showMath ? 'Hide math' : 'Show math'}
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-200 leading-relaxed">
                  Any physical qubit loses phase coherence at least half as fast as it loses energy — so purity <strong>Tr(ρ²)</strong> stays bounded between <strong>0.5</strong> and <strong>1.0</strong>.
                </p>
                {showMath && (
                  <div className="pt-2 border-t border-indigo-500/20 font-mono text-[10px] text-cyan-200 space-y-0.5">
                    <div>1/T₂ = 1/(2T₁) + 1/T_φ</div>
                    <div>Tr(ρ²) = (1 + rₓ² + rᵧ² + r_z²) / 2</div>
                    <div>r_xy(t) = r_xy(0) · e^(−t/T₂ − γ_dep t)</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300 mb-1">
                  T₁ = Energy Relaxation Time
                </div>
                <p className="text-slate-300">
                  Measures how long an excited <strong>|1⟩</strong> qubit survives before dropping its energy into the fridge and falling back to <strong>|0⟩</strong>.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  T₂ = Phase Coherence Time
                </div>
                <p className="text-slate-300">
                  Measures how long a superposition remembers its relative phase before tiny frequency jitters scramble it into a classical coin flip.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  Why NISQ Chips Need Error Mitigation
                </div>
                <p className="text-slate-200">
                  Every real gate takes tens of nanoseconds — run too many gates and <strong>t ≳ T₂</strong>, erasing quantum interference before readout!
                </p>
              </div>
            </div>
          )}

          {rightTab === 'link' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                See how real superconducting hardware fights this exact thermal noise inside the <strong>15 mK dilution refrigerator</strong>!
              </p>
              <Link
                to="/quantum-lens"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/40 text-amber-200 text-xs font-bold"
              >
                <Atom size={14} /> Open 3D Dilution Refrigerator
              </Link>
              <Link
                to="/labs/studio"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                <Code2 size={14} /> Toggle Noise in Circuit Studio
              </Link>
              <Link
                to="/experiments/cavity-qed"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
              >
                <Sparkles size={14} /> Cavity QED &amp; Leakage 3D
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
