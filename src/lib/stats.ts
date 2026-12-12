import type { AppState, Goal, Habit } from '../types';
import { addDays, dayKey, lastNDays, parseDay, daysBetween } from './dates';

export const habitValue = (s: AppState, h: Habit, key: string): number => s.logs[h.id]?.[key] ?? 0;

export const isDone = (s: AppState, h: Habit, key: string): boolean =>
  habitValue(s, h, key) >= (h.kind === 'check' ? 1 : Math.max(h.target, 1));

/** 0..1 how much of the daily target was hit */
export const dayFraction = (s: AppState, h: Habit, key: string): number => {
  const v = habitValue(s, h, key);
  const t = h.kind === 'check' ? 1 : Math.max(h.target, 1);
  return Math.min(v / t, 1);
};

export const currentStreak = (s: AppState, h: Habit): number => {
  let d = new Date();
  // today not done yet doesn't break the streak
  if (!isDone(s, h, dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (isDone(s, h, dayKey(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
};

export const bestStreak = (s: AppState, h: Habit): number => {
  const keys = Object.keys(s.logs[h.id] ?? {})
    .filter((k) => isDone(s, h, k))
    .sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of keys) {
    run = prev && daysBetween(parseDay(prev), parseDay(k)) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
};

/** completion rate over last n days (only counts days since the habit was created) */
export const consistency = (s: AppState, h: Habit, n = 30): number => {
  const created = h.createdAt.slice(0, 10);
  const days = lastNDays(n).filter((k) => k >= created);
  if (!days.length) return 0;
  return days.filter((k) => isDone(s, h, k)).length / days.length;
};

export const activeHabits = (s: AppState) => s.habits.filter((h) => !h.archived);
export const activeGoals = (s: AppState) => s.goals.filter((g) => !g.archived);

/** fraction of all active habits completed on a given day */
export const allHabitsFraction = (s: AppState, key: string): number => {
  const hs = activeHabits(s).filter((h) => h.createdAt.slice(0, 10) <= key);
  if (!hs.length) return 0;
  return hs.reduce((a, h) => a + dayFraction(s, h, key), 0) / hs.length;
};

export const metricProgress = (g: Goal): number | null => {
  const m = g.metric;
  if (!m || m.target === m.start) return null;
  const latest = m.entries.length
    ? [...m.entries].sort((a, b) => a.date.localeCompare(b.date)).at(-1)!.value
    : m.start;
  return Math.max(0, Math.min(1, (latest - m.start) / (m.target - m.start)));
};

export const latestMetric = (g: Goal): number | null => {
  const m = g.metric;
  if (!m) return null;
  if (!m.entries.length) return m.start;
  return [...m.entries].sort((a, b) => a.date.localeCompare(b.date)).at(-1)!.value;
};

export const milestoneProgress = (g: Goal): number | null =>
  g.milestones.length ? g.milestones.filter((m) => m.done).length / g.milestones.length : null;

/** blended goal progress: milestones and metric each count equally when both exist */
export const goalProgress = (g: Goal): number => {
  const parts = [milestoneProgress(g), metricProgress(g)].filter((x): x is number => x !== null);
  return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
};

export const daysLeft = (g: Goal): number | null =>
  g.targetDate ? daysBetween(new Date(), parseDay(g.targetDate)) : null;

/** expected progress if moving linearly from creation to target date */
export const expectedProgress = (g: Goal): number | null => {
  if (!g.targetDate) return null;
  const total = daysBetween(parseDay(g.createdAt.slice(0, 10)), parseDay(g.targetDate));
  if (total <= 0) return 1;
  const gone = daysBetween(parseDay(g.createdAt.slice(0, 10)), new Date());
  return Math.max(0, Math.min(1, gone / total));
};

export const nextMilestone = (g: Goal) => g.milestones.find((m) => !m.done);

export type Horizon = 'short' | 'medium' | 'long';
/** Timeframe from the target date: up to ~2 months short, up to ~7 months medium, beyond that long. */
export const horizonOf = (g: Goal): Horizon => {
  const d = daysLeft(g);
  if (d === null) return 'long';
  return d <= 60 ? 'short' : d <= 210 ? 'medium' : 'long';
};
