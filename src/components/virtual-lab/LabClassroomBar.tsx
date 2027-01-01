import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Check, FileDown, Layers, Link2, Maximize2, Minimize2, Camera, Sparkles } from 'lucide-react';
import { useFlashcards } from '../../providers/FlashcardProvider';

export interface LabReportRow {
  label: string;
  value: string;
}

export interface LabClassroomBarProps {
  /** Human-readable experiment title for the exported lab record. */
  labTitle: string;
  /** Short subtitle/concept summary shown under the report header. */
  labSubtitle?: string;
  /** Returns URL query parameters representing the lab's exact current configuration. */
  getShareParams: () => Record<string, string | number | boolean | undefined>;
  /** Optional one-time callback invoked on mount when the URL contains shared query params. */
  onRestoreParams?: (params: URLSearchParams) => void;
  /** Returns parameter & result rows for the printable Lab Record Sheet. */
  getReportData: () => {
    params: LabReportRow[];
    results: LabReportRow[];
    notes?: string;
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'q-immerse-lab';
}

function captureWorkbenchCanvas(): string | null {
  try {
    const root = document.querySelector('[data-lab-root="true"]');
    const canvas = root?.querySelector('canvas') as HTMLCanvasElement | null;
    if (!canvas) return null;
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export default function LabClassroomBar({
  labTitle,
  labSubtitle,
  getShareParams,
  onRestoreParams,
  getReportData,
}: LabClassroomBarProps) {
  const { openQuickDrawer } = useFlashcards();
  const [projectorMode, setProjectorMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exported, setExported] = useState(false);
  const [snapDone, setSnapDone] = useState(false);
  const restoreRef = useRef(onRestoreParams);
  restoreRef.current = onRestoreParams;

  // Restore shared experiment state once on mount when URL query params exist
  useEffect(() => {
    if (!restoreRef.current) return;
    const sp = new URLSearchParams(window.location.search);
    if (Array.from(sp.keys()).length > 0) {
      restoreRef.current(sp);
    }
  }, []);

  // Sync data-projector attribute on the nearest lab root container
  useEffect(() => {
    const root = document.querySelector('[data-lab-root="true"]') as HTMLElement | null;
    if (!root) return;
    if (projectorMode) {
      root.setAttribute('data-projector', 'true');
    } else {
      root.removeAttribute('data-projector');
    }
    return () => {
      root.removeAttribute('data-projector');
    };
  }, [projectorMode]);

  const toggleProjector = useCallback(() => {
    setProjectorMode((prev) => {
      const next = !prev;
      const root = document.querySelector('[data-lab-root="true"]') as HTMLElement | null;
      if (next && root?.requestFullscreen && !document.fullscreenElement) {
        root.requestFullscreen().catch(() => {});
      } else if (!next && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  }, []);

  // Keyboard shortcuts: P = toggle Projector mode, Escape = exit Projector mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape' && projectorMode) {
        setProjectorMode(false);
      } else if ((e.key === 'p' || e.key === 'P') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        toggleProjector();
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setProjectorMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [projectorMode, toggleProjector]);

  const handleShare = () => {
    const params = new URLSearchParams();
    const raw = getShareParams();
    Object.entries(raw).forEach(([k, v]) => {
      if (v !== undefined && v !== '') params.set(k, String(v));
    });
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSnapshot = () => {
    const dataUrl = captureWorkbenchCanvas();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safeSlug(labTitle)}-3d.png`;
    a.click();
    setSnapDone(true);
    window.setTimeout(() => setSnapDone(false), 1600);
  };

  const handleExportReport = () => {
    const snap = captureWorkbenchCanvas();
    const { params, results, notes } = getReportData();
    const nowStr = new Date().toLocaleString();
    const shareUrl = `${window.location.origin}${window.location.pathname}?${new URLSearchParams(
      Object.entries(getShareParams())
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => [k, String(v)])
    ).toString()}`;

    const renderRows = (rows: LabReportRow[]) =>
      rows
        .map(
          (r) =>
            `<tr><td class="lbl">${escapeHtml(r.label)}</td><td class="val">${escapeHtml(r.value)}</td></tr>`
        )
        .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(labTitle)} — Q-Immerse Lab Record</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 28px; }
  .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 30px 36px; box-shadow: 0 8px 30px rgba(15,23,42,0.06); }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #4f46e5; }
  h1 { margin: 4px 0 4px; font-size: 24px; }
  .sub { margin: 0; font-size: 13px; color: #475569; }
  .print-btn { background: #0f172a; color: #fff; border: none; padding: 9px 16px; border-radius: 8px; font-weight: 700; font-size: 12px; cursor: pointer; }
  .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 18px; }
  .meta-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; font-size: 11px; color: #64748b; min-height: 36px; }
  .meta-box strong { display: block; color: #0f172a; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 4px; }
  .shot { width: 100%; border-radius: 10px; border: 1px solid #e2e8f0; margin-bottom: 18px; background: #060a14; }
  .tables { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #334155; margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  td { padding: 7px 10px; border: 1px solid #e2e8f0; }
  td.lbl { background: #f1f5f9; font-weight: 600; color: #334155; width: 52%; }
  td.val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; color: #0f172a; }
  .notes { border: 1px dashed #94a3b8; border-radius: 8px; padding: 12px 14px; font-size: 12.5px; color: #334155; margin-bottom: 16px; }
  .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin: 20px 0 14px; }
  .sig-box { border-top: 1px solid #334155; padding-top: 6px; font-size: 11px; color: #475569; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; }
  .foot { font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  @page { size: A4; margin: 14mm; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; box-shadow: none; padding: 0; } .print-btn { display: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">Q-Immerse &middot; AICTE / NQM Virtual Quantum Lab Record</div>
        <h1>${escapeHtml(labTitle)}</h1>
        ${labSubtitle ? `<p class="sub">${escapeHtml(labSubtitle)}</p>` : ''}
      </div>
      <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
    </div>

    <div class="meta-grid" style="grid-template-columns: repeat(2, 1fr);">
      <div class="meta-box"><strong>Student Name</strong>&nbsp;</div>
      <div class="meta-box"><strong>Roll Number / Section</strong>&nbsp;</div>
      <div class="meta-box"><strong>Institution / Department</strong>&nbsp;</div>
      <div class="meta-box"><strong>Recorded On</strong>${escapeHtml(nowStr)}</div>
    </div>

    ${snap ? `<img class="shot" src="${snap}" alt="3D Lab Snapshot" />` : ''}

    <div class="tables">
      <div>
        <h2>Configuration Parameters</h2>
        <table>${renderRows(params)}</table>
      </div>
      <div>
        <h2>Observed &amp; Exact Results</h2>
        <table>${renderRows(results)}</table>
      </div>
    </div>

    <div class="notes">
      <strong>Observation / Conclusion:</strong><br/>
      ${notes ? escapeHtml(notes) : 'Write your key takeaway comparing prediction vs. observed quantum behavior and state amplitudes here.'}
    </div>

    <div class="sigs">
      <div class="sig-box">Student Signature &amp; Date</div>
      <div class="sig-box">Faculty / Lab In-Charge Signature</div>
    </div>

    <div class="foot">
      <span>Generated by <strong>Q-Immerse</strong> (Team SAPHALYA)</span>
      <span>Replay setup: ${escapeHtml(shareUrl)}</span>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug(labTitle)}-report.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  };

  const handleOpenCards = () => {
    const path = window.location.pathname.toLowerCase();
    const t = labTitle.toLowerCase();
    let labId: string | undefined;
    if (path.includes('stern-gerlach') || t.includes('stern')) labId = 'stern-gerlach';
    else if (path.includes('mach-zehnder') || t.includes('mach')) labId = 'mach-zehnder';
    else if (path.includes('double-slit') || t.includes('double-slit')) labId = 'double-slit';
    else if (path.includes('bb84') || t.includes('bb84')) labId = 'bb84';
    else if (path.includes('cavity') || t.includes('cavity')) labId = 'cavity-qed';
    else if (path.includes('bell') || t.includes('bell') || t.includes('chsh')) labId = 'bell-state';
    else if (path.includes('grover') || t.includes('grover')) labId = 'grover';
    else if (path.includes('teleport') || t.includes('teleport')) labId = 'teleportation';
    else if (path.includes('decoher') || path.includes('fragility') || t.includes('decoher')) labId = 'decoherence';
    else if (path.includes('vqe') || t.includes('vqe')) labId = 'vqe';
    openQuickDrawer(labId ? { labId } : { deckId: 'labs-3d' });
  };

  const handleAskAria = () => {
    const { params, results } = getReportData();
    const pText = params.map((r) => `${r.label}: ${r.value}`).join(', ');
    const rText = results.map((r) => `${r.label}: ${r.value}`).join(', ');
    const prompt = `I am experimenting inside ${labTitle}. Current setup — ${pText}. Current results — ${rText}. Can you explain intuitively what is happening and what I should try next?`;
    window.dispatchEvent(
      new CustomEvent('quantum-lens:open-mentor', {
        detail: { prompt },
      })
    );
  };

  return (
    <div className="flex items-center gap-1 border-l border-slate-800 pl-2 ml-1">
      <button
        onClick={handleOpenCards}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 hover:text-white transition-colors"
        title="Drill flashcards for this 3D lab (Ctrl+Shift+F)"
      >
        <Layers size={12} className="text-cyan-300" />
        <span className="hidden xl:inline">Cards</span>
      </button>

      <button
        onClick={handleAskAria}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-indigo-400/45 bg-indigo-500/15 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/25 hover:text-white transition-colors"
        title="Ask Aria AI Co-pilot about this exact lab setup"
      >
        <Sparkles size={12} className="text-cyan-300" />
        <span className="hidden xl:inline">Ask Aria</span>
      </button>

      <button
        onClick={handleShare}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/70 hover:text-cyan-200 transition-colors"
        title="Copy shareable link with current lab settings"
      >
        {copied ? <Check size={12} className="text-emerald-400" /> : <Link2 size={12} />}
        <span className="hidden xl:inline">{copied ? 'Copied!' : 'Share'}</span>
      </button>

      <button
        onClick={handleSnapshot}
        className="p-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-slate-300 hover:border-cyan-400/70 hover:text-cyan-200 transition-colors"
        title="Download 3D PNG snapshot"
        aria-label="Download 3D PNG snapshot"
      >
        {snapDone ? <Check size={13} className="text-emerald-400" /> : <Camera size={13} />}
      </button>

      <button
        onClick={handleExportReport}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-[11px] font-semibold text-slate-200 hover:border-amber-400/70 hover:text-amber-200 transition-colors"
        title="Download printable Lab Record Sheet with 3D snapshot"
      >
        {exported ? <Check size={12} className="text-emerald-400" /> : <FileDown size={12} />}
        <span className="hidden xl:inline">{exported ? 'Saved!' : 'Report'}</span>
      </button>

      <button
        onClick={toggleProjector}
        className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
          projectorMode
            ? 'bg-amber-600 border-amber-300 text-white'
            : 'bg-slate-900 border-slate-700/80 text-slate-200 hover:border-purple-400/70 hover:text-purple-200'
        }`}
        title={projectorMode ? 'Exit Classroom Projector Mode (Esc)' : 'Enter Classroom Projector Mode (P)'}
      >
        {projectorMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        <span className="hidden sm:inline">{projectorMode ? 'Exit' : 'Projector'}</span>
      </button>
    </div>
  );
}
