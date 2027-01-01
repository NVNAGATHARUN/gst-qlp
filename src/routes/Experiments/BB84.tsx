import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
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
  ShieldCheck,
  Table2,
  Volume2,
  VolumeX,
  Waves,
  XCircle,
  Zap,
} from 'lucide-react';
import BB843DWorkbench, {
  type BB843DHandle,
  type BB84CameraPreset,
  type BB84InteractivePart,
} from '../../components/virtual-lab/BB843DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget from '../../components/labs/BlochMomentWidget';
import {
  BB84_PRESETS,
  QBER_THRESHOLD,
  bb84RoundToOpenQASM3,
  computeBB84Stats,
  polarizationSymbol,
  simulateBB84Round,
  type BB84Config,
  type BB84Round,
  type Basis,
  type Bit,
} from '../../lib/labs/bb84Engine';
import { useSound, soundAtomFire, soundSpinUp, soundSpinDown } from '../../hooks/useSound';

type RightTab = 'qber' | 'table' | 'learn' | 'code';

export default function BB84() {
  const benchRef = useRef<BB843DHandle>(null);
  const streamRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const roundCounterRef = useRef(0);

  const [activePresetId, setActivePresetId] = useState<string>('eve-full');
  const [config, setConfig] = useState<BB84Config>(() => ({ ...BB84_PRESETS[1].config }));
  const [rounds, setRounds] = useState<BB84Round[]>([]);
  const [lastRound, setLastRound] = useState<BB84Round | null>(null);
  const [cameraPreset, setCameraPreset] = useState<BB84CameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('qber');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const { play } = useSound(soundEnabled);

  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const activePreset = useMemo(
    () => BB84_PRESETS.find((p) => p.id === activePresetId) ?? BB84_PRESETS[0],
    [activePresetId]
  );

  const stats = useMemo(() => computeBB84Stats(rounds, config), [rounds, config]);
  const qasmCode = useMemo(
    () => bb84RoundToOpenQASM3(lastRound, config.eveInterceptRate > 0.01),
    [lastRound, config.eveInterceptRate]
  );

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

  const resetAll = useCallback(() => {
    roundCounterRef.current = 0;
    setRounds([]);
    setLastRound(null);
  }, []);

  const sendOne = useCallback(() => {
    roundCounterRef.current += 1;
    const round = simulateBB84Round(roundCounterRef.current, config);
    setLastRound(round);
    benchRef.current?.spawnPhoton(round);
    play(soundAtomFire);
  }, [config, play]);

  const sendBurst = useCallback(
    (count: number) => {
      const batch: BB84Round[] = [];
      for (let i = 0; i < count; i++) {
        roundCounterRef.current += 1;
        batch.push(simulateBB84Round(roundCounterRef.current, config));
      }
      setLastRound(batch[batch.length - 1]);
      // Animate first 6 photons visibly in 3D, stamp all into statistics cleanly!
      batch.slice(0, 6).forEach((r, idx) => {
        setTimeout(() => benchRef.current?.spawnPhoton(r), idx * 90);
      });
      setRounds((prev) => [...prev, ...batch]);
    },
    [config]
  );

  const toggleStream = useCallback(() => {
    if (streaming) {
      stopStream();
      return;
    }
    setStreaming(true);
    sendOne();
    streamRef.current = setInterval(() => {
      roundCounterRef.current += 1;
      const round = simulateBB84Round(roundCounterRef.current, config);
      setLastRound(round);
      benchRef.current?.spawnPhoton(round);
    }, 520);
  }, [streaming, stopStream, sendOne, config]);

  const handleRoundComplete = useCallback(
    (round: BB84Round) => {
      setRounds((prev) => (prev.some((r) => r.id === round.id) ? prev : [...prev, round]));
      if (round.isError) play(soundSpinDown);
      else if (round.basisMatched) play(soundSpinUp);
    },
    [play]
  );

  const updateConfig = useCallback(
    (patch: Partial<BB84Config>) => {
      stopStream();
      setConfig((prev) => ({ ...prev, ...patch }));
      if ('eveInterceptRate' in patch) {
        resetAll();
      }
    },
    [stopStream, resetAll]
  );

  const applyPreset = (id: string) => {
    const preset = BB84_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    stopStream();
    setActivePresetId(preset.id);
    setConfig({ ...preset.config });
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    resetAll();
  };

  // Direct 3D clicking on Eve gantry, Alice wheel, or Bob wheel!
  const handlePartClick = useCallback(
    (part: BB84InteractivePart) => {
      stopStream();
      if (part === 'eve') {
        setConfig((prev) => ({ ...prev, eveInterceptRate: prev.eveInterceptRate > 0.01 ? 0 : 1 }));
        resetAll();
      } else if (part === 'alice') {
        setConfig((prev) => ({
          ...prev,
          aliceManual: true,
          aliceBasis: prev.aliceBasis === '+' ? '×' : '+',
        }));
      } else if (part === 'bob') {
        setConfig((prev) => ({
          ...prev,
          bobManual: true,
          bobBasis: prev.bobBasis === '+' ? '×' : '+',
        }));
      }
    },
    [stopStream, resetAll]
  );

  const handleCamera = (preset: BB84CameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const measuredPct = Math.round(stats.measuredQber * 1000) / 10;
  const expectedPct = Math.round(stats.expectedQber * 1000) / 10;
  const eveActive = config.eveInterceptRate > 0.01;

  const statusConfig = {
    waiting: {
      label: 'Send Photons to Test Link',
      cls: 'text-slate-300 border-slate-700',
      Icon: KeyRound,
    },
    secure: {
      label: `SECURE · QBER ${measuredPct.toFixed(1)}%`,
      cls: 'text-emerald-300 border-emerald-500/50',
      Icon: ShieldCheck,
    },
    warning: {
      label: `SUSPICIOUS · QBER ${measuredPct.toFixed(1)}%`,
      cls: 'text-amber-300 border-amber-500/50',
      Icon: ShieldAlert,
    },
    compromised: {
      label: `EVE DETECTED · QBER ${measuredPct.toFixed(1)}%`,
      cls: 'text-rose-300 border-rose-500/60',
      Icon: ShieldAlert,
    },
  }[stats.status];
  const StatusIcon = statusConfig.Icon;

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
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <KeyRound size={11} /> 3D QKD Lab
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              BB84 Quantum Key Distribution
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {BB84_PRESETS.map((p) => (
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

        {/* Transmission Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={sendOne}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold"
          >
            <Flame size={13} /> Send 1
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
            onClick={() => sendBurst(30)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/40 text-indigo-200 text-xs font-semibold"
          >
            <Zap size={13} /> +30
          </button>
          <button
            onClick={() => sendBurst(100)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-950/90 hover:bg-violet-900 border border-violet-500/40 text-violet-200 text-xs font-semibold"
          >
            +100
          </button>
          <button
            onClick={resetAll}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Clear key & QBER history"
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
            labTitle="BB84 QKD 3D Optical Fiber Bench"
            labSubtitle="Quantum key distribution, basis sifting & eavesdropper QBER detection"
            getShareParams={() => ({
              preset: activePresetId,
              eve: config.eveInterceptRate,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const eve = sp.get('eve');
              if (eve !== null && Number.isFinite(Number(eve))) {
                setConfig((prev) => ({ ...prev, eveInterceptRate: Math.max(0, Math.min(1, Number(eve))) }));
              }
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Eve Intercept Rate', value: `${Math.round(config.eveInterceptRate * 100)}%` },
                { label: 'Security Threshold', value: `${Math.round(QBER_THRESHOLD * 100)}%` },
              ],
              results: [
                { label: 'Photons Sent', value: String(stats.totalSent) },
                { label: 'Sifted Key Bits', value: String(stats.siftedCount) },
                { label: 'Measured QBER', value: `${(stats.measuredQber * 100).toFixed(1)}%` },
                { label: 'Expected QBER', value: `${(stats.expectedQber * 100).toFixed(1)}%` },
                { label: 'Channel Status', value: stats.status.toUpperCase() },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[260px_1fr_330px] gap-3 p-3 min-h-0">
        {/* LEFT: Eve / Alice / Bob Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          {/* Eve Eavesdropper Controls */}
          <div className={`p-3 rounded-xl border space-y-2.5 transition-colors ${eveActive ? 'bg-rose-950/25 border-rose-500/40' : 'bg-slate-900/70 border-slate-800'}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-rose-300">Eve (Eavesdropper)</span>
              <button
                onClick={() => updateConfig({ eveInterceptRate: eveActive ? 0 : 1 })}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  eveActive
                    ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                    : 'bg-slate-950 border-slate-700 text-slate-400'
                }`}
              >
                {eveActive ? 'ACTIVE' : 'OFF'}
              </button>
            </div>
            <div>
              <div className="flex justify-between text-[10.5px] mb-1">
                <span className="text-slate-300">Intercept Rate (p)</span>
                <span className="font-mono font-bold text-white">{Math.round(config.eveInterceptRate * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={config.eveInterceptRate}
                onChange={(e) => updateConfig({ eveInterceptRate: Number(e.target.value) })}
                className="w-full accent-rose-400 cursor-pointer"
              />
              <div className="grid grid-cols-3 gap-1 mt-1.5">
                {[
                  { label: '0% Off', v: 0 },
                  { label: '50% Half', v: 0.5 },
                  { label: '100% Full', v: 1 },
                ].map((opt) => (
                  <button
                    key={opt.v}
                    onClick={() => updateConfig({ eveInterceptRate: opt.v })}
                    className={`py-1 rounded text-[9.5px] font-bold border ${
                      Math.abs(config.eveInterceptRate - opt.v) < 0.04
                        ? 'bg-rose-500/20 border-rose-400 text-rose-100'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Alice Station */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-cyan-300">Alice (Sender)</span>
              <button
                onClick={() => updateConfig({ aliceManual: !config.aliceManual })}
                className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300"
              >
                {config.aliceManual ? 'Manual' : 'Random'}
              </button>
            </div>
            {config.aliceManual ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  {([0, 1] as Bit[]).map((bit) => (
                    <button
                      key={bit}
                      onClick={() => updateConfig({ aliceBit: bit })}
                      className={`py-1.5 rounded-lg text-xs font-bold border ${
                        config.aliceBit === bit
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      Bit {bit}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['+', '×'] as Basis[]).map((basis) => (
                    <button
                      key={basis}
                      onClick={() => updateConfig({ aliceBasis: basis })}
                      className={`py-1.5 rounded-lg text-xs font-bold border ${
                        config.aliceBasis === basis
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      Basis {basis} ({polarizationSymbol(basis, config.aliceBit)})
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-[10.5px] text-slate-400">
                Picks random bit (0/1) and random basis (+/×) for every photon.
              </p>
            )}
          </div>

          {/* Bob Station */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-300">Bob (Receiver)</span>
              <button
                onClick={() => updateConfig({ bobManual: !config.bobManual })}
                className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300"
              >
                {config.bobManual ? 'Manual' : 'Random'}
              </button>
            </div>
            {config.bobManual ? (
              <div className="grid grid-cols-2 gap-1.5">
                {(['+', '×'] as Basis[]).map((basis) => (
                  <button
                    key={basis}
                    onClick={() => updateConfig({ bobBasis: basis })}
                    className={`py-1.5 rounded-lg text-xs font-bold border ${
                      config.bobBasis === basis
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Analyzer {basis}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[10.5px] text-slate-400">
                Measures each arriving photon in a random basis (+ or ×).
              </p>
            )}
          </div>

          {/* Basis Legend */}
          <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[10.5px] space-y-1 text-slate-300">
            <div className="font-bold text-slate-400 uppercase text-[9.5px] tracking-wider mb-1">Polarization Encoding</div>
            <div className="flex justify-between"><span><strong>+</strong> Rectilinear:</span><span className="font-mono text-cyan-300">0 → &nbsp; 1 ↑</span></div>
            <div className="flex justify-between"><span><strong>×</strong> Diagonal:</span><span className="font-mono text-amber-300">0 ↗ &nbsp; 1 ↖</span></div>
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

        {/* CENTER: Studio-Grade 3D Optical Fiber Bench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <BB843DWorkbench
              ref={benchRef}
              config={config}
              lastRound={lastRound}
              onPartClick={handlePartClick}
              onRoundComplete={handleRoundComplete}
              lowGraphics={lowGraphics}
            />

            {/* Floating Live Security Status Banner */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className={`pointer-events-auto flex items-center gap-2 bg-slate-950/86 backdrop-blur-md border rounded-xl px-3 py-1.5 text-[11px] font-bold ${statusConfig.cls}`}>
                <StatusIcon size={13} />
                <span>{statusConfig.label}</span>
                <span className="text-slate-600">|</span>
                <span className="text-slate-300 font-mono font-normal">Sifted: {stats.siftedCount}</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'top', 'eve', 'alice'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => handleCamera(view)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === view ? 'bg-cyan-500/25 text-cyan-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/78 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Click <strong>Eve</strong> to insert/remove eavesdropper · Click <strong>Alice</strong> or <strong>Bob</strong> to flip basis!
            </div>
          </div>

          {/* Predict Before Sending Strip */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Sending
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
                          if (stats.totalSent === 0) sendBurst(60);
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

        {/* RIGHT: 4-Tab Smart Security Inspector */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: 'qber', label: 'QBER', icon: ShieldAlert },
                { id: 'table', label: 'Log', icon: Table2 },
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

          {rightTab === 'qber' && (
            <div className="flex flex-col gap-3">
              {/* Live Photon Polarization Bloch Sphere Moment */}
              {(() => {
                const isX = lastRound?.aliceBasis === '×';
                const bit = lastRound?.aliceBit ?? 0;
                const eveHit = Boolean(lastRound?.eveIntercepted && lastRound?.eveBasis !== lastRound?.aliceBasis);
                const th = isX ? 90 : bit === 0 ? 0 : 180;
                const ph = isX ? (bit === 0 ? 0 : 180) : 0;
                const stateSym = lastRound
                  ? isX
                    ? bit === 0 ? '|+⟩ (45°)' : '|−⟩ (135°)'
                    : bit === 0 ? '|0⟩ (0°)' : '|1⟩ (90°)'
                  : '|0⟩ (Rectilinear)';
                return (
                  <BlochMomentWidget
                    compact
                    title="Photon Bloch Moment"
                    positionLabel={eveHit ? 'EVE COLLAPSED' : isX ? '×-Basis (±)' : '+-Basis (0/1)'}
                    thetaDeg={th}
                    phiDeg={ph}
                    purity={eveHit ? 0.5 : 1}
                    stateLabel={`Alice sent ${stateSym}`}
                    accentColor={eveHit ? '#fb7185' : '#22d3ee'}
                    explanation={
                      eveHit
                        ? 'Eve measured in the wrong basis, collapsing Alice’s state and reducing purity — creating the ~25% QBER alert.'
                        : lastRound
                          ? 'Rectilinear + states live at the poles (|0⟩, |1⟩); diagonal × states live on the equator (|+⟩, |−⟩).'
                          : 'Fire a photon to watch Alice’s exact polarization state appear on the Bloch sphere.'
                    }
                  />
                );
              })()}

              {/* Exact Quantum State Amplitude & Born-Rule Overlap (C-DAC Scientist Feedback) */}
              {(() => {
                const isX = lastRound?.aliceBasis === '×';
                const bit = lastRound?.aliceBit ?? 0;
                const alpha = isX ? 1 / Math.SQRT2 : bit === 0 ? 1 : 0;
                const beta = isX ? (bit === 0 ? 1 / Math.SQRT2 : -1 / Math.SQRT2) : bit === 0 ? 0 : 1;
                const p0 = alpha * alpha;
                const p1 = beta * beta;
                const matched = lastRound ? lastRound.basisMatched : true;
                const overlap = matched ? 1 : 1 / Math.SQRT2;
                return (
                  <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">
                        State Amplitude |ψ⟩ = α|0⟩ + β|1⟩
                      </span>
                      <span className="font-mono text-[9.5px] text-slate-400">
                        |α|²+|β|² = {(p0 + p1).toFixed(2)}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-100 bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1.5">
                      |ψ⟩ = <span className="text-cyan-300">{alpha >= 0 ? '+' : '−'}{Math.abs(alpha).toFixed(3)}</span>|0⟩{' '}
                      <span className="text-amber-300">{beta >= 0 ? '+' : '−'} {Math.abs(beta).toFixed(3)}</span>|1⟩
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                      <div className="rounded-lg bg-white/[0.03] border border-white/10 px-2 py-1.5">
                        <div className="text-slate-400">α · P(|0⟩)</div>
                        <div className="text-cyan-300 font-bold">{alpha.toFixed(3)} · {(p0 * 100).toFixed(0)}%</div>
                      </div>
                      <div className="rounded-lg bg-white/[0.03] border border-white/10 px-2 py-1.5">
                        <div className="text-slate-400">β · P(|1⟩)</div>
                        <div className="text-amber-300 font-bold">{beta.toFixed(3)} · {(p1 * 100).toFixed(0)}%</div>
                      </div>
                    </div>
                    <div className="text-[10px] font-mono text-slate-300 pt-1 border-t border-white/10 flex justify-between gap-2">
                      <span>Bob overlap |⟨b|ψ⟩|</span>
                      <span className={matched ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                        {overlap.toFixed(3)} → P = {(overlap * overlap * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* QBER Security Gauge */}
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    QBER Security Meter
                  </span>
                  <span className="font-mono text-xs font-bold text-white">
                    {measuredPct.toFixed(1)}%
                  </span>
                </div>

                {/* Bar 0% .. 35% */}
                <div className="relative h-4 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      stats.measuredQber > QBER_THRESHOLD
                        ? 'bg-rose-500'
                        : stats.measuredQber > 0.04
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.min(100, (stats.measuredQber / 0.35) * 100)}%` }}
                  />
                  {/* 11% BB84 abort threshold marker */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                    style={{ left: `${(QBER_THRESHOLD / 0.35) * 100}%` }}
                    title="11% Abort Limit"
                  />
                  {/* Expected theory marker */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-white"
                    style={{ left: `${Math.min(100, (stats.expectedQber / 0.35) * 100)}%` }}
                    title={`Expected: ${expectedPct}%`}
                  />
                </div>

                <div className="flex justify-between text-[9.5px] font-mono text-slate-400">
                  <span>0% Safe</span>
                  <span className="text-amber-300">11% Limit</span>
                  <span className="text-rose-300">25% Full Eve</span>
                </div>

                <div className="text-[10.5px] text-slate-300 text-center">
                  Expected under {Math.round(config.eveInterceptRate * 100)}% spying:{' '}
                  <strong className="text-white font-mono">{expectedPct.toFixed(1)}%</strong>
                </div>
              </div>

              {/* Compact counters */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-base font-mono font-bold text-white">{stats.totalSent}</div>
                  <div className="text-[9.5px] text-slate-400">Sent</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-base font-mono font-bold text-cyan-300">{stats.siftedCount}</div>
                  <div className="text-[9.5px] text-slate-400">Sifted Key</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-base font-mono font-bold text-rose-300">{stats.errorCount}</div>
                  <div className="text-[9.5px] text-slate-400">Errors</div>
                </div>
              </div>

              {/* Live Sifted Key Comparison Strip */}
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Shared Sifted Key (Last 16 Bits)
                </div>
                {stats.siftedCount === 0 ? (
                  <p className="text-[11px] text-slate-500">Send photons to extract matching-basis bits.</p>
                ) : (
                  <div className="font-mono text-xs space-y-1 overflow-x-auto">
                    <div className="flex items-center gap-1">
                      <span className="w-8 text-[10px] text-cyan-400">A:</span>
                      {stats.keyAlice.slice(-16).map((b, i) => (
                        <span key={i} className="w-4 text-center rounded bg-slate-800 text-cyan-200">{b}</span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="w-8 text-[10px] text-emerald-400">B:</span>
                      {stats.keyBob.slice(-16).map((b, i) => {
                        const err = stats.errorFlags.slice(-16)[i];
                        return (
                          <span
                            key={i}
                            className={`w-4 text-center rounded font-bold ${
                              err ? 'bg-rose-600/80 text-white' : 'bg-emerald-950/90 text-emerald-300'
                            }`}
                          >
                            {b}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Plain English + Progressive Math */}
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    Plain English
                  </span>
                  <button onClick={() => setShowMath((v) => !v)} className="text-[10px] font-semibold text-cyan-300 hover:underline">
                    {showMath ? 'Hide math' : 'Show math'}
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-200 leading-relaxed">
                  {eveActive
                    ? 'Eve cannot copy an unknown photon! Guessing the wrong basis flips Bob’s answer 25% of the time on intercepted photons — exposing her immediately.'
                    : 'With no spy on the fiber, every time Alice and Bob choose the same basis they get the exact same bit (0% errors).'}
                </p>
                {showMath && (
                  <div className="pt-2 border-t border-indigo-500/20 font-mono text-[10px] text-cyan-200 space-y-0.5">
                    <div>QBER = p_eve × P(wrong basis) × P(flip)</div>
                    <div>QBER = {config.eveInterceptRate.toFixed(2)} × 0.5 × 0.5 = {stats.expectedQber.toFixed(3)}</div>
                    <div>Abort if QBER &gt; 11% (teaching threshold)</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {rightTab === 'table' && (
            <div className="flex flex-col gap-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Recent Transmissions (Newest First)
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 overflow-hidden">
                <table className="w-full text-[10.5px] font-mono">
                  <thead className="bg-slate-900 text-slate-400">
                    <tr>
                      <th className="py-1.5 px-2 text-left">#</th>
                      <th className="py-1.5 px-1 text-center">Alice</th>
                      <th className="py-1.5 px-1 text-center">Eve</th>
                      <th className="py-1.5 px-1 text-center">Bob</th>
                      <th className="py-1.5 px-2 text-right">Key</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {rounds.slice(-14).reverse().map((r) => (
                      <tr key={r.id} className={r.isError ? 'bg-rose-950/35' : r.basisMatched ? 'bg-emerald-950/20' : ''}>
                        <td className="py-1 px-2 text-slate-500">{r.id}</td>
                        <td className="py-1 px-1 text-center text-cyan-300">
                          {r.aliceBasis}{r.aliceBit} {polarizationSymbol(r.aliceBasis, r.aliceBit)}
                        </td>
                        <td className="py-1 px-1 text-center text-rose-300">
                          {r.eveIntercepted ? `${r.eveBasis}${r.eveWrongBasis ? '!' : ''}` : '—'}
                        </td>
                        <td className="py-1 px-1 text-center text-emerald-300">
                          {r.bobBasis}{r.bobBit}
                        </td>
                        <td className="py-1 px-2 text-right font-bold">
                          {r.isError ? (
                            <span className="text-rose-400">ERR</span>
                          ) : r.basisMatched ? (
                            <span className="text-emerald-400">KEEP</span>
                          ) : (
                            <span className="text-slate-600">drop</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {rounds.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500 font-sans">
                          Hit <strong>Send 1</strong> or <strong>+30</strong> to inspect rounds.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  Why Can’t Eve Just Copy It?
                </div>
                <p className="text-slate-300">
                  The <strong className="text-white">No-Cloning Theorem</strong> forbids copying an unknown quantum state. To read a photon, Eve must measure it — which permanently disturbs it whenever she picks the wrong basis!
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
                  Public Sifting ≠ Leaking the Key
                </div>
                <p className="text-slate-300">
                  After receiving the photons, Alice and Bob publicly announce <em>only their bases</em> (<code>+</code> or <code>×</code>), never the bit values. Matching rounds form their secret key.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  Real-World Impact (NQM / AQV)
                </div>
                <p className="text-slate-200">
                  Quantum Key Distribution is a core pillar of India’s <strong>National Quantum Mission</strong> and emerging quantum hubs like <strong>Amaravati Quantum Valley</strong> for unbreakable banking, defense, and grid communications.
                </p>
              </div>
            </div>
          )}

          {rightTab === 'code' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Here is the equivalent <strong>OpenQASM 3</strong> circuit for the most recent photon transmission:
              </p>
              <pre className="p-3 rounded-xl bg-[#050811] border border-slate-800 text-[10.5px] font-mono text-cyan-200 overflow-x-auto leading-relaxed max-h-[220px]">
                {qasmCode}
              </pre>
              <Link
                to="/experiments/double-slit"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-500/40 text-cyan-200 text-xs font-semibold"
              >
                <Waves size={14} /> Double-Slit 3D Wave Tank
              </Link>
              <Link
                to="/experiments/mach-zehnder"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
              >
                <Atom size={14} /> Mach–Zehnder 3D Lab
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
