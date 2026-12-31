import React, { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Flame,
  Layers,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useFlashcards } from '../providers/FlashcardProvider';
import {
  computeRetrievability,
  isCardDue,
  isCardMastered,
} from '../lib/flashcards/fsrsEngine';
import type { QuantumFlashcard } from '../lib/flashcards/quantumDeckBank';
import FlashcardDeckView from '../components/flashcards/FlashcardDeckView';
import FlashcardMath from '../components/flashcards/FlashcardMath';

type StudyMode = 'flip' | 'quiz' | 'match' | 'browse';

function ForgettingCurveSvg() {
  return (
    <svg viewBox="0 0 280 96" className="qi-fc-curve" aria-label="FSRS forgetting curve illustration">
      <defs>
        <linearGradient id="qiCurveCyan" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <line x1="20" y1="78" x2="268" y2="78" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
      <line x1="20" y1="22" x2="268" y2="22" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" strokeWidth="1" />
      {/* Unreviewed decay */}
      <path
        d="M 22 18 Q 52 58 110 72 T 262 76"
        fill="none"
        stroke="rgba(244,63,94,0.45)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />
      {/* FSRS spaced reviews */}
      <path
        d="M 22 18 Q 42 40 62 46 L 62 18 Q 96 34 128 38 L 128 18 Q 186 28 262 32"
        fill="none"
        stroke="url(#qiCurveCyan)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="62" cy="18" r="3" fill="#22d3ee" />
      <circle cx="128" cy="18" r="3" fill="#22d3ee" />
      <circle cx="262" cy="32" r="3" fill="#10b981" />
      <text x="24" y="13" fill="#8c9bb5" fontSize="9.5" fontFamily="JetBrains Mono, monospace">100%</text>
      <text x="180" y="71" fill="rgba(244,63,94,0.85)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">No review</text>
      <text x="166" y="21" fill="#22d3ee" fontSize="9.5" fontFamily="JetBrains Mono, monospace">FSRS retention</text>
    </svg>
  );
}

function QuizModeView({ cards }: { cards: QuantumFlashcard[] }) {
  const { rateCard } = useFlashcards();
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const deckKey = useMemo(() => cards.map((c) => c.id).join('|'), [cards]);
  useEffect(() => {
    setIdx(0);
    setSelected(null);
    setScore(0);
    setDone(false);
  }, [deckKey]);

  const current = cards[idx];
  const options = useMemo(() => {
    if (!current) return [];
    const pool = cards.filter((c) => c.id !== current.id);
    const distractors = [...pool]
      .sort((a, b) => a.id.localeCompare(b.id) - (idx % 3 === 0 ? 1 : -1))
      .slice(0, 3);
    const all = [current, ...distractors];
    // deterministic shuffle per card index
    return all.sort((a, b) => {
      const ha = (a.id.charCodeAt(0) * 31 + idx * 7) % 97;
      const hb = (b.id.charCodeAt(0) * 31 + idx * 7) % 97;
      return ha - hb;
    });
  }, [current, cards, idx]);

  if (cards.length < 2) {
    return (
      <div className="qi-fc-empty">
        <h3>Need at least 2 cards for Quiz mode.</h3>
        <p>Select a larger deck or switch to FSRS Flip mode.</p>
      </div>
    );
  }

  if (done) {
    const pct = Math.round((score / cards.length) * 100);
    return (
      <div className="qi-fc-empty">
        <div className="qi-fc-empty-icon">
          <Trophy size={28} />
        </div>
        <h3>Quiz complete — {pct}% accuracy</h3>
        <p>
          You answered {score} of {cards.length} correctly. Every answer also updated your FSRS memory schedule.
        </p>
        <button
          type="button"
          className="qi-btn qi-btn-primary"
          onClick={() => {
            setIdx(0);
            setSelected(null);
            setScore(0);
            setDone(false);
          }}
        >
          <RotateCcw size={15} /> Retake Quiz
        </button>
      </div>
    );
  }

  const choose = (optId: string) => {
    if (selected) return;
    setSelected(optId);
    const ok = optId === current.id;
    if (ok) {
      setScore((s) => s + 1);
      rateCard(current.id, 3);
    } else {
      rateCard(current.id, 1);
    }
  };

  return (
    <div className="qi-quiz-box">
      <div className="qi-fc-meta-bar">
        <span className="qi-fc-counter">
          Question <strong>{idx + 1}</strong> / {cards.length}
        </span>
        <span className="qi-fc-retention">Score: {score}</span>
      </div>
      <div className="qi-quiz-prompt">
        <span className="qi-fc-pill">{current.category}</span>
        <h3>{current.front}</h3>
        {current.frontLatex && <FlashcardMath latex={current.frontLatex} compact />}
      </div>
      <div className="qi-quiz-options">
        {options.map((opt, i) => {
          const isPicked = selected === opt.id;
          const isCorrect = opt.id === current.id;
          let cls = 'qi-quiz-opt';
          if (selected) {
            if (isCorrect) cls += ' is-correct';
            else if (isPicked) cls += ' is-wrong';
          }
          return (
            <button
              key={opt.id}
              type="button"
              className={cls}
              disabled={!!selected}
              onClick={() => choose(opt.id)}
            >
              <span className="qi-quiz-letter">{String.fromCharCode(65 + i)}</span>
              <span>{opt.back.length > 140 ? `${opt.back.slice(0, 140)}…` : opt.back}</span>
            </button>
          );
        })}
      </div>
      {selected && (
        <div className="qi-quiz-feedback">
          <p>
            <strong>{selected === current.id ? 'Exact match.' : 'Not quite — remember:'}</strong>{' '}
            {current.whyItMatters}
          </p>
          <button
            type="button"
            className="qi-btn qi-btn-primary"
            onClick={() => {
              if (idx + 1 >= cards.length) setDone(true);
              else {
                setIdx((v) => v + 1);
                setSelected(null);
              }
            }}
          >
            {idx + 1 >= cards.length ? 'Finish Quiz' : 'Next Question'}
          </button>
        </div>
      )}
    </div>
  );
}

