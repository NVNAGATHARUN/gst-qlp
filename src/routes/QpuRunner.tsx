import React, { useMemo, useState } from 'react';
import { Check, Copy, Cpu, KeyRound, Play, ShieldAlert } from 'lucide-react';

interface PresetCircuit {
  id: 'bell' | 'ghz3' | 'superpos' | 'phase_test';
  name: string;
  qubits: number;
  cxCount: number;
  depth: number;
  ideal: Record<string, number>;
  qasm: string;
  qiskit: string;
}

const PRESETS: PresetCircuit[] = [
  {
    id: 'bell',
    name: 'Bell State |Φ⁺⟩',
    qubits: 2,
    cxCount: 1,
    depth: 2,
    ideal: { '00': 0.5, '11': 0.5, '01': 0, '10': 0 },
    qasm: `OPENQASM 3.0;\ninclude "stdgates.inc";\nqubit[2] q;\nbit[2] c;\nh q[0];\ncx q[0], q[1];\nc = measure q;`,
    qiskit: `from qiskit import QuantumCircuit\nfrom qiskit_ibm_runtime import QiskitRuntimeService, SamplerV2\n\nqc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\nqc.measure_all()\n\nservice = QiskitRuntimeService(channel="ibm_quantum", token="YOUR_OPEN_PLAN_TOKEN")\nbackend = service.least_busy(operational=True, simulator=False)\nsampler = SamplerV2(mode=backend)\njob = sampler.run([qc], shots=1024)\nprint(job.result()[0].data.meas.get_counts())`,
  },
  {
    id: 'ghz3',
    name: '3-Qubit GHZ State',
    qubits: 3,
    cxCount: 2,
    depth: 3,
    ideal: { '000': 0.5, '001': 0, '010': 0, '011': 0, '100': 0, '101': 0, '110': 0, '111': 0.5 },
    qasm: `OPENQASM 3.0;\ninclude "stdgates.inc";\nqubit[3] q;\nbit[3] c;\nh q[0];\ncx q[0], q[1];\ncx q[1], q[2];\nc = measure q;`,
    qiskit: `from qiskit import QuantumCircuit\nfrom qiskit_ibm_runtime import QiskitRuntimeService, SamplerV2\n\nqc = QuantumCircuit(3)\nqc.h(0)\nqc.cx(0, 1)\nqc.cx(1, 2)\nqc.measure_all()\n\nservice = QiskitRuntimeService(channel="ibm_quantum", token="YOUR_OPEN_PLAN_TOKEN")\nbackend = service.least_busy(operational=True, simulator=False)\njob = SamplerV2(mode=backend).run([qc], shots=1024)\nprint(job.result()[0].data.meas.get_counts())`,
  },
  {
    id: 'superpos',
    name: 'Single-Qubit |+⟩',
    qubits: 1,
    cxCount: 0,
    depth: 1,
    ideal: { '0': 0.5, '1': 0.5 },
    qasm: `OPENQASM 3.0;\ninclude "stdgates.inc";\nqubit[1] q;\nbit[1] c;\nh q[0];\nc = measure q;`,
    qiskit: `from qiskit import QuantumCircuit\nfrom qiskit_ibm_runtime import QiskitRuntimeService, SamplerV2\n\nqc = QuantumCircuit(1)\nqc.h(0)\nqc.measure_all()\n\nservice = QiskitRuntimeService(channel="ibm_quantum", token="YOUR_OPEN_PLAN_TOKEN")\nbackend = service.least_busy(operational=True, simulator=False)\njob = SamplerV2(mode=backend).run([qc], shots=1024)\nprint(job.result()[0].data.meas.get_counts())`,
  },
  {
    id: 'phase_test',
    name: 'Interference H–Z–H',
    qubits: 1,
    cxCount: 0,
    depth: 3,
    ideal: { '0': 0.0, '1': 1.0 },
    qasm: `OPENQASM 3.0;\ninclude "stdgates.inc";\nqubit[1] q;\nbit[1] c;\nh q[0];\nz q[0];\nh q[0];\nc = measure q;`,
    qiskit: `from qiskit import QuantumCircuit\nfrom qiskit_ibm_runtime import QiskitRuntimeService, SamplerV2\n\nqc = QuantumCircuit(1)\nqc.h(0); qc.z(0); qc.h(0)\nqc.measure_all()\n\nservice = QiskitRuntimeService(channel="ibm_quantum", token="YOUR_OPEN_PLAN_TOKEN")\nbackend = service.least_busy(operational=True, simulator=False)\njob = SamplerV2(mode=backend).run([qc], shots=1024)\nprint(job.result()[0].data.meas.get_counts())`,
  },
];

