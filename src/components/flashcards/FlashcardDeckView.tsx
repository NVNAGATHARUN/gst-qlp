import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Star,
  Undo2,
  CheckCircle2,
} from 'lucide-react';
import type { QuantumFlashcard } from '../../lib/flashcards/quantumDeckBank';
import {
  computeRetrievability,
  scheduleCard,
  type FsrsRating,
} from '../../lib/flashcards/fsrsEngine';
import { useFlashcards } from '../../providers/FlashcardProvider';
import FlashcardMath from './FlashcardMath';

interface FlashcardDeckViewProps {
  cards: QuantumFlashcard[];
  compact?: boolean;
  cramMode?: boolean;
  onCardAction?: () => void;
  enableKeyboard?: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
}

const RATING_META: {
  rating: FsrsRating;
  label: string;
  key: string;
  tone: 'again' | 'hard' | 'good' | 'easy';
}[] = [
  { rating: 1, label: 'Again', key: '1', tone: 'again' },
  { rating: 2, label: 'Hard', key: '2', tone: 'hard' },
  { rating: 3, label: 'Good', key: '3', tone: 'good' },
  { rating: 4, label: 'Easy', key: '4', tone: 'easy' },
];

export default function FlashcardDeckView({
  cards,
  compact = false,
  cramMode = false,
  onCardAction,
  enableKeyboard = true,
  emptyTitle = 'All caught up for now.',
  emptySubtitle = 'Every card in this deck has been scheduled by FSRS. Toggle Cram Mode to review ahead of schedule.',
}: FlashcardDeckViewProps) {
  const { memories, rateCard, toggleStar, undoLast, canUndo } = useFlashcards();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [sessionDone, setSessionDone] = useState(0);
  const [sessionTotal, setSessionTotal] = useState(() => Math.max(1, cards.length));
  const [completed, setCompleted] = useState(false);

  const deckKey = useMemo(() => cards.map((c) => c.id).join('|'), [cards]);

  useEffect(() => {
    setIndex(0);
    setFlipped(false);
    setShowHint(false);
    setCompleted(false);
    setSessionDone(0);
    setSessionTotal(Math.max(1, cards.length));
  }, [deckKey, cards.length]);

  const current = cards[index];
  const currentMem = current ? memories[current.id] : undefined;
  const retention = currentMem ? Math.round(computeRetrievability(currentMem) * 100) : null;

  const previews = useMemo(() => {
    if (!current) return {} as Record<FsrsRating, string>;
    return {
      1: scheduleCard(currentMem, current.id, 1).label,
      2: scheduleCard(currentMem, current.id, 2).label,
      3: scheduleCard(currentMem, current.id, 3).label,
      4: scheduleCard(currentMem, current.id, 4).label,
    };
  }, [current, currentMem]);

  const handleRate = useCallback(
    (rating: FsrsRating) => {
      if (!current) return;
      rateCard(current.id, rating);
      setSessionDone((d) => d + 1);
      setFlipped(false);
      setShowHint(false);
      onCardAction?.();

      if (index + 1 >= cards.length) {
        setCompleted(true);
      } else {
        setIndex((i) => i + 1);
      }
    },
    [current, rateCard, index, cards.length, onCardAction]
  );

  const handleAskAria = useCallback(() => {
    if (!current) return;
    const eq = current.backLatex ? ` Key equation: ${current.backLatex}.` : '';
    const prompt = `Help me deeply understand this quantum flashcard.\nQuestion: "${current.front}"\nAnswer: "${current.back}"${eq}\nGive me a clear intuition and a quick mental check.`;
    window.dispatchEvent(
      new CustomEvent('quantum-lens:open-mentor', { detail: { prompt } })
    );
  }, [current]);

  useEffect(() => {
    if (!enableKeyboard || !current || completed) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleRate(Number(e.key) as FsrsRating);
      } else if (e.key.toLowerCase() === 'h' && !flipped) {
        e.preventDefault();
        setShowHint((v) => !v);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        toggleStar(current.id);
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        handleAskAria();
      } else if (e.key.toLowerCase() === 'z' && canUndo) {
        e.preventDefault();
        undoLast();
        setIndex((i) => Math.max(0, i - 1));
        setSessionDone((d) => Math.max(0, d - 1));
        setCompleted(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enableKeyboard, current, completed, flipped, handleRate, toggleStar, handleAskAria, canUndo, undoLast]);

  if (cards.length === 0 || completed) {
    return (
      <div className={`qi-fc-empty ${compact ? 'is-compact' : ''}`}>
        <div className="qi-fc-empty-icon">
          <CheckCircle2 size={28} />
        </div>
        <h3>{completed ? 'Session complete.' : emptyTitle}</h3>
        <p>
          {completed
            ? `You reviewed ${sessionDone} card${sessionDone === 1 ? '' : 's'}. FSRS scheduled your next reviews right before forgetting.`
            : emptySubtitle}
        </p>
        {cards.length > 0 && (
          <button
            type="button"
            className="qi-btn qi-btn-secondary"
            onClick={() => {
              setIndex(0);
              setCompleted(false);
              setFlipped(false);
              setShowHint(false);
              setSessionDone(0);
            }}
          >
            <RotateCcw size={15} />
            {cramMode ? 'Run another pass' : 'Review again'}
          </button>
        )}
      </div>
    );
  }

  const pct = Math.min(100, Math.round((index / Math.max(1, sessionTotal)) * 100));

  return (
    <div className={`qi-fc-stage ${compact ? 'is-compact' : ''}`}>
      {/* Progress bar & controls */}
      <div className="qi-fc-meta-bar">
        <div className="qi-fc-progress-wrap">
          <span className="qi-fc-counter">
            <strong>{index + 1}</strong> / {cards.length}
          </span>
          <div className="qi-fc-progress-track">
            <div className="qi-fc-progress-fill" style={{ width: `${pct}%` }} />
          </div>
          {retention !== null && (
            <span className="qi-fc-retention" title="Estimated FSRS recall probability">
              {retention}% recall
            </span>
          )}
        </div>
        <div className="qi-fc-actions-mini">
          <button
            type="button"
            className="qi-icon-chip"
            title="Undo last rating (Z)"
            disabled={!canUndo}
            onClick={() => {
              undoLast();
              setIndex((i) => Math.max(0, i - 1));
              setSessionDone((d) => Math.max(0, d - 1));
              setFlipped(false);
            }}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className={`qi-icon-chip ${currentMem?.starred ? 'is-starred' : ''}`}
            title="Star card (S)"
            onClick={() => toggleStar(current.id)}
          >
            <Star size={14} fill={currentMem?.starred ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      {/* 3D Flip Perspective Card */}
      <div className={`qi-fc-perspective ${compact ? 'is-compact' : ''}`}>
        <div
          role="button"
          tabIndex={0}
          aria-label={flipped ? 'Flashcard answer shown — click to flip back' : 'Click to reveal answer'}
          className={`qi-fc-card ${flipped ? 'is-flipped' : ''}`}
          onClick={() => setFlipped((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setFlipped((v) => !v);
            }
          }}
        >
          {/* FRONT FACE */}
          <div className="qi-fc-face qi-fc-front">
            <div className="qi-fc-face-top">
              <div className="qi-fc-badges">
                <span className={`qi-fc-pill ${current.misconception ? 'is-myth' : ''}`}>
                  {current.misconception && <AlertTriangle size={11} />}
                  {current.category}
                </span>
                <span className="qi-fc-diff">{current.difficulty}</span>
              </div>
              <span className="qi-fc-side-tag">PROMPT</span>
            </div>

            <div className="qi-fc-body">
              <p className="qi-fc-question">{current.front}</p>
              {current.frontLatex && <FlashcardMath latex={current.frontLatex} compact={compact} />}
              {showHint && (
                <div
                  className="qi-fc-hint"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Lightbulb size={14} />
                  <span>{current.hint}</span>
                </div>
              )}
            </div>

            <div className="qi-fc-face-bottom">
              <button
                type="button"
                className="qi-fc-inline-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHint((v) => !v);
                }}
              >
                <Lightbulb size={13} />
                {showHint ? 'Hide hint' : 'Hint'}
                <kbd>H</kbd>
              </button>
              <span className="qi-fc-flip-cue">
                Flip for answer <kbd>Space</kbd>
              </span>
            </div>
          </div>

          {/* BACK FACE */}
          <div className="qi-fc-face qi-fc-back">
            <div className="qi-fc-face-top">
              <div className="qi-fc-badges">
                <span className="qi-fc-pill is-answer">ANSWER</span>
                <span className="qi-fc-diff">{current.category}</span>
              </div>
              <span className="qi-fc-side-tag">RECALL</span>
            </div>

            <div className="qi-fc-body">
              <p className="qi-fc-answer">{current.back}</p>
              {current.backLatex && <FlashcardMath latex={current.backLatex} compact={compact} />}
              <div className="qi-fc-why">
                <strong>Why it matters:</strong> {current.whyItMatters}
              </div>
            </div>

            <div
              className="qi-fc-face-bottom"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="qi-fc-inline-btn is-aria"
                onClick={handleAskAria}
              >
                <Sparkles size={13} />
                Ask Aria <kbd>A</kbd>
              </button>
              {current.route && (
                <Link to={current.route} className="qi-fc-lab-link">
                  {current.routeLabel || 'Open lab'} <ArrowUpRight size={13} />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action / FSRS 4-Button Rating Bar */}
      {!flipped ? (
        <button
          type="button"
          className="qi-btn qi-btn-primary qi-fc-reveal-btn"
          onClick={() => setFlipped(true)}
        >
          Reveal answer <kbd>Space</kbd>
        </button>
      ) : (
        <div className="qi-fc-rating-grid" role="group" aria-label="Rate your recall">
          {RATING_META.map((item) => (
            <button
              key={item.rating}
              type="button"
              className={`qi-fc-rate is-${item.tone}`}
              onClick={() => handleRate(item.rating)}
            >
              <span className="qi-fc-rate-top">
                <strong>{item.label}</strong>
                <kbd>{item.key}</kbd>
              </span>
              <span className="qi-fc-rate-int">{previews[item.rating]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