function MatchBlitzView({ cards }: { cards: QuantumFlashcard[] }) {
  const sample = useMemo(() => cards.slice(0, 6), [cards]);
  const [seed, setSeed] = useState(0);
  const [pickedPrompt, setPickedPrompt] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const answers = useMemo(() => {
    return [...sample].sort((a, b) => {
      const ha = (a.id.charCodeAt(a.id.length - 1) * 19 + seed * 13) % 89;
      const hb = (b.id.charCodeAt(b.id.length - 1) * 19 + seed * 13) % 89;
      return ha - hb;
    });
  }, [sample, seed]);

  const finished = matched.length === sample.length && sample.length > 0;

  useEffect(() => {
    setMatched([]);
    setPickedPrompt(null);
    setElapsed(0);
  }, [sample, seed]);

  useEffect(() => {
    if (finished || sample.length < 2) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [finished, sample.length]);

  const tryMatch = (ansId: string) => {
    if (!pickedPrompt || matched.includes(ansId)) return;
    if (pickedPrompt === ansId) {
      setMatched((m) => [...m, ansId]);
      setPickedPrompt(null);
    } else {
      setWrongPair(ansId);
      window.setTimeout(() => setWrongPair(null), 450);
    }
  };

  if (sample.length < 2) {
    return (
      <div className="qi-fc-empty">
        <h3>Select a deck with at least 2 cards for Match Blitz.</h3>
      </div>
    );
  }

  return (
    <div className="qi-match-wrap">
      <div className="qi-fc-meta-bar">
        <span className="qi-fc-counter">
          Matched <strong>{matched.length}</strong> / {sample.length}
        </span>
        <div className="qi-fc-actions-mini">
          <span className="qi-fc-retention">{elapsed}s</span>
          <button
            type="button"
            className="qi-icon-chip"
            title="Shuffle round"
            onClick={() => setSeed((s) => s + 1)}
          >
            <Shuffle size={14} />
          </button>
        </div>
      </div>

      {finished ? (
        <div className="qi-fc-empty">
          <div className="qi-fc-empty-icon">
            <Zap size={28} />
          </div>
          <h3>Board cleared in {elapsed}s!</h3>
          <p>Fast visual association reinforces formula-to-concept recall.</p>
          <button type="button" className="qi-btn qi-btn-primary" onClick={() => setSeed((s) => s + 1)}>
            <RotateCcw size={15} /> Play Again
          </button>
        </div>
      ) : (
        <div className="qi-match-grid">
          <div className="qi-match-col">
            <span className="qi-match-head">CONCEPT / PROMPT</span>
            {sample.map((c) => {
              const isMatched = matched.includes(c.id);
              const isPicked = pickedPrompt === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={isMatched}
                  className={`qi-match-tile ${isPicked ? 'is-picked' : ''} ${isMatched ? 'is-matched' : ''}`}
                  onClick={() => setPickedPrompt(c.id)}
                >
                  <small>{c.category}</small>
                  <span>{c.front.length > 90 ? `${c.front.slice(0, 90)}…` : c.front}</span>
                </button>
              );
            })}
          </div>
          <div className="qi-match-col">
            <span className="qi-match-head">EXACT ANSWER</span>
            {answers.map((c) => {
              const isMatched = matched.includes(c.id);
              const isWrong = wrongPair === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={isMatched}
                  className={`qi-match-tile ${isWrong ? 'is-wrong' : ''} ${isMatched ? 'is-matched' : ''}`}
                  onClick={() => tryMatch(c.id)}
                >
                  <span>{c.back.length > 105 ? `${c.back.slice(0, 105)}…` : c.back}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Flashcards() {
  const {
    cards,
    decks,
    memories,
    dueCount,
    masteredCount,
    avgRetention,
    reviewedToday,
    dailyGoal,
    streak,
    xp,
    heatmap7d,
    getCardsForFilter,
    getDeckStats,
    toggleStar,
    addCustomCard,
    deleteCustomCard,
  } = useFlashcards();

  const [activeDeck, setActiveDeck] = useState<string>('all');
  const [mode, setMode] = useState<StudyMode>('flip');
  const [cramMode, setCramMode] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Custom card form state
  const [newFront, setNewFront] = useState('');
  const [newFrontLatex, setNewFrontLatex] = useState('');
  const [newBack, setNewBack] = useState('');
  const [newBackLatex, setNewBackLatex] = useState('');
  const [newHint, setNewHint] = useState('');
  const [newWhy, setNewWhy] = useState('');
  const [newCategory, setNewCategory] = useState('Custom Note');

  const deckCards = useMemo(() => {
    const base = getCardsForFilter({ deckId: activeDeck });
    if (cramMode || activeDeck === 'due' || activeDeck === 'starred' || mode !== 'flip') {
      return base;
    }
    const due = base.filter((c) => isCardDue(memories[c.id]));
    return due;
  }, [activeDeck, cramMode, mode, getCardsForFilter, memories]);

  const browseCards = useMemo(() => {
    const base = getCardsForFilter({ deckId: activeDeck });
    if (!search.trim()) return base;
    const q = search.toLowerCase();
    return base.filter((c) =>
      `${c.front} ${c.back} ${c.category} ${c.whyItMatters}`.toLowerCase().includes(q)
    );
  }, [activeDeck, search, getCardsForFilter]);

  const goalPct = Math.min(100, Math.round((reviewedToday / Math.max(1, dailyGoal)) * 100));
  const maxHeat = Math.max(1, ...heatmap7d.map((d) => d.count));

  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    addCustomCard({
      deckId: 'custom',
      category: newCategory.trim() || 'Custom Note',
      difficulty: 'Core',
      front: newFront.trim(),
      frontLatex: newFrontLatex.trim() || undefined,
      back: newBack.trim(),
      backLatex: newBackLatex.trim() || undefined,
      hint: newHint.trim() || 'Recall the defining principle or equation.',
      whyItMatters: newWhy.trim() || 'Personal active-recall card saved in your browser.',
    });
    setNewFront('');
    setNewFrontLatex('');
    setNewBack('');
    setNewBackLatex('');
    setNewHint('');
    setNewWhy('');
    setCreateOpen(false);
    setActiveDeck('custom');
  };

  return (
    <div className="qi-page qi-fc-page">
      {/* Header */}
      <header className="qi-page-head">
        <div>
          <p className="qi-kicker">SPACED REPETITION · FSRS ENGINE</p>
          <h1>Quantum Flashcards Studio</h1>
          <p className="qi-lead">
            Active recall powered by KaTeX equations, 3D flip physics, misconception busters, and direct links to all 12 Studio 3D labs.
          </p>
        </div>
        <div className="qi-head-actions">
          <button
            type="button"
            className="qi-btn qi-btn-secondary"
            onClick={() => setCramMode((v) => !v)}
          >
            <Zap size={15} />
            {cramMode ? 'Cram: On' : 'Schedule Only'}
          </button>
          <button
            type="button"
            className="qi-btn qi-btn-primary"
            onClick={() => setCreateOpen(true)}
          >
            <Plus size={15} /> New Card
          </button>
        </div>
      </header>

      {/* Telemetry Strip */}
      <section className="qi-fc-telemetry" aria-label="Study telemetry">
        <div className="qi-stat-card">
          <div className="qi-stat-top">
            <span>Due Today</span>
            <Layers size={15} className="qi-c-cyan" />
          </div>
          <div className="qi-stat-val">
            {dueCount}
            <small style={{ marginLeft: 6 }}>/ {cards.length} cards</small>
          </div>
          <div className="qi-stat-bar">
            <i style={{ width: `${goalPct}%` }} />
          </div>
          <span className="qi-stat-sub">
            {reviewedToday} / {dailyGoal} daily goal · {goalPct}%
          </span>
        </div>

        <div className="qi-stat-card">
          <div className="qi-stat-top">
            <span>Mastered</span>
            <CheckCircle2 size={15} className="qi-c-emerald" />
          </div>
          <div className="qi-stat-val">
            {masteredCount}
            <small style={{ marginLeft: 6 }}>{masteredCount === 1 ? 'card' : 'cards'}</small>
          </div>
          <span className="qi-stat-sub">Avg recall probability: {avgRetention}%</span>
        </div>

        <div className="qi-stat-card">
          <div className="qi-stat-top">
            <span>Study Streak</span>
            <Flame size={15} className="qi-c-amber" />
          </div>
          <div className="qi-stat-val">
            {streak}
            <small style={{ marginLeft: 6 }}>{streak === 1 ? 'day' : 'days'}</small>
          </div>
          <div className="qi-heatmap" aria-label="7-day review activity">
            {heatmap7d.map((d) => (
              <div key={d.key} className="qi-heat-col" title={`${d.label}: ${d.count} reviewed`}>
                <span
                  className={`qi-heat-bar ${d.count > 0 ? 'is-active' : ''}`}
                  style={{ height: `${Math.max(18, Math.round((d.count / maxHeat) * 100))}%` }}
                />
                <small>{d.label[0]}</small>
              </div>
            ))}
          </div>
        </div>

        <div className="qi-stat-card qi-curve-card">
          <div className="qi-stat-top">
            <span>Forgetting Curve</span>
            <Sparkles size={15} className="qi-c-cyan" />
          </div>
          <ForgettingCurveSvg />
          <span className="qi-stat-sub">{xp} XP earned · Power-law FSRS</span>
        </div>
      </section>

      {/* Main Studio Grid */}
      <div className="qi-fc-layout">
        {/* Left: Deck Picker */}
        <aside className="qi-fc-decks" aria-label="Flashcard decks">
          <div className="qi-fc-decks-head">DECKS</div>
          {[
            { id: 'all', title: 'All Cards Mix', sub: `${cards.length} curated & custom`, accent: '#22d3ee' },
            { id: 'due', title: 'Due Now', sub: `${dueCount} ready to recall`, accent: '#f59e0b' },
            { id: 'starred', title: 'Starred', sub: 'Bookmarked focus cards', accent: '#f59e0b' },
          ].map((quick) => {
            const st = getDeckStats(quick.id);
            return (
              <button
                key={quick.id}
                type="button"
                className={`qi-deck-item ${activeDeck === quick.id ? 'is-active' : ''}`}
                onClick={() => setActiveDeck(quick.id)}
              >
                <span className="qi-deck-dot" style={{ background: quick.accent }} />
                <div className="qi-deck-copy">
                  <strong>{quick.title}</strong>
                  <small>{quick.sub}</small>
                </div>
                <span className="qi-deck-count">{st.total}</span>
              </button>
            );
          })}

          <div className="qi-fc-decks-head">COLLECTIONS & MODULES</div>
          {decks.map((d) => {
            const st = getDeckStats(d.id);
            const pct = st.total ? Math.round((st.mastered / st.total) * 100) : 0;
            return (
              <button
                key={d.id}
                type="button"
                className={`qi-deck-item ${activeDeck === d.id ? 'is-active' : ''}`}
                onClick={() => setActiveDeck(d.id)}
              >
                <span className="qi-deck-dot" style={{ background: d.accent }} />
                <div className="qi-deck-copy">
                  <strong>{d.title}</strong>
                  <small>{st.due} due · {pct}% mastered</small>
                </div>
                <span className="qi-deck-count">{st.total}</span>
              </button>
            );
          })}
        </aside>

        {/* Right: Active Study Stage */}
        <section className="qi-fc-main">
          {/* Mode Tabs */}
          <div className="qi-fc-modes" role="tablist" aria-label="Study modes">
            {[
              { id: 'flip' as StudyMode, label: 'FSRS Flip', icon: Layers },
              { id: 'quiz' as StudyMode, label: 'Quick Quiz', icon: ListChecks },
              { id: 'match' as StudyMode, label: 'Match Blitz', icon: Shuffle },
              { id: 'browse' as StudyMode, label: 'Browse All', icon: BookOpen },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                className={`qi-mode-tab ${mode === id ? 'is-active' : ''}`}
                onClick={() => setMode(id)}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          {mode === 'flip' && (
            <FlashcardDeckView
              cards={deckCards}
              cramMode={cramMode}
              enableKeyboard={!createOpen}
            />
          )}

          {mode === 'quiz' && <QuizModeView cards={deckCards} />}

          {mode === 'match' && <MatchBlitzView cards={deckCards} />}

          {mode === 'browse' && (
            <div className="qi-browse-wrap">
              <div className="qi-browse-bar">
                <Search size={15} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search questions, equations, myths, or labs…"
                />
                <span>{browseCards.length} cards</span>
              </div>
              <div className="qi-browse-list">
                {browseCards.map((c) => {
                  const mem = memories[c.id];
                  const mastered = isCardMastered(mem);
                  const ret = mem ? Math.round(computeRetrievability(mem) * 100) : null;
                  return (
                    <article key={c.id} className="qi-browse-row">
                      <div className="qi-browse-copy">
                        <div className="qi-fc-badges">
                          <span className={`qi-fc-pill ${c.misconception ? 'is-myth' : ''}`}>
                            {c.misconception && <AlertTriangle size={11} />}
                            {c.category}
                          </span>
                          <span className={`qi-state-badge ${mastered ? 'is-mastered' : mem ? 'is-learning' : ''}`}>
                            {mastered ? 'Mastered' : mem ? `Learning · ${ret}%` : 'New'}
                          </span>
                        </div>
                        <h4>{c.front}</h4>
                        <p>{c.back}</p>
                        {c.route && (
                          <Link to={c.route} className="qi-fc-lab-link">
                            {c.routeLabel || 'Open resource'}
                          </Link>
                        )}
                      </div>
                      <div className="qi-browse-actions">
                        <button
                          type="button"
                          className={`qi-icon-chip ${mem?.starred ? 'is-starred' : ''}`}
                          onClick={() => toggleStar(c.id)}
                          aria-label="Star card"
                        >
                          <Star size={14} fill={mem?.starred ? 'currentColor' : 'none'} />
                        </button>
                        {c.isCustom && (
                          <button
                            type="button"
                            className="qi-icon-chip is-danger"
                            onClick={() => deleteCustomCard(c.id)}
                            aria-label="Delete custom card"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Create Custom Flashcard Modal */}
      {createOpen && (
        <div className="qi-modal-backdrop" onClick={() => setCreateOpen(false)}>
          <div
            className="qi-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Create custom flashcard"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="qi-modal-head">
              <div>
                <span className="qi-kicker">CUSTOM ACTIVE RECALL</span>
                <h2>Author a Quantum Card</h2>
              </div>
              <button type="button" className="qi-icon-chip" onClick={() => setCreateOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={submitCustom} className="qi-modal-form">
              <div className="qi-field">
                <label>Category</label>
                <input
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="e.g. Exam Prep, Shor’s Algorithm"
                />
              </div>
              <div className="qi-field">
                <label>Front Question *</label>
                <textarea
                  rows={2}
                  required
                  value={newFront}
                  onChange={(e) => setNewFront(e.target.value)}
                  placeholder="Ask a sharp recall question…"
                />
              </div>
              <div className="qi-field">
                <label>Front LaTeX (optional)</label>
                <input
                  value={newFrontLatex}
                  onChange={(e) => setNewFrontLatex(e.target.value)}
                  placeholder="e.g. H|0\\rangle = \\;?"
                />
                {newFrontLatex && <FlashcardMath latex={newFrontLatex} compact />}
              </div>
              <div className="qi-field">
                <label>Back Answer *</label>
                <textarea
                  rows={2}
                  required
                  value={newBack}
                  onChange={(e) => setNewBack(e.target.value)}
                  placeholder="Clear, concise conceptual answer…"
                />
              </div>
              <div className="qi-field">
                <label>Back LaTeX (optional)</label>
                <input
                  value={newBackLatex}
                  onChange={(e) => setNewBackLatex(e.target.value)}
                  placeholder="e.g. |+\\rangle = \\frac{|0\\rangle + |1\\rangle}{\\sqrt{2}}"
                />
                {newBackLatex && <FlashcardMath latex={newBackLatex} compact />}
              </div>
              <div className="qi-field-row">
                <div className="qi-field">
                  <label>Hint (optional)</label>
                  <input value={newHint} onChange={(e) => setNewHint(e.target.value)} placeholder="Quick mental nudge" />
                </div>
                <div className="qi-field">
                  <label>Why it matters (optional)</label>
                  <input value={newWhy} onChange={(e) => setNewWhy(e.target.value)} placeholder="Connection or lab tie-in" />
                </div>
              </div>
              <div className="qi-modal-actions">
                <button type="button" className="qi-btn qi-btn-secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="qi-btn qi-btn-primary">
                  <Plus size={15} /> Save to My Deck
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
