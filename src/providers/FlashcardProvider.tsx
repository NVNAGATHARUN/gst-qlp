import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  CORE_FLASHCARDS,
  FLASHCARD_DECKS,
  type FlashcardDeckMeta,
  type QuantumFlashcard,
} from '../lib/flashcards/quantumDeckBank';
import {
  DEFAULT_STORE_STATE,
  computeRetrievability,
  computeStreak,
  createDefaultMemory,
  getLast7DaysHeatmap,
  isCardDue,
  isCardMastered,
  scheduleCard,
  todayKey,
  type CardMemory,
  type FlashcardStoreState,
  type FsrsRating,
  type ReviewHistoryEntry,
} from '../lib/flashcards/fsrsEngine';

const STORE_KEY = 'qimmerse:flashcards:v1';
const CUSTOM_KEY = 'qimmerse:flashcards:custom:v1';

export interface FlashcardFilter {
  deckId?: string;
  labId?: string;
  starredOnly?: boolean;
  title?: string;
}

export interface DeckStats {
  total: number;
  due: number;
  newCount: number;
  learning: number;
  mastered: number;
  avgRetention: number; // 0..100
}

interface FlashcardContextValue {
  cards: QuantumFlashcard[];
  decks: FlashcardDeckMeta[];
  memories: Record<string, CardMemory>;
  dailyGoal: number;
  reviewedToday: number;
  streak: number;
  xp: number;
  dueCount: number;
  masteredCount: number;
  avgRetention: number;
  heatmap7d: { key: string; label: string; count: number }[];
  canUndo: boolean;
  rateCard: (cardId: string, rating: FsrsRating) => void;
  undoLast: () => void;
  toggleStar: (cardId: string) => void;
  addCustomCard: (card: Omit<QuantumFlashcard, 'id' | 'isCustom'>) => QuantumFlashcard;
  deleteCustomCard: (cardId: string) => void;
  setDailyGoal: (goal: number) => void;
  resetProgress: () => void;
  getCardsForFilter: (filter?: FlashcardFilter) => QuantumFlashcard[];
  getDeckStats: (deckId: string) => DeckStats;
  getLabStats: (labId: string) => DeckStats;
  quickDrawerOpen: boolean;
  quickDrawerFilter: FlashcardFilter | null;
  openQuickDrawer: (filter?: FlashcardFilter) => void;
  closeQuickDrawer: () => void;
}

const FlashcardContext = createContext<FlashcardContextValue | null>(null);

function loadStore(): FlashcardStoreState {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULT_STORE_STATE;
    const parsed = JSON.parse(raw) as Partial<FlashcardStoreState>;
    return {
      memories: parsed.memories ?? {},
      dailyLog: parsed.dailyLog ?? {},
      dailyGoal: parsed.dailyGoal ?? 15,
      xp: parsed.xp ?? 0,
      streak: parsed.streak ?? 0,
      lastStudyDay: parsed.lastStudyDay ?? null,
    };
  } catch {
    return DEFAULT_STORE_STATE;
  }
}

