import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Sigma } from 'lucide-react';

export interface AmplitudeEntry {
  ket: string;
  re: number;
  im?: number;
  highlight?: boolean;
}

interface StatevectorAmplitudeCardProps {
  title?: string;
  subtitle?: string;
  entries: AmplitudeEntry[];
  defaultExpanded?: boolean;
  accentColor?: string;
}

/**
 * Reusable exact complex statevector amplitude readout (C-DAC scientist standard).
 * Shows every basis state |k⟩ with α_k = Re + i·Im, magnitude |α_k|, phase φ_k,
 * probability P(k) = |α_k|², and live normalization sum Σ|α_k|².
 */
export default function StatevectorAmplitudeCard({
  title = 'Exact Statevector Amplitudes',
  subtitle,
  entries,
  defaultExpanded = true,
  accentColor = '#22d3ee',
}: StatevectorAmplitudeCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const normSum = entries.reduce((sum, e) => {
    const im = e.im ?? 0;
    return sum + e.re * e.re + im * im;
  }, 0);

  return (
    <div className="rounded-xl bg-slate-950/90 border border-slate-800 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-white/[0.03] transition-colors"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: accentColor }}>
            <Sigma size={11} className="shrink-0" />
            <span className="truncate">{title}</span>
          </div>
          {subtitle && (
            <div className="text-[9.5px] font-mono text-slate-400 truncate mt-0.5">{subtitle}</div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[9.5px] font-mono text-slate-400">
            Σ|α|²={normSum.toFixed(2)}
          </span>
          {expanded ? <ChevronUp size={13} className="text-slate-400" /> : <ChevronDown size={13} className="text-slate-400" />}
        </div>
      </button>

      {expanded && (
        <div className="px-2.5 pb-2.5 pt-1 border-t border-white/10 max-h-56 overflow-y-auto overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-[10px]">
            <thead>
              <tr className="text-slate-400 border-b border-white/10">
                <th className="py-1 pr-2">State</th>
                <th className="py-1 pr-2">α (Re+i·Im)</th>
                <th className="py-1 pr-2">|α|</th>
                <th className="py-1 pr-2">φ</th>
                <th className="py-1 text-right">P(k)</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const re = Math.abs(e.re) < 0.0005 ? 0 : e.re;
                const im = Math.abs(e.im ?? 0) < 0.0005 ? 0 : (e.im ?? 0);
                const mag = Math.hypot(re, im);
                const prob = mag * mag * 100;
                let deg = mag > 1e-4 ? (Math.atan2(im, re) * 180) / Math.PI : 0;
                if (deg < 0) deg += 360;
                const ampStr =
                  Math.abs(im) < 0.0005
                    ? `${re >= 0 ? '+' : '−'}${Math.abs(re).toFixed(3)}`
                    : `${re >= 0 ? '+' : '−'}${Math.abs(re).toFixed(2)}${im >= 0 ? '+' : '−'}${Math.abs(im).toFixed(2)}i`;
                return (
                  <tr
                    key={e.ket}
                    className={`border-b border-white/[0.05] ${e.highlight ? 'bg-amber-500/10' : ''}`}
                  >
                    <td className="py-1 pr-2 font-semibold whitespace-nowrap" style={{ color: e.highlight ? '#fde68a' : '#f1f5f9' }}>
                      {e.ket}
                    </td>
                    <td className="py-1 pr-2 whitespace-nowrap text-cyan-200">{ampStr}</td>
                    <td className="py-1 pr-2 text-slate-300">{mag.toFixed(3)}</td>
                    <td className="py-1 pr-2 text-amber-300 whitespace-nowrap">{Math.round(deg)}°</td>
                    <td className="py-1 text-right font-semibold whitespace-nowrap" style={{ color: prob > 1 ? '#34d399' : '#64748b' }}>
                      {prob.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
