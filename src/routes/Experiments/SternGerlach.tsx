import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  Flame,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  XCircle,
  Zap,
} from 'lucide-react';
import BlochSphere3D from '../../components/BlochSphere3D';
import SternGerlach3DWorkbench, {
  type CameraPreset,
  type PhysicsMode,
  type SternGerlach3DHandle,
} from '../../components/virtual-lab/SternGerlach3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import {
  LAB_PRESETS,
  analyzeChain,
  chainToOpenQASM3,
  formatAxisLabel,
  sampleAtomTrajectory,
  type BlockMode,
  type MagnetStage,
} from '../../lib/labs/sternGerlachEngine';
import { useSound, soundAtomFire, soundSpinUp, soundSpinDown } from '../../hooks/useSound';

type InspectorTab = 'inspect' | 'results' | 'circuit' | 'learn';

const MAX_STAGES = 4;

/** Live Born-rule curve P(+) = cos²(Δθ/2), P(−) = sin²(Δθ/2) for the selected stage. */
function BornRuleCurve({
  prevAngleDeg,
  currentAngleDeg,
  isUnpolarized,
  pUp,
  pDown,
}: {
  prevAngleDeg: number;
  currentAngleDeg: number;
  isUnpolarized: boolean;
  pUp: number;
  pDown: number;
}) {
  const W = 264;
  const H = 104;
  const PL = 26;
  const PR = 8;
  const PT = 10;
  const PB = 20;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const toX = (deg: number) => PL + ((deg + 180) / 360) * iw;
  const toY = (p: number) => PT + (1 - p) * ih;

  const upPts: string[] = [];
  const dnPts: string[] = [];
  for (let d = -180; d <= 180; d += 10) {
    const rad = ((d - prevAngleDeg) * Math.PI) / 180;
    const u = isUnpolarized ? 0.5 : Math.cos(rad / 2) ** 2;
    const dn = 1 - u;
    upPts.push(`${d === -180 ? 'M' : 'L'} ${toX(d).toFixed(1)} ${toY(u).toFixed(1)}`);
    dnPts.push(`${d === -180 ? 'M' : 'L'} ${toX(d).toFixed(1)} ${toY(dn).toFixed(1)}`);
  }

  const clamped = Math.max(-180, Math.min(180, currentAngleDeg));
  const mx = toX(clamped);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="Born rule probability curve">
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line
            x1={PL}
            y1={toY(v)}
            x2={W - PR}
            y2={toY(v)}
            stroke="rgba(148,163,184,0.16)"
            strokeDasharray={v === 0.5 ? '3 3' : undefined}
          />
          <text x={PL - 4} y={toY(v) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
            {Math.round(v * 100)}
          </text>
        </g>
      ))}
      {[-180, -90, 0, 90, 180].map((d) => (
        <text key={d} x={toX(d)} y={H - 5} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">
          {d}°
        </text>
      ))}
      <path d={upPts.join(' ')} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
      <path d={dnPts.join(' ')} fill="none" stroke="#fb7185" strokeWidth="2" strokeLinecap="round" />
      <line x1={mx} y1={PT} x2={mx} y2={H - PB} stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
      <circle cx={mx} cy={toY(pUp)} r="3.8" fill="#22d3ee" stroke="#070b15" strokeWidth="1.4" />
      <circle cx={mx} cy={toY(pDown)} r="3.8" fill="#fb7185" stroke="#070b15" strokeWidth="1.4" />
    </svg>
  );
}

