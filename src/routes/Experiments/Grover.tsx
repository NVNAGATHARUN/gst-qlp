import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Waves,
  XCircle,
  Zap,
} from 'lucide-react';
import Grover3DWorkbench, {
  type Grover3DHandle,
  type GroverCameraPreset,
} from '../../components/virtual-lab/Grover3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget from '../../components/labs/BlochMomentWidget';
import StatevectorAmplitudeCard from '../../components/labs/StatevectorAmplitudeCard';
import {
  GROVER_PRESETS,
  bitstring,
  buildGroverQasm,
  buildGroverSequence,
  classicalExpectedQueries,
  exactTargetProbability,
  numStates,
  optimalIterations,
  sampleMeasurement,
} from '../../lib/labs/groverEngine';

type RightTab = 'ampl' | 'race' | 'learn' | 'code';

function OverRotationChart({
  numQubits,
  currentIter,
  maxIter,
}: {
  numQubits: 2 | 3 | 4;
  currentIter: number;
  maxIter: number;
}) {
  const W = 280;
  const H = 138;
  const PL = 28;
  const PR = 12;
  const PT = 14;
  const PB = 22;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const kOpt = optimalIterations(numQubits);

  const toX = (k: number) => PL + (k / Math.max(1, maxIter)) * iw;
  const toY = (p: number) => PT + (1 - Math.max(0, Math.min(1, p))) * ih;

  const smoothPts: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const k = (i / 60) * maxIter;
    const p = exactTargetProbability(numQubits, k);
    smoothPts.push(`${i === 0 ? 'M' : 'L'} ${toX(k).toFixed(1)} ${toY(p).toFixed(1)}`);
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="Grover probability vs iterations">
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line
            x1={PL}
            y1={toY(v)}
            x2={W - PR}
            y2={toY(v)}
            stroke="rgba(148,163,184,0.14)"
            strokeDasharray={v === 0.5 ? '3 3' : undefined}
          />
          <text x={PL - 4} y={toY(v) + 3} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
            {Math.round(v * 100)}
          </text>
        </g>
      ))}
      <line
        x1={toX(kOpt)}
        y1={PT}
        x2={toX(kOpt)}
        y2={H - PB}
        stroke="#34d399"
        strokeWidth="1.2"
        strokeDasharray="3 2"
      />
      <text x={toX(kOpt)} y={PT - 3} fill="#34d399" fontSize="7" textAnchor="middle" fontFamily="monospace">
        k*={kOpt}
      </text>
      <path d={smoothPts.join(' ')} fill="none" stroke="#a855f7" strokeWidth="2.1" strokeLinecap="round" />
      {Array.from({ length: maxIter + 1 }, (_, k) => {
        const p = exactTargetProbability(numQubits, k);
        const active = k === currentIter;
        return (
          <g key={k}>
            <circle
              cx={toX(k)}
              cy={toY(p)}
              r={active ? 4.8 : 2.8}
              fill={active ? '#fbbf24' : '#38bdf8'}
              stroke="#060a14"
              strokeWidth="1.3"
            />
            <text x={toX(k)} y={H - 6} fill={active ? '#fbbf24' : '#94a3b8'} fontSize="7.5" textAnchor="middle" fontFamily="monospace">
              {k}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Grover() {
  const benchRef = useRef<Grover3DHandle>(null);

  const [activePresetId, setActivePresetId] = useState<string>('3q-optimal');
  const [numQubits, setNumQubits] = useState<2 | 3 | 4>(3);
  const [targetIndex, setTargetIndex] = useState<number>(5);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [autoRunning, setAutoRunning] = useState(false);

  const [cameraPreset, setCameraPreset] = useState<GroverCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('ampl');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);

  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const [lastMeasured, setLastMeasured] = useState<number | null>(null);
  const [shotsTotal, setShotsTotal] = useState(0);
  const [shotsHit, setShotsHit] = useState(0);
  const [classicalQueries, setClassicalQueries] = useState(0);
  const [copiedQasm, setCopiedQasm] = useState(false);

  const maxIter = useMemo(() => Math.min(8, optimalIterations(numQubits) + 3), [numQubits]);
  const kOpt = useMemo(() => optimalIterations(numQubits), [numQubits]);
  const N = useMemo(() => numStates(numQubits), [numQubits]);
  const avgClassical = useMemo(() => classicalExpectedQueries(numQubits), [numQubits]);

  const sequence = useMemo(
    () => buildGroverSequence(numQubits, targetIndex, maxIter),
    [numQubits, targetIndex, maxIter]
  );
  const safeStepIdx = Math.min(stepIdx, sequence.length - 1);
  const snapshot = sequence[safeStepIdx];

  const activePreset = useMemo(
    () => GROVER_PRESETS.find((p) => p.id === activePresetId) ?? GROVER_PRESETS[0],
    [activePresetId]
  );

  const resetShots = useCallback(() => {
    setLastMeasured(null);
    setShotsTotal(0);
    setShotsHit(0);
    setClassicalQueries(0);
  }, []);

  const stepForward = useCallback(() => {
    setStepIdx((prev) => {
      if (prev >= sequence.length - 1) {
        setAutoRunning(false);
        return prev;
      }
      const next = prev + 1;
      const nextSnap = sequence[next];
      if (nextSnap.phase === 'oracle') {
        benchRef.current?.triggerOraclePulse(targetIndex);
      } else if (nextSnap.phase === 'diffusion') {
        benchRef.current?.triggerDiffusionWave();
      }
      return next;
    });
  }, [sequence, targetIndex]);

  useEffect(() => {
    if (!autoRunning) return;
    const id = window.setInterval(stepForward, 1200);
    return () => window.clearInterval(id);
  }, [autoRunning, stepForward]);

  const applyPreset = (id: string) => {
    const p = GROVER_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setAutoRunning(false);
    setActivePresetId(p.id);
    setNumQubits(p.numQubits);
    setTargetIndex(p.targetIndex);
    setStepIdx(p.initialIteration * 2); // jump to post-diffusion snapshot of initialIteration
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    resetShots();
  };

  const handleSetQubits = (n: 2 | 3 | 4) => {
    setAutoRunning(false);
    setNumQubits(n);
    setTargetIndex((prev) => prev % numStates(n));
    setStepIdx(0);
    resetShots();
  };

  const handleSelectTarget = useCallback(
    (idx: number) => {
      setAutoRunning(false);
      setTargetIndex(idx);
      setStepIdx(0);
      resetShots();
      benchRef.current?.triggerOraclePulse(idx);
    },
    [resetShots]
  );

  const handleMeasureShot = () => {
    const outcome = sampleMeasurement(snapshot.amplitudes);
    setLastMeasured(outcome);
    setShotsTotal((t) => t + 1);
    if (outcome === targetIndex) setShotsHit((h) => h + 1);
    benchRef.current?.triggerMeasureBeam(outcome);
    setRightTab('race');
  };

  const handleRunClassicalCheck = () => {
    // Random brute-force check simulation until finding target
    let tries = 0;
    const seen = new Set<number>();
    while (tries < N) {
      tries += 1;
      let pick = Math.floor(Math.random() * N);
      while (seen.has(pick)) pick = (pick + 1) % N;
      seen.add(pick);
      if (pick === targetIndex) break;
    }
    setClassicalQueries(tries);
    setRightTab('race');
  };

  const handleCamera = (preset: GroverCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const qasmSnippet = useMemo(
    () => buildGroverQasm(numQubits === 4 ? 3 : numQubits, targetIndex % numStates(numQubits === 4 ? 3 : numQubits)),
    [numQubits, targetIndex]
  );

  const copyQasm = () => {
    navigator.clipboard?.writeText(qasmSnippet).catch(() => {});
    setCopiedQasm(true);
    window.setTimeout(() => setCopiedQasm(false), 1600);
  };

  const nextActionLabel =
    safeStepIdx >= sequence.length - 1
      ? 'Done'
      : sequence[safeStepIdx + 1].phase === 'oracle'
        ? '1. Oracle Flip'
        : '2. Diffusion Wave';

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
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/35 text-[10px] font-bold uppercase tracking-wider text-purple-300">
              <Sparkles size={11} /> 3D Grover Arena
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Grover’s Search &amp; Amplitude Amplification
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {GROVER_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                activePresetId === p.id
                  ? 'bg-purple-600/90 border-purple-300 text-white shadow-sm'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Step Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={stepForward}
            disabled={safeStepIdx >= sequence.length - 1}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-40 ${
              nextActionLabel.startsWith('1')
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
            }`}
          >
            {nextActionLabel.startsWith('1') ? <Target size={13} /> : <Waves size={13} />}
            {nextActionLabel}
          </button>
          <button
            onClick={() => setAutoRunning((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
              autoRunning
                ? 'bg-amber-600/90 border-amber-400 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
            }`}
          >
            {autoRunning ? <Pause size={13} /> : <Play size={13} />}
            {autoRunning ? 'Pause' : 'Auto'}
          </button>
          <button
            onClick={handleMeasureShot}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
          >
            <Zap size={13} /> Measure
          </button>
          <button
            onClick={() => {
              setAutoRunning(false);
              setStepIdx(0);
              resetShots();
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Reset to uniform superposition"
          >
            <RotateCcw size={14} />
          </button>
          <LabClassroomBar
            labTitle="Grover's Search 3D Arena"
            labSubtitle="Amplitude amplification, negative phase flips, mean inversion & over-rotation"
            getShareParams={() => ({
              preset: activePresetId,
              n: numQubits,
              target: targetIndex,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const n = Number(sp.get('n'));
              if (n === 2 || n === 3 || n === 4) {
                setNumQubits(n);
                const t = Number(sp.get('target'));
                if (Number.isInteger(t) && t >= 0 && t < (1 << n)) setTargetIndex(t);
              }
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Search Space (N = 2ⁿ)', value: `${numQubits} qubits (${N} states)` },
                { label: 'Marked Target |ω⟩', value: `|${bitstring(targetIndex, numQubits)}⟩` },
                { label: 'Current Iteration (k)', value: String(snapshot.iteration) },
              ],
              results: [
                { label: 'Target Probability', value: `${(snapshot.targetProb * 100).toFixed(1)}%` },
                { label: 'Optimal Rounds (k*)', value: String(kOpt) },
                { label: 'Avg Classical Checks', value: avgClassical.toFixed(1) },
                { label: 'State Mean (μ)', value: snapshot.mean.toFixed(3) },
                { label: 'Shots Found |ω⟩', value: `${shotsHit} / ${shotsTotal}` },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[264px_1fr_330px] gap-3 p-3 min-h-0">
        {/* LEFT: Search Space & Target Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-purple-300">
              Search Space Size (N = 2ⁿ)
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => handleSetQubits(n)}
                  className={`py-2 rounded-lg text-[11px] font-bold border transition-all ${
                    numQubits === n
                      ? 'bg-purple-600/30 border-purple-400 text-purple-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {n}Q · {1 << n}
                </button>
              ))}
            </div>
            <div className="text-[10.5px] text-slate-400 flex justify-between pt-1">
              <span>Optimal Grover rounds (k*):</span>
              <span className="font-mono font-bold text-emerald-300">{kOpt}</span>
            </div>
            <div className="text-[10.5px] text-slate-400 flex justify-between">
              <span>Avg classical checks:</span>
              <span className="font-mono font-bold text-amber-300">{avgClassical.toFixed(1)}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Marked Target |ω⟩
              </span>
              <span className="font-mono text-xs font-bold text-amber-200">
                |{bitstring(targetIndex, numQubits)}⟩
              </span>
            </div>
            <div className={`grid gap-1 ${numQubits === 4 ? 'grid-cols-4' : 'grid-cols-4'}`}>
              {Array.from({ length: N }, (_, i) => (
                <button
                  key={i}
                  onClick={() => handleSelectTarget(i)}
                  className={`py-1 rounded font-mono text-[9.5px] font-bold border transition-all ${
                    i === targetIndex
                      ? 'bg-amber-500/30 border-amber-400 text-amber-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  {bitstring(i, numQubits)}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-400 leading-snug">
              Tip: You can also <strong>click any pillar directly in 3D</strong> to mark it!
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Classical vs. Quantum Race
            </div>
            <button
              onClick={handleRunClassicalCheck}
              className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-100"
            >
              Run Brute-Force Check
            </button>
            <div className="grid grid-cols-2 gap-1.5 text-center pt-1">
              <div className="p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                <div className="text-sm font-mono font-bold text-purple-300">{snapshot.iteration}</div>
                <div className="text-[9px] text-slate-400">Grover k</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                <div className="text-sm font-mono font-bold text-amber-300">
                  {classicalQueries || '—'}
                </div>
                <div className="text-[9px] text-slate-400">Classical tries</div>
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

        {/* CENTER: Full 3D Grover Arena */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <Grover3DWorkbench
              ref={benchRef}
              numQubits={numQubits}
              targetIndex={targetIndex}
              amplitudes={snapshot.amplitudes}
              mean={snapshot.mean}
              phase={snapshot.phase}
              lastMeasuredIndex={lastMeasured}
              onSelectTarget={handleSelectTarget}
              lowGraphics={lowGraphics}
            />

            {/* Floating Live State HUD */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/86 backdrop-blur-md border border-purple-500/40 rounded-xl px-3 py-1.5 text-[11px] font-bold">
                <span className="uppercase text-purple-300">
                  {snapshot.phase === 'init'
                    ? 'Superposition'
                    : snapshot.phase === 'oracle'
                      ? 'Oracle Flip (−)'
                      : `Diffusion #${snapshot.iteration}`}
                </span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-amber-300">
                  P(|{bitstring(targetIndex, numQubits)}⟩) = {(snapshot.targetProb * 100).toFixed(1)}%
                </span>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-cyan-300">μ = {snapshot.mean.toFixed(2)}</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'front', 'top', 'target'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => handleCamera(view)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === view ? 'bg-purple-500/25 text-purple-200' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/78 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Click any <strong>3D pillar</strong> to mark it · Drag below horizon to view negative <strong>Oracle flips</strong>!
            </div>
          </div>

          {/* Predict Before Observing */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Stepping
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
                    let style = 'bg-slate-900 border-slate-700 text-slate-200 hover:border-purple-400/60';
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
                { id: 'ampl', label: 'Ampl', icon: Activity },
                { id: 'race', label: 'Race', icon: Zap },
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

          {rightTab === 'ampl' && (
            <div className="flex flex-col gap-3">
              {/* Live Effective 2-State Grover Bloch Sphere Moment (|s⊥⟩ ↔ |w⟩) */}
              {(() => {
                const clampedP = Math.max(0, Math.min(1, snapshot.targetProb));
                const blochThetaDeg = (2 * Math.asin(Math.sqrt(clampedP)) * 180) / Math.PI;
                const isOracle = snapshot.phase === 'oracle';
                const targetStr = `|${bitstring(targetIndex, numQubits)}⟩`;
                return (
                  <BlochMomentWidget
                    compact
                    title="Grover Bloch Moment"
                    subtitle={`2-state subspace: |0⟩ = unmarked |s⊥⟩ · |1⟩ = target ${targetStr}`}
                    positionLabel={
                      snapshot.phase === 'init'
                        ? 'Init · Uniform'
                        : isOracle
                          ? 'Oracle · −Phase'
                          : `Diffusion #${snapshot.iteration}`
                    }
                    thetaDeg={blochThetaDeg}
                    phiDeg={isOracle ? 180 : 0}
                    purity={1}
                    stateLabel={
                      isOracle
                        ? `Oracle flipped ${targetStr} phase by 180°`
                        : `P(${targetStr}) = ${(clampedP * 100).toFixed(1)}% · k = ${snapshot.iteration}`
                    }
                    accentColor={isOracle ? '#fbbf24' : '#a855f7'}
                    explanation={
                      snapshot.phase === 'init'
                        ? 'All N states start with equal amplitude, so the vector begins near the north pole (|s⊥⟩).'
                        : isOracle
                          ? 'The Oracle swings φ to 180° (negative phase on target below the plane) without changing probability yet!'
                          : snapshot.iteration > kOpt
                            ? 'Over-rotation! Stepping past k* rotates the vector back away from the target pole |w⟩.'
                            : 'Diffusion reflects across the mean, pulling the vector closer to the south pole (100% target |w⟩).'
                    }
                  />
                );
              })()}

              <StatevectorAmplitudeCard
                title={`All ${snapshot.amplitudes.length} State Amplitudes`}
                subtitle={`Phase: ${snapshot.phase === 'oracle' ? 'Oracle −flip active' : snapshot.phase}`}
                accentColor="#a855f7"
                entries={snapshot.amplitudes.map((amp, idx) => ({
                  ket: `|${bitstring(idx, numQubits)}⟩`,
                  re: amp,
                  im: 0,
                  highlight: idx === targetIndex,
                }))}
              />

              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Probability vs. Iteration (Over-Rotation)
                  </span>
                </div>
                <OverRotationChart numQubits={numQubits} currentIter={snapshot.iteration} maxIter={maxIter} />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-amber-300">
                    {(snapshot.targetProb * 100).toFixed(1)}%
                  </div>
                  <div className="text-[9px] text-slate-400">Target P</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-emerald-300">k*={kOpt}</div>
                  <div className="text-[9px] text-slate-400">Best Round</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800">
                  <div className="text-sm font-mono font-bold text-cyan-300">
                    {((snapshot.angleRad * 180) / Math.PI).toFixed(0)}°
                  </div>
                  <div className="text-[9px] text-slate-400">State Angle</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    Why Diffusion Works
                  </span>
                  <button onClick={() => setShowMath((v) => !v)} className="text-[10px] font-semibold text-cyan-300 hover:underline">
                    {showMath ? 'Hide math' : 'Show math'}
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-200 leading-relaxed">
                  The Oracle flips |{bitstring(targetIndex, numQubits)}⟩ negative, lowering the amber <strong>mean plane (μ = {snapshot.mean.toFixed(2)})</strong>. Diffusion mirrors every pillar across μ — shooting the target pillar sky-high!
                </p>
                {showMath && (
                  <div className="pt-2 border-t border-indigo-500/20 font-mono text-[10px] text-cyan-200 space-y-0.5">
                    <div>O|ω⟩ = −|ω⟩ · D(αᵢ) = 2μ − αᵢ</div>
                    <div>P(k) = sin²((2k + 1)θ), sin θ = 1/√N</div>
                    <div>k* = ⌊(π/4)√N⌋</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {rightTab === 'race' && (
            <div className="flex flex-col gap-3">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Quantum Measurement Hits
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                    <div className="text-base font-mono font-bold text-emerald-300">
                      {shotsTotal > 0 ? `${Math.round((shotsHit / shotsTotal) * 100)}%` : '—'}
                    </div>
                    <div className="text-[9px] text-slate-400">Hit Rate</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                    <div className="text-base font-mono font-bold text-slate-200">
                      {shotsHit}/{shotsTotal}
                    </div>
                    <div className="text-[9px] text-slate-400">Shots Found |ω⟩</div>
                  </div>
                </div>
                {lastMeasured !== null && (
                  <div className="text-[11px] text-center text-slate-200">
                    Last readout: <strong className={lastMeasured === targetIndex ? 'text-emerald-300' : 'text-rose-300'}>
                      |{bitstring(lastMeasured, numQubits)}⟩
                    </strong>{' '}
                    {lastMeasured === targetIndex ? '✓ Match!' : '× Missed (try stepping closer to k*)'}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-purple-950/25 border border-purple-500/30 space-y-1.5 text-[11.5px] text-slate-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                  Quadratic Speedup (O(√N) vs O(N))
                </div>
                <p>
                  For <strong>N = {N}</strong> states, classical search averages <strong>{avgClassical.toFixed(1)}</strong> checks. Grover peaks in just <strong>{kOpt}</strong> round{kOpt > 1 ? 's' : ''}!
                </p>
                <p className="text-[10.5px] text-slate-400">
                  At N = 1,000,000 items: classical averages 500,000 checks, Grover needs ~785.
                </p>
              </div>
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300 mb-1">
                  1. Oracle Phase Flip (Below Zero!)
                </div>
                <p className="text-slate-300">
                  The Oracle doesn’t reveal the answer directly — it tags the secret item with a <strong>minus sign (phase flip)</strong>, sending its 3D pillar straight below the zero glass plane!
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  2. Diffusion = Mirror Across Mean
                </div>
                <p className="text-slate-300">
                  Every pillar reflects across the glowing amber mean plane <strong>μ</strong>. Because the target was negative, reflecting it far below μ sends it rocketing upward!
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  3. Misconception M06: Over-Rotation
                </div>
                <p className="text-slate-200">
                  More iterations are <strong>not</strong> always better! Step past <strong>k* = {kOpt}</strong> and watch the target pillar shrink right back down.
                </p>
              </div>
            </div>
          )}

          {rightTab === 'code' && (
            <div className="flex flex-col gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    OpenQASM 3.0 ({numQubits === 4 ? '3Q Demo' : `${numQubits}Q`})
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
