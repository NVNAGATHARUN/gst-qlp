import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Layers, X } from 'lucide-react';
import { useFlashcards } from '../../providers/FlashcardProvider';
import { LAB_FLASHCARD_LABELS } from '../../lib/flashcards/quantumDeckBank';
import FlashcardDeckView from './FlashcardDeckView';

export default function FlashcardQuickDrawer() {
  const {
    quickDrawerOpen,
    quickDrawerFilter,
    closeQuickDrawer,
    getCardsForFilter,
    dueCount,
    decks,
  } = useFlashcards();

  const drawerCards = useMemo(() => {
    if (!quickDrawerFilter) {
      const due = getCardsForFilter({ deckId: 'due' });
      return due.length > 0 ? due : getCardsForFilter({ deckId: 'all' });
    }
    const filtered = getCardsForFilter(quickDrawerFilter);
    return filtered.length > 0 ? filtered : getCardsForFilter({ deckId: 'labs-3d' });
  }, [quickDrawerFilter, getCardsForFilter]);

  const title = useMemo(() => {
    if (quickDrawerFilter?.title) return quickDrawerFilter.title;
    if (quickDrawerFilter?.labId) {
      return `${LAB_FLASHCARD_LABELS[quickDrawerFilter.labId] ?? quickDrawerFilter.labId} Cards`;
    }
    if (quickDrawerFilter?.deckId) {
      return decks.find((d) => d.id === quickDrawerFilter.deckId)?.title ?? 'Flashcard Drill';
    }
    return dueCount > 0 ? `Due Today (${dueCount})` : 'Quick Review';
  }, [quickDrawerFilter, decks, dueCount]);

  if (!quickDrawerOpen) return null;

  return (
    <div className="qi-drawer-backdrop" onClick={closeQuickDrawer}>
      <aside
        className="qi-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="qi-drawer-header">
          <div className="qi-drawer-title">
            <span className="qi-drawer-icon">
              <Layers size={16} />
            </span>
            <div>
              <span className="qi-drawer-kicker">SPACED REPETITION · FSRS</span>
              <h2>{title}</h2>
            </div>
          </div>
          <button
            type="button"
            className="qi-icon-chip"
            aria-label="Close flashcard drawer"
            onClick={closeQuickDrawer}
          >
            <X size={16} />
          </button>
        </div>

        <div className="qi-drawer-body">
          <FlashcardDeckView
            cards={drawerCards}
            compact
            enableKeyboard
          />
        </div>

        <div className="qi-drawer-footer">
          <span className="qi-drawer-hint">
            Shortcut: <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>F</kbd>
          </span>
          <Link
            to="/flashcards"
            className="qi-fc-lab-link"
            onClick={closeQuickDrawer}
          >
            Open full Flashcards Studio <ArrowUpRight size={14} />
          </Link>
        </div>
      </aside>
    </div>
  );
}