function loadCustomCards(): QuantumFlashcard[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QuantumFlashcard[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function FlashcardProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<FlashcardStoreState>(() => loadStore());
  const [customCards, setCustomCards] = useState<QuantumFlashcard[]>(() => loadCustomCards());
  const [history, setHistory] = useState<ReviewHistoryEntry[]>([]);
  const [quickDrawerOpen, setQuickDrawerOpen] = useState(false);
  const [quickDrawerFilter, setQuickDrawerFilter] = useState<FlashcardFilter | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      // ignore storage quota errors
    }
  }, [store]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(customCards));
    } catch {
      // ignore storage quota errors
    }
  }, [customCards]);

  // Global keyboard shortcut: Ctrl/Cmd + Shift + F opens Quick Flashcard Drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setQuickDrawerOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const cards = useMemo(() => [...CORE_FLASHCARDS, ...customCards], [customCards]);

  const decks = useMemo(() => {
    if (customCards.length === 0) return FLASHCARD_DECKS;
    return [
      ...FLASHCARD_DECKS,
      {
        id: 'custom',
        title: 'My Custom Cards',
        subtitle: 'Personal notes & equations you authored',
        accent: '#34d399',
        kind: 'special' as const,
      },
    ];
  }, [customCards.length]);

  const getCardsForFilter = useCallback(
    (filter?: FlashcardFilter): QuantumFlashcard[] => {
      if (!filter) return cards;
      return cards.filter((c) => {
        if (filter.starredOnly && !store.memories[c.id]?.starred) return false;
        if (filter.labId && c.labId !== filter.labId) return false;
        if (filter.deckId && filter.deckId !== 'all') {
          if (filter.deckId === 'due') return isCardDue(store.memories[c.id]);
          if (filter.deckId === 'starred') return !!store.memories[c.id]?.starred;
          if (filter.deckId === 'custom') return !!c.isCustom;
          if (filter.deckId === 'labs-3d') return !!c.labId;
          if (filter.deckId === 'misconceptions') return !!c.misconception || c.deckId === 'misconceptions';
          return c.deckId === filter.deckId;
        }
        return true;
      });
    },
    [cards, store.memories]
  );

  const computeStatsForList = useCallback(
    (list: QuantumFlashcard[]): DeckStats => {
      const now = Date.now();
      let due = 0;
      let newCount = 0;
      let learning = 0;
      let mastered = 0;
      let rSum = 0;
      let rCount = 0;

      for (const c of list) {
        const mem = store.memories[c.id];
        if (!mem || mem.state === 'new') {
          newCount += 1;
          due += 1;
        } else {
          if (isCardDue(mem, now)) due += 1;
          if (mem.state === 'learning' || mem.state === 'relearning') learning += 1;
          if (isCardMastered(mem)) mastered += 1;
          rSum += computeRetrievability(mem, now);
          rCount += 1;
        }
      }

      return {
        total: list.length,
        due,
        newCount,
        learning,
        mastered,
        avgRetention: rCount > 0 ? Math.round((rSum / rCount) * 100) : 100,
      };
    },
    [store.memories]
  );

  const getDeckStats = useCallback(
    (deckId: string) => computeStatsForList(getCardsForFilter({ deckId })),
    [computeStatsForList, getCardsForFilter]
  );

  const getLabStats = useCallback(
    (labId: string) => computeStatsForList(getCardsForFilter({ labId })),
    [computeStatsForList, getCardsForFilter]
  );

  const rateCard = useCallback((cardId: string, rating: FsrsRating) => {
    const now = Date.now();
    setStore((prev) => {
      const prevMem = prev.memories[cardId] ?? null;
      const preview = scheduleCard(prevMem ?? undefined, cardId, rating, now);
      const tKey = todayKey(now);
      const nextDaily = {
        ...prev.dailyLog,
        [tKey]: (prev.dailyLog[tKey] ?? 0) + 1,
      };
      setHistory((h) => [
        ...h.slice(-24),
        { cardId, previous: prevMem, rating, timestamp: now },
      ]);
      return {
        ...prev,
        memories: { ...prev.memories, [cardId]: preview.next },
        dailyLog: nextDaily,
        xp: prev.xp + preview.xpGain,
        streak: computeStreak(nextDaily, now),
        lastStudyDay: tKey,
      };
    });
  }, []);

  const undoLast = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const last = h[h.length - 1];
      setStore((prev) => {
        const nextMemories = { ...prev.memories };
        if (last.previous) {
          nextMemories[last.cardId] = last.previous;
        } else {
          delete nextMemories[last.cardId];
        }
        const tKey = todayKey(last.timestamp);
        const nextCount = Math.max(0, (prev.dailyLog[tKey] ?? 1) - 1);
        const nextDaily = { ...prev.dailyLog, [tKey]: nextCount };
        return {
          ...prev,
          memories: nextMemories,
          dailyLog: nextDaily,
          streak: computeStreak(nextDaily),
        };
      });
      return h.slice(0, -1);
    });
  }, []);

  const toggleStar = useCallback((cardId: string) => {
    setStore((prev) => {
      const cur = prev.memories[cardId] ?? createDefaultMemory(cardId);
      return {
        ...prev,
        memories: {
          ...prev.memories,
          [cardId]: { ...cur, starred: !cur.starred },
        },
      };
    });
  }, []);

  const addCustomCard = useCallback(
    (card: Omit<QuantumFlashcard, 'id' | 'isCustom'>): QuantumFlashcard => {
      const created: QuantumFlashcard = {
        ...card,
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        isCustom: true,
      };
      setCustomCards((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const deleteCustomCard = useCallback((cardId: string) => {
    setCustomCards((prev) => prev.filter((c) => c.id !== cardId));
    setStore((prev) => {
      const nextMemories = { ...prev.memories };
      delete nextMemories[cardId];
      return { ...prev, memories: nextMemories };
    });
  }, []);

  const setDailyGoal = useCallback((goal: number) => {
    setStore((prev) => ({ ...prev, dailyGoal: Math.max(5, Math.min(100, goal)) }));
  }, []);

  const resetProgress = useCallback(() => {
    setStore(DEFAULT_STORE_STATE);
    setHistory([]);
  }, []);

  const openQuickDrawer = useCallback((filter?: FlashcardFilter) => {
    setQuickDrawerFilter(filter ?? null);
    setQuickDrawerOpen(true);
  }, []);

  const closeQuickDrawer = useCallback(() => {
    setQuickDrawerOpen(false);
  }, []);

  const allStats = useMemo(() => computeStatsForList(cards), [computeStatsForList, cards]);
  const reviewedToday = store.dailyLog[todayKey()] ?? 0;
  const streak = useMemo(() => computeStreak(store.dailyLog), [store.dailyLog]);
  const heatmap7d = useMemo(() => getLast7DaysHeatmap(store.dailyLog), [store.dailyLog]);

  const value: FlashcardContextValue = useMemo(
    () => ({
      cards,
      decks,
      memories: store.memories,
      dailyGoal: store.dailyGoal,
      reviewedToday,
      streak,
      xp: store.xp,
      dueCount: allStats.due,
      masteredCount: allStats.mastered,
      avgRetention: allStats.avgRetention,
      heatmap7d,
      canUndo: history.length > 0,
      rateCard,
      undoLast,
      toggleStar,
      addCustomCard,
      deleteCustomCard,
      setDailyGoal,
      resetProgress,
      getCardsForFilter,
      getDeckStats,
      getLabStats,
      quickDrawerOpen,
      quickDrawerFilter,
      openQuickDrawer,
      closeQuickDrawer,
    }),
    [
      cards,
      decks,
      store.memories,
      store.dailyGoal,
      store.xp,
      reviewedToday,
      streak,
      allStats.due,
      allStats.mastered,
      allStats.avgRetention,
      heatmap7d,
      history.length,
      rateCard,
      undoLast,
      toggleStar,
      addCustomCard,
      deleteCustomCard,
      setDailyGoal,
      resetProgress,
      getCardsForFilter,
      getDeckStats,
      getLabStats,
      quickDrawerOpen,
      quickDrawerFilter,
      openQuickDrawer,
      closeQuickDrawer,
    ]
  );

  return (
    <FlashcardContext.Provider value={value}>{children}</FlashcardContext.Provider>
  );
}

export function useFlashcards(): FlashcardContextValue {
  const ctx = useContext(FlashcardContext);
  if (!ctx) {
    throw new Error('useFlashcards must be used inside <FlashcardProvider>');
  }
  return ctx;
}