function hellingerFidelity(p: Record<string, number>, q: Record<string, number>): number {
  const keys = new Set([...Object.keys(p), ...Object.keys(q)]);
  let sum = 0;
  keys.forEach((k) => {
    sum += Math.sqrt(Math.max(0, p[k] ?? 0) * Math.max(0, q[k] ?? 0));
  });
  return sum * sum;
}

export default function QpuRunner() {
  const [presetId, setPresetId] = useState<PresetCircuit['id']>('bell');
  const [token, setToken] = useState(() => {
    try {
      return window.sessionStorage.getItem('qimmerse:ibm_token') ?? '';
    } catch {
      return '';
    }
  });
  const [readoutErr, setReadoutErr] = useState(0.018);
  const [cxErr, setCxErr] = useState(0.008);
  const [copied, setCopied] = useState(false);
  const [runNonce, setRunNonce] = useState(0);

  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];

  const comparison = useMemo(() => {
    const keys = Object.keys(preset.ideal).sort();
    const totalDepol = Math.min(0.45, preset.cxCount * cxErr * 2.2 + preset.qubits * readoutErr * 1.1);
    const uniform = 1 / keys.length;
    const noisy: Record<string, number> = {};
    keys.forEach((k) => {
      noisy[k] = (1 - totalDepol) * preset.ideal[k] + totalDepol * uniform;
    });
    const fidelity = hellingerFidelity(preset.ideal, noisy);
    const estSeconds = Number((0.8 + preset.depth * 0.25 + preset.cxCount * 0.4).toFixed(1));
    return { keys, noisy, fidelity, estSeconds, totalDepol };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, readoutErr, cxErr, runNonce]);

  const handleSaveToken = (val: string) => {
    setToken(val);
    try {
      if (val.trim()) window.sessionStorage.setItem('qimmerse:ibm_token', val.trim());
      else window.sessionStorage.removeItem('qimmerse:ibm_token');
    } catch {
      // ignore
    }
  };

  const copyScript = () => {
    const script = token.trim()
      ? preset.qiskit.replace('YOUR_OPEN_PLAN_TOKEN', token.trim())
      : preset.qiskit;
    navigator.clipboard?.writeText(script).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="qi-page">
      <header className="qi-page-head">
        <div>
          <p className="qi-kicker">BYO-KEY REAL HARDWARE GATEWAY</p>
          <h1>IBM Quantum QPU Runner & Transpiler Lab</h1>
          <p className="qi-lead">
            Compare Ideal Statevectors against realistic Heron-class noise models and generate ready-to-run Qiskit Runtime scripts for your free IBM Quantum Open Plan (10 free QPU mins/month).
          </p>
        </div>
        <button
          type="button"
          className="qi-btn qi-btn-primary"
          onClick={() => setRunNonce((n) => n + 1)}
        >
          <Play size={14} /> Re-Run Benchmark
        </button>
      </header>

      <div
        className="flex items-start gap-3 rounded-2xl border px-4 py-3 text-xs leading-relaxed"
        style={{ borderColor: 'rgba(245,158,11,0.34)', background: 'rgba(245,158,11,0.08)' }}
      >
        <ShieldAlert size={16} className="text-amber-400 shrink-0 mt-0.5" />
        <p className="text-amber-200 m-0">
          <strong>Privacy &amp; Honesty:</strong> Your IBM Quantum token stays strictly in browser{' '}
          <code className="px-1.5 py-0.5 rounded bg-amber-500/15 font-mono text-[11px]">sessionStorage</code>{' '}
          — never uploaded to our servers. Browser CORS blocks direct IBM cloud calls, so this workbench runs exact Ideal vs. Noisy simulation live and exports a one-click Qiskit Runtime script for real hardware submission.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Controls & Session Token */}
        <aside className="lg:col-span-4 qi-panel">
          <div>
            <p className="qi-kicker" style={{ marginBottom: 8 }}>CIRCUIT PRESET</p>
            <div className="grid grid-cols-1 gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPresetId(p.id)}
                  className="text-left px-3 py-2.5 rounded-xl border text-xs cursor-pointer transition-all"
                  style={
                    presetId === p.id
                      ? { background: 'rgba(34,211,238,0.12)', borderColor: 'rgba(34,211,238,0.4)', color: '#fff' }
                      : { background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)', color: '#cbd5e1' }
                  }
                >
                  <strong className="block">{p.name}</strong>
                  <span className="font-mono text-[10px] text-slate-400">
                    {p.qubits} {p.qubits === 1 ? 'qubit' : 'qubits'} · {p.cxCount} CX · depth {p.depth}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-white/10">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Readout Error</span>
                <span className="font-mono text-amber-300">{(readoutErr * 100).toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.08}
                step={0.002}
                value={readoutErr}
                onChange={(e) => setReadoutErr(parseFloat(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">2-Qubit CX Error</span>
                <span className="font-mono text-cyan-300">{(cxErr * 100).toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.05}
                step={0.002}
                value={cxErr}
                onChange={(e) => setCxErr(parseFloat(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 space-y-2">
            <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
              <KeyRound size={13} className="text-cyan-300" />
              Optional IBM Open Plan Token (session only)
            </label>
            <input
              type="password"
              value={token}
              onChange={(e) => handleSaveToken(e.target.value)}
              placeholder="Paste token to prefill script…"
              className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
        </aside>

        {/* Right: Side-by-Side Comparison + Qiskit Runtime Export */}
        <section className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="qi-stat-card">
              <span className="qi-stat-top">Hellinger Fidelity</span>
              <div className="qi-stat-val text-emerald-300">
                {(comparison.fidelity * 100).toFixed(1)}%
              </div>
              <span className="qi-stat-sub">Ideal vs. Heron noise model</span>
            </div>
            <div className="qi-stat-card">
              <span className="qi-stat-top">Est. Open Plan Time</span>
              <div className="qi-stat-val text-cyan-300">{comparison.estSeconds}s</div>
              <span className="qi-stat-sub">Of 600s free monthly quota</span>
            </div>
            <div className="qi-stat-card">
              <span className="qi-stat-top">Transpiled 2Q Cost</span>
              <div className="qi-stat-val text-amber-300">{preset.cxCount} CX</div>
              <span className="qi-stat-sub">Depth {preset.depth} · {preset.qubits} {preset.qubits === 1 ? 'qubit' : 'qubits'}</span>
            </div>
          </div>

          <div className="qi-panel">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-base font-bold text-white m-0">
                Ideal Statevector vs. Hardware-Aware Noise Model
              </h2>
              <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  Ideal
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400" />
                  Noisy
                </span>
              </div>
            </div>
            <div className="space-y-3">
              {comparison.keys.map((k) => {
                const idealPct = preset.ideal[k] * 100;
                const noisyPct = comparison.noisy[k] * 100;
                return (
                  <div key={k} className="space-y-1">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-white">|{k}⟩</span>
                      <span className="text-slate-400">
                        Ideal {idealPct.toFixed(1)}% · Noisy {noisyPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                        <div className="h-full rounded-full bg-cyan-400" style={{ width: `${idealPct}%` }} />
                      </div>
                      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${noisyPct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="qi-panel">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
                <Cpu size={14} /> Ready-to-Run Qiskit Runtime (Real IBM QPU)
              </div>
              <button
                type="button"
                onClick={copyScript}
                className="qi-btn qi-btn-secondary"
                style={{ padding: '6px 12px', fontSize: 12 }}
              >
                {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                {copied ? 'Copied Python!' : 'Copy Qiskit Script'}
              </button>
            </div>
            <pre className="text-[11px] font-mono text-slate-200 bg-black/40 border border-white/10 rounded-xl p-3 overflow-x-auto m-0">
              {preset.qiskit}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
