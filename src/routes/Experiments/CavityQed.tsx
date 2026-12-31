import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Atom,
  BookOpen,
  CheckCircle2,
  Code2,
  Flame,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  SunMedium,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import CavityQed3DWorkbench, {
  type CavityCameraPreset,
  type CavityInteractivePart,
  type CavityQed3DHandle,
} from '../../components/virtual-lab/CavityQed3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget from '../../components/labs/BlochMomentWidget';
import {
  CAVITY_PRESETS,
  malusTransmission,
  polarizationLabel,
  type CavityMetrics,
  type CavityParams,
} from '../../lib/labs/cavityQedEngine';
import { startCavityHum, updateCavityHum, stopCavityHum } from '../../hooks/useSound';

type RightTab = 'rabi' | 'malus' | 'learn' | 'link';
type TracePoint = { t: number; pe: number; pg: number; lost: number };

const INITIAL_METRICS: CavityMetrics = {
  pExcited: 1,
  pPhoton: 0,
  pLost: 0,
  rabiFreq: 2.8,
  maxTransfer: 1,
  cooperativity: 392,
  regime: 'strong',
  malusTransmission: 1,
};

function RabiOscilloscope({ history }: { history: TracePoint[] }) {
  const W = 280;
  const H = 136;
  const PL = 26;
  const PR = 10;
  const PT = 10;
  const PB = 20;
  const iw = W - PL - PR;
  const ih = H - PT - PB;

  if (history.length < 2) {
    return (
      <div className="h-[136px] flex items-center justify-center text-[11px] text-slate-500">
        Collecting live Rabi trace…
      </div>
    );
  }

  const tMin = history[0].t;
  const tMax = Math.max(tMin + 0.5, history[history.length - 1].t);
  const toX = (t: number) => PL + ((t - tMin) / (tMax - tMin)) * iw;
  const toY = (v: number) => PT + (1 - Math.max(0, Math.min(1, v))) * ih;

  const pePath = history.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.t).toFixed(1)} ${toY(p.pe).toFixed(1)}`).join(' ');
  const pgPath = history.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.t).toFixed(1)} ${toY(p.pg).toFixed(1)}`).join(' ');
  const lostPath = history.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.t).toFixed(1)} ${toY(p.lost).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="Live Rabi oscillations">
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={PL} y1={toY(v)} x2={W - PR} y2={toY(v)} stroke="rgba(148,163,184,0.14)" strokeDasharray={v === 0.5 ? '3 3' : undefined} />
          <text x={PL - 4} y={toY(v) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
            {Math.round(v * 100)}
          </text>
        </g>
      ))}
      <path d={lostPath} fill="none" stroke="#64748b" strokeWidth="1.4" strokeDasharray="3 2" />
      <path d={pePath} fill="none" stroke="#fbbf24" strokeWidth="2.1" strokeLinecap="round" />
      <path d={pgPath} fill="none" stroke="#22d3ee" strokeWidth="2.1" strokeLinecap="round" />
      <text x={W - PR} y={H - 5} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
        time t →
      </text>
    </svg>
  );
}

function MalusChart({ photonPolDeg, analyzerDeg }: { photonPolDeg: number; analyzerDeg: number }) {
  const W = 280;
  const H = 132;
  const PL = 26;
  const PR = 10;
  const PT = 12;
  const PB = 20;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const toX = (deg: number) => PL + (deg / 180) * iw;
  const toY = (t: number) => PT + (1 - t) * ih;

  const pts: string[] = [];
  for (let d = 0; d <= 180; d += 5) {
    pts.push(`${d === 0 ? 'M' : 'L'} ${toX(d).toFixed(1)} ${toY(malusTransmission(photonPolDeg, d)).toFixed(1)}`);
  }
  const activeT = malusTransmission(photonPolDeg, analyzerDeg);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="Malus Law transmission curve">
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={PL} y1={toY(v)} x2={W - PR} y2={toY(v)} stroke="rgba(148,163,184,0.14)" strokeDasharray={v === 0.5 ? '3 3' : undefined} />
          <text x={PL - 4} y={toY(v) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
            {Math.round(v * 100)}
          </text>
        </g>
      ))}
      {[0, 45, 90, 135, 180].map((d) => (
        <text key={d} x={toX(d)} y={H - 5} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">
          {d}°
        </text>
      ))}
      <path d={pts.join(' ')} fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
      <line x1={toX(analyzerDeg)} y1={PT} x2={toX(analyzerDeg)} y2={H - PB} stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
      <circle cx={toX(analyzerDeg)} cy={toY(activeT)} r="4" fill="#22d3ee" stroke="#060a14" strokeWidth="1.5" />
    </svg>
  );
}

