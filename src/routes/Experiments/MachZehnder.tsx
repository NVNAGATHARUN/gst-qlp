import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Atom,
  BarChart3,
  CheckCircle2,
  Code2,
  Eye,
  Flame,
  Pause,
  Play,
  Radar,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
  XCircle,
  Zap,
} from 'lucide-react';
import MachZehnder3DWorkbench, {
  type MZCameraPreset,
  type MZInteractivePart,
  type MachZehnder3DHandle,
} from '../../components/virtual-lab/MachZehnder3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget, { type BlochStage } from '../../components/labs/BlochMomentWidget';
import StatevectorAmplitudeCard from '../../components/labs/StatevectorAmplitudeCard';
import {
  MZ_PRESETS,
  analyzeMachZehnder,
  computeFringeCurve,
  mzToOpenQASM3,
  samplePhoton,
  type BlockedArm,
  type MZConfig,
  type ViewMode,
} from '../../lib/labs/machZehnderEngine';
import { useSound, soundAtomFire, soundSpinUp, soundSpinDown } from '../../hooks/useSound';

type RightTab = 'fringe' | 'counts' | 'circuit';

function InterferenceFringeChart({
  config,
  currentD0,
  currentD1,
}: {
  config: MZConfig;
  currentD0: number;
  currentD1: number;
}) {
  const pts = useMemo(() => computeFringeCurve(config, 72), [config.bs2Present, config.blockedArm, config.whichWayStrength]);
  const W = 280;
  const H = 132;
  const PAD_L = 28;
  const PAD_R = 10;
  const PAD_T = 12;
  const PAD_B = 22;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;

  const toX = (phi: number) => PAD_L + (phi / 360) * innerW;
  const toY = (p: number) => PAD_T + (1 - p) * innerH;

  const pathD0 = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.phi).toFixed(1)} ${toY(p.d0).toFixed(1)}`).join(' ');
  const pathD1 = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.phi).toFixed(1)} ${toY(p.d1).toFixed(1)}`).join(' ');
  const markerX = toX(config.phaseDeg);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="Interference fringe curve">
      {/* Grid */}
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line
            x1={PAD_L}
            y1={toY(v)}
            x2={W - PAD_R}
            y2={toY(v)}
            stroke="rgba(148,163,184,0.16)"
            strokeDasharray={v === 0.5 ? '3 3' : undefined}
          />
          <text x={PAD_L - 5} y={toY(v) + 3} fill="#94a3b8" fontSize="8" textAnchor="end" fontFamily="monospace">
            {Math.round(v * 100)}
          </text>
        </g>
      ))}
      {[0, 90, 180, 270, 360].map((ang) => (
        <text key={ang} x={toX(ang)} y={H - 6} fill="#94a3b8" fontSize="8" textAnchor="middle" fontFamily="monospace">
          {ang}°
        </text>
      ))}

      {/* Curves */}
      <path d={pathD0} fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
      <path d={pathD1} fill="none" stroke="#fb7185" strokeWidth="2.2" strokeLinecap="round" />

      {/* Current φ indicator */}
      <line
        x1={markerX}
        y1={PAD_T}
        x2={markerX}
        y2={H - PAD_B}
        stroke="#fbbf24"
        strokeWidth="1.3"
        strokeDasharray="3 2"
      />
      <circle cx={markerX} cy={toY(currentD0)} r="4" fill="#22d3ee" stroke="#070b15" strokeWidth="1.5" />
      <circle cx={markerX} cy={toY(currentD1)} r="4" fill="#fb7185" stroke="#070b15" strokeWidth="1.5" />
    </svg>
  );
}

