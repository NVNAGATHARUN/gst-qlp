import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Atom,
  Code2,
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
  Zap,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import BlochSphere3D from '../../components/BlochSphere3D';
import SternGerlach3DWorkbench, {
  type CameraPreset,
  type SternGerlach3DHandle,
} from '../../components/virtual-lab/SternGerlach3DWorkbench';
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

type InspectorTab = 'inspect' | 'results' | 'circuit';

const MAX_STAGES = 4;

export default function SternGerlach() {
  const benchRef = useRef<SternGerlach3DHandle>(null);
  const streamRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [activePresetId, setActivePresetId] = useState<string>('surprise');
  const [ovenMode, setOvenMode] = useState<'unpolarized' | 'up_z' | 'plus_x'>('unpolarized');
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
    const traj = sampleAtomTrajectory(stages, ovenMode);
    benchRef.current?.spawnAtom(traj);
    play(soundAtomFire);
  }, [stages, ovenMode, play]);

  const fireBurst = useCallback(
    (n: number) => {
      let fired = 0;
      const timer = setInterval(() => {
        const traj = sampleAtomTrajectory(stages, ovenMode);
        benchRef.current?.spawnAtom(traj);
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
      const traj = sampleAtomTrajectory(stages, ovenMode);
      benchRef.current?.spawnAtom(traj);
    }, 240);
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
      if (reachedScreen) {
        play(arm === 'up' ? soundSpinUp : soundSpinDown);
      }
    },
    [play]
  );

  const applyPreset = (presetId: string) => {
    const preset = LAB_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    stopStream();
    setActivePresetId(preset.id);
    setOvenMode(preset.ovenMode);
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
    const next: MagnetStage = { id, axisAngleDeg: angleDeg, blocked: 'none' };
    setStages((prev) => [...prev, next]);
    setSelectedStageId(id);
    setActiveTab('inspect');
    resetHits();
  };

  const updateStage = (id: string, patch: Partial<MagnetStage>) => {
    stopStream();
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    resetHits();
  };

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
    <div className="min-h-[calc(100vh-76px)] bg-[#070b14] text-slate-100 flex flex-col">
      {/* ── Top Tinkercad-style Lab Toolbar ── */}
      <header className="px-4 py-2.5 border-b border-slate-800/90 bg-[#0b1120] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/labs"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
          >
            <ArrowLeft size={14} />
            Labs
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                <Atom size={11} /> 3D Virtual Lab
              </span>
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                Stern–Gerlach Chain Workbench
              </h1>
            </div>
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

        {/* Simulation controls */}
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition-colors"
            title="Fire 30 atoms rapidly"
          >
            <Zap size={13} /> +30
          </button>
          <button
            onClick={resetHits}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-600"
            title="Clear detector screen"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={() => setSoundEnabled((v) => !v)}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-600"
            title={soundEnabled ? 'Mute sound' : 'Enable sound'}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[248px_1fr_320px] gap-3 p-3 min-h-0">
        {/* LEFT: Parts Palette */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-4 overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Apparatus Palette
              </span>
              <span className="text-[10px] font-mono text-cyan-400">
                {stages.length}/{MAX_STAGES} slots
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
              Click any magnet to snap it onto the optical rail, then click it in 3D to rotate or slide a beam blocker.
            </p>

            <div className="space-y-2">
              <button
                onClick={() => addMagnet(0)}
                disabled={stages.length >= MAX_STAGES}
                className="w-full text-left p-2.5 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:border-cyan-500/60 hover:bg-slate-800/80 disabled:opacity-40 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">SG-Z Magnet</span>
                  <Plus size={14} className="text-cyan-400 group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">Measures vertical spin (0°)</div>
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
                <div className="text-[10.5px] text-slate-400 mt-0.5">Measures horizontal spin (90°)</div>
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
                <div className="text-[10.5px] text-slate-400 mt-0.5">Custom angle — rotate freely</div>
              </button>
            </div>
          </div>

          {/* Oven source selector */}
          <div className="pt-3 border-t border-slate-800/80">
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
              Silver Oven Source
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  { id: 'unpolarized', label: 'Unpolarized Thermal Beam', hint: '50/50 mix (classic 1922)' },
                  { id: 'up_z', label: 'Prepared |↑z⟩ State', hint: 'Pure spin-up along Z' },
                  { id: 'plus_x', label: 'Prepared |+x⟩ State', hint: 'Superposition of ↑z and ↓z' },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  onClick={() => {
                    stopStream();
                    setOvenMode(src.id);
                    resetHits();
                  }}
                  className={`text-left px-2.5 py-2 rounded-lg border text-[11px] transition-colors ${
                    ovenMode === src.id
                      ? 'bg-amber-500/15 border-amber-400/60 text-amber-100'
                      : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <div className="font-semibold">{src.label}</div>
                  <div className="text-[10px] opacity-75">{src.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Active rail order */}
          <div className="pt-3 border-t border-slate-800/80">
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
              Beam Legend
            </span>
            <div className="space-y-1.5 text-[11px] text-slate-300">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-400 shadow-[0_0_8px_#a78bfa]" />
                <span>Unmeasured / Superposition</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
                <span>+ Spin (aligned with magnet)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400 shadow-[0_0_8px_#fb7185]" />
                <span>− Spin (opposite magnet)</span>
              </div>
            </div>
          </div>

          <div className="mt-auto pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>Quality mode</span>
            <button
              onClick={() => setLowGraphics((v) => !v)}
              className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                lowGraphics
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {lowGraphics ? 'Eco (Fast)' : 'Studio 3D'}
            </button>
          </div>
        </aside>

        {/* CENTER: Interactive 3D Optical Rail Bench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[400px]">
            <SternGerlach3DWorkbench
              ref={benchRef}
              stages={stages}
              stageAnalyses={analysis.stages}
              selectedStageId={selectedStageId}
              onSelectStage={(id) => {
                setSelectedStageId(id);
                if (id) setActiveTab('inspect');
              }}
              onAtomHit={handleAtomHit}
              lowGraphics={lowGraphics}
            />

            {/* Floating survival chain breadcrumb */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-slate-950/80 backdrop-blur-md border border-slate-700/70 rounded-xl px-2.5 py-1.5 text-[11px]">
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
                  Screen {Math.round(analysis.finalSurvivalFraction * 100)}%
                </span>
              </div>

              {/* Camera preset pills (Tinkercad view cube style) */}
              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/80 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'front', 'top', 'side'] as const).map((view) => (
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

            {/* Subtle interaction hint at bottom left */}
            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/75 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Drag to orbit · Scroll to zoom · Click any magnet to rotate or block a beam
            </div>

            {/* Quantum Surprise highlight badge */}
            {analysis.isQuantumSurprise && (
              <div className="absolute bottom-3 right-3 pointer-events-none inline-flex items-center gap-1.5 bg-indigo-950/90 border border-indigo-400/60 text-indigo-100 rounded-lg px-2.5 py-1 text-[10.5px] font-semibold shadow-lg">
                <Sparkles size={12} className="text-cyan-300" />
                Quantum Surprise Active: ↓ returns after SG-X!
              </div>
            )}
          </div>

          {/* Bottom Predict-Before-You-Run Prompt */}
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
                    const showResult = predictionRevealed;
                    let style = 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-500/60';
                    if (showResult && opt.isCorrect) {
                      style = 'bg-emerald-950/80 border-emerald-400 text-emerald-100';
                    } else if (showResult && picked && !opt.isCorrect) {
                      style = 'bg-rose-950/80 border-rose-400 text-rose-100';
                    } else if (picked) {
                      style = 'bg-indigo-600/30 border-indigo-400 text-white';
                    }
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          setSelectedPrediction(opt.id);
                          setPredictionRevealed(true);
                          if (totalDetected === 0) fireBurst(24);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-semibold transition-all ${style}`}
                      >
                        {showResult && opt.isCorrect && <CheckCircle2 size={13} className="text-emerald-400" />}
                        {showResult && picked && !opt.isCorrect && <XCircle size={13} className="text-rose-400" />}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {predictionRevealed && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 text-xs text-cyan-100/95 leading-relaxed">
                  <strong className="text-cyan-300">What the physics shows:</strong>{' '}
                  {activePreset.prediction.reveal}
                </div>
              )}
            </section>
          )}
        </main>

        {/* RIGHT: Smart Inspector (Inspect / Results / Circuit) */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3 overflow-y-auto">
          <div className="grid grid-cols-3 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: 'inspect', label: 'Inspect', icon: Layers },
                { id: 'results', label: 'Results', icon: Eye },
                { id: 'circuit', label: 'Circuit', icon: Code2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon size={12} /> {tab.label}
                </button>
              );
            })}
          </div>

          {/* ── TAB 1: INSPECT SELECTED MAGNET ── */}
          {activeTab === 'inspect' && (
            <div className="flex flex-col gap-3.5">
              {selectedStage && selectedInfo ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                        Stage {selectedStageIndex + 1} Selected
                      </div>
                      <h2 className="text-lg font-bold text-white">
                        {formatAxisLabel(selectedStage.axisAngleDeg)}
                      </h2>
                    </div>
                    <button
                      onClick={() => removeStage(selectedStage.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-500/30 bg-rose-950/40 text-rose-300 hover:bg-rose-900/60 text-[10.5px] font-semibold"
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>

                  {/* Rotation angle slider */}
                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2.5">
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
                        { label: '−Z (180°)', v: 180 },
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

                  {/* Physical Beam Blocker controls */}
                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-slate-200">
                      Physical Beam Blocker
                    </div>
                    {selectedStageIndex === stages.length - 1 ? (
                      <p className="text-[11px] text-slate-400">
                        This is the final magnet before the detector screen. Add another magnet after it to block an arm!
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

                  {/* Plain English + Progressive Math Toggle */}
                  <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-2">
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
                      <strong>{Math.round(selectedInfo.incomingFraction * 100)}%</strong> of the oven beam enters this magnet.
                      It splits{' '}
                      <strong className="text-cyan-300">
                        {Math.round(selectedInfo.pUpConditional * 100)}% (+)
                      </strong>{' '}
                      and{' '}
                      <strong className="text-rose-300">
                        {Math.round(selectedInfo.pDownConditional * 100)}% (−)
                      </strong>{' '}
                      along the {Math.round(selectedStage.axisAngleDeg)}° axis.
                      {selectedStage.blocked !== 'none' && selectedStageIndex < stages.length - 1
                        ? ` The black shutter absorbs the ${selectedStage.blocked === 'down' ? '−' : '+'} arm, passing a pure quantum state forward.`
                        : ''}
                    </p>
                    {showMath && (
                      <div className="mt-2 pt-2 border-t border-indigo-500/20 font-mono text-[10.5px] text-cyan-200 space-y-1">
                        <div>P(+) = |⟨+θ | ψ⟩|² = {selectedInfo.pUpConditional.toFixed(3)}</div>
                        <div>P(−) = |⟨−θ | ψ⟩|² = {selectedInfo.pDownConditional.toFixed(3)}</div>
                        <div>
                          Bloch out: ({selectedInfo.blochOut.x.toFixed(2)},{' '}
                          {selectedInfo.blochOut.y.toFixed(2)}, {selectedInfo.blochOut.z.toFixed(2)})
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-xl bg-slate-900/60 border border-dashed border-slate-700 text-center space-y-2">
                  <Atom size={24} className="mx-auto text-cyan-400" />
                  <div className="text-xs font-bold text-white">No magnet selected</div>
                  <p className="text-[11px] text-slate-400">
                    Click a magnet on the 3D rail or snap one from the left palette to inspect its angle, blocker, and physics.
                  </p>
                </div>
              )}

              {/* Summary card */}
              <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">
                <span className="font-bold text-slate-100">Experiment Insight: </span>
                {analysis.summary}
              </div>
            </div>
          )}

          {/* ── TAB 2: LIVE DETECTOR RESULTS & BLOCH SPHERE ── */}
          {activeTab === 'results' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-cyan-300">{counts.up}</div>
                  <div className="text-[10px] text-slate-400">+ Spin Hits</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-rose-300">{counts.down}</div>
                  <div className="text-[10px] text-slate-400">− Spin Hits</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-amber-300">{counts.blocked}</div>
                  <div className="text-[10px] text-slate-400">Blocked</div>
                </div>
              </div>

              {/* Measured vs Theory bars */}
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Measured vs Exact Theory</span>
                  <span className="font-mono text-slate-300">n = {totalDetected}</span>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-cyan-300 font-semibold">+ Spin</span>
                    <span className="font-mono text-slate-200">
                      {totalDetected > 0 ? `${expUpPct}%` : '—'} <span className="text-slate-500">(theory {theoryUpPct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden relative">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-300"
                      style={{ width: `${totalDetected > 0 ? expUpPct : 0}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-white"
                      style={{ left: `${theoryUpPct}%` }}
                      title={`Theory: ${theoryUpPct}%`}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-rose-300 font-semibold">− Spin</span>
                    <span className="font-mono text-slate-200">
                      {totalDetected > 0 ? `${expDownPct}%` : '—'} <span className="text-slate-500">(theory {theoryDownPct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden relative">
                    <div
                      className="h-full bg-rose-400 transition-all duration-300"
                      style={{ width: `${totalDetected > 0 ? expDownPct : 0}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-white"
                      style={{ left: `${theoryDownPct}%` }}
                      title={`Theory: ${theoryDownPct}%`}
                    />
                  </div>
                </div>
              </div>

              {/* Synced Bloch Sphere */}
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Outgoing Bloch State
                </div>
                <div className="h-[200px] w-full rounded-lg overflow-hidden bg-[#060a14]">
                  <BlochSphere3D vector={blochVector} className="h-full w-full" />
                </div>
                <div className="text-[10px] text-center text-slate-400 mt-1.5 font-mono">
                  (x={blochVector.x.toFixed(2)}, y={blochVector.y.toFixed(2)}, z={blochVector.z.toFixed(2)})
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: CIRCUIT & OPENQASM BRIDGE ── */}
          {activeTab === 'circuit' && (
            <div className="flex flex-col gap-3">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Every Stern–Gerlach magnet corresponds to a <strong>basis rotation + measurement</strong> in quantum circuits. Here is the equivalent OpenQASM 3 program:
              </p>
              <pre className="p-3 rounded-xl bg-[#050811] border border-slate-800 text-[10.5px] font-mono text-cyan-200 overflow-x-auto leading-relaxed max-h-[300px]">
                {qasmCode}
              </pre>
              <Link
                to="/labs/studio"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
              >
                <Code2 size={14} /> Open in Circuit Studio
              </Link>
              <Link
                to="/quantum-lens"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                <Atom size={14} /> Inspect 3D Quantum Hardware
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
