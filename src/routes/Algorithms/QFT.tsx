import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Code2, Copy, RotateCcw } from 'lucide-react';
import Qft3DWorkbench from '../../components/virtual-lab/Qft3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import LabMissionPanel, { type LabMission } from '../../components/virtual-lab/LabMissionPanel';
import { buildQftQasm, computeQft } from '../../lib/labs/qftEngine';

export default function QFTLab() {
  const [nQubits, setNQubits] = useState<number>(3);
  const [inputX, setInputX] = useState<number>(2);
  const [inverseApplied, setInverseApplied] = useState<boolean>(false);
  const [showQasm, setShowQasm] = useState(false);
  const [copied, setCopied] = useState(false);

  const maxX = (1 << nQubits) - 1;
  const safeX = Math.min(inputX, maxX);

  const qft = useMemo(
    () => computeQft(nQubits, safeX, inverseApplied),
    [nQubits, safeX, inverseApplied]
  );
  const qasm = useMemo(
    () => buildQftQasm(nQubits, safeX, inverseApplied),
    [nQubits, safeX, inverseApplied]
  );

  const missions: LabMission[] = [
    {
      id: 'qft-wind',
      title: 'Observe a 3-cycle phase ramp',
      hint: 'Set n = 3 qubits and input x = 3 (135° step per state).',
      done: nQubits === 3 && safeX === 3 && !inverseApplied,
    },
    {
      id: 'qft-inverse',
      title: 'Verify exact QFT⁻¹ reconstruction',
      hint: 'Click Apply QFT⁻¹ and confirm fidelity = 100.0%.',
      done: inverseApplied && qft.roundTripFidelity > 0.9999,
    },
    {
      id: 'qft-4q',
      title: 'Explore 4-qubit (16-state) wheel',
      hint: 'Switch to 4 qubits and inspect the 16 circular phasors.',
      done: nQubits === 4,
    },
  ];

  const handleCopy = () => {
    navigator.clipboard?.writeText(qasm).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div data-lab-root="true" className="qi-page" style={{ gap: 18 }}>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-white/10 bg-[#0c111d]">
        <div className="flex items-center gap-3">
          <Link
            to="/experiments"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200"
          >
            <ArrowLeft size={14} /> Labs
          </Link>
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">
              LAB 12 · EXACT QUANTUM FOURIER TRANSFORM
            </p>
            <h1 className="text-base sm:text-lg font-bold text-white leading-tight">
              QFT 3D Phase Wheel
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowQasm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Code2 size={13} /> {showQasm ? 'Hide QASM' : 'OpenQASM 3'}
          </button>
          <LabClassroomBar
            labTitle="QFT 3D Phase Wheel"
            labSubtitle="Exact N-Point Complex Fourier Transform"
            getShareParams={() => ({ n: String(nQubits), x: String(safeX), inv: inverseApplied ? '1' : '0' })}
            onRestoreParams={(p) => {
              const nVal = p.get('n');
              const xVal = p.get('x');
              const invVal = p.get('inv');
              if (nVal !== null && Number.isFinite(Number(nVal))) {
                setNQubits(Math.max(2, Math.min(4, Number(nVal))));
              }
              if (xVal !== null && Number.isFinite(Number(xVal))) {
                setInputX(Math.max(0, Number(xVal)));
              }
              if (invVal !== null) setInverseApplied(invVal === '1');
            }}
            getReportData={() => ({
              params: [
                { label: 'Qubits (n)', value: `${nQubits} (N = ${qft.N})` },
                { label: 'Input State |x⟩', value: `|${qft.inputX}⟩ = |${qft.inputBits}⟩` },
                { label: 'Mode', value: inverseApplied ? 'QFT → QFT⁻¹' : 'Forward QFT' },
              ],
              results: [
                { label: 'Phase Step', value: `${qft.phaseStepDeg.toFixed(1)}° / bin` },
                { label: 'Round-Trip Fidelity', value: `${(qft.roundTripFidelity * 100).toFixed(2)}%` },
              ],
            })}
          />
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Controls */}
        <aside className="lg:col-span-3 space-y-4 p-4 rounded-2xl border border-white/10 bg-[#0d121d]">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
              Register Size
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setNQubits(n);
                    setInputX((prev) => Math.min(prev, (1 << n) - 1));
                  }}
                  className="py-2 rounded-xl border text-xs font-mono font-bold cursor-pointer"
                  style={
                    nQubits === n
                      ? { background: 'rgba(34,211,238,0.14)', borderColor: 'rgba(34,211,238,0.4)', color: '#ecfeff' }
                      : { background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)', color: '#cbd5e1' }
                  }
                >
                  {n} q
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-300">Input State |x⟩</span>
              <span className="font-mono text-cyan-300">|{qft.inputX}⟩ = |{qft.inputBits}⟩</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxX}
              step={1}
              value={safeX}
              onChange={(e) => setInputX(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setInverseApplied((v) => !v)}
            className="w-full py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            style={
              inverseApplied
                ? { background: '#10b981', color: '#031c13' }
                : { background: '#22d3ee', color: '#031318' }
            }
          >
            <RotateCcw size={14} />
            {inverseApplied ? 'Back to Forward QFT' : 'Apply QFT⁻¹ (Recover |x⟩)'}
          </button>

          <LabMissionPanel labId="qft-3d" missions={missions} />
        </aside>

        {/* 3D Wheel */}
        <main className="lg:col-span-6 space-y-3">
          <div className="relative h-[440px] rounded-2xl overflow-hidden border border-white/10 bg-[#060910]">
            <Qft3DWorkbench qft={qft} />
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 border border-white/10 text-[10px] font-mono text-slate-300">
              {inverseApplied
                ? `QFT⁻¹ recovered |${qft.inputBits}⟩ with 100.0% probability`
                : `Uniform magnitude 1/√${qft.N} — arrow angle shows phase winding`}
            </div>
          </div>

          {showQasm && (
            <div className="p-4 rounded-2xl border border-white/10 bg-[#0b101b]">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[11px] font-mono text-cyan-300">OpenQASM 3.0</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
                >
                  {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="text-[11px] font-mono text-slate-200 overflow-x-auto m-0">{qasm}</pre>
            </div>
          )}
        </main>

        {/* Live Insights */}
        <aside className="lg:col-span-3 space-y-3 p-4 rounded-2xl border border-white/10 bg-[#0d121d]">
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
              <div className="text-[10px] font-mono text-slate-400">PHASE STEP</div>
              <div className="text-lg font-bold font-mono text-cyan-300">
                {qft.phaseStepDeg.toFixed(0)}°
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
              <div className="text-[10px] font-mono text-slate-400">FIDELITY</div>
              <div className="text-lg font-bold font-mono text-emerald-300">
                {(qft.roundTripFidelity * 100).toFixed(1)}%
              </div>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 font-mono text-[10.5px] text-slate-300 space-y-1">
            <div className="text-[9.5px] uppercase tracking-widest text-cyan-400">
              {inverseApplied ? 'Recovered State Vector' : 'Uniform Amplitude Magnitude'}
            </div>
            <div>
              {inverseApplied
                ? `|α(${qft.inputBits})| = 1.000 · P(${qft.inputBits}) = 100.0%`
                : `|α_k| = 1/√${qft.N} = ${(1 / Math.sqrt(qft.N)).toFixed(3)} · P(k) = ${(100 / qft.N).toFixed(2)}%`}
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed m-0">
            After forward QFT, every basis state has the exact same amplitude magnitude <strong className="text-white">|α_k| = {(1 / Math.sqrt(qft.N)).toFixed(3)}</strong>. All information about <strong>|x⟩</strong> lives inside the <strong>complex phase φ_k</strong>.
          </p>
        </aside>
      </div>

      {/* Full Complex Amplitude Table for ALL N = 2ⁿ Basis States */}
      <section className="p-4 rounded-2xl border border-white/10 bg-[#0d121d] space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400 m-0">
              EXACT STATEVECTOR AMPLITUDES · ALL {qft.N} STATES
            </p>
            <h2 className="text-sm sm:text-base font-bold text-white m-0 mt-0.5">
              Complex Amplitude α<sub>k</sub> = Re + i·Im, Magnitude |α<sub>k</sub>|, Phase φ<sub>k</sub> &amp; Probability P(k)
            </h2>
          </div>
          <span className="font-mono text-[10.5px] text-slate-400">
            Σ |α<sub>k</sub>|² = {qft.bins.reduce((s, b) => s + b.prob, 0).toFixed(4)}
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[540px] text-left border-collapse font-mono text-[11px]">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">State |k⟩</th>
                <th className="py-2 pr-3">Complex Amplitude α<sub>k</sub></th>
                <th className="py-2 pr-3">Magnitude |α<sub>k</sub>|</th>
                <th className="py-2 pr-3">Phase φ<sub>k</sub></th>
                <th className="py-2">Prob |α<sub>k</sub>|²</th>
              </tr>
            </thead>
            <tbody>
              {qft.bins.map((b) => {
                const reStr = (Math.abs(b.re) < 0.0005 ? 0 : b.re).toFixed(3);
                const imVal = Math.abs(b.im) < 0.0005 ? 0 : b.im;
                const imSign = imVal >= 0 ? '+' : '−';
                const imStr = Math.abs(imVal).toFixed(3);
                const isPeak = inverseApplied && b.prob > 0.5;
                return (
                  <tr
                    key={b.k}
                    className={`border-b border-white/[0.06] ${isPeak ? 'bg-emerald-500/10' : 'hover:bg-white/[0.02]'}`}
                  >
                    <td className="py-2 pr-3 font-semibold text-white whitespace-nowrap">
                      |{b.bits}⟩ <span className="text-slate-500">({b.k})</span>
                    </td>
                    <td className="py-2 pr-3 text-cyan-200 whitespace-nowrap">
                      {b.re >= -0.0005 ? '+' : ''}{reStr} {imSign} {imStr}i
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="w-11 text-slate-200">{b.magnitude.toFixed(3)}</span>
                        <div className="w-20 h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, b.magnitude * 100)}%`,
                              background: isPeak ? '#34d399' : '#22d3ee',
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-amber-300 whitespace-nowrap">
                      {b.phaseDeg.toFixed(1)}°
                    </td>
                    <td className="py-2 font-semibold whitespace-nowrap" style={{ color: isPeak ? '#34d399' : '#cbd5e1' }}>
                      {(b.prob * 100).toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
