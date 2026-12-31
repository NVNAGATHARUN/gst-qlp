import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Circle, Download, ShieldCheck } from 'lucide-react';
import { useFlashcards } from '../providers/FlashcardProvider';
import { useAuth } from '../providers/AuthProvider';

export default function Certificates() {
  const { user } = useAuth();
  const { masteredCount, cards, streak } = useFlashcards();
  const [name, setName] = useState(user?.full_name ?? 'Quantum Explorer');

  const missionCount = useMemo(() => {
    let total = 0;
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('qimmerse:missions:')) {
          const val = JSON.parse(window.localStorage.getItem(key) ?? '{}') as Record<string, boolean>;
          total += Object.values(val).filter(Boolean).length;
        }
      }
    } catch {
      return 0;
    }
    return total;
  }, []);

  const criteria = [
    { label: 'Master ≥ 5 FSRS flashcards', current: masteredCount, target: 5, done: masteredCount >= 5 },
    { label: 'Complete ≥ 3 Studio 3D lab missions', current: missionCount, target: 3, done: missionCount >= 3 },
    { label: 'Maintain ≥ 1-day active recall streak', current: streak, target: 1, done: streak >= 1 },
  ];

  const unlocked = criteria.every((c) => c.done);
  const certId = useMemo(() => {
    const clean = name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'QI';
    return `QI-2026-${clean}-${String(masteredCount * 37 + missionCount * 13 + 101).padStart(4, '0')}`;
  }, [name, masteredCount, missionCount]);

  const downloadCertificate = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Q-Immerse Competency Card - ${certId}</title>
<style>body{margin:0;padding:48px;background:#06080e;color:#f8fafc;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}
.card{max-width:780px;width:100%;padding:56px;border-radius:24px;border:1px solid rgba(34,211,238,.45);background:radial-gradient(circle at 80% 10%,rgba(34,211,238,.12),#0b101b 60%)}
.k{font-family:monospace;letter-spacing:.16em;font-size:11px;color:#22d3ee;text-transform:uppercase}
h1{font-size:40px;margin:12px 0 8px}p{color:#cbd5e1;line-height:1.6}.meta{margin-top:32px;display:flex;justify-content:space-between;border-top:1px solid rgba(255,255,255,.12);padding-top:18px;font-family:monospace;font-size:12px;color:#94a3b8}</style></head>
<body><div class="card"><div class="k">Q-Immerse · Quantum Competency Record</div><h1>${name.replace(/</g, '&lt;')}</h1>
<p>Has completed verified interactive quantum computing practice on <strong>Q-Immerse</strong>, mastering ${masteredCount} of ${cards.length} FSRS flashcards and ${missionCount} Studio 3D virtual lab missions.</p>
<p style="font-size:12px;color:#64748b">Note: This is a self-directed interactive competency record generated from browser mastery logs, not an accredited university degree.</p>
<div class="meta"><span>ID: ${certId}</span><span>Issued: ${new Date().toISOString().slice(0, 10)}</span></div></div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Q-Immerse-Competency-${certId}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="qi-page">
      <header className="qi-page-head">
        <div>
          <p className="qi-kicker">VERIFIED PORTFOLIO RECORD</p>
          <h1>Quantum Competency Certificate</h1>
          <p className="qi-lead">
            Earn a printable competency record backed by your completed Studio 3D lab missions and FSRS spaced-repetition mastery.
          </p>
        </div>
        <button
          type="button"
          className="qi-btn qi-btn-primary"
          onClick={downloadCertificate}
        >
          <Download size={15} /> Download Certificate
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 qi-panel" style={{
          padding: 36,
          background: 'radial-gradient(ellipse 75% 75% at 88% 10%, rgba(34,211,238,0.14), rgba(11,16,27,0.98) 65%)',
          borderColor: unlocked ? 'rgba(16,185,129,0.45)' : 'rgba(34,211,238,0.28)',
        }}>
          <div className="flex items-center justify-between gap-2">
            <span className="qi-kicker" style={{ margin: 0 }}>Q-IMMERSE · COMPETENCY CARD</span>
            <Award size={28} className={unlocked ? 'text-emerald-300' : 'text-cyan-300'} />
          </div>
          <div className="mt-4">
            <p className="text-xs text-slate-400 m-0">Awarded to</p>
            <h2 className="text-3xl font-bold text-white m-0 mt-1">{name || 'Quantum Explorer'}</h2>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
            For hands-on exploration across Q-Immerse’s Studio 3D quantum labs, interactive dilution refrigerator atlas, and FSRS active-recall decks.
          </p>
          <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap justify-between gap-3 text-xs font-mono text-slate-400">
            <span>Verification ID: <strong className="text-cyan-300">{certId}</strong></span>
            <span>Status: <strong className={unlocked ? 'text-emerald-300' : 'text-amber-300'}>{unlocked ? 'UNLOCKED' : 'IN PROGRESS'}</strong></span>
          </div>
        </section>

        <aside className="lg:col-span-4 qi-panel">
          <div className="qi-field">
            <label>Name on Certificate</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" />
          </div>
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <p className="qi-kicker" style={{ margin: 0 }}>MASTERY CHECKLIST</p>
            {criteria.map((c) => (
              <div key={c.label} className="flex items-start gap-2.5 text-xs">
                {c.done ? (
                  <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <Circle size={16} className="text-slate-500 flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <div className={c.done ? 'text-white font-semibold' : 'text-slate-300'}>{c.label}</div>
                  <div className="font-mono text-[10.5px] text-slate-400">{c.current} / {c.target}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-white/10 flex gap-2 flex-wrap">
            <Link to="/flashcards" className="qi-mod-deck-btn">Review Cards</Link>
            <Link to="/experiments" className="qi-mod-deck-btn">Complete Missions</Link>
          </div>
          <p className="text-[10.5px] text-slate-500 flex items-start gap-1.5 m-0">
            <ShieldCheck size={13} className="flex-shrink-0 mt-0.5" />
            Portfolio competency record only — not an accredited degree.
          </p>
        </aside>
      </div>
    </div>
  );
}