export default function CavityQed() {
  const benchRef = useRef<CavityQed3DHandle>(null);

  const [activePresetId, setActivePresetId] = useState<string>('strong');
  const [params, setParams] = useState<CavityParams>(() => ({ ...CAVITY_PRESETS[0].params }));
  const [paused, setPaused] = useState(false);
  const [metrics, setMetrics] = useState<CavityMetrics>(INITIAL_METRICS);
  const [history, setHistory] = useState<TracePoint[]>([]);
  const [cameraPreset, setCameraPreset] = useState<CavityCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('rabi');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const activePreset = useMemo(
    () => CAVITY_PRESETS.find((p) => p.id === activePresetId) ?? CAVITY_PRESETS[0],
    [activePresetId]
  );

  // Subtle ambient harmonic cavity hum (opt-in sound toggle)
  useEffect(() => {
    if (!soundEnabled) {
      stopCavityHum();
      return;
    }
    startCavityHum(110 * params.g);
    return () => stopCavityHum();
  }, [soundEnabled, params.g]);

  const handleTelemetry = useCallback(
    (m: CavityMetrics, t: number) => {
      setMetrics(m);
      if (soundEnabled) updateCavityHum(110 * params.g, m.pExcited);
      setHistory((prev) => {
        const next = [...prev, { t, pe: m.pExcited, pg: m.pPhoton, lost: m.pLost }];
        return next.length > 90 ? next.slice(next.length - 90) : next;
      });
    },
    [soundEnabled, params.g]
  );

  const reExcite = useCallback((excited = true) => {
    benchRef.current?.resetState(excited);
    setHistory([]);
    setPaused(false);
  }, []);

  const applyPreset = (id: string) => {
    const preset = CAVITY_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setActivePresetId(preset.id);
    setParams({ ...preset.params });
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    setRightTab(preset.id === 'crossed-pol' ? 'malus' : 'rabi');
    reExcite(true);
  };

  const updateParam = useCallback((patch: Partial<CavityParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handlePartClick = useCallback(
    (part: CavityInteractivePart) => {
      if (part === 'atom' || part === 'mirror') {
        reExcite(true);
      } else if (part === 'analyzer') {
        setParams((prev) => ({ ...prev, analyzerDeg: (prev.analyzerDeg + 45) % 180 }));
        setRightTab('malus');
      }
    },
    [reExcite]
  );

  const handleCamera = (preset: CavityCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const regimeBadge =
    metrics.regime === 'strong'
      ? { text: 'Strong Coupling', cls: 'border-emerald-400/50 text-emerald-300' }
      : metrics.regime === 'weak'
        ? { text: 'Weak / Leaky', cls: 'border-rose-400/50 text-rose-300' }
        : { text: 'Intermediate', cls: 'border-amber-400/50 text-amber-300' };

  return (
    <div data-lab-root="true" className="min-h-[calc(100vh-76px)] bg-[#050811] text-slate-100 flex flex-col">
      {/* ── Top Lab Toolbar ── */}
      <header className="px-4 py-2.5 border-b border-slate-800/90 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/labs"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
          >
            <ArrowLeft size={14} /> Labs
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <SunMedium size={11} /> 3D Cavity + Pol
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Cavity QED &amp; Polarization Lab
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CAVITY_PRESETS.map((p) => (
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

        {/* Playback Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => reExcite(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
          >
            <Flame size={13} /> Re-Excite |e,0⟩
          </button>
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
            onClick={() => reExcite(true)}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Reset simulation"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={() => setSoundEnabled((v) => !v)}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <LabClassroomBar
            labTitle="Cavity QED & Polarization 3D"
            labSubtitle="Jaynes–Cummings Rabi oscillations, detuning Δ, leakage κ & Malus's Law"
            getShareParams={() => ({
              preset: activePresetId,
              g: params.g,
              det: params.detuning,
              kappa: params.kappa,
              gamma: params.gamma,
              pol: params.photonPolDeg,
              ana: params.analyzerDeg,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const num = (k: string) => {
                const v = sp.get(k);
                return v !== null && Number.isFinite(Number(v)) ? Number(v) : undefined;
              };
              const patch = {
                ...(num('g') !== undefined ? { g: num('g')! } : {}),
                ...(num('det') !== undefined ? { detuning: num('det')! } : {}),
                ...(num('kappa') !== undefined ? { kappa: num('kappa')! } : {}),
                ...(num('gamma') !== undefined ? { gamma: num('gamma')! } : {}),
                ...(num('pol') !== undefined ? { photonPolDeg: num('pol')! } : {}),
                ...(num('ana') !== undefined ? { analyzerDeg: num('ana')! } : {}),
              };
              if (Object.keys(patch).length > 0) setParams((prev) => ({ ...prev, ...patch }));
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Coupling (g)', value: params.g.toFixed(2) },
                { label: 'Detuning (Δ)', value: params.detuning.toFixed(2) },
                { label: 'Mirror Leakage (κ)', value: params.kappa.toFixed(2) },
                { label: 'Atom Decay (γ)', value: params.gamma.toFixed(2) },
                { label: 'Polarizer (θp / θa)', value: `${params.photonPolDeg}° / ${params.analyzerDeg}°` },
              ],
              results: [
                { label: 'Regime', value: metrics.regime.toUpperCase() },
                { label: 'Effective Rabi (Ω)', value: metrics.rabiFreq.toFixed(2) },
                { label: 'Max Swap Fraction', value: `${Math.round(metrics.maxTransfer * 100)}%` },
                { label: 'Cooperativity (C)', value: metrics.cooperativity > 999 ? '999+' : metrics.cooperativity.toFixed(2) },
                { label: 'Malus Transmission', value: `${Math.round(metrics.malusTransmission * 100)}%` },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[264px_1fr_330px] gap-3 p-3 min-h-0">
        {/* LEFT: Cavity & Polarization Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          {/* Jaynes-Cummings Cavity Params */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              Cavity Coupling (Jaynes–Cummings)
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Coupling (g)</span>
                <span className="font-mono font-bold text-amber-300">{params.g.toFixed(2)}</span>
              </div>
              <input
                type="range" min={0.1} max={2.5} step={0.05} value={params.g}
                onChange={(e) => updateParam({ g: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Detuning (Δ · Mirror M2)</span>
                <span className="font-mono font-bold text-cyan-300">{params.detuning.toFixed(2)}</span>
              </div>
              <input
                type="range" min={-2.5} max={2.5} step={0.1} value={params.detuning}
                onChange={(e) => updateParam({ detuning: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Mirror Leakage (κ)</span>
                <span className="font-mono font-bold text-cyan-200">{params.kappa.toFixed(2)}</span>
              </div>
              <input
                type="range" min={0} max={2.0} step={0.05} value={params.kappa}
                onChange={(e) => updateParam({ kappa: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Atom Decay (γ)</span>
                <span className="font-mono font-bold text-rose-300">{params.gamma.toFixed(2)}</span>
              </div>
              <input
                type="range" min={0} max={1.5} step={0.05} value={params.gamma}
                onChange={(e) => updateParam({ gamma: Number(e.target.value) })}
                className="w-full accent-rose-400 cursor-pointer"
              />
            </div>
          </div>

          {/* Photon Polarization & Analyzer (Malus's Law) */}
          <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-500/30 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Photon Polarization (Malus’s Law)
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Cavity Photon (θp)</span>
                <span className="font-mono font-bold text-cyan-200">{polarizationLabel(params.photonPolDeg)}</span>
              </div>
              <input
                type="range" min={0} max={180} step={5} value={params.photonPolDeg}
                onChange={(e) => updateParam({ photonPolDeg: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Analyzer Wheel (θa)</span>
                <span className="font-mono font-bold text-amber-200">{polarizationLabel(params.analyzerDeg)}</span>
              </div>
              <input
                type="range" min={0} max={180} step={5} value={params.analyzerDeg}
                onChange={(e) => updateParam({ analyzerDeg: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="grid grid-cols-4 gap-1 mt-1.5">
                {[
                  { l: 'H 0°', v: 0 },
                  { l: 'D 45°', v: 45 },
                  { l: 'V 90°', v: 90 },
                  { l: 'A 135°', v: 135 },
                ].map((q) => (
                  <button
                    key={q.v}
                    onClick={() => updateParam({ analyzerDeg: q.v })}
                    className={`py-1 rounded text-[9.5px] font-bold border ${
                      Math.round(params.analyzerDeg) === q.v
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {q.l}
                  </button>
                ))}
              </div>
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

        {/* CENTER: Full 3D Fabry-Perot Cavity & Polarizer Bench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <CavityQed3DWorkbench
              ref={benchRef}
              params={params}
              paused={paused}
              onPartClick={handlePartClick}
              onTelemetryTick={handleTelemetry}
              lowGraphics={lowGraphics}
            />

            {/* Floating Regime + Live Probabilities */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className={`pointer-events-auto flex items-center gap-2 bg-slate-950/86 backdrop-blur-md border rounded-xl px-3 py-1.5 text-[11px] font-bold ${regimeBadge.cls}`}>
                <Sparkles size={13} />
                <span>{regimeBadge.text}</span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-amber-300">|e⟩ {Math.round(metrics.pExcited * 100)}%</span>
                <span className="font-mono text-cyan-300">|g,1⟩ {Math.round(metrics.pPhoton * 100)}%</span>
                <span className="font-mono text-slate-300">T={Math.round(metrics.malusTransmission * 100)}%</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'atom', 'top', 'analyzer'] as const).map((view) => (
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
              Click <strong>Trapped Atom</strong> to re-excite · Click <strong>Polarizer θa</strong> to rotate +45°!
            </div>
          </div>

          {/* Predict Before Observing */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Observing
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
                    if (predictionRevealed && opt.isCorrect) {
                      style = 'bg-emerald-950/80 border-emerald-400 text-emerald-100';
                    } else if (predictionRevealed && picked && !opt.isCorrect) {
                      style = 'bg-rose-950/80 border-rose-400 text-rose-100';
                    }
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          setSelectedPrediction(opt.id);
                          setPredictionRevealed(true);
                          reExcite(true);
                        }}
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

        {/* RIGHT: 4-Tab Smart Inspector */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: 'rabi', label: 'Rabi', icon: Activity },
                { id: 'malus', label: 'Malus', icon: SunMedium },
                { id: 'learn', label: 'Learn', icon: BookOpen },
                { id: 'link', label: 'Link', icon: Code2 },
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

          {rightTab === 'rabi' && (
            <div className="flex flex-col gap-3">
              {(() => {
                const latest = history[history.length - 1];
                const pe = Math.max(0, Math.min(1, latest?.pe ?? metrics.pExcited));
                const pg = Math.max(0, Math.min(1, latest?.pg ?? (1 - pe)));
                const survival = Math.max(0, Math.min(1, pe + pg));
                const condPe = survival > 0.01 ? pe / survival : 0.5;
                // |0⟩ = ground |g,1⟩, |1⟩ = excited |e,0⟩
                const thetaDeg = (2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, condPe)))) * 180) / Math.PI;
                return (
                  <BlochMomentWidget
                    compact
                    title="Atom Bloch Moment"
                    subtitle="|0⟩ = ground |g,1⟩ · |1⟩ = excited |e,0⟩"
                    positionLabel={survival < 0.85 ? 'Damped · Loss' : 'Strong Coupling'}
                    thetaDeg={thetaDeg}
                    phiDeg={0}
                    purity={survival}
                    stateLabel={`P(e) = ${Math.round(pe * 100)}% · P(g) = ${Math.round(pg * 100)}%`}
                    accentColor="#f59e0b"
                    explanation="As the atom swaps one photon with the cavity, the Bloch arrow swings between excited |e,0⟩ and ground |g,1⟩. Cavity loss shrinks |r| inward!"
                  />
                );
              })()}
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Live Rabi Oscilloscope
                  </span>
                  <div className="flex gap-2 text-[9px] font-bold">
                    <span className="text-amber-300">━ |e,0⟩</span>
                    <span className="text-cyan-300">━ |g,1⟩</span>
                  </div>
                </div>
                <RabiOscilloscope history={history} />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-amber-300">{metrics.rabiFreq.toFixed(2)}</div>
                  <div className="text-[9px] text-slate-400">Ω_eff</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-cyan-300">{Math.round(metrics.maxTransfer * 100)}%</div>
                  <div className="text-[9px] text-slate-400">Max Swap</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-emerald-300">
                    {metrics.cooperativity > 999 ? '999+' : metrics.cooperativity.toFixed(1)}
                  </div>
                  <div className="text-[9px] text-slate-400">Coop C</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    Energy Splitting
                  </span>
                  <button onClick={() => setShowMath((v) => !v)} className="text-[10px] font-semibold text-cyan-300 hover:underline">
                    {showMath ? 'Hide math' : 'Show math'}
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-200 leading-relaxed">
                  The atom swaps energy with the trapped light mode at <strong>Ω = {metrics.rabiFreq.toFixed(2)} rad/s</strong>. Lost energy so far: <strong>{Math.round(metrics.pLost * 100)}%</strong>.
                </p>
                {showMath && (
                  <div className="pt-2 border-t border-indigo-500/20 font-mono text-[10px] text-cyan-200 space-y-0.5">
                    <div>H_JC = (Δ/2)σz + g(a†σ− + aσ+)</div>
                    <div>Ω_eff = √(4g² + Δ²) | C = 4g²/(κγ)</div>
                    <div>Max Swap = 4g² / (4g² + Δ²)</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {rightTab === 'malus' && (
            <div className="flex flex-col gap-3">
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Malus’s Law T(θa)
                  </span>
                  <span className="font-mono text-xs font-bold text-cyan-300">
                    {Math.round(metrics.malusTransmission * 100)}% pass
                  </span>
                </div>
                <MalusChart photonPolDeg={params.photonPolDeg} analyzerDeg={params.analyzerDeg} />
              </div>

              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 text-[11.5px] text-slate-200 leading-relaxed space-y-1.5">
                <div>
                  Cavity photon leaves polarized at <strong className="text-cyan-300">{polarizationLabel(params.photonPolDeg)}</strong> and hits the rotatable analyzer at <strong className="text-amber-300">{polarizationLabel(params.analyzerDeg)}</strong>.
                </div>
                <div className="font-mono text-[10.5px] text-cyan-200">
                  T = cos²({Math.round(params.photonPolDeg - params.analyzerDeg)}°) = {metrics.malusTransmission.toFixed(3)}
                </div>
              </div>
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  Why Cavity QED Matters
                </div>
                <p className="text-slate-300">
                  Putting an atom between mirrors forces it to talk coherently with <strong>one single photon</strong> — the exact physical mechanism behind real superconducting transmon qubits and readout resonators!
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  Strong vs. Weak Coupling
                </div>
                <p className="text-slate-300">
                  When <strong>g</strong> beats leakage (<strong>κ, γ</strong>), energy swaps back and forth cleanly (Rabi oscillations). When mirrors leak fast (<strong>κ ≫ g</strong>), photons escape permanently.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
                  Polarization Filter (Malus’s Law)
                </div>
                <p className="text-slate-200">
                  Photons leaving the cavity obey <code>T = cos²(θp − θa)</code> — identical to Born’s rule for measuring a qubit along a rotated basis!
                </p>
              </div>
            </div>
          )}

          {rightTab === 'link' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                This exact light–matter coupling runs inside superconducting microwave cavities at <strong>15 mK</strong> in the dilution refrigerator!
              </p>
              <Link
                to="/quantum-lens"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/40 text-amber-200 text-xs font-bold"
              >
                <Atom size={14} /> Open 3D Dilution Refrigerator
              </Link>
              <Link
                to="/experiments/bell-state"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
              >
                <Sparkles size={14} /> Bell / CHSH 3D Lab
              </Link>
              <Link
                to="/labs/studio"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                <Code2 size={14} /> Open in Circuit Studio
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
