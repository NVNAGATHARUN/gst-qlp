import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Code2, Copy, Check, Sparkles } from 'lucide-react';
import Qaoa3DWorkbench from '../../components/virtual-lab/Qaoa3DWorkbench';
import LabClassroomBar from '../../components/virtual-lab/LabClassroomBar';
import LabMissionPanel, { type LabMission } from '../../components/virtual-lab/LabMissionPanel';
import {
  QAOA_GRAPHS,
  buildQaoaQasm,
  findOptimalQaoa,
  simulateQaoa,
  type QaoaGraphId,
} from '../../lib/labs/qaoaEngine';

export default function QAOALab() {
  const [graphId, setGraphId] = useState<QaoaGraphId>('ap_grid_4');
  const [gamma, setGamma] = useState<number>(0.52);
  const [beta, setBeta] = useState<number>(0.33);
  const [showQasm, setShowQasm] = useState(false);
  const [copied, setCopied] = useState(false);

  const metrics = useMemo(
    () => simulateQaoa({ graphId, gamma, beta }),
    [graphId, gamma, beta]
  );
  const qasm = useMemo(
    () => buildQaoaQasm({ graphId, gamma, beta }),
    [graphId, gamma, beta]
  );

  const handleAutoOptimize = () => {
    const opt = findOptimalQaoa(graphId);
    setGamma(opt.gamma);
    setBeta(opt.beta);
  };

  const missions: LabMission[] = [
    {
      id: 'qaoa-cut-80',
      title: 'Reach ≥ 80% approximation ratio',
      hint: 'Tune γ and β or click Auto-Optimize (γ*, β*).',
      done: metrics.approxRatio >= 0.8,
    },
    {
      id: 'qaoa-ap-grid',
      title: 'Solve the AP Grid diamond graph',
      hint: 'Select AP Grid (Diamond) and optimize above ⟨C⟩ = 3.1.',
      done: graphId === 'ap_grid_4' && metrics.expectedCut >= 3.1,
    },
    {
      id: 'qaoa-hospital',
      title: 'Isolate the Hospital Hub (S₄)',
      hint: 'Switch to Hospital Hub (S₄) and reach ≥ 2.5 expected cuts.',
      done: graphId === 'star_4' && metrics.expectedCut >= 2.5,
    },
  ];

  const handleCopy = () => {
    navigator.clipboard?.writeText(qasm).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div data-lab-root="true" className="qi-page" style={{ gap: 18 }}>
      {/* Top Toolbar */}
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
              LAB 11 · EXACT p=1 QAOA MAX-CUT
            </p>
            <h1 className="text-base sm:text-lg font-bold text-white leading-tight">
              QAOA 3D Graph Optimizer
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
            labTitle="QAOA 3D Graph Optimizer"
            labSubtitle="Exact p=1 Max-Cut Statevector Simulation"
            getShareParams={() => ({ graphId, g: gamma.toFixed(3), b: beta.toFixed(3) })}
            onRestoreParams={(p) => {
              const gId = p.get('graphId');
              if (gId && QAOA_GRAPHS.some((g) => g.id === gId)) {
                setGraphId(gId as QaoaGraphId);
              }
              const gv = p.get('g');
              const bv = p.get('b');
              if (gv !== null && Number.isFinite(Number(gv))) setGamma(Number(gv));
              if (bv !== null && Number.isFinite(Number(bv))) setBeta(Number(bv));
            }}
            getReportData={() => ({
              params: [
                { label: 'Graph', value: metrics.graph.name },
                { label: 'γ (Cost)', value: `${gamma.toFixed(3)} rad` },
                { label: 'β (Mixer)', value: `${beta.toFixed(3)} rad` },
              ],
              results: [
                { label: 'Expected Cut ⟨C⟩', value: `${metrics.expectedCut.toFixed(3)} / ${metrics.graph.maxCut}` },
                { label: 'Approx Ratio', value: `${(metrics.approxRatio * 100).toFixed(1)}%` },
                { label: 'Top Bitstring', value: `|${metrics.bestBitstring.bits}⟩ (${(metrics.bestBitstring.prob * 100).toFixed(1)}%)` },
              ],
            })}
          />
        </div>
      </header>

      {/* Main 3-Column Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Controls */}
        <aside className="lg:col-span-3 space-y-4 p-4 rounded-2xl border border-white/10 bg-[#0d121d]">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
              Problem Graph
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {QAOA_GRAPHS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGraphId(g.id)}
                  className="text-left px-3 py-2 rounded-xl border text-xs transition-all cursor-pointer"
                  style={
                    graphId === g.id
                      ? { background: 'rgba(34,211,238,0.12)', borderColor: 'rgba(34,211,238,0.4)', color: '#ecfeff' }
                      : { background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)', color: '#cbd5e1' }
                  }
                >
                  <strong className="block">{g.name}</strong>
                  <span className="text-[10.5px] text-slate-400">{g.n} qubits · max cut {g.maxCut}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-white/10">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Cost Angle γ</span>
                <span className="font-mono text-cyan-300">{gamma.toFixed(3)} rad</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.PI}
                step={0.01}
                value={gamma}
                onChange={(e) => setGamma(parseFloat(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Mixer Angle β</span>
                <span className="font-mono text-amber-300">{beta.toFixed(3)} rad</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.PI / 2}
                step={0.01}
                value={beta}
                onChange={(e) => setBeta(parseFloat(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={handleAutoOptimize}
              className="w-full py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              style={{ background: '#22d3ee', color: '#031318' }}
            >
              <Sparkles size={14} /> Auto-Optimize (γ*, β*)
            </button>
          </div>

          <LabMissionPanel labId="qaoa-3d" missions={missions} />
        </aside>

        {/* 3D Graph Viewport */}
        <main className="lg:col-span-6 space-y-3">
          <div className="relative h-[440px] rounded-2xl overflow-hidden border border-white/10 bg-[#060910]">
            <Qaoa3DWorkbench
              graph={metrics.graph}
              bestBits={metrics.bestBitstring.bits}
              approxRatio={metrics.approxRatio}
            />
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 border border-white/10 text-[10px] font-mono text-slate-300">
              Cyan = |0⟩ · Amber = |1⟩ · Emerald = CUT edge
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

        {/* Live Metrics & Bitstrings */}
        <aside className="lg:col-span-3 space-y-3 p-4 rounded-2xl border border-white/10 bg-[#0d121d]">
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
              <div className="text-[10px] font-mono text-slate-400">EXPECTED CUT</div>
              <div className="text-lg font-bold font-mono text-emerald-300">
                {metrics.expectedCut.toFixed(2)}
                <span className="text-xs text-slate-400"> / {metrics.graph.maxCut}</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
              <div className="text-[10px] font-mono text-slate-400">APPROX RATIO</div>
              <div className="text-lg font-bold font-mono text-cyan-300">
                {(metrics.approxRatio * 100).toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-300 leading-relaxed p-3 rounded-xl bg-white/[0.03] border border-white/5">
            {metrics.graph.context}
          </div>

          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
              Top Bitstrings (Exact Statevector)
            </div>
            <div className="space-y-1.5">
              {metrics.distribution.slice(0, 6).map((b) => (
                <div key={b.bits} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className={b.isOptimal ? 'text-emerald-300 font-bold' : 'text-slate-300'}>
                      |{b.bits}⟩ (cut {b.cut})
                    </span>
                    <span className="text-slate-400">{(b.prob * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, b.prob * 100)}%`,
                        background: b.isOptimal ? '#10b981' : '#22d3ee',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
