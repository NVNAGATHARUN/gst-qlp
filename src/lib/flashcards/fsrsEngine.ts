/**
 * fsrsEngine.ts — FSRS-inspired spaced-repetition scheduler for Q-Immerse.
 *
 * Models each card's memory state with:
 *   - stability (S): interval in days for retrievability to drop from 100% -> 90%
 *   - difficulty (D): intrinsic card difficulty in [1, 10]
 *   - reps, lapses, state ('new' | 'learning' | 'review' | 'relearning')
 *   - retrievability R(t, S) = (1 + t / (9 * S))^(-1)
 *
 * Persisted cleanly in localStorage so students get instant zero-latency reviews
 * even before signing in.
 */

export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy
export type CardState = 'new' | 'learning' | 'review' | 'relearning';

export interface CardMemory {
  cardId: string;
  state: CardState;
  stability: number; // days
  difficulty: number; // 1..10
  reps: number;
  lapses: number;
  dueAt: number; // epoch ms
  lastReviewedAt: number | null;
  starred?: boolean;
}

export interface ReviewHistoryEntry {
  cardId: string;
  previous: CardMemory | null;
  rating: FsrsRating;
  timestamp: number;
}

export interface FlashcardStoreState {
  memories: Record<string, CardMemory>;
  dailyLog: Record<string, number>; // YYYY-MM-DD -> count reviewed
  dailyGoal: number;
  xp: number;
  streak: number;
  lastStudyDay: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_MS = 60 * 1000;

export function todayKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultMemory(cardId: string): CardMemory {
  return {
    cardId,
    state: 'new',
    stability: 0,
    difficulty: 5.0,
    reps: 0,
    lapses: 0,
    dueAt: 0,
    lastReviewedAt: null,
    starred: false,
  };
}

/** FSRS power-law forgetting curve: probability of recall after elapsed days. */
export function computeRetrievability(memory: CardMemory, now = Date.now()): number {
  if (memory.state === 'new' || !memory.lastReviewedAt || memory.stability <= 0) {
    return 0;
  }
  const elapsedDays = Math.max(0, (now - memory.lastReviewedAt) / DAY_MS);
  return Math.pow(1 + elapsedDays / (9 * memory.stability), -1);
}

/** Clamp helper */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface SchedulePreview {
  next: CardMemory;
  intervalMs: number;
  label: string;
  xpGain: number;
}

/** Compute next memory state and interval for a given FSRS rating (1..4). */
export function scheduleCard(
  current: CardMemory | undefined,
  cardId: string,
  rating: FsrsRating,
  now = Date.now()
): SchedulePreview {
  const mem = current ? { ...current } : createDefaultMemory(cardId);
  const d = mem.difficulty;

  let nextState: CardState = mem.state;
  let nextS = mem.stability;
  let nextD = d;
  let nextLapses = mem.lapses;
  let nextReps = mem.reps + 1;
  let intervalMs = DAY_MS;
  let xpGain = 10;

  if (mem.state === 'new') {
    // Initial difficulty shift based on first recall quality
    nextD = clamp(5.2 - 1.15 * (rating - 3), 1.5, 9.5);
    if (rating === 1) {
      nextState = 'learning';
      nextS = 0.25;
      intervalMs = 1 * MIN_MS;
      xpGain = 4;
    } else if (rating === 2) {
      nextState = 'learning';
      nextS = 0.7;
      intervalMs = 10 * MIN_MS;
      xpGain = 8;
    } else if (rating === 3) {
      nextState = 'review';
      nextS = 1.5;
      intervalMs = 1 * DAY_MS;
      xpGain = 12;
    } else {
      nextState = 'review';
      nextS = 4.2;
      intervalMs = 4 * DAY_MS;
      xpGain = 18;
    }
  } else if (mem.state === 'learning' || mem.state === 'relearning') {
    nextD = clamp(d - 0.35 * (rating - 3), 1.5, 9.8);
    if (rating === 1) {
      nextState = 'relearning';
      nextS = Math.max(0.2, mem.stability * 0.6);
      intervalMs = 1 * MIN_MS;
      xpGain = 4;
    } else if (rating === 2) {
      nextState = 'learning';
      nextS = Math.max(0.6, mem.stability * 1.15);
      intervalMs = 15 * MIN_MS;
      xpGain = 8;
    } else if (rating === 3) {
      nextState = 'review';
      nextS = Math.max(1.5, mem.stability * 2.1);
      intervalMs = Math.round(nextS) * DAY_MS;
      xpGain = 14;
    } else {
      nextState = 'review';
      nextS = Math.max(4.0, mem.stability * 3.1);
      intervalMs = Math.round(nextS) * DAY_MS;
      xpGain = 20;
    }
  } else {
    // Mature / review card — scale stability using retrievability & difficulty
    const r = Math.max(0.05, computeRetrievability(mem, now));
    nextD = clamp(d - 0.55 * (rating - 3), 1.2, 9.9);
    const difficultyFactor = 11 - nextD; // higher for easier cards

    if (rating === 1) {
      nextState = 'relearning';
      nextLapses += 1;
      nextS = clamp(mem.stability * 0.32, 0.3, 10);
      intervalMs = 10 * MIN_MS;
      xpGain = 5;
    } else if (rating === 2) {
      nextState = 'review';
      nextS = clamp(mem.stability * (1.08 + 0.08 * difficultyFactor * (1.1 - r)), 1, 365);
      intervalMs = Math.round(nextS) * DAY_MS;
      xpGain = 12;
    } else if (rating === 3) {
      nextState = 'review';
      nextS = clamp(mem.stability * (1.55 + 0.24 * difficultyFactor * (1.18 - r * 0.6)), 2, 365);
      intervalMs = Math.round(nextS) * DAY_MS;
      xpGain = 16;
    } else {
      nextState = 'review';
      nextS = clamp(mem.stability * (2.25 + 0.36 * difficultyFactor * (1.25 - r * 0.5)), 4, 365);
      intervalMs = Math.round(nextS) * DAY_MS;
      xpGain = 24;
    }
  }

  return {
    next: {
      cardId,
      state: nextState,
      stability: Number(nextS.toFixed(2)),
      difficulty: Number(nextD.toFixed(2)),
      reps: nextReps,
      lapses: nextLapses,
      dueAt: now + intervalMs,
      lastReviewedAt: now,
      starred: mem.starred ?? false,
    },
    intervalMs,
    label: formatInterval(intervalMs),
    xpGain,
  };
}

export function formatInterval(ms: number): string {
  const mins = Math.round(ms / MIN_MS);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hours = Math.round(ms / (60 * MIN_MS));
  if (hours < 24) return `${hours}h`;
  const days = Math.round(ms / DAY_MS);
  if (days < 30) return `${days}d`;
  const months = days / 30;
  if (months < 12) return `${months.toFixed(months < 3 ? 1 : 0)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

export function isCardDue(mem: CardMemory | undefined, now = Date.now()): boolean {
  if (!mem || mem.state === 'new') return true;
  return mem.dueAt <= now;
}

export function isCardMastered(mem: CardMemory | undefined): boolean {
  return !!mem && mem.state === 'review' && mem.stability >= 3 && mem.reps >= 1;
}

export function computeStreak(dailyLog: Record<string, number>, now = Date.now()): number {
  let streak = 0;
  const d = new Date(now);
  // If user hasn't reviewed today yet, allow checking yesterday so streak doesn't falsely show 0 mid-day
  const tKey = todayKey(d.getTime());
  if (!dailyLog[tKey]) {
    d.setDate(d.getDate() - 1);
  }
  for (let i = 0; i < 365; i++) {
    const key = todayKey(d.getTime());
    if ((dailyLog[key] ?? 0) > 0) {
      streak += 1;
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function getLast7DaysHeatmap(dailyLog: Record<string, number>, now = Date.now()) {
  const out: { key: string; label: string; count: number }[] = [];
  const d = new Date(now);
  d.setDate(d.getDate() - 6);
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (let i = 0; i < 7; i++) {
    const key = todayKey(d.getTime());
    out.push({
      key,
      label: weekday[d.getDay()],
      count: dailyLog[key] ?? 0,
    });
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export const DEFAULT_STORE_STATE: FlashcardStoreState = {
  memories: {},
  dailyLog: {},
  dailyGoal: 15,
  xp: 0,
  streak: 0,
  lastStudyDay: null,
};