export default function SternGerlach() {
  const benchRef = useRef<SternGerlach3DHandle>(null);
  const streamRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [activePresetId, setActivePresetId] = useState<string>('surprise');
  const [ovenMode, setOvenMode] = useState<'unpolarized' | 'up_z' | 'plus_x'>('unpolarized');
  const [physicsMode, setPhysicsMode] = useState<PhysicsMode>('quantum');
  const [showBeamPaths, setShowBeamPaths] = useState(true);
  const [stages, setStages] = useState<MagnetStage[]>(() =>
    LAB_PRESETS[2].stages.map((s) => ({ ...s }))
  );
  const [selectedStageId, setSelectedStageId] = useState<string | null>('s2');
  const [activeTab, setActiveTab] = useState<InspectorTab>('inspect');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const { play } = useSound(soundEnabled);

  const [counts, setCounts] = useState({ up: 0, down: 0, blocked: 0 });
  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');

  const activePreset = useMemo(
    () => LAB_PRESETS.find((p) => p.id === activePresetId) ?? LAB_PRESETS[0],
    [activePresetId]
  );

  const analysis = useMemo(() => analyzeChain(stages, ovenMode), [stages, ovenMode]);
  const qasmCode = useMemo(() => chainToOpenQASM3(stages, ovenMode), [stages, ovenMode]);

  const selectedStageIndex = stages.findIndex((s) => s.id === selectedStageId);
  const selectedStage = selectedStageIndex >= 0 ? stages[selectedStageIndex] : null;
  const selectedInfo = selectedStageIndex >= 0 ? analysis.stages[selectedStageIndex] : null;

  const blochVector = useMemo(() => {
    if (selectedInfo) return selectedInfo.blochOut;
    const last = analysis.stages[analysis.stages.length - 1];
    if (last) return last.blochOut;
    if (ovenMode === 'up_z') return { x: 0, y: 0, z: 1 };
    if (ovenMode === 'plus_x') return { x: 1, y: 0, z: 0 };
    return { x: 0, y: 0, z: 0 };
  }, [selectedInfo, analysis.stages, ovenMode]);

  // Previous pure axis for the live Born-rule curve
  const incomingAngleInfo = useMemo(() => {
    if (selectedStageIndex <= 0) {
      if (ovenMode === 'up_z') return { angle: 0, unpolarized: false };
      if (ovenMode === 'plus_x') return { angle: 90, unpolarized: false };
      return { angle: 0, unpolarized: true };
    }
    const prev = stages[selectedStageIndex - 1];
    const prevInfo = analysis.stages[selectedStageIndex - 1];
    if (!prev || !prevInfo || !prevInfo.outgoingState) {
      return { angle: 0, unpolarized: true };
    }
    return {
      angle: prev.blocked === 'up' ? prev.axisAngleDeg + 180 : prev.axisAngleDeg,
      unpolarized: false,
    };
  }, [selectedStageIndex, stages, analysis.stages, ovenMode]);

  const resetHits = useCallback(() => {
    setCounts({ up: 0, down: 0, blocked: 0 });
    benchRef.current?.clearHits();
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      clearInterval(streamRef.current);
      streamRef.current = null;
    }
    setStreaming(false);
  }, []);

  const fireOne = useCallback(() => {
    benchRef.current?.spawnAtom(sampleAtomTrajectory(stages, ovenMode));
    play(soundAtomFire);
  }, [stages, ovenMode, play]);

  const fireBurst = useCallback(
    (n: number) => {
      let fired = 0;
      const timer = setInterval(() => {
        benchRef.current?.spawnAtom(sampleAtomTrajectory(stages, ovenMode));
        fired += 1;
        if (fired >= n) clearInterval(timer);
      }, 36);
    },
    [stages, ovenMode]
  );

  const toggleStream = useCallback(() => {
    if (streaming) {
      stopStream();
      return;
    }
    setStreaming(true);
    fireOne();
    streamRef.current = setInterval(() => {
      benchRef.current?.spawnAtom(sampleAtomTrajectory(stages, ovenMode));
    }, 230);
  }, [streaming, stopStream, fireOne, stages, ovenMode]);

  useEffect(() => {
    return () => {
      if (streamRef.current) clearInterval(streamRef.current);
    };
  }, []);

  const handleAtomHit = useCallback(
    (arm: 'up' | 'down', reachedScreen: boolean) => {
      setCounts((prev) =>
        reachedScreen
          ? { ...prev, [arm]: prev[arm] + 1 }
          : { ...prev, blocked: prev.blocked + 1 }
      );
      if (reachedScreen && physicsMode === 'quantum') {
        play(arm === 'up' ? soundSpinUp : soundSpinDown);
      }
    },
    [play, physicsMode]
  );

  const applyPreset = (presetId: string) => {
    const preset = LAB_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    stopStream();
    setActivePresetId(preset.id);
    setOvenMode(preset.ovenMode);
    setPhysicsMode('quantum');
    const cloned = preset.stages.map((s) => ({ ...s }));
    setStages(cloned);
    setSelectedStageId(cloned[cloned.length - 1]?.id ?? null);
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    resetHits();
  };

  const addMagnet = (angleDeg: number) => {
    if (stages.length >= MAX_STAGES) return;
    stopStream();
    const id = `m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setStages((prev) => [...prev, { id, axisAngleDeg: angleDeg, blocked: 'none' }]);
    setSelectedStageId(id);
    setActiveTab('inspect');
    resetHits();
  };

  const duplicateStage = (stage: MagnetStage) => {
    if (stages.length >= MAX_STAGES) return;
    stopStream();
    const id = `m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const idx = stages.findIndex((s) => s.id === stage.id);
    const next = [...stages];
    next.splice(idx + 1, 0, { ...stage, id });
    setStages(next);
    setSelectedStageId(id);
    resetHits();
  };

  const moveStage = (id: string, delta: -1 | 1) => {
    const idx = stages.findIndex((s) => s.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= stages.length) return;
    stopStream();
    const copy = [...stages];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setStages(copy);
    resetHits();
  };

  const updateStage = (id: string, patch: Partial<MagnetStage>) => {
    stopStream();
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    resetHits();
  };

  const cycleBlocker = useCallback(
    (id: string) => {
      const idx = stages.findIndex((s) => s.id === id);
      if (idx < 0 || idx === stages.length - 1) return;
      stopStream();
      const order: BlockMode[] = ['none', 'down', 'up'];
      setStages((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const next = order[(order.indexOf(s.blocked) + 1) % order.length];
          return { ...s, blocked: next };
        })
      );
      setSelectedStageId(id);
      resetHits();
    },
    [stages, stopStream, resetHits]
  );

  const removeStage = (id: string) => {
    stopStream();
    setStages((prev) => {
      const filtered = prev.filter((s) => s.id !== id);
      if (selectedStageId === id) {
        setSelectedStageId(filtered[filtered.length - 1]?.id ?? null);
      }
      return filtered;
    });
    resetHits();
  };

  const handleCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const totalDetected = counts.up + counts.down;
  const expUpPct = totalDetected > 0 ? Math.round((counts.up / totalDetected) * 100) : 0;
  const expDownPct = totalDetected > 0 ? 100 - expUpPct : 0;
  const theoryUpPct = Math.round(analysis.finalUpGivenDetected * 100);
  const theoryDownPct = 100 - theoryUpPct;

  return (
    <div data-lab-root="true" className="min-h-[calc(100vh-76px)] bg-[#060a13] text-slate-100 flex flex-col">
      {/* ── Top Tinkercad Toolbar ── */}
      <header className="px-4 py-2.5 border-b border-slate-800/90 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/labs"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
          >
            <ArrowLeft size={14} /> Labs
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              <Atom size={11} /> 3D Virtual Lab
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Stern–Gerlach Chain Workbench
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {LAB_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                activePresetId === p.id
                  ? 'bg-indigo-600/90 border-indigo-400 text-white shadow-sm'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Fire Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={fireOne}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
          >
            <Flame size={13} /> Fire 1
          </button>
          <button
            onClick={toggleStream}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${
              streaming
                ? 'bg-rose-600/90 border-rose-400 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
            }`}
          >
            {streaming ? <Pause size={13} /> : <Play size={13} />}
            {streaming ? 'Stop' : 'Stream'}
          </button>
          <button
            onClick={() => fireBurst(30)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/40 text-indigo-200 text-xs font-semibold"
          >
            <Zap size={13} /> +30
          </button>
          <button
            onClick={resetHits}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Clear detector screen"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={() => setSoundEnabled((v) => !v)}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title={soundEnabled ? 'Mute sound' : 'Enable sound'}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <LabClassroomBar
            labTitle="Stern–Gerlach 3D Chain Workbench"
            labSubtitle="Sequential spin-½ quantization, angle projection & Born's rule cos²(Δθ/2)"
            getShareParams={() => ({
              preset: activePresetId,
              mode: physicsMode,
              oven: ovenMode,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const m = sp.get('mode');
              if (m === 'quantum' || m === 'classical') setPhysicsMode(m);
              const o = sp.get('oven');
              if (o === 'unpolarized' || o === 'up_z' || o === 'plus_x') setOvenMode(o);
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Physics Mode', value: physicsMode },
                { label: 'Oven Source', value: ovenMode },
                { label: 'Active Stages', value: String(stages.length) },
              ],
              results: [
                { label: 'Atoms Detected', value: String(totalDetected) },
                { label: 'Measured ↑ Fraction', value: `${expUpPct}%` },
                { label: 'Measured ↓ Fraction', value: `${expDownPct}%` },
                { label: 'Exact Theory ↑', value: `${theoryUpPct}%` },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[256px_1fr_330px] gap-3 p-3 min-h-0">
        {/* LEFT: Classical/Quantum Mode + Parts Palette */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          {/* Quantum vs Classical Expectation Toggle */}
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Physics Hypothesis
            </span>
            <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => {
                  setPhysicsMode('quantum');
                  resetHits();
                }}
                className={`py-1.5 rounded-lg text-[10.5px] font-bold transition-colors ${
                  physicsMode === 'quantum' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Quantum (Spin-½)
              </button>
              <button
                onClick={() => {
                  setPhysicsMode('classical');
                  resetHits();
                  fireBurst(24);
                }}
                className={`py-1.5 rounded-lg text-[10.5px] font-bold transition-colors ${
                  physicsMode === 'classical' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Classical (1922)
              </button>
            </div>
            <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">
              {physicsMode === 'classical'
                ? 'Shows the continuous smear physicists expected in 1922 before discovering spin quantization.'
                : 'Real universe: atoms deflect into two razor-sharp spots (+ and −) with quantized spin arrows.'}
            </p>
          </div>

          {/* Parts Palette */}
          <div className="pt-3 border-t border-slate-800/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Apparatus Palette
              </span>
              <span className="text-[10px] font-mono text-cyan-400">
                {stages.length}/{MAX_STAGES} slots
              </span>
            </div>

            <div className="space-y-1.5">
              <button
                onClick={() => addMagnet(0)}
                disabled={stages.length >= MAX_STAGES}
                className="w-full text-left p-2.5 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:border-cyan-500/60 hover:bg-slate-800/80 disabled:opacity-40 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">SG-Z Magnet</span>
                  <Plus size={14} className="text-cyan-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Vertical basis (0°)</div>
              </button>

              <button
                onClick={() => addMagnet(90)}
                disabled={stages.length >= MAX_STAGES}
                className="w-full text-left p-2.5 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:border-indigo-500/60 hover:bg-slate-800/80 disabled:opacity-40 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">SG-X Magnet</span>
                  <Plus size={14} className="text-indigo-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Horizontal basis (90°)</div>
              </button>

              <button
                onClick={() => addMagnet(45)}
                disabled={stages.length >= MAX_STAGES}
                className="w-full text-left p-2.5 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:border-amber-500/60 hover:bg-slate-800/80 disabled:opacity-40 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Tilted Magnet (45°)</span>
                  <Plus size={14} className="text-amber-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Custom angle — rotate freely</div>
              </button>
            </div>
          </div>

          {/* Silver Oven Source */}
          <div className="pt-3 border-t border-slate-800/80">
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Silver Oven Source
            </span>
            <div className="space-y-1.5">
              {(
                [
                  { id: 'unpolarized', label: 'Thermal Mix (1922)', hint: 'Random 50/50 spin beam' },
                  { id: 'up_z', label: 'Pure |↑z⟩ State', hint: 'Pre-selected spin-up' },
                  { id: 'plus_x', label: 'Pure |+x⟩ State', hint: '50/50 superposition in Z' },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  onClick={() => {
                    stopStream();
                    setOvenMode(src.id);
                    resetHits();
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors ${
                    ovenMode === src.id
                      ? 'bg-amber-500/15 border-amber-400/60 text-amber-100'
                      : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <div className="font-semibold">{src.label}</div>
                  <div className="text-[9.5px] opacity-75">{src.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Visual Toggles */}
          <div className="mt-auto pt-3 border-t border-slate-800/80 space-y-2 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span>3D beam paths</span>
              <button
                onClick={() => setShowBeamPaths((v) => !v)}
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                  showBeamPaths
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
              >
                {showBeamPaths ? 'Visible' : 'Hidden'}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span>Quality mode</span>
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
          </div>
        </aside>

        {/* CENTER: Full 3D Optical Rail Workbench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[410px]">
            <SternGerlach3DWorkbench
              ref={benchRef}
              stages={stages}
              stageAnalyses={analysis.stages}
              selectedStageId={selectedStageId}
              physicsMode={physicsMode}
              showBeamPaths={showBeamPaths}
              onSelectStage={(id) => {
                setSelectedStageId(id);
                if (id) setActiveTab('inspect');
              }}
              onCycleBlocker={cycleBlocker}
              onAtomHit={handleAtomHit}
              lowGraphics={lowGraphics}
            />

            {/* Floating survival flow chain */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl px-2.5 py-1.5 text-[11px]">
                <span className="font-bold text-amber-300">Oven 100%</span>
                {analysis.stages.map((st) => (
                  <React.Fragment key={st.stage.id}>
                    <span className="text-slate-500">→</span>
                    <button
                      onClick={() => {
                        setSelectedStageId(st.stage.id);
                        setActiveTab('inspect');
                      }}
                      className={`px-1.5 py-0.5 rounded font-semibold transition-colors ${
                        st.stage.id === selectedStageId
                          ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                          : 'text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {st.label}{' '}
                      <span className={st.beamDead ? 'text-rose-400' : 'text-cyan-400'}>
                        {Math.round(st.incomingFraction * 100)}%
                      </span>
                    </button>
                  </React.Fragment>
                ))}
                <span className="text-slate-500">→</span>
                <span className="font-bold text-emerald-300">
                  {physicsMode === 'classical' ? 'Smear' : `Screen ${Math.round(analysis.finalSurvivalFraction * 100)}%`}
                </span>
              </div>

              {/* Tinkercad Camera Presets */}
              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'front', 'top', 'side', 'focus'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => handleCamera(view)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === view
                        ? 'bg-cyan-500/25 text-cyan-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/78 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Click magnet to inspect · <strong>Double-click</strong> to cycle blocker · Drag to orbit
            </div>

            {analysis.isQuantumSurprise && physicsMode === 'quantum' && (
              <div className="absolute bottom-3 right-3 pointer-events-none inline-flex items-center gap-1.5 bg-indigo-950/90 border border-indigo-400/60 text-indigo-100 rounded-lg px-2.5 py-1 text-[10.5px] font-semibold shadow-lg">
                <Sparkles size={12} className="text-cyan-300" />
                Quantum Surprise: blocked ↓ returns after SG-X!
              </div>
            )}
          </div>

          {/* Predict Before Firing Strip */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Firing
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
                    let style = 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-500/60';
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
                          if (totalDetected === 0) fireBurst(28);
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
                { id: 'inspect', label: 'Inspect', icon: Layers },
                { id: 'results', label: 'Results', icon: Eye },
                { id: 'learn', label: 'Learn', icon: BookOpen },
                { id: 'circuit', label: 'Code', icon: Code2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                    activeTab === tab.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon size={12} /> {tab.label}
                </button>
              );
            })}
          </div>

          {/* ── TAB 1: INSPECT & BORN-RULE CURVE ── */}
          {activeTab === 'inspect' && (
            <div className="flex flex-col gap-3">
              {selectedStage && selectedInfo ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                        Stage {selectedStageIndex + 1} of {stages.length}
                      </div>
                      <h2 className="text-lg font-bold text-white">
                        {formatAxisLabel(selectedStage.axisAngleDeg)}
                      </h2>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveStage(selectedStage.id, -1)}
                        disabled={selectedStageIndex <= 0}
                        className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white disabled:opacity-30"
                        title="Move left"
                      >
                        <ArrowLeft size={12} />
                      </button>
                      <button
                        onClick={() => moveStage(selectedStage.id, 1)}
                        disabled={selectedStageIndex >= stages.length - 1}
                        className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white disabled:opacity-30"
                        title="Move right"
                      >
                        <ArrowRight size={12} />
                      </button>
                      <button
                        onClick={() => duplicateStage(selectedStage)}
                        disabled={stages.length >= MAX_STAGES}
                        className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white disabled:opacity-30"
                        title="Duplicate stage"
                      >
                        <Copy size={12} />
                      </button>
                      <button
                        onClick={() => removeStage(selectedStage.id)}
                        className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-950/40 text-rose-300 hover:bg-rose-900/60"
                        title="Remove stage"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Rotation angle slider */}
                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">Magnet Angle (θ)</span>
                      <span className="font-mono font-bold text-cyan-300">
                        {Math.round(selectedStage.axisAngleDeg)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={5}
                      value={selectedStage.axisAngleDeg}
                      onChange={(e) =>
                        updateStage(selectedStage.id, { axisAngleDeg: Number(e.target.value) })
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { label: 'Z (0°)', v: 0 },
                        { label: '45°', v: 45 },
                        { label: 'X (90°)', v: 90 },
                        { label: '−Z', v: 180 },
                      ].map((q) => (
                        <button
                          key={q.v}
                          onClick={() => updateStage(selectedStage.id, { axisAngleDeg: q.v })}
                          className={`py-1 rounded text-[10px] font-bold border transition-colors ${
                            Math.round(selectedStage.axisAngleDeg) === q.v
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Born-Rule Curve */}
                  <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                        Born’s Rule cos²(Δθ/2)
                      </span>
                      <span className="text-[9.5px] font-bold flex gap-2">
                        <span className="text-cyan-300">● +</span>
                        <span className="text-rose-300">● −</span>
                      </span>
                    </div>
                    <BornRuleCurve
                      prevAngleDeg={incomingAngleInfo.angle}
                      currentAngleDeg={selectedStage.axisAngleDeg}
                      isUnpolarized={incomingAngleInfo.unpolarized}
                      pUp={selectedInfo.pUpConditional}
                      pDown={selectedInfo.pDownConditional}
                    />
                  </div>

                  {/* Physical Beam Blocker */}
                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-slate-200">Physical Beam Blocker</div>
                    {selectedStageIndex === stages.length - 1 ? (
                      <p className="text-[11px] text-slate-400">
                        Final magnet before the screen. Add another magnet to block one spin arm.
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'none', label: 'Both Open' },
                            { id: 'down', label: 'Block −' },
                            { id: 'up', label: 'Block +' },
                          ] as Array<{ id: BlockMode; label: string }>
                        ).map((b) => (
                          <button
                            key={b.id}
                            onClick={() => updateStage(selectedStage.id, { blocked: b.id })}
                            className={`py-1.5 rounded-lg text-[10.5px] font-bold border transition-colors ${
                              selectedStage.blocked === b.id
                                ? b.id === 'none'
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                  : 'bg-rose-500/20 border-rose-400 text-rose-200'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Plain English + Progressive Math */}
                  <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                        Plain English
                      </span>
                      <button
                        onClick={() => setShowMath((v) => !v)}
                        className="text-[10px] font-semibold text-cyan-300 hover:underline"
                      >
                        {showMath ? 'Hide math' : 'Show math'}
                      </button>
                    </div>
                    <p className="text-[11.5px] text-slate-200 leading-relaxed">
                      <strong>{Math.round(selectedInfo.incomingFraction * 100)}%</strong> enters this magnet and splits{' '}
                      <strong className="text-cyan-300">{Math.round(selectedInfo.pUpConditional * 100)}% (+)</strong> /{' '}
                      <strong className="text-rose-300">{Math.round(selectedInfo.pDownConditional * 100)}% (−)</strong>.
                    </p>
                    {showMath && (
                      <div className="pt-2 border-t border-indigo-500/20 font-mono text-[10px] text-cyan-200 space-y-0.5">
                        <div>P(+) = |⟨+θ|ψ⟩|² = {selectedInfo.pUpConditional.toFixed(3)}</div>
                        <div>P(−) = |⟨−θ|ψ⟩|² = {selectedInfo.pDownConditional.toFixed(3)}</div>
                        <div>
                          Bloch: ({selectedInfo.blochOut.x.toFixed(2)}, {selectedInfo.blochOut.y.toFixed(2)},{' '}
                          {selectedInfo.blochOut.z.toFixed(2)})
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-xl bg-slate-900/60 border border-dashed border-slate-700 text-center space-y-2">
                  <Atom size={24} className="mx-auto text-cyan-400" />
                  <div className="text-xs font-bold text-white">Empty Optical Rail</div>
                  <p className="text-[11px] text-slate-400">
                    Click a magnet from the left palette to snap it onto the rail and watch the beam split.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── TAB 2: LIVE DETECTOR RESULTS ── */}
          {activeTab === 'results' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-cyan-300">{counts.up}</div>
                  <div className="text-[10px] text-slate-400">+ Hits</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-rose-300">{counts.down}</div>
                  <div className="text-[10px] text-slate-400">− Hits</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-amber-300">{counts.blocked}</div>
                  <div className="text-[10px] text-slate-400">Blocked</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Measured vs Theory</span>
                  <span className="font-mono text-slate-300">n = {totalDetected}</span>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-cyan-300 font-semibold">+ Spin</span>
                    <span className="font-mono text-slate-200">
                      {totalDetected > 0 ? `${expUpPct}%` : '—'}{' '}
                      <span className="text-slate-500">({theoryUpPct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden relative">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-300"
                      style={{ width: `${totalDetected > 0 ? expUpPct : 0}%` }}
                    />
                    <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${theoryUpPct}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-rose-300 font-semibold">− Spin</span>
                    <span className="font-mono text-slate-200">
                      {totalDetected > 0 ? `${expDownPct}%` : '—'}{' '}
                      <span className="text-slate-500">({theoryDownPct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden relative">
                    <div
                      className="h-full bg-rose-400 transition-all duration-300"
                      style={{ width: `${totalDetected > 0 ? expDownPct : 0}%` }}
                    />
                    <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${theoryDownPct}%` }} />
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Outgoing Bloch State
                </div>
                <div className="h-[195px] w-full rounded-lg overflow-hidden bg-[#060a14]">
                  <BlochSphere3D vector={blochVector} className="h-full w-full" />
                </div>
                <div className="text-[10px] text-center text-slate-400 mt-1.5 font-mono">
                  (x={blochVector.x.toFixed(2)}, y={blochVector.y.toFixed(2)}, z={blochVector.z.toFixed(2)})
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: COMPLETE CONCEPT GUIDE ("HOW IT WORKS") ── */}
          {activeTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  1922 Frankfurt Experiment
                </div>
                <p className="text-slate-300">
                  Otto Stern &amp; Walther Gerlach heated <strong className="text-white">silver (Ag)</strong> in an oven. Because silver has 1 unpaired outer electron, each atom behaves like a tiny quantum magnet.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  Why the Sharp Knife-Edge N Pole?
                </div>
                <p className="text-slate-300">
                  A flat uniform magnet only <em>twists</em> a compass needle. The sharp red <strong className="text-white">N wedge</strong> creates a strong <strong className="text-white">field gradient (∂B/∂z)</strong> that physically pushes spin-up and spin-down atoms apart!
                </p>
              </div>

              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                  3 Big Quantum Takeaways
                </div>
                <p className="text-slate-200">
                  <strong className="text-cyan-300">1. Quantization:</strong> Spin comes in only two values (+ħ/2 or −ħ/2) — never a smear. Try the <strong>Classical (1922)</strong> toggle to compare!
                </p>
                <p className="text-slate-200">
                  <strong className="text-rose-300">2. Collapse:</strong> Measuring fixes the spin along that magnet’s axis (watch the tiny 3D arrow inside each atom snap!).
                </p>
                <p className="text-slate-200">
                  <strong className="text-amber-300">3. Incompatible Axes:</strong> Measuring <strong>X</strong> erases prior <strong>Z</strong> memory — so in <code>Z → X → Z</code>, the blocked spin-down atoms come right back!
                </p>
              </div>
            </div>
          )}

          {/* ── TAB 4: CIRCUIT & OPENQASM BRIDGE ── */}
          {activeTab === 'circuit' && (
            <div className="flex flex-col gap-3">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Each Stern–Gerlach magnet acts like a <strong className="text-cyan-300">basis rotation + measurement</strong> in quantum computing:
              </p>
              <pre className="p-3 rounded-xl bg-[#050811] border border-slate-800 text-[10.5px] font-mono text-cyan-200 overflow-x-auto leading-relaxed max-h-[250px]">
                {qasmCode}
              </pre>
              <Link
                to="/labs/studio"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
              >
                <Code2 size={14} /> Open in Circuit Studio
              </Link>
              <Link
                to="/experiments/mach-zehnder"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-200 text-xs font-semibold transition-colors"
              >
                <Waves size={14} /> Try 3D Mach–Zehnder Lab
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
