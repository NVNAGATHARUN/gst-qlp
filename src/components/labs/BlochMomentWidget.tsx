import React from "react";
import { Compass } from "lucide-react";

export interface BlochStage {
  id: string;
  label: string;
  position: string;
  thetaDeg: number;
  phiDeg: number;
  /** Bloch vector length |r| in [0, 1]. 1 = pure state on surface, <1 = mixed/decohered. */
  purity?: number;
  stateLabel?: string;
  explanation: string;
  accentColor?: string;
}

interface BlochMomentWidgetProps {
  title?: string;
  subtitle?: string;
  /** Direct single-state mode (synced to live sliders) */
  thetaDeg?: number;
  phiDeg?: number;
  purity?: number;
  positionLabel?: string;
  stateLabel?: string;
  explanation?: string;
  accentColor?: string;
  /** Optional multi-position stage mode (students click positions along the bench) */
  stages?: BlochStage[];
  activeStageIndex?: number;
  onSelectStage?: (index: number) => void;
  compact?: boolean;
}

function project3D(x: number, y: number, z: number, cx: number, cy: number, r: number) {
  // Isometric-style camera matching quantum textbooks: +X front-left, +Y right, +Z up
  const sx = cx + (-x * 0.48 + y * 0.88) * r;
  const sy = cy + (x * 0.28 + y * 0.14 - z * 0.95) * r;
  return { x: sx, y: sy };
}

function formatNum(n: number) {
  const rounded = Math.abs(n) < 0.005 ? 0 : n;
  return rounded.toFixed(2);
}

/**
 * Interactive, textbook-accurate SVG Bloch Sphere Moment representation.
 * Displays the exact quantum state vector r = (sin θ cos φ, sin θ sin φ, cos θ) * |r|
 * for the learner's current position, angle, phase, or decoherence stage.
 */
