import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { AICTE_NQM_MATRIX } from '../lib/ecosystemData';

export default function Verification() {
  const exactCount = AICTE_NQM_MATRIX.filter((m) => m.modelType === 'Exact').length;
  const eduCount = AICTE_NQM_MATRIX.length - exactCount;

  return (
    <div className="qi-page">
      <header className="qi-page-head">
        <div>
          <p className="qi-kicker">SCIENTIFIC TRANSPARENCY & BENCHMARKS</p>
          <h1>Physics Verification Ledger</h1>
          <p className="qi-lead">
            Q-Immerse separates computation from explanation: <strong>the quantum engine computes; AI explains.</strong> Every 3D lab explicitly discloses whether it runs exact linear algebra or an educational analytical model.
          </p>
        </div>
        <Link to="/experiments" className="qi-btn qi-btn-secondary">
          Explore 12 Labs <ArrowRight size={15} />
        </Link>
      </header>

      <div className="qi-kpi-strip" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="qi-kpi-card" style={{ cursor: 'default' }}>
          <span className="qi-kpi-icon" style={{ color: '#10b981' }}><CheckCircle2 size={18} /></span>
          <span>
            <strong>{exactCount} Exact Linear-Algebra Labs</strong>
            <small>Exact complex statevectors & probabilities</small>
          </span>
        </div>
        <div className="qi-kpi-card" style={{ cursor: 'default' }}>
          <span className="qi-kpi-icon" style={{ color: '#f59e0b' }}><ShieldCheck size={18} /></span>
          <span>
            <strong>{eduCount} Educational Models</strong>
            <small>Analytically faithful, clearly labeled</small>
          </span>
        </div>
        <div className="qi-kpi-card" style={{ cursor: 'default' }}>
          <span className="qi-kpi-icon"><CheckCircle2 size={18} /></span>
          <span>
            <strong>3-Stage CI Verified</strong>
            <small>TypeScript · Pytest Matrix · Playwright E2E</small>
          </span>
        </div>
      </div>

      <div className="qi-panel" style={{ overflowX: 'auto' }}>
        <h2 className="text-base font-bold text-white m-0">Engine-by-Engine Verification Status</h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <th className="py-2 pr-3">3D Lab</th>
              <th className="py-2 pr-3">Classification</th>
              <th className="py-2">Verified Property</th>
            </tr>
          </thead>
          <tbody>
            {AICTE_NQM_MATRIX.map((r) => (
              <tr key={r.labNum} className="border-b border-white/[0.06]">
                <td className="py-2.5 pr-3">
                  <Link to={r.route} className="font-semibold text-cyan-300 hover:text-cyan-200">
                    {r.labNum} · {r.title}
                  </Link>
                </td>
                <td className="py-2.5 pr-3">
                  <span className="font-mono text-[10px] text-slate-200">{r.modelType}</span>
                </td>
                <td className="py-2.5 text-slate-300">{r.keyOutcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
