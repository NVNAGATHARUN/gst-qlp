import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BookOpen, Globe2, Search, ShieldCheck, Sparkles } from 'lucide-react';
import {
  AICTE_NQM_MATRIX,
  BILINGUAL_GLOSSARY,
  QAIC_USE_CASES,
} from '../lib/ecosystemData';

export default function UseCasesHub() {
  const [tab, setTab] = useState<'qaic' | 'aicte' | 'telugu'>('qaic');
  const [query, setQuery] = useState('');

  const filteredGlossary = BILINGUAL_GLOSSARY.filter((t) =>
    `${t.en} ${t.te} ${t.translit} ${t.simpleEn}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="qi-page">
      <header className="qi-page-head">
        <div>
          <p className="qi-kicker">ECOSYSTEM ALIGNMENT · AQV · QAIC · NQM</p>
          <h1>Applied Quantum Use-Cases & Syllabus Bridge</h1>
          <p className="qi-lead">
            Connecting Q-Immerse’s 12 Studio 3D labs directly to Andhra Pradesh’s QAIC real-world sectors, AICTE / NQM undergraduate teaching outcomes, and bilingual English–Telugu learning.
          </p>
        </div>
        <Link to="/qpu-runner" className="qi-btn qi-btn-primary">
          BYO-QPU Runner <ArrowRight size={15} />
        </Link>
      </header>

      {/* Tab Switcher */}
      <div className="qi-fc-modes" role="tablist" aria-label="Ecosystem alignment sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'qaic'}
          className={`qi-mode-tab ${tab === 'qaic' ? 'is-active' : ''}`}
          onClick={() => setTab('qaic')}
        >
          <Sparkles size={14} /> QAIC / AP Use-Cases
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'aicte'}
          className={`qi-mode-tab ${tab === 'aicte' ? 'is-active' : ''}`}
          onClick={() => setTab('aicte')}
        >
          <BookOpen size={14} /> AICTE & NQM 12-Lab Matrix
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'telugu'}
          className={`qi-mode-tab ${tab === 'telugu' ? 'is-active' : ''}`}
          onClick={() => setTab('telugu')}
        >
          <Globe2 size={14} /> <span>English ↔ <span className="qi-telugu">తెలుగు</span> Glossary</span>
        </button>
      </div>

      {/* QAIC Use-Cases Grid */}
      {tab === 'qaic' && (
        <div className="qi-exp-grid">
          {QAIC_USE_CASES.map((uc) => (
            <article key={uc.id} className="qi-panel" style={{ gap: 12 }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg whitespace-nowrap"
                  style={{
                    color: uc.badgeColor,
                    background: `${uc.badgeColor}18`,
                    border: `1px solid ${uc.badgeColor}44`,
                  }}
                >
                  {uc.sector}
                </span>
                <span className="font-mono text-[10.5px] text-slate-400 whitespace-nowrap">{uc.qaicScale}</span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-white m-0">{uc.problemTitle}</h2>
                <p className="text-xs font-mono text-cyan-300 mt-1 m-0">{uc.algorithm}</p>
              </div>
              <p className="text-[13px] text-slate-300 leading-relaxed m-0">{uc.apContext}</p>
              <div className="text-[12px] text-slate-400 bg-white/[0.03] border border-white/[0.07] rounded-xl p-3">
                <strong className="text-slate-200">Lab Outcome:</strong> {uc.studentOutcome}
              </div>
              <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between">
                <Link to={uc.labRoute} className="qi-exp-launch">
                  Open {uc.qImmerseLab} <ArrowUpRight size={14} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* AICTE & NQM 12-Lab Syllabus Matrix */}
      {tab === 'aicte' && (
        <div className="qi-panel min-w-0">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-bold text-white m-0">
                Faculty-Ready 12-Lab Practical Matrix
              </h2>
              <p className="text-xs text-slate-400 m-0 mt-1">
                Mapped to India’s AICTE Minor Degree in Quantum Technologies & NQM Undergraduate Quantum Teaching Labs pillars.
              </p>
            </div>
            <Link to="/verification" className="qi-link-quiet">
              <ShieldCheck size={14} /> Exact vs Educational Models
            </Link>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-3">Lab</th>
                  <th className="py-2.5 pr-3">AICTE Syllabus Unit</th>
                  <th className="py-2.5 pr-3">NQM Pillar</th>
                  <th className="py-2.5 pr-3">Model</th>
                  <th className="py-2.5">Verified Practical Outcome</th>
                </tr>
              </thead>
              <tbody>
                {AICTE_NQM_MATRIX.map((row) => (
                  <tr key={row.labNum} className="border-b border-white/[0.06] hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <Link to={row.route} className="font-semibold text-cyan-300 hover:text-cyan-200">
                        {row.labNum} · {row.title}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 text-slate-200">{row.aicteUnit}</td>
                    <td className="py-3 pr-3 font-mono text-slate-300">{row.nqmPillar}</td>
                    <td className="py-3 pr-3">
                      <span
                        className="font-mono text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap"
                        style={
                          row.modelType === 'Exact'
                            ? { background: 'rgba(16,185,129,0.14)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.3)' }
                            : { background: 'rgba(245,158,11,0.14)', color: '#fde68a', border: '1px solid rgba(245,158,11,0.3)' }
                        }
                      >
                        {row.modelType}
                      </span>
                    </td>
                    <td className="py-3 text-slate-300">{row.keyOutcome}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bilingual English ↔ Telugu Glossary */}
      {tab === 'telugu' && (
        <div className="space-y-4">
          <div className="qi-browse-bar">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search English or Telugu terms…"
            />
            <span className="whitespace-nowrap">{filteredGlossary.length} terms</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGlossary.map((t) => (
              <article key={t.id} className="qi-panel" style={{ gap: 8 }}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white m-0">{t.en}</h3>
                    <div className="qi-telugu text-sm font-semibold text-cyan-300 mt-0.5">{t.te}</div>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 bg-white/5 px-2 py-0.5 rounded shrink-0">
                    {t.translit}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed m-0">{t.simpleEn}</p>
                <p className="qi-telugu text-xs text-slate-400 leading-relaxed m-0 pt-2 border-t border-white/[0.06]">
                  {t.simpleTe}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
