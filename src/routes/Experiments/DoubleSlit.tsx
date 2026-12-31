import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Atom,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Code2,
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
import DoubleSlit3DWorkbench, {
  type DSCameraPreset,
  type DSInteractivePart,
  type DoubleSlit3DHandle,
} from '../../components/virtual-lab/DoubleSlit3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import BlochMomentWidget from '../../components/labs/BlochMomentWidget';
import {
  DS_PRESETS,
  analyzeDoubleSlit,
  computeIntensityCurve,
  sampleScreenHit,
  type DSConfig,
  type DSMode,
  type ScreenHitSample,
  type SlitOpenMode,
} from '../../lib/labs/doubleSlitEngine';
import { useSound, soundAtomFire, soundSpinUp } from '../../hooks/useSound';

type RightTab = 'pattern' | 'counts' | 'learn' | 'link';
const BINS = 48;

/** Live SVG overlaying Measured Histogram + Exact Quantum Curve + Classical Sum (L+R). */
function InterferencePatternGraph({
  config,
  colorHex,
  bins,
  totalHits,
  showClassicalSum,
}: {
  config: DSConfig;
  colorHex: string;
  bins: number[];
  totalHits: number;
  showClassicalSum: boolean;
}) {
  const curve = useMemo(() => computeIntensityCurve(config, 101), [config]);
  const W = 280;
  const H = 148;
  const PL = 22;
  const PR = 10;
  const PT = 14;
  const PB = 22;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const toX = (yNorm: number) => PL + ((yNorm + 1) / 2) * iw;
  const toY = (v: number) => PT + (1 - Math.max(0, Math.min(1, v))) * ih;

  const maxBin = Math.max(1, ...bins);
  const bw = iw / BINS;

  const quantumPath = curve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.y).toFixed(1)} ${toY(p.intensity).toFixed(1)}`)
    .join(' ');
  const sumPath = curve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.y).toFixed(1)} ${toY(p.classicalSum).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" aria-label="Double-slit intensity graph">
      {[0, 0.5, 1].map((v) => (
        <line
          key={v}
          x1={PL}
          y1={toY(v)}
          x2={W - PR}
          y2={toY(v)}
          stroke="rgba(148,163,184,0.14)"
          strokeDasharray={v === 0.5 ? '3 3' : undefined}
        />
      ))}
      <line x1={toX(0)} y1={PT} x2={toX(0)} y2={H - PB} stroke="rgba(148,163,184,0.22)" />

      {/* Measured Histogram Bars */}
      {totalHits > 0 &&
        bins.map((count, i) => {
          const h = (count / maxBin) * ih * 0.92;
          return h > 0.5 ? (
            <rect
              key={i}
              x={PL + i * bw}
              y={H - PB - h}
              width={Math.max(1.5, bw - 0.8)}
              height={h}
              fill={colorHex}
              opacity={0.38}
              rx={0.8}
            />
          ) : null;
        })}

      {/* Classical Incoherent Sum (Left + Right) reference dashed line */}
      {showClassicalSum && config.mode !== 'classical-bullets' && config.slitMode === 'both' && (
        <path
          d={sumPath}
          fill="none"
          stroke="#94a3b8"
          strokeWidth="1.4"
          strokeDasharray="4 3"
          opacity={0.85}
        />
      )}

      {/* Exact Theoretical Curve */}
      <path d={quantumPath} fill="none" stroke={colorHex} strokeWidth="2.2" strokeLinecap="round" />

      <text x={toX(-1)} y={H - 6} fill="#94a3b8" fontSize="7.5" textAnchor="start" fontFamily="monospace">
        Left
      </text>
      <text x={toX(0)} y={H - 6} fill="#94a3b8" fontSize="7.5" textAnchor="middle" fontFamily="monospace">
        0
      </text>
      <text x={toX(1)} y={H - 6} fill="#94a3b8" fontSize="7.5" textAnchor="end" fontFamily="monospace">
        Right
      </text>
    </svg>
  );
}

export default function DoubleSlit() {
  const benchRef = useRef<DoubleSlit3DHandle>(null);
  const streamRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [activePresetId, setActivePresetId] = useState<string>('quantum-build');
  const [config, setConfig] = useState<DSConfig>(() => ({ ...DS_PRESETS[0].config }));
  const [showWavePlane, setShowWavePlane] = useState(true);
  const [showClassicalSum, setShowClassicalSum] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<DSCameraPreset>('iso');
  const [rightTab, setRightTab] = useState<RightTab>('pattern');
  const [showMath, setShowMath] = useState(false);
  const [lowGraphics, setLowGraphics] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const { play } = useSound(soundEnabled);

  const [bins, setBins] = useState<number[]>(() => new Array(BINS).fill(0));
  const [stats, setStats] = useState({ total: 0, leftClicks: 0, rightClicks: 0 });
  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const activePreset = useMemo(
    () => DS_PRESETS.find((p) => p.id === activePresetId) ?? DS_PRESETS[0],
    [activePresetId]
  );

  const analysis = useMemo(() => analyzeDoubleSlit(config), [config]);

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

  const clearAll = useCallback(() => {
    setBins(new Array(BINS).fill(0));
    setStats({ total: 0, leftClicks: 0, rightClicks: 0 });
    benchRef.current?.clearScreen();
  }, []);

  const recordSample = useCallback((sample: ScreenHitSample) => {
    const idx = Math.max(0, Math.min(BINS - 1, Math.floor(((sample.yNorm + 1) / 2) * BINS)));
    setBins((prev) => {
      const copy = prev.slice();
      copy[idx] += 1;
      return copy;
    });
    setStats((prev) => ({
      total: prev.total + 1,
      leftClicks: prev.leftClicks + (sample.detectedAtSlit && sample.slit === 'left' ? 1 : 0),
      rightClicks: prev.rightClicks + (sample.detectedAtSlit && sample.slit === 'right' ? 1 : 0),
    }));
  }, []);

  const fireOne = useCallback(() => {
    if (config.mode === 'waves') return;
    benchRef.current?.spawnParticle(sampleScreenHit(config));
    play(soundAtomFire);
  }, [config, play]);

  const stampBurst = useCallback(
    (count: number) => {
      const samples: ScreenHitSample[] = [];
      const nextBins = bins.slice();
      let lc = 0;
      let rc = 0;
      for (let i = 0; i < count; i++) {
        const s = sampleScreenHit(config);
        samples.push(s);
        const idx = Math.max(0, Math.min(BINS - 1, Math.floor(((s.yNorm + 1) / 2) * BINS)));
        nextBins[idx] += 1;
        if (s.detectedAtSlit) {
          if (s.slit === 'left') lc += 1;
          else rc += 1;
        }
      }
      // Also fire 8 visible flying particles for tactile kinetic feel!
      samples.slice(0, 8).forEach((s, i) => {
        setTimeout(() => benchRef.current?.spawnParticle(s), i * 55);
      });
      benchRef.current?.stampInstantHits(samples.slice(8));
      setBins(nextBins);
      setStats((prev) => ({
        total: prev.total + count,
        leftClicks: prev.leftClicks + lc,
        rightClicks: prev.rightClicks + rc,
      }));
    },
    [config, bins]
  );

  const toggleStream = useCallback(() => {
    if (streaming) {
      stopStream();
      return;
    }
    if (config.mode === 'waves') {
      setConfig((prev) => ({ ...prev, mode: 'quantum-particles' }));
    }
    setStreaming(true);
    streamRef.current = setInterval(() => {
      benchRef.current?.spawnParticle(sampleScreenHit(config));
    }, 115);
  }, [streaming, stopStream, config]);

  const handleLand = useCallback(
    (sample: ScreenHitSample) => {
      recordSample(sample);
      if (Math.random() < 0.35) play(soundSpinUp);
    },
    [recordSample, play]
  );

  const updateConfig = useCallback(
    (patch: Partial<DSConfig>) => {
      stopStream();
      setConfig((prev) => ({ ...prev, ...patch }));
      clearAll();
    },
    [stopStream, clearAll]
  );

  const applyPreset = (id: string) => {
    const preset = DS_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    stopStream();
    setActivePresetId(preset.id);
    setConfig({ ...preset.config });
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    setTimeout(() => {
      setBins(new Array(BINS).fill(0));
      setStats({ total: 0, leftClicks: 0, rightClicks: 0 });
      benchRef.current?.clearScreen();
    }, 0);
  };

  // Direct 3D clicking on physical slits & laser detector!
  const handlePartClick = useCallback(
    (part: DSInteractivePart) => {
      stopStream();
      if (part === 'sensor') {
        setConfig((prev) => ({
          ...prev,
          mode: 'quantum-particles',
          detectorStrength: prev.detectorStrength > 0.5 ? 0 : 1,
        }));
      } else if (part === 'slit-left') {
        setConfig((prev) => ({
          ...prev,
          slitMode: prev.slitMode === 'right' ? 'both' : 'right',
        }));
      } else if (part === 'slit-right') {
        setConfig((prev) => ({
          ...prev,
          slitMode: prev.slitMode === 'left' ? 'both' : 'left',
        }));
      }
      clearAll();
    },
    [stopStream, clearAll]
  );

  const handleCamera = (preset: DSCameraPreset) => {
    setCameraPreset(preset);
    benchRef.current?.setCameraPreset(preset);
  };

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
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider"
              style={{
                borderColor: `${analysis.colorHex}66`,
                backgroundColor: `${analysis.colorHex}20`,
                color: analysis.colorHex,
              }}
            >
              <Waves size={11} /> 3D Wave Tank
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Double-Slit Quantum Interference
            </h1>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DS_PRESETS.map((p) => (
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
            onClick={fireOne}
            disabled={config.mode === 'waves'}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold"
          >
            <Flame size={13} /> Fire 1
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
            onClick={() => stampBurst(150)}
            disabled={config.mode === 'waves'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-950/90 hover:bg-indigo-900 disabled:opacity-40 border border-indigo-500/40 text-indigo-200 text-xs font-semibold"
          >
            <Zap size={13} /> +150
          </button>
          <button
            onClick={() => stampBurst(500)}
            disabled={config.mode === 'waves'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-950/90 hover:bg-violet-900 disabled:opacity-40 border border-violet-500/40 text-violet-200 text-xs font-semibold"
          >
            +500
          </button>
          <button
            onClick={clearAll}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title="Clear detector screen"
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
            labTitle="Double-Slit 3D Quantum Wave Tank"
            labSubtitle="Huygens wave interference, visible spectrum wavelength & which-slit observation"
            getShareParams={() => ({
              preset: activePresetId,
              mode: config.mode,
              slit: config.slitMode,
              lambda: config.wavelengthNm,
              det: config.detectorStrength,
            })}
            onRestoreParams={(sp) => {
              const p = sp.get('preset');
              if (p) applyPreset(p);
              const lam = sp.get('lambda');
              const det = sp.get('det');
              const slit = sp.get('slit');
              if (lam !== null || det !== null || slit !== null) {
                setConfig((prev) => ({
                  ...prev,
                  ...(lam !== null && Number.isFinite(Number(lam)) ? { wavelengthNm: Math.max(400, Math.min(680, Number(lam))) } : {}),
                  ...(det !== null && Number.isFinite(Number(det)) ? { detectorStrength: Math.max(0, Math.min(1, Number(det))) } : {}),
                  ...(slit === 'both' || slit === 'left' || slit === 'right' ? { slitMode: slit } : {}),
                }));
              }
            }}
            getReportData={() => ({
              params: [
                { label: 'Preset', value: activePresetId },
                { label: 'Mode', value: config.mode },
                { label: 'Open Slits', value: config.slitMode },
                { label: 'Wavelength (λ)', value: `${config.wavelengthNm} nm` },
                { label: 'Slit Separation', value: `${config.slitSeparation.toFixed(2)} µm` },
                { label: 'Which-Slit Sensor', value: `${Math.round(config.detectorStrength * 100)}%` },
              ],
              results: [
                { label: 'Fringe Visibility (V)', value: `${Math.round(analysis.visibility * 100)}%` },
                { label: 'Interfering?', value: analysis.isInterfering ? 'Yes' : 'No' },
                { label: 'Regime', value: analysis.regimeLabel },
                { label: 'Fringe Spacing', value: analysis.fringeSpacing.toFixed(2) },
              ],
            })}
          />
        </div>
      </header>

      {/* ── Main 3-Column Tinkercad Workbench ── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[260px_1fr_326px] gap-3 p-3 min-h-0">
        {/* LEFT: Interactive Wave & Slit Controls */}
        <aside className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5 flex flex-col gap-3.5 overflow-y-auto">
          {/* Experiment Mode */}
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Source Mode
            </span>
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              {(
                [
                  { id: 'classical-bullets', label: 'Bullets' },
                  { id: 'waves', label: 'Waves' },
                  { id: 'quantum-particles', label: 'Quantum' },
                ] as Array<{ id: DSMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateConfig({ mode: m.id })}
                  className={`py-1.5 rounded-lg text-[10.5px] font-bold transition-colors ${
                    config.mode === m.id ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {config.mode === 'quantum-particles' && (
              <div className="grid grid-cols-2 gap-1 mt-1.5">
                {(['electrons', 'photons'] as const).map((kind) => (
                  <button
                    key={kind}
                    onClick={() => updateConfig({ particleKind: kind })}
                    className={`py-1 rounded-lg text-[10px] font-semibold border capitalize ${
                      config.particleKind === kind
                        ? 'bg-slate-800 border-cyan-500/50 text-cyan-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {kind}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Slit Gate Shutters */}
          <div className="pt-2.5 border-t border-slate-800/80">
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Slit Openings
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'both', label: 'Both Open' },
                  { id: 'left', label: 'Left Only' },
                  { id: 'right', label: 'Right Only' },
                ] as Array<{ id: SlitOpenMode; label: string }>
              ).map((s) => (
                <button
                  key={s.id}
                  onClick={() => updateConfig({ slitMode: s.id })}
                  className={`py-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                    config.slitMode === s.id
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Geometry Sliders (move real 3D aluminum jaws!) */}
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Slit Separation (d)</span>
                <span className="font-mono font-bold text-cyan-300">{config.slitSeparation.toFixed(1)} µm</span>
              </div>
              <input
                type="range"
                min={1.4}
                max={4.6}
                step={0.1}
                value={config.slitSeparation}
                onChange={(e) => updateConfig({ slitSeparation: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Slit Width (a)</span>
                <span className="font-mono font-bold text-cyan-300">{config.slitWidth.toFixed(2)} µm</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.2}
                step={0.05}
                value={config.slitWidth}
                onChange={(e) => updateConfig({ slitWidth: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between items-center text-[11px] mb-1">
                <span className="font-semibold text-slate-200">Wavelength (λ)</span>
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-white">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: analysis.colorHex }} />
                  {Math.round(config.wavelengthNm)} nm
                </span>
              </div>
              <input
                type="range"
                min={400}
                max={680}
                step={5}
                value={config.wavelengthNm}
                onChange={(e) => updateConfig({ wavelengthNm: Number(e.target.value) })}
                className="w-full cursor-pointer"
                style={{ accentColor: analysis.colorHex }}
              />
            </div>
          </div>

          {/* Which-Slit Observer Detector Slider */}
          <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                <Radar size={12} /> Which-Slit Sensor
              </span>
              <span className="font-mono text-[11px] font-bold text-white">
                {Math.round(config.detectorStrength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={config.detectorStrength}
              disabled={config.mode !== 'quantum-particles'}
              onChange={(e) => updateConfig({ detectorStrength: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer disabled:opacity-40"
            />
            <div className="grid grid-cols-3 gap-1">
              {[
                { label: 'Off', v: 0 },
                { label: '50%', v: 0.5 },
                { label: 'Full', v: 1 },
              ].map((s) => (
                <button
                  key={s.v}
                  disabled={config.mode !== 'quantum-particles'}
                  onClick={() => updateConfig({ detectorStrength: s.v })}
                  className={`py-1 rounded text-[10px] font-bold border disabled:opacity-40 ${
                    Math.abs(config.detectorStrength - s.v) < 0.04
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Visual toggles */}
          <div className="mt-auto pt-2.5 border-t border-slate-800/80 space-y-2 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span>3D ripple wave field</span>
              <button
                onClick={() => setShowWavePlane((v) => !v)}
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                  showWavePlane
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
              >
                {showWavePlane ? 'On' : 'Off'}
              </button>
            </div>
            <div className="flex items-center justify-between">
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
          </div>
        </aside>

        {/* CENTER: Real-Time 3D GLSL Wave Tank & Optical Bench */}
        <main className="flex flex-col gap-2.5 min-h-[460px]">
          <div className="relative flex-1 min-h-[420px]">
            <DoubleSlit3DWorkbench
              ref={benchRef}
              config={config}
              analysis={analysis}
              showWavePlane={showWavePlane}
              onPartClick={handlePartClick}
              onParticleLand={handleLand}
              lowGraphics={lowGraphics}
            />

            {/* Floating Regime Pill + View Cube Presets */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl px-3 py-1.5 text-[11px]">
                <Sparkles size={13} style={{ color: analysis.colorHex }} />
                <span className="font-bold text-white">{analysis.regimeLabel}</span>
                <span className="text-slate-500">|</span>
                <span className="font-mono text-cyan-300">V = {Math.round(analysis.visibility * 100)}%</span>
                <span className="font-mono text-slate-300">Hits: {stats.total}</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/82 backdrop-blur-md border border-slate-700/70 rounded-xl p-1">
                {(['iso', 'top', 'screen', 'slits'] as const).map((view) => (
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
              Click <strong>Left / Right Slit</strong> or <strong>Sensor</strong> directly in 3D · Try <strong>TOP</strong> view for live ripples!
            </div>
          </div>

          {/* Predict Before Running Strip */}
          {activePreset.prediction && (
            <section className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <ShieldAlert size={12} /> Predict Before Running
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
                          if (stats.total === 0 && config.mode !== 'waves') stampBurst(320);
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
                { id: 'pattern', label: 'Pattern', icon: Activity },
                { id: 'counts', label: 'Counts', icon: BarChart3 },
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

          {rightTab === 'pattern' && (
            <div className="flex flex-col gap-3">
              <BlochMomentWidget
                compact
                title="Path-Qubit Bloch Moment"
                positionLabel={config.slitMode === 'both' ? 'At Slits · L+R' : config.slitMode === 'left' ? 'Left Slit Only' : 'Right Slit Only'}
                thetaDeg={config.slitMode === 'both' ? 90 : config.slitMode === 'left' ? 0 : 180}
                phiDeg={0}
                purity={config.mode === 'classical-bullets' ? 0 : config.slitMode === 'both' ? analysis.visibility : 1}
                stateLabel={
                  config.mode === 'classical-bullets'
                    ? 'Classical mixture (no phase)'
                    : config.slitMode === 'both'
                      ? '(|L⟩ + |R⟩) / √2 superposition'
                      : config.slitMode === 'left'
                        ? '|L⟩ definite path'
                        : '|R⟩ definite path'
                }
                accentColor={analysis.colorHex}
                explanation={
                  config.slitMode !== 'both'
                    ? 'Closing one slit pins the vector to a pole — zero superposition, so zero interference fringes.'
                    : analysis.visibility < 0.25
                      ? 'Which-way information destroyed coherence, shrinking the Bloch vector straight into the center!'
                      : 'Equatorial coherence (|r| = V) is what creates the bright and dark interference fringes on the screen.'
                }
              />
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Screen Intensity Profile
                  </span>
                  <button
                    onClick={() => setShowClassicalSum((v) => !v)}
                    className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded border ${
                      showClassicalSum
                        ? 'border-slate-600 text-slate-200 bg-slate-800'
                        : 'border-slate-800 text-slate-500'
                    }`}
                  >
                    L+R dashed
                  </button>
                </div>
                <InterferencePatternGraph
                  config={config}
                  colorHex={analysis.colorHex}
                  bins={bins}
                  totalHits={stats.total}
                  showClassicalSum={showClassicalSum}
                />
                <div className="flex justify-center gap-3 text-[9.5px] text-slate-400 mt-1">
                  <span>
                    <strong style={{ color: analysis.colorHex }}>━</strong> Exact curve
                  </span>
                  <span>
                    <strong className="text-slate-300">┄</strong> Classical sum (L+R)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-base font-mono font-bold text-cyan-300">
                    {Math.round(analysis.visibility * 100)}%
                  </div>
                  <div className="text-[9.5px] text-slate-400">Fringe Visibility (V)</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 text-center">
                  <div className="text-base font-mono font-bold text-amber-300">
                    {analysis.fringeSpacing > 0 ? analysis.fringeSpacing.toFixed(2) : '—'}
                  </div>
                  <div className="text-[9.5px] text-slate-400">Stripe Spacing (∝ λ/d)</div>
                </div>
              </div>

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
                <p className="text-[11.5px] text-slate-200 leading-relaxed">{analysis.explanation}</p>
                {showMath && (
                  <div className="pt-2 border-t border-indigo-500/20 font-mono text-[10px] text-cyan-200 space-y-0.5">
                    <div>I(θ) = sinc²(πa·sinθ/λ) · ½[1 + V·cos(2πd·sinθ/λ)]</div>
                    <div>Δy ∝ λ / d &nbsp;|&nbsp; V = 1 − detector</div>
                  </div>
                )}
              </div>

              {config.mode !== 'waves' && (
                <button
                  onClick={() => stampBurst(300)}
                  className="w-full py-2 rounded-xl bg-cyan-600/90 hover:bg-cyan-500 text-white text-xs font-bold"
                >
                  Fire +300 Particles Now
                </button>
              )}
            </div>
          )}

          {rightTab === 'counts' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-white">{stats.total}</div>
                  <div className="text-[9.5px] text-slate-400">Screen Hits</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-emerald-300">{stats.leftClicks}</div>
                  <div className="text-[9.5px] text-slate-400">Left Tagged</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <div className="text-lg font-mono font-bold text-amber-300">{stats.rightClicks}</div>
                  <div className="text-[9.5px] text-slate-400">Right Tagged</div>
                </div>
              </div>
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Hit <strong>+500</strong> and switch to the <strong>SCREEN</strong> camera preset to watch thousands of random dots sculpt bright and dark interference stripes right on the phosphor wall.
              </p>
              <button
                onClick={() => {
                  handleCamera('screen');
                  if (config.mode !== 'waves') stampBurst(500);
                }}
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                Zoom Screen + Fire 500
              </button>
            </div>
          )}

          {rightTab === 'learn' && (
            <div className="flex flex-col gap-2.5 text-[11.5px] leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 italic text-slate-200">
                “The double-slit experiment has in it the heart of quantum mechanics. In reality, it contains the only mystery.”
                <div className="not-italic text-[10px] text-cyan-300 mt-1 font-semibold">— Richard Feynman</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  Why Both Slits ≠ Left + Right
                </div>
                <p className="text-slate-300">
                  With classical bullets, total hits equal <em>Left + Right</em>. With quantum waves, amplitudes add <strong>before</strong> squaring — so two open paths can cancel to <strong>zero</strong> at dark stripes!
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  Why Peeking Destroys Stripes
                </div>
                <p className="text-slate-200">
                  Any measurement that records <em>which slit</em> the particle took entangles the particle with the detector and breaks phase coherence — turning interference into a smooth curve.
                </p>
              </div>
            </div>
          )}

          {rightTab === 'link' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                The Double-Slit experiment is the physical mother of quantum computing interference — taking two paths in superposition (<code>H</code>), accumulating relative phase (<code>Rz</code>), and recombining!
              </p>
              <Link
                to="/experiments/mach-zehnder"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-500/40 text-cyan-200 text-xs font-bold"
              >
                <Waves size={14} /> Open Mach–Zehnder 3D Lab
              </Link>
              <Link
                to="/experiments/stern-gerlach"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold"
              >
                <Atom size={14} /> Open Stern–Gerlach 3D Lab
              </Link>
              <Link
                to="/labs/studio"
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                <Code2 size={14} /> Try H → Z → H in Circuit Studio
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
