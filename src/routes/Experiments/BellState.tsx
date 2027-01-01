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
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
  XCircle,
  Zap,
} from 'lucide-react';
import BellChsh3DWorkbench, {
  type BellCameraPreset,
  type BellChsh3DHandle,
  type BellInteractivePart,
} from '../../components/virtual-lab/BellChsh3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget from '../../components/labs/BlochMomentWidget';
import StatevectorAmplitudeCard from '../../components/labs/StatevectorAmplitudeCard';
import {
  BELL_PRESETS,
  BELL_STATE_META,
  analyzeBellConfig,
  bellToOpenQASM3,
  computeCorrelationCurve,
  runFullChshExperiment,
  sampleBellPair,
  type BellConfig,
  type BellPairSample,
  type BellStateId,
  type ChshSettingResult,
} from '../../lib/labs/bellChshEngine';
import {
  useSound,
  soundEntanglementFire,
  soundCorrelated,
  soundAntiCorrelated,
} from '../../hooks/useSound';

type RightTab = 'chsh' | 'curve' | 'learn' | 'code';

const BELL_IDS: BellStateId[] = ['phi_plus', 'psi_minus', 'phi_minus', 'psi_plus'];

/** Live SVG overlaying Quantum Cosine vs Classical Hidden-Variable Triangle. */
function CorrelationCurveChart({
  bellState,
  visibility,
  angleA,
  angleB,
  activeE,
  physicsMode,
}: {
  bellState: BellStateId;
  visibility: number;
  angleA: number;
  angleB: number;
  activeE: number;
  physicsMode: 'quantum' | 'classical';
}) {
  const curve = useMemo(
    () => computeCorrelationCurve(bellState, visibility, 72),
    [bellState, visibility]
  );
  const W = 280;
  const H = 142;
  const PL = 28;
  const PR = 10;
  const PT = 12;
  const PB = 22;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const toX = (delta: number) => PL + (delta / 180) * iw;
  const toY = (e: number) => PT + ((1 - e) / 2) * ih;

  const qPath = curve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.delta).toFixed(1)} ${toY(p.quantum).toFixed(1)}`)
    .join(' ');
  const cPath = curve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.delta).toFixed(1)} ${toY(p.classical).toFixed(1)}`)
    .join(' ');

  const rawDelta =
    bellState === 'phi_plus' || bellState === 'psi_minus'
      ? Math.abs(angleA - angleB) % 360
      : Math.abs(angleA + angleB) % 360;
  const delta = rawDelta > 180 ? 360 - rawDelta : rawDelta;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="Bell correlation curve">
      {[-1, 0, 1].map((v) => (
        <g key={v}>
          <line
            x1={PL}
            y1={toY(v)}
            x2={W - PR}
            y2={toY(v)}
            stroke="rgba(148,163,184,0.16)"
            strokeDasharray={v === 0 ? '3 3' : undefined}
          />
          <text x={PL - 5} y={toY(v) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
            {v > 0 ? '+1' : v}
          </text>
        </g>
      ))}
      {[0, 45, 90, 135, 180].map((d) => (
        <text key={d} x={toX(d)} y={H - 6} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">
          {d}°
        </text>
      ))}

      {/* Classical Hidden-Variable Triangle */}
      <path d={cPath} fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeDasharray="4 3" opacity={0.9} />
      {/* Quantum Cosine Wave */}
      <path d={qPath} fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />

      {/* Current operating point */}
      <line x1={toX(delta)} y1={PT} x2={toX(delta)} y2={H - PB} stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="3 2" />
      <circle
        cx={toX(delta)}
        cy={toY(activeE)}
        r="4.2"
        fill={physicsMode === 'quantum' ? '#22d3ee' : '#f59e0b'}
        stroke="#060913"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export default function BellState() {
  const benchRef = useRef<BellChsh3DHandle>(null);
  const streamRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pairCounterRef = useRef(0);

  const [activePresetId, setActivePresetId] = useState<string>('max-violation');
  const [config, setConfig] = useState<BellConfig>(() => ({ ...BELL_PRESETS[0].config }));
  const [cameraPreset, setCameraPreset] = useState<BellCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('chsh');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const { play } = useSound(soundEnabled);

  const [stats, setStats] = useState({ same: 0, diff: 0, aliceUp: 0, bobUp: 0 });
  const [chshData, setChshData] = useState<{
    settings: ChshSettingResult[];
    measuredS: number;
    theoryS: number;
  } | null>(null);
  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const activePreset = useMemo(
    () => BELL_PRESETS.find((p) => p.id === activePresetId) ?? BELL_PRESETS[0],
    [activePresetId]
  );

  const analysis = useMemo(() => analyzeBellConfig(config), [config]);
  const qasmCode = useMemo(() => bellToOpenQASM3(config), [config]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      clearInterval(streamRef.current);
      streamRef.current = null;
    }
    setStreaming(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) clearInterval(streamRef.current);
    };
  }, []);

  const resetStats = useCallback(() => {
    setStats({ same: 0, diff: 0, aliceUp: 0, bobUp: 0 });
  }, []);

  const fireOne = useCallback(() => {
    pairCounterRef.current += 1;
    benchRef.current?.spawnPair(sampleBellPair(pairCounterRef.current, config));
    play(soundEntanglementFire);
  }, [config, play]);

  const toggleStream = useCallback(() => {
    if (streaming) {
      stopStream();
      return;
    }
    setStreaming(true);
    fireOne();
    streamRef.current = setInterval(() => {
      pairCounterRef.current += 1;
      benchRef.current?.spawnPair(sampleBellPair(pairCounterRef.current, config));
    }, 520);
  }, [streaming, stopStream, fireOne, config]);

  const runChsh = useCallback(() => {
    const result = runFullChshExperiment(config, 250);
    setChshData(result);
    setRightTab('chsh');
    // Launch a celebratory trio of visible entangled pairs in 3D!
    [0, 120, 240].forEach((delay) => {
      setTimeout(() => {
        pairCounterRef.current += 1;
        benchRef.current?.spawnPair(sampleBellPair(pairCounterRef.current, config));
      }, delay);
    });
  }, [config]);

  const handlePairMeasured = useCallback(
    (s: BellPairSample) => {
      setStats((prev) => ({
        same: prev.same + (s.same ? 1 : 0),
        diff: prev.diff + (s.same ? 0 : 1),
        aliceUp: prev.aliceUp + (s.aliceOutcome === 1 ? 1 : 0),
        bobUp: prev.bobUp + (s.bobOutcome === 1 ? 1 : 0),
      }));
      play(s.same ? soundCorrelated : soundAntiCorrelated);
    },
    [play]
  );

  const updateConfig = useCallback(
    (patch: Partial<BellConfig>) => {
      stopStream();
      setConfig((prev) => ({ ...prev, ...patch }));
      resetStats();
      setChshData(null);
    },
    [stopStream, resetStats]
  );

  const applyPreset = (id: string) => {
    const preset = BELL_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    stopStream();
    setActivePresetId(preset.id);
    setConfig({ ...preset.config });
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    resetStats();
    setChshData(null);
  };

  // Direct 3D clicking on SPDC crystal or Alice/Bob analyzers!
  const handlePartClick = useCallback(
    (part: BellInteractivePart) => {
      stopStream();
      if (part === 'crystal') {
        setConfig((prev) => {
          const next = BELL_IDS[(BELL_IDS.indexOf(prev.bellState) + 1) % BELL_IDS.length];
          return { ...prev, bellState: next };
        });
      } else if (part === 'alice') {
        setConfig((prev) => ({ ...prev, angleA: (prev.angleA + 45) % 180 }));
      } else if (part === 'bob') {
        setConfig((prev) => ({ ...prev, angleB: ((prev.angleB + 45 + 90) % 180) - 90 }));
      }
      resetStats();
      setChshData(null);
    },
    [stopStream, resetStats]
  );

  const handleCamera = (preset: BellCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const totalPairs = stats.same + stats.diff;
  const activeS = chshData ? chshData.measuredS : analysis.optimalChshS;
  const isViolated = activeS > 2.005;
  const samePct = totalPairs > 0 ? Math.round((stats.same / totalPairs) * 100) : 0;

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
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/35 text-[10px] font-bold uppercase tracking-wider text-violet-300">
              <Sparkles size={11} /> 3D Entanglement
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Bell Inequality &amp; CHSH Lab
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {BELL_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                activePresetId === p.id
                  ? 'bg-violet-600/90 border-violet-300 text-white shadow-sm'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Fire & CHSH Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={fireOne}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold"
          >
            <Flame size={13} /> Fire Pair
          </button>
          <button
            onClick={toggleStream}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
              streaming
                ? 'bg-rose-600/90 border-rose-400 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
            }`}
          >
            {streaming ? <Pause size={13} /> : <Play size={13} />}
            {streaming ? 'Stop' : 'Stream'}
          </button>
          <button
            onClick={runChsh}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-sm"
          >
            <Zap size={13} /> Run CHSH (1000)
          </button>
          <button
            onClick={() => {
              resetStats();
              setChshData(null);
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Reset counters"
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
            labTitle="Bell Inequality & CHSH 3D Lab"
            labSubtitle="SPDC entangled photon pairs, correlation E(θA, θB) & breaking the S ≤ 2 bound"
            getShareParams={() => ({
              preset: activePresetId,
              state: config.bellState,
              mode: config.physicsMode,
              a: config.angleA,
              b: config.angleB,
              v: config.visibility,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const a = sp.get('a');
              const b = sp.get('b');
              const v = sp.get('v');
              if (a !== null || b !== null || v !== null) {
                setConfig((prev) => ({
                  ...prev,
                  ...(a !== null && Number.isFinite(Number(a)) ? { angleA: Number(a) } : {}),
                  ...(b !== null && Number.isFinite(Number(b)) ? { angleB: Number(b) } : {}),
                  ...(v !== null && Number.isFinite(Number(v)) ? { visibility: Math.max(0, Math.min(1, Number(v))) } : {}),
                }));
              }
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Bell State', value: config.bellState },
                { label: 'Model', value: config.physicsMode },
                { label: 'Alice / Bob Angles', value: `${config.angleA}° / ${config.angleB}°` },
                { label: 'Visibility (V)', value: `${Math.round(config.visibility * 100)}%` },
              ],
              results: [
                { label: 'Correlation E(θA, θB)', value: analysis.correlationE.toFixed(3) },
                { label: 'Classical Bound E', value: analysis.classicalE.toFixed(3) },
                { label: 'P(Same) / P(Diff)', value: `${Math.round(analysis.pSame * 100)}% / ${Math.round(analysis.pDiff * 100)}%` },
                { label: 'Optimal CHSH S', value: analysis.optimalChshS.toFixed(3) },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[260px_1fr_332px] gap-3 p-3 min-h-0">
        {/* LEFT: Entanglement & Analyzer Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          {/* Quantum vs Classical Hidden Variables */}
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Physical Model
            </span>
            <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => updateConfig({ physicsMode: 'quantum' })}
                className={`py-1.5 rounded-lg text-[10.5px] font-bold ${
                  config.physicsMode === 'quantum' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Quantum
              </button>
              <button
                onClick={() => updateConfig({ physicsMode: 'classical' })}
                className={`py-1.5 rounded-lg text-[10.5px] font-bold ${
                  config.physicsMode === 'classical' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Hidden Vars
              </button>
            </div>
          </div>

          {/* 4 Bell States */}
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Bell State
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {BELL_IDS.map((id) => (
                <button
                  key={id}
                  onClick={() => updateConfig({ bellState: id })}
                  className={`py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    config.bellState === id
                      ? 'bg-violet-500/20 border-violet-400 text-violet-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {BELL_STATE_META[id].ket}
                </button>
              ))}
            </div>
            <div className="text-[10px] font-mono text-violet-300 mt-1.5 text-center">
              {BELL_STATE_META[config.bellState].formula}
            </div>
          </div>

          {/* Alice & Bob Analyzer Angles */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-bold text-cyan-300">Alice Angle (θA)</span>
                <span className="font-mono font-bold text-white">{Math.round(config.angleA)}°</span>
              </div>
              <input
                type="range"
                min={-90}
                max={180}
                step={5}
                value={config.angleA}
                onChange={(e) => updateConfig({ angleA: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <div className="grid grid-cols-4 gap-1 mt-1">
                {[0, 45, 90, 135].map((a) => (
                  <button
                    key={a}
                    onClick={() => updateConfig({ angleA: a })}
                    className={`py-0.5 rounded text-[9.5px] font-bold border ${
                      Math.round(config.angleA) === a
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {a}°
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-bold text-pink-300">Bob Angle (θB)</span>
                <span className="font-mono font-bold text-white">{Math.round(config.angleB)}°</span>
              </div>
              <input
                type="range"
                min={-90}
                max={180}
                step={5}
                value={config.angleB}
                onChange={(e) => updateConfig({ angleB: Number(e.target.value) })}
                className="w-full accent-pink-400 cursor-pointer"
              />
              <div className="grid grid-cols-4 gap-1 mt-1">
                {[-45, 0, 45, 90].map((b) => (
                  <button
                    key={b}
                    onClick={() => updateConfig({ angleB: b })}
                    className={`py-0.5 rounded text-[9.5px] font-bold border ${
                      Math.round(config.angleB) === b
                        ? 'bg-pink-500/20 border-pink-400 text-pink-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {b}°
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Entanglement Quality / Noise Visibility V */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="font-bold text-slate-200">Visibility / Quality (V)</span>
              <span
                className={`font-mono font-bold ${
                  config.visibility > 0.707 ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {Math.round(config.visibility * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={config.visibility}
              onChange={(e) => updateConfig({ visibility: Number(e.target.value) })}
              className="w-full accent-violet-400 cursor-pointer"
            />
            <div className="text-[9.5px] text-slate-400">
              Need <strong className="text-emerald-300">V &gt; 70.7%</strong> to violate Bell’s limit!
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

        {/* CENTER: Museum-Grade 3D Entanglement Bench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <BellChsh3DWorkbench
              ref={benchRef}
              config={config}
              onPartClick={handlePartClick}
              onPairMeasured={handlePairMeasured}
              lowGraphics={lowGraphics}
            />

            {/* Floating Live Bell Violation Banner */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div
                className={`pointer-events-auto flex items-center gap-2 bg-slate-950/86 backdrop-blur-md border rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                  isViolated
                    ? 'border-emerald-400/60 text-emerald-300'
                    : 'border-amber-400/50 text-amber-300'
                }`}
              >
                <Sparkles size={13} />
                <span>S = {activeS.toFixed(2)} {isViolated ? '> 2.00 · BELL VIOLATED!' : '≤ 2.00 · Classical'}</span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-slate-300 font-normal">
                  P(same) {Math.round(analysis.pSame * 100)}%
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'top', 'crystal', 'alice', 'bob'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => handleCamera(view)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === view ? 'bg-violet-500/25 text-violet-200' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/78 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Click <strong>Crystal</strong> to switch Bell state · Click <strong>Alice / Bob</strong> to rotate +45°!
            </div>
          </div>

          {/* Predict Before Running Strip */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Testing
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
                    let style = 'bg-slate-900 border-slate-700 text-slate-200 hover:border-violet-400/60';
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
                          if (!chshData) runChsh();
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
                { id: 'chsh', label: 'CHSH', icon: Sparkles },
                { id: 'curve', label: 'Curve', icon: Activity },
                { id: 'learn', label: 'Learn', icon: BookOpen },
                { id: 'code', label: 'Code', icon: Code2 },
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

          {rightTab === 'chsh' && (
            <div className="flex flex-col gap-3">
              {/* Alice's Reduced Subsystem ρ_A — for any Bell/Werner state, ρ_A = I/2 => |r| = 0! */}
              <BlochMomentWidget
                compact
                title="Alice Local Bloch (ρ_A)"
                subtitle="Tracing out Bob shows ρ_A = I / 2"
                positionLabel={config.visibility > 0.707 ? 'CHSH Violated' : 'Classical / Noisy'}
                thetaDeg={0}
                phiDeg={0}
                purity={0}
                stateLabel={`V = ${Math.round(config.visibility * 100)}% · S = ${activeS.toFixed(2)} · |r_A| = 0`}
                accentColor={isViolated ? '#34d399' : '#f59e0b'}
                explanation="Whether entangled or depolarized into noise, Alice’s photon measured alone is always 50/50 random (|r_A| = 0, Tr(ρ²) = 0.50). Only joint Alice–Bob correlations reveal entanglement!"
              />
              {(() => {
                const s = 1 / Math.SQRT2;
                const vec: Record<string, [number, number, number, number]> = {
                  phi_plus: [s, 0, 0, s],
                  phi_minus: [s, 0, 0, -s],
                  psi_plus: [0, s, s, 0],
                  psi_minus: [0, s, -s, 0],
                };
                const vals = vec[config.bellState] ?? vec.phi_plus;
                return (
                  <StatevectorAmplitudeCard
                    title={`Bell State ${BELL_STATE_META[config.bellState].ket} Amplitudes`}
                    subtitle="Ideal joint 2-qubit pure statevector"
                    accentColor="#34d399"
                    entries={['|00⟩', '|01⟩', '|10⟩', '|11⟩'].map((ket, i) => ({
                      ket,
                      re: vals[i],
                      im: 0,
                      highlight: Math.abs(vals[i]) > 0.1,
                    }))}
                  />
                );
              })()}
              {/* Dramatic S-Value Violation Gauge */}
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    CHSH S-Value {chshData ? '(Measured)' : '(Theory)'}
                  </span>
                  <span
                    className={`font-mono text-base font-black ${
                      isViolated ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {activeS.toFixed(2)}
                  </span>
                </div>

                {/* Gauge 0 .. 3.0 */}
                <div className="relative h-4 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isViolated ? 'bg-gradient-to-r from-violet-500 to-emerald-400' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, (activeS / 3.0) * 100)}%` }}
                  />
                  {/* S = 2.0 Classical Wall */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                    style={{ left: `${(2.0 / 3.0) * 100}%` }}
                    title="Classical Limit S = 2.00"
                  />
                  {/* S = 2.828 Tsirelson Bound */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-cyan-300"
                    style={{ left: `${(2.828 / 3.0) * 100}%` }}
                    title="Quantum Maximum 2√2 ≈ 2.828"
                  />
                </div>
                <div className="flex justify-between text-[9px] font-mono text-slate-400">
                  <span>0.0</span>
                  <span className="text-amber-300">2.0 Limit</span>
                  <span className="text-cyan-300">2.83 QM Max</span>
                </div>
              </div>

              {/* 4-Setting CHSH Breakdown Table */}
              {chshData ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 overflow-hidden">
                  <table className="w-full text-[10px] font-mono">
                    <thead className="bg-slate-900 text-slate-400">
                      <tr>
                        <th className="py-1.5 px-2 text-left">Setting</th>
                        <th className="py-1.5 px-1 text-center">Sign</th>
                        <th className="py-1.5 px-1 text-right">Meas E</th>
                        <th className="py-1.5 px-2 text-right">Theory</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {chshData.settings.map((s) => (
                        <tr key={s.key}>
                          <td className="py-1.5 px-2 text-slate-200">{s.label}</td>
                          <td className="py-1.5 px-1 text-center text-violet-300">{s.sign > 0 ? '+' : '−'}</td>
                          <td className="py-1.5 px-1 text-right font-bold text-cyan-300">
                            {s.measuredE >= 0 ? '+' : ''}{s.measuredE.toFixed(2)}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-500">
                            {s.theoryE >= 0 ? '+' : ''}{s.theoryE.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                    <div className="text-base font-mono font-bold text-emerald-300">{stats.same}</div>
                    <div className="text-[9.5px] text-slate-400">Same (00/11)</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                    <div className="text-base font-mono font-bold text-amber-300">{stats.diff}</div>
                    <div className="text-[9.5px] text-slate-400">Opposite (01/10)</div>
                  </div>
                  {totalPairs > 0 && (
                    <div className="col-span-2 text-[10.5px] text-slate-300 font-mono">
                      Live match: <strong>{samePct}%</strong> (theory {Math.round(analysis.pSame * 100)}%) ·
                      Alice ↑ {Math.round((stats.aliceUp / totalPairs) * 100)}% · Bob ↑{' '}
                      {Math.round((stats.bobUp / totalPairs) * 100)}%
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={runChsh}
                className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-sm"
              >
                Run Full CHSH Test (4 × 250 Pairs)
              </button>

              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    Plain English
                  </span>
                  <button onClick={() => setShowMath((v) => !v)} className="text-[10px] font-semibold text-cyan-300 hover:underline">
                    {showMath ? 'Hide math' : 'Show math'}
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-200 leading-relaxed">{analysis.explanation}</p>
                {showMath && (
                  <div className="pt-2 border-t border-indigo-500/20 font-mono text-[10px] text-cyan-200 space-y-0.5">
                    <div>S = |E(a,b)+E(a,b′)+E(a′,b)−E(a′,b′)|</div>
                    <div>Classical: S ≤ 2.00 | Quantum: S ≤ 2√2 ≈ 2.83</div>
                    <div>V &gt; 1/√2 ≈ 0.707 required to violate!</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {rightTab === 'curve' && (
            <div className="flex flex-col gap-3">
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Correlation E(Δθ)
                  </span>
                  <div className="flex gap-2 text-[9.5px] font-bold">
                    <span className="text-cyan-300">━ QM</span>
                    <span className="text-amber-300">┄ Classic</span>
                  </div>
                </div>
                <CorrelationCurveChart
                  bellState={config.bellState}
                  visibility={config.visibility}
                  angleA={config.angleA}
                  angleB={config.angleB}
                  activeE={analysis.correlationE}
                  physicsMode={config.physicsMode}
                />
                <p className="text-[10.5px] text-slate-400 text-center mt-1.5">
                  Notice where the curved cyan line <strong>bulges outside</strong> the amber triangle (around 45° &amp; 135°)!
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11.5px] text-slate-300 leading-relaxed">
                That tiny bulge between <strong className="text-amber-300">±0.50</strong> and{' '}
                <strong className="text-cyan-300">±0.71</strong> at 45° is the entire difference between classical reality and our quantum universe!
              </div>
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-violet-300 mb-1">
                  2022 Nobel Prize in Physics
                </div>
                <p className="text-slate-300">
                  Alain Aspect, John Clauser, and Anton Zeilinger won the Nobel Prize for running Bell inequality experiments showing nature truly violates <strong className="text-white">S ≤ 2</strong>.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
                  No Faster-Than-Light Messaging!
                </div>
                <p className="text-slate-300">
                  Alice always sees pure 50/50 randomness, and Bob always sees pure 50/50 randomness. You can only discover the magic correlation by comparing results over the <strong>rear classical coincidence link</strong>.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  Why 70.7% Visibility Matters
                </div>
                <p className="text-slate-200">
                  Decoherence turns pure entangled pairs into noisy mixtures. Real quantum links must preserve visibility above <code>1/√2 ≈ 70.7%</code> to certify genuine entanglement.
                </p>
              </div>
            </div>
          )}

          {rightTab === 'code' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Exact <strong>OpenQASM 3</strong> circuit creating <strong>{BELL_STATE_META[config.bellState].ket}</strong> and measuring at Alice &amp; Bob’s angles:
              </p>
              <pre className="p-3 rounded-xl bg-[#050811] border border-slate-800 text-[10.5px] font-mono text-cyan-200 overflow-x-auto leading-relaxed max-h-[220px]">
                {qasmCode}
              </pre>
              <Link
                to="/experiments/bb84"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/40 text-emerald-200 text-xs font-semibold"
              >
                <KeyRound size={14} /> BB84 QKD 3D Lab
              </Link>
              <Link
                to="/experiments/double-slit"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
              >
                <Waves size={14} /> Double-Slit 3D Wave Tank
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