export default function BlochMomentWidget({
  title = "Bloch Sphere Moment",
  subtitle,
  thetaDeg = 0,
  phiDeg = 0,
  purity = 1,
  positionLabel,
  stateLabel,
  explanation,
  accentColor = "#0284c7",
  stages,
  activeStageIndex = 0,
  onSelectStage,
  compact = false,
}: BlochMomentWidgetProps) {
  const activeStage = stages && stages.length > 0 ? stages[Math.min(activeStageIndex, stages.length - 1)] : null;

  const thDeg = activeStage ? activeStage.thetaDeg : thetaDeg;
  const phDeg = activeStage ? activeStage.phiDeg : phiDeg;
  const len = Math.max(0, Math.min(1, activeStage?.purity ?? purity));
  const pos = activeStage?.position ?? positionLabel;
  const label = activeStage?.stateLabel ?? stateLabel;
  const note = activeStage?.explanation ?? explanation;
  const color = activeStage?.accentColor ?? accentColor;

  const th = (thDeg * Math.PI) / 180;
  const ph = (phDeg * Math.PI) / 180;

  const bx = Math.sin(th) * Math.cos(ph);
  const by = Math.sin(th) * Math.sin(ph);
  const bz = Math.cos(th);

  const vx = bx * len;
  const vy = by * len;
  const vz = bz * len;

  // Probabilities for Z-basis measurement: P(0) = (1 + vz)/2, P(1) = (1 - vz)/2
  const p0 = Math.round(((1 + vz) / 2) * 100);
  const p1 = 100 - p0;
  // Exact single-qubit state purity Tr(ρ²) = (1 + |r|²)/2
  const trRho2 = (1 + len * len) / 2;

  const size = compact ? 186 : 228;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const R = compact ? 62 : 76;

  // Key projected points
  const origin = project3D(0, 0, 0, cx, cy, R);
  const tip = project3D(vx, vy, vz, cx, cy, R);
  const eqProj = project3D(vx, vy, 0, cx, cy, R);

  const zPlus = project3D(0, 0, 1.18, cx, cy, R);
  const zMinus = project3D(0, 0, -1.2, cx, cy, R);
  const xPlus = project3D(1.24, 0, 0, cx, cy, R);
  const xMinus = project3D(-1.22, 0, 0, cx, cy, R);
  const yPlus = project3D(0, 1.24, 0, cx, cy, R);
  const yMinus = project3D(0, -1.2, 0, cx, cy, R);

  // Build smooth equator & meridian curves
  const buildArc = (ptsFn: (t: number) => [number, number, number], steps = 48) => {
    const d: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const [px, py, pz] = ptsFn(t);
      const p = project3D(px, py, pz, cx, cy, R);
      d.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return d.join(" ");
  };

  const equatorPath = buildArc((t) => [Math.cos(t), Math.sin(t), 0]);
  const xzMeridianPath = buildArc((t) => [Math.cos(t), 0, Math.sin(t)]);
  const yzMeridianPath = buildArc((t) => [0, Math.cos(t), Math.sin(t)]);

  // Polar θ arc from +Z down to state direction
  const thetaArcPath = (() => {
    if (len < 0.08 || Math.abs(thDeg) < 2) return "";
    const steps = 20;
    const ar = 0.36;
    const parts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * th;
      const p = project3D(
        ar * Math.sin(a) * Math.cos(ph),
        ar * Math.sin(a) * Math.sin(ph),
        ar * Math.cos(a),
        cx,
        cy,
        R,
      );
      parts.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return parts.join(" ");
  })();

  // Azimuthal φ arc on the equator from +X around to projection
  const phiArcPath = (() => {
    const normPhi = ((phDeg % 360) + 360) % 360;
    if (len < 0.08 || normPhi < 3 || Math.sin(th) < 0.08) return "";
    const steps = 24;
    const ar = 0.42;
    const parts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * ((normPhi * Math.PI) / 180);
      const p = project3D(ar * Math.cos(a), ar * Math.sin(a), 0, cx, cy, R);
      parts.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return parts.join(" ");
  })();

  const arrowId = `bloch-arrow-${title.replace(/\W+/g, "").toLowerCase()}`;

  return (
    <div
      className="rounded-2xl border p-4 transition-colors"
      style={{
        background: "var(--qs-surface, rgba(13,19,34,0.82))",
        borderColor: "var(--qs-line-strong, rgba(148,163,184,0.22))",
        backdropFilter: "blur(16px)",
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color }}>
            <Compass size={12} />
            {title}
          </div>
          {subtitle && (
            <p className="text-[11px] m-0 mt-0.5" style={{ color: "var(--qs-muted, #94a3b8)" }}>
              {subtitle}
            </p>
          )}
        </div>
        {pos && (
          <span
            className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full whitespace-nowrap"
            style={{
              color,
              background: `${color}1c`,
              border: `1px solid ${color}44`,
            }}
          >
            {pos}
          </span>
        )}
      </div>

      {/* Optional Position / Stage Switcher */}
      {stages && stages.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3" role="tablist" aria-label="Experiment position stages">
          {stages.map((s, idx) => {
            const active = idx === activeStageIndex;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectStage?.(idx)}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-mono font-semibold cursor-pointer transition-all border"
                style={
                  active
                    ? { background: `${s.accentColor ?? color}22`, borderColor: `${s.accentColor ?? color}70`, color: s.accentColor ?? color }
                    : { background: "transparent", borderColor: "var(--qs-line, rgba(148,163,184,0.2))", color: "var(--qs-muted, #94a3b8)" }
                }
              >
                {idx + 1}. {s.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content: Sphere + Readout */}
      <div className={`flex ${compact ? "flex-col items-center" : "flex-col sm:flex-row items-center"} gap-3`}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="shrink-0 overflow-visible"
          role="img"
          aria-label={`Bloch sphere showing theta ${Math.round(thDeg)} degrees, phi ${Math.round(phDeg)} degrees, purity ${trRho2.toFixed(2)}`}
        >
          <defs>
            <radialGradient id={`${arrowId}-bg`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor={color} stopOpacity="0.16" />
              <stop offset="100%" stopColor={color} stopOpacity="0.02" />
            </radialGradient>
            <marker
              id={arrowId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
            </marker>
          </defs>

          {/* Outer translucent sphere body */}
          <circle
            cx={cx}
            cy={cy}
            r={R}
            fill={`url(#${arrowId}-bg)`}
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth="1.2"
          />

          {/* Meridians & Equator */}
          <path d={xzMeridianPath} fill="none" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1" />
          <path d={yzMeridianPath} fill="none" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1" />
          <path d={equatorPath} fill="none" stroke={color} strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="3 3" />

          {/* Shrunk mixed-state purity shell when |r| < 0.96 */}
          {len < 0.96 && len > 0.04 && (
            <circle
              cx={origin.x}
              cy={origin.y}
              r={R * len}
              fill="none"
              stroke="#f59e0b"
              strokeOpacity="0.45"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />
          )}

          {/* Cardinal axes */}
          <line x1={xMinus.x} y1={xMinus.y} x2={xPlus.x} y2={xPlus.y} stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
          <line x1={yMinus.x} y1={yMinus.y} x2={yPlus.x} y2={yPlus.y} stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
          <line x1={zMinus.x} y1={zMinus.y} x2={zPlus.x} y2={zPlus.y} stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.2" />

          {/* θ & φ angle arcs */}
          {thetaArcPath && (
            <path d={thetaArcPath} fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeOpacity="0.9" />
          )}
          {phiArcPath && (
            <path d={phiArcPath} fill="none" stroke="#10b981" strokeWidth="1.6" strokeOpacity="0.9" />
          )}

          {/* Dashed drop-line showing equatorial phase projection */}
          {len > 0.08 && (
            <>
              <line
                x1={tip.x}
                y1={tip.y}
                x2={eqProj.x}
                y2={eqProj.y}
                stroke={color}
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <line
                x1={origin.x}
                y1={origin.y}
                x2={eqProj.x}
                y2={eqProj.y}
                stroke="#10b981"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle cx={eqProj.x} cy={eqProj.y} r="2.6" fill="#10b981" opacity="0.8" />
            </>
          )}

          {/* State vector arrow |ψ⟩ */}
          {len > 0.05 ? (
            <>
              <line
                x1={origin.x}
                y1={origin.y}
                x2={tip.x}
                y2={tip.y}
                stroke={color}
                strokeWidth="3"
                strokeLinecap="round"
                markerEnd={`url(#${arrowId})`}
              />
              <circle cx={tip.x} cy={tip.y} r="7" fill={color} opacity="0.24" />
              <circle cx={tip.x} cy={tip.y} r="3.4" fill={color} />
            </>
          ) : (
            <circle cx={origin.x} cy={origin.y} r="5.5" fill="#f59e0b" />
          )}

          {/* Axis Pole Labels */}
          <text x={zPlus.x} y={zPlus.y - 6} textAnchor="middle" fill="currentColor" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">|0⟩</text>
          <text x={zMinus.x} y={zMinus.y + 12} textAnchor="middle" fill="currentColor" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">|1⟩</text>
          <text x={xPlus.x - 4} y={xPlus.y + 11} textAnchor="middle" fill="currentColor" fillOpacity="0.72" fontSize="9.5" fontFamily="JetBrains Mono, monospace">|+⟩</text>
          <text x={xMinus.x + 2} y={xMinus.y - 4} textAnchor="middle" fill="currentColor" fillOpacity="0.55" fontSize="9" fontFamily="JetBrains Mono, monospace">|−⟩</text>
          <text x={yPlus.x + 4} y={yPlus.y + 3} textAnchor="start" fill="currentColor" fillOpacity="0.72" fontSize="9.5" fontFamily="JetBrains Mono, monospace">|+i⟩</text>
          <text x={yMinus.x - 4} y={yMinus.y + 3} textAnchor="end" fill="currentColor" fillOpacity="0.55" fontSize="9" fontFamily="JetBrains Mono, monospace">|−i⟩</text>
        </svg>

        {/* Live Telemetry & Plain-English Moment Explanation */}
        <div className="flex-1 w-full space-y-2.5 text-xs">
          {label && (
            <div
              className="font-mono text-xs font-bold px-2.5 py-1.5 rounded-lg"
              style={{
                background: `${color}14`,
                border: `1px solid ${color}33`,
                color: "var(--qs-ink, #f8fafc)",
              }}
            >
              {label}
            </div>
          )}

          {/* Probability Bars */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-mono text-[10.5px]">
              <span className="w-7 font-semibold">|0⟩</span>
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--qs-line, rgba(148,163,184,0.2))" }}>
                <div className="h-full rounded-full transition-all duration-200" style={{ width: `${p0}%`, background: color }} />
              </div>
              <span className="w-9 text-right font-semibold">{p0}%</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10.5px]">
              <span className="w-7 font-semibold">|1⟩</span>
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--qs-line, rgba(148,163,184,0.2))" }}>
                <div className="h-full rounded-full transition-all duration-200" style={{ width: `${p1}%`, background: "#f59e0b" }} />
              </div>
              <span className="w-9 text-right font-semibold">{p1}%</span>
            </div>
          </div>

          {/* Angles & Bloch Vector Coordinates */}
          <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] pt-1">
            <div className="rounded-lg px-2 py-1 border" style={{ borderColor: "var(--qs-line, rgba(148,163,184,0.16))" }}>
              <div style={{ color: "#f59e0b" }}>θ polar</div>
              <strong className="text-[11px]">{Math.round(thDeg)}°</strong>
            </div>
            <div className="rounded-lg px-2 py-1 border" style={{ borderColor: "var(--qs-line, rgba(148,163,184,0.16))" }}>
              <div style={{ color: "#10b981" }}>φ phase</div>
              <strong className="text-[11px]">{Math.round(((phDeg % 360) + 360) % 360)}°</strong>
            </div>
            <div className="rounded-lg px-2 py-1 border" style={{ borderColor: "var(--qs-line, rgba(148,163,184,0.16))" }}>
              <div style={{ color }}>|r| pure</div>
              <strong className="text-[11px]">{formatNum(len)}</strong>
            </div>
          </div>

          <div className="font-mono text-[9.5px]" style={{ color: "var(--qs-muted, #94a3b8)" }}>
            r = ({formatNum(vx)}, {formatNum(vy)}, {formatNum(vz)}) · Tr(ρ²) = {formatNum(trRho2)}
          </div>

          {note && (
            <p
              className="text-[11.5px] leading-relaxed m-0 pt-2 border-t"
              style={{
                borderColor: "var(--qs-line, rgba(148,163,184,0.16))",
                color: "var(--qs-ink-2, #cbd5e1)",
              }}
            >
              {note}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