export default function MachZehnder() {
  const benchRef = useRef<MachZehnder3DHandle>(null);
  const streamRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sweepRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [activePresetId, setActivePresetId] = useState<string>('constructive');
  const [config, setConfig] = useState<MZConfig>(() => ({ ...MZ_PRESETS[0].config }));
  const [blochStage, setBlochStage] = useState(2);
  const [viewMode, setViewMode] = useState<ViewMode>('wave');
  const [selectedPart, setSelectedPart] = useState<MZInteractivePart | null>('phase');
  const [cameraPreset, setCameraPreset] = useState<MZCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('fringe');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const { play } = useSound(soundEnabled);

  const [counts, setCounts] = useState({ d0: 0, d1: 0, blocked: 0, sensorClicks: 0 });
  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const activePreset = useMemo(
    () => MZ_PRESETS.find((p) => p.id === activePresetId) ?? MZ_PRESETS[0],
    [activePresetId]
  );

  const analysis = useMemo(() => analyzeMachZehnder(config), [config]);
  const qasmCode = useMemo(() => mzToOpenQASM3(config), [config]);

  const stopAllTimers = useCallback(() => {
    if (streamRef.current) {
      clearInterval(streamRef.current);
      streamRef.current = null;
    }
    setStreaming(false);
  }, []);

  const stopSweep = useCallback(() => {
    if (sweepRef.current) {
      clearInterval(sweepRef.current);
      sweepRef.current = null;
    }
    setSweeping(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) clearInterval(streamRef.current);
      if (sweepRef.current) clearInterval(sweepRef.current);
    };
  }, []);

  const resetCounts = useCallback(() => {
    setCounts({ d0: 0, d1: 0, blocked: 0, sensorClicks: 0 });
  }, []);

  const firePhoton = useCallback(() => {
    const sample = samplePhoton(config);
    benchRef.current?.spawnPhoton(sample);
    play(soundAtomFire);
  }, [config, play]);

  const fireBurst = useCallback(
    (n: number) => {
      if (viewMode !== 'photon') setViewMode('photon');
      let fired = 0;
      const timer = setInterval(() => {
        benchRef.current?.spawnPhoton(samplePhoton(config));
        fired += 1;
        if (fired >= n) clearInterval(timer);
      }, 65);
    },
    [config, viewMode]
  );

  const toggleStream = useCallback(() => {
    if (streaming) {
      stopAllTimers();
      return;
    }
    if (viewMode !== 'photon') setViewMode('photon');
    setStreaming(true);
    benchRef.current?.spawnPhoton(samplePhoton(config));
    streamRef.current = setInterval(() => {
      benchRef.current?.spawnPhoton(samplePhoton(config));
    }, 340);
  }, [streaming, stopAllTimers, viewMode, config]);

  const toggleSweep = useCallback(() => {
    if (sweeping) {
      stopSweep();
      return;
    }
    stopAllTimers();
    setSweeping(true);
    sweepRef.current = setInterval(() => {
      setConfig((prev) => ({ ...prev, phaseDeg: (prev.phaseDeg + 4) % 360 }));
    }, 45);
  }, [sweeping, stopSweep, stopAllTimers]);

  const handlePhotonDetect = useCallback(
    (detector: 'D0' | 'D1' | 'blocked', sensorClicked: boolean) => {
      setCounts((prev) => ({
        d0: prev.d0 + (detector === 'D0' ? 1 : 0),
        d1: prev.d1 + (detector === 'D1' ? 1 : 0),
        blocked: prev.blocked + (detector === 'blocked' ? 1 : 0),
        sensorClicks: prev.sensorClicks + (sensorClicked ? 1 : 0),
      }));
      if (detector === 'D0') play(soundSpinUp);
      else if (detector === 'D1') play(soundSpinDown);
    },
    [play]
  );

  const updateConfig = useCallback(
    (patch: Partial<MZConfig>) => {
      stopAllTimers();
      setConfig((prev) => ({ ...prev, ...patch }));
      resetCounts();
    },
    [stopAllTimers, resetCounts]
  );

  const applyPreset = (presetId: string) => {
    const preset = MZ_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    stopAllTimers();
    stopSweep();
    setActivePresetId(preset.id);
    setConfig({ ...preset.config });
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    resetCounts();
  };

  // Direct 3D clicking on physical optics parts!
  const handlePartClick = useCallback(
    (part: MZInteractivePart) => {
      setSelectedPart(part);
      if (part === 'bs2') {
        stopAllTimers();
        setConfig((prev) => ({ ...prev, bs2Present: !prev.bs2Present }));
        resetCounts();
      } else if (part === 'which-way') {
        stopAllTimers();
        setConfig((prev) => ({ ...prev, whichWayStrength: prev.whichWayStrength > 0.5 ? 0 : 1 }));
        resetCounts();
      } else if (part === 'shutter-upper') {
        stopAllTimers();
        setConfig((prev) => ({ ...prev, blockedArm: prev.blockedArm === 'upper' ? 'none' : 'upper' }));
        resetCounts();
      } else if (part === 'shutter-lower') {
        stopAllTimers();
        setConfig((prev) => ({ ...prev, blockedArm: prev.blockedArm === 'lower' ? 'none' : 'lower' }));
        resetCounts();
      } else if (part === 'phase') {
        setRightTab('fringe');
      }
    },
    [stopAllTimers, resetCounts]
  );

  const handleCamera = (preset: MZCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

  const totalDetected = counts.d0 + counts.d1;
  const expD0Pct = totalDetected > 0 ? Math.round((counts.d0 / totalDetected) * 100) : 0;
  const expD1Pct = totalDetected > 0 ? 100 - expD0Pct : 0;
  const theoryD0Pct = Math.round(analysis.pD0GivenDetected * 100);
  const theoryD1Pct = 100 - theoryD0Pct;

  return (
    <div data-lab-root="true" className="min-h-[calc(100vh-76px)] bg-[#060a13] text-slate-100 flex flex-col">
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
              <Waves size={11} /> 3D Optics Lab
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Mach–Zehnder Interferometer
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {MZ_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                activePresetId === p.id
                  ? 'bg-cyan-600/90 border-cyan-300 text-white shadow-sm'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Firing Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              if (viewMode !== 'photon') setViewMode('photon');
              firePhoton();
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
          >
            <Flame size={13} /> Fire Photon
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
            onClick={() => fireBurst(20)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/40 text-indigo-200 text-xs font-semibold"
          >
            <Zap size={13} /> +20
          </button>
          <button
            onClick={resetCounts}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Reset detector counters"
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
            labTitle="Mach–Zehnder 3D Interferometer"
            labSubtitle="Wave-particle duality, relative phase shift φ & which-way decoherence"
            getShareParams={() => ({
              preset: activePresetId,
              phase: config.phaseDeg,
              sensor: config.whichWayStrength,
              view: viewMode,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const phase = sp.get('phase');
              const sensor = sp.get('sensor');
              if (phase !== null || sensor !== null) {
                setConfig((prev) => ({
                  ...prev,
                  ...(phase !== null && Number.isFinite(Number(phase)) ? { phaseDeg: Number(phase) } : {}),
                  ...(sensor !== null && Number.isFinite(Number(sensor)) ? { whichWayStrength: Math.max(0, Math.min(1, Number(sensor))) } : {}),
                }));
              }
              const v = sp.get('view');
              if (v === 'wave' || v === 'beam' || v === 'photon') setViewMode(v);
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Phase Shift (φ)', value: `${config.phaseDeg}°` },
                { label: 'Which-Way Sensor', value: `${Math.round(config.whichWayStrength * 100)}%` },
                { label: 'View Mode', value: viewMode },
              ],
              results: [
                { label: 'P(Detector D0)', value: `${(analysis.pD0 * 100).toFixed(1)}%` },
                { label: 'P(Detector D1)', value: `${(analysis.pD1 * 100).toFixed(1)}%` },
                { label: 'P(Blocked)', value: `${(analysis.pBlocked * 100).toFixed(1)}%` },
                { label: 'P(D0 | Detected)', value: `${(analysis.pD0GivenDetected * 100).toFixed(1)}%` },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[260px_1fr_320px] gap-3 p-3 min-h-0">
        {/* LEFT: Interactive Optical Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          {/* View Mode Selector */}
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
              Visualization Mode
            </span>
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              {(
                [
                  { id: 'wave', label: '3D Waves' },
                  { id: 'beam', label: 'Laser' },
                  { id: 'photon', label: 'Photons' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setViewMode(m.id)}
                  className={`py-1.5 rounded-lg text-[10.5px] font-bold transition-colors ${
                    viewMode === m.id ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Phase Shifter φ dial */}
          <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-300">Phase Shifter (φ)</span>
              <span className="font-mono text-sm font-bold text-white">{Math.round(config.phaseDeg)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={2}
              value={config.phaseDeg}
              onChange={(e) => {
                stopSweep();
                setSelectedPart('phase');
                updateConfig({ phaseDeg: Number(e.target.value) });
              }}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="grid grid-cols-4 gap-1">
              {[0, 90, 180, 270].map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    stopSweep();
                    setSelectedPart('phase');
                    updateConfig({ phaseDeg: v });
                  }}
                  className={`py-1 rounded text-[10px] font-bold border transition-colors ${
                    Math.round(config.phaseDeg) === v
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {v}°
                </button>
              ))}
            </div>
            <button
              onClick={toggleSweep}
              className={`w-full py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                sweeping
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {sweeping ? 'Pause Auto-Sweep φ' : 'Auto-Sweep φ (0° → 360°)'}
            </button>
          </div>

          {/* BS2 Toggle */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-100">2nd Beam Splitter (BS2)</span>
              <span className={`text-[10px] font-bold ${config.bs2Present ? 'text-cyan-400' : 'text-rose-400'}`}>
                {config.bs2Present ? 'IN' : 'OUT'}
              </span>
            </div>
            <button
              onClick={() => {
                setSelectedPart('bs2');
                updateConfig({ bs2Present: !config.bs2Present });
              }}
              className={`w-full py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                config.bs2Present
                  ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200 hover:bg-cyan-500/25'
                  : 'bg-rose-500/15 border-rose-400/60 text-rose-200 hover:bg-rose-500/25'
              }`}
            >
              {config.bs2Present ? 'Remove BS2 (Stop Recombining)' : 'Insert BS2 (Enable Interference)'}
            </button>
          </div>

          {/* Which-Way Path Sensor (Continuous Decoherence!) */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-100">
                <Radar size={12} className="text-amber-400" /> Which-Way Sensor
              </span>
              <span className="font-mono text-[10.5px] font-bold text-amber-300">
                {Math.round(config.whichWayStrength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={config.whichWayStrength}
              onChange={(e) => {
                setSelectedPart('which-way');
                updateConfig({ whichWayStrength: Number(e.target.value) });
              }}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="grid grid-cols-3 gap-1">
              {[
                { label: 'Off', v: 0 },
                { label: 'Weak 50%', v: 0.5 },
                { label: 'Full 100%', v: 1 },
              ].map((s) => (
                <button
                  key={s.v}
                  onClick={() => {
                    setSelectedPart('which-way');
                    updateConfig({ whichWayStrength: s.v });
                  }}
                  className={`py-1 rounded text-[10px] font-bold border ${
                    Math.abs(config.whichWayStrength - s.v) < 0.04
                      ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Arm Blocker Shutters */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
            <span className="block text-[11px] font-bold text-slate-100">Mechanical Beam Shutters</span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'none', label: 'Both Open' },
                  { id: 'upper', label: 'Block Top' },
                  { id: 'lower', label: 'Block Low' },
                ] as Array<{ id: BlockedArm; label: string }>
              ).map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    setSelectedPart(b.id === 'upper' ? 'shutter-upper' : b.id === 'lower' ? 'shutter-lower' : null);
                    updateConfig({ blockedArm: b.id });
                  }}
                  className={`py-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                    config.blockedArm === b.id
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
          </div>

          <div className="mt-auto pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>Graphics quality</span>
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

        {/* CENTER: Photorealistic 3D Quantum Optics Bench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <MachZehnder3DWorkbench
              ref={benchRef}
              config={config}
              analysis={analysis}
              viewMode={viewMode}
              selectedPart={selectedPart}
              onPartClick={handlePartClick}
              onPhotonDetect={handlePhotonDetect}
              lowGraphics={lowGraphics}
            />

            {/* Floating Live Regime Status */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl px-3 py-1.5 text-[11px]">
                <Sparkles size={13} className={analysis.isInterfering ? 'text-cyan-300' : 'text-amber-400'} />
                <span className="font-bold text-white">{analysis.regimeLabel}</span>
                <span className="text-slate-500">|</span>
                <span className="font-mono text-cyan-300 font-bold">D0 {Math.round(analysis.pD0 * 100)}%</span>
                <span className="font-mono text-rose-300 font-bold">D1 {Math.round(analysis.pD1 * 100)}%</span>
              </div>

              {/* Camera Presets */}
              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'top', 'front', 'phase'] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => handleCamera(v)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                      cameraPreset === v ? 'bg-cyan-500/25 text-cyan-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 pointer-events-none bg-slate-950/75 backdrop-blur-sm border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] text-slate-300">
              Click <strong>BS2</strong>, <strong>Path Sensor</strong>, or <strong>Shutters</strong> directly in 3D · Drag to orbit
            </div>
          </div>

          {/* Predict Before Observing Strip */}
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
                          if (totalDetected === 0) fireBurst(16);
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
                  <strong className="text-cyan-300">Why it happens:</strong> {activePreset.prediction.reveal}
                </div>
              )}
            </section>
          )}
        </main>

        {/* RIGHT: Live Fringe Curve, Counts & Circuit Bridge */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3 overflow-y-auto">
          <div className="grid grid-cols-3 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: 'fringe', label: 'Fringe', icon: Activity },
                { id: 'counts', label: 'Counts', icon: BarChart3 },
                { id: 'circuit', label: 'Circuit', icon: Code2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setRightTab(tab.id)}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    rightTab === tab.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon size={12} /> {tab.label}
                </button>
              );
            })}
          </div>

          {rightTab === 'fringe' && (
            <div className="flex flex-col gap-3">
              {(() => {
                const bs2ThetaDeg = (Math.acos(Math.max(-1, Math.min(1, 2 * analysis.pD0 - 1))) * 180) / Math.PI;
                const mzStages: BlochStage[] = [
                  {
                    id: 'laser',
                    label: 'Laser',
                    position: 'Pos 1 · Input',
                    thetaDeg: 0,
                    phiDeg: 0,
                    purity: 1,
                    stateLabel: '|0⟩ (Upper path)',
                    accentColor: '#38bdf8',
                    explanation: 'Single photon enters exclusively on the upper arm — north pole |0⟩.',
                  },
                  {
                    id: 'bs1',
                    label: 'BS1',
                    position: 'Pos 2 · 50:50',
                    thetaDeg: 90,
                    phiDeg: 0,
                    purity: 1,
                    stateLabel: '(|0⟩ + |1⟩) / √2',
                    accentColor: '#818cf8',
                    explanation: 'First beam splitter acts like a Hadamard gate, tipping the state onto the equator.',
                  },
                  {
                    id: 'phase',
                    label: 'Phase φ',
                    position: `Pos 3 · φ=${Math.round(config.phaseDeg)}°`,
                    thetaDeg: 90,
                    phiDeg: config.phaseDeg,
                    purity: config.blockedArm !== 'none' ? 0 : Math.min(1, 2 * analysis.coherence),
                    stateLabel: `(|0⟩ + exp(i·${Math.round(config.phaseDeg)}°)|1⟩) / √2`,
                    accentColor: '#22d3ee',
                    explanation:
                      config.blockedArm !== 'none' || 2 * analysis.coherence < 0.25
                        ? 'Which-way measurement collapses equatorial coherence — vector shrinks toward the center!'
                        : 'Phase shifter rotates the Bloch arrow around the equator without changing arm probabilities.',
                  },
                  {
                    id: 'bs2',
                    label: 'BS2',
                    position: 'Pos 4 · Detect',
                    thetaDeg: bs2ThetaDeg,
                    phiDeg: 0,
                    purity: config.bs2Present ? 1 : 0.25,
                    stateLabel: `D0 ${(analysis.pD0 * 100).toFixed(0)}% · D1 ${(analysis.pD1 * 100).toFixed(0)}%`,
                    accentColor: '#34d399',
                    explanation: config.bs2Present
                      ? 'Second beam splitter converts equatorial phase φ into measurable D0 vs D1 interference!'
                      : 'With BS2 removed, paths never recombine — 50/50 random clicks with zero interference.',
                  },
                ];
                return (
                  <BlochMomentWidget
                    compact
                    title="Path Bloch Moment"
                    stages={mzStages}
                    activeStageIndex={blochStage}
                    onSelectStage={setBlochStage}
                  />
                );
              })()}
              {(() => {
                const phiRad = (config.phaseDeg * Math.PI) / 180;
                const invSqrt2 = 1 / Math.SQRT2;
                // Output amplitudes after BS2 for pure state (1/2)[(1 + e^{iφ})|D0⟩ + (1 - e^{iφ})|D1⟩]
                const d0Re = config.bs2Present ? 0.5 * (1 + Math.cos(phiRad)) : invSqrt2;
                const d0Im = config.bs2Present ? 0.5 * Math.sin(phiRad) : 0;
                const d1Re = config.bs2Present ? 0.5 * (1 - Math.cos(phiRad)) : invSqrt2 * Math.cos(phiRad);
                const d1Im = config.bs2Present ? -0.5 * Math.sin(phiRad) : invSqrt2 * Math.sin(phiRad);
                return (
                  <StatevectorAmplitudeCard
                    title={config.bs2Present ? 'Output Amplitudes (After BS2)' : 'Arm Amplitudes (No BS2)'}
                    subtitle={`Ideal coherent path state at φ = ${Math.round(config.phaseDeg)}°`}
                    accentColor="#22d3ee"
                    entries={[
                      { ket: config.bs2Present ? '|D0⟩' : '|Arm 0⟩', re: d0Re, im: d0Im, highlight: true },
                      { ket: config.bs2Present ? '|D1⟩' : '|Arm 1⟩', re: d1Re, im: d1Im, highlight: false },
                    ]}
                  />
                );
              })()}
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Probability vs Phase (φ)
                  </span>
                  <div className="flex items-center gap-2 text-[9.5px] font-bold">
                    <span className="text-cyan-300">● D0</span>
                    <span className="text-rose-300">● D1</span>
                  </div>
                </div>
                <InterferenceFringeChart config={config} currentD0={analysis.pD0} currentD1={analysis.pD1} />
                <p className="text-[10px] text-slate-400 text-center mt-1">
                  Watch the curves flatten when you turn on the Path Sensor or remove BS2!
                </p>
              </div>

              {/* Quantum Coherence Telemetry */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-sm font-mono font-bold text-cyan-300">{Math.round(analysis.visibility * 100)}%</div>
                  <div className="text-[9.5px] text-slate-400">Visibility V</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-sm font-mono font-bold text-amber-300">{analysis.coherence.toFixed(2)}</div>
                  <div className="text-[9.5px] text-slate-400">|ρ₀₁| Link</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-sm font-mono font-bold text-emerald-300">{analysis.purity.toFixed(2)}</div>
                  <div className="text-[9.5px] text-slate-400">Purity</div>
                </div>
              </div>

              {/* Plain English + Progressive Math Toggle */}
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    <Eye size={11} /> Plain English
                  </span>
                  <button
                    onClick={() => setShowMath((v) => !v)}
                    className="text-[10px] font-semibold text-cyan-300 hover:underline"
                  >
                    {showMath ? 'Hide math' : 'Show math'}
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-200 leading-relaxed">{analysis.explanation}</p>
                {showMath && (
                  <div className="mt-2 pt-2 border-t border-indigo-500/20 font-mono text-[10.5px] text-cyan-200 space-y-1">
                    <div>P(D0) = ½ (1 + V·cos φ) = {analysis.pD0.toFixed(3)}</div>
                    <div>P(D1) = ½ (1 − V·cos φ) = {analysis.pD1.toFixed(3)}</div>
                    <div>V = 1 − sensor = {analysis.visibility.toFixed(2)}</div>
                    <div>Circuit: H · Rz({Math.round(config.phaseDeg)}°) · {config.bs2Present ? 'H' : 'I'}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {rightTab === 'counts' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-xl font-mono font-bold text-cyan-300">{counts.d0}</div>
                  <div className="text-[10px] text-slate-400">Detector D0 Clicks</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-xl font-mono font-bold text-rose-300">{counts.d1}</div>
                  <div className="text-[10px] text-slate-400">Detector D1 Clicks</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-amber-300">{counts.sensorClicks}</div>
                  <div className="text-[10px] text-slate-400">Sensor Peeks</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-slate-300">{counts.blocked}</div>
                  <div className="text-[10px] text-slate-400">Shutter Blocked</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Measured vs Theory</span>
                  <span className="font-mono text-slate-300">n = {totalDetected}</span>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-cyan-300 font-semibold">D0 (Constructive at 0°)</span>
                    <span className="font-mono text-slate-200">
                      {totalDetected > 0 ? `${expD0Pct}%` : '—'}{' '}
                      <span className="text-slate-500">({theoryD0Pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden relative">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-300"
                      style={{ width: `${totalDetected > 0 ? expD0Pct : 0}%` }}
                    />
                    <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${theoryD0Pct}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-rose-300 font-semibold">D1 (Constructive at 180°)</span>
                    <span className="font-mono text-slate-200">
                      {totalDetected > 0 ? `${expD1Pct}%` : '—'}{' '}
                      <span className="text-slate-500">({theoryD1Pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden relative">
                    <div
                      className="h-full bg-rose-400 transition-all duration-300"
                      style={{ width: `${totalDetected > 0 ? expD1Pct : 0}%` }}
                    />
                    <div className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${theoryD1Pct}%` }} />
                  </div>
                </div>
              </div>

              <button
                onClick={() => fireBurst(20)}
                className="w-full py-2 rounded-xl bg-cyan-600/90 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
              >
                Fire 20 Single Photons
              </button>
            </div>
          )}

          {rightTab === 'circuit' && (
            <div className="flex flex-col gap-3">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                This entire optical table is the exact physical twin of the single-qubit circuit{' '}
                <strong className="text-cyan-300">H → Rz(φ) → H</strong>! Slide φ to 180° to recreate a{' '}
                <strong className="text-amber-300">Z gate phase flip</strong>.
              </p>
              <pre className="p-3 rounded-xl bg-[#050811] border border-slate-800 text-[10.5px] font-mono text-cyan-200 overflow-x-auto leading-relaxed max-h-[260px]">
                {qasmCode}
              </pre>
              <Link
                to="/labs/studio"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
              >
                <Code2 size={14} /> Open in Circuit Studio
              </Link>
              <Link
                to="/experiments/stern-gerlach"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                <Atom size={14} /> Try 3D Stern–Gerlach Lab
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
