import type { AppState } from '../types';
import { lastNDays } from './dates';
import { activeHabits, allHabitsFraction, bestStreak, goalProgress, isDone } from './stats';

/** XP is derived from history, so it can never drift out of sync with your data. */
export function computeXP(s: AppState): number {
  let xp = 0;
  for (const h of s.habits) {
    const logs = s.logs[h.id] ?? {};
    for (const k of Object.keys(logs)) if (isDone(s, h, k)) xp += 10;
    xp += bestStreak(s, h) * 2;
  }
  for (const g of s.goals) {
    xp += g.milestones.filter((m) => m.done).length * 60;
    xp += (g.metric?.entries.length ?? 0) * 15;
    if (goalProgress(g) >= 1) xp += 500;
  }
  // perfect days
  for (const k of lastNDays(365)) if (activeHabits(s).length && allHabitsFraction(s, k) >= 1) xp += 15;
  return xp;
}

const TITLES = ['Foundation', 'Momentum', 'Commitment', 'Discipline', 'Consistency', 'Resilience', 'Performance', 'Mastery', 'Elite', 'Peak'];

/** Each level needs a bit more XP than the last. */
export function levelFor(xp: number) {
  let level = 1;
  let need = 100;
  let floor = 0;
  while (xp >= floor + need) {
    floor += need;
    level++;
    need = Math.round(need * 1.25);
  }
  return { level, title: TITLES[Math.min(Math.floor((level - 1) / 2), TITLES.length - 1)], into: xp - floor, need };
}

export interface Badge {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  earned: boolean;
}

export function badges(s: AppState): Badge[] {
  const habits = s.habits;
  const totalChecks = habits.reduce((a, h) => a + Object.keys(s.logs[h.id] ?? {}).filter((k) => isDone(s, h, k)).length, 0);
  const best = Math.max(0, ...habits.map((h) => bestStreak(s, h)));
  const days = lastNDays(365);
  const perfectDays = activeHabits(s).length ? days.filter((k) => allHabitsFraction(s, k) >= 1) : [];
  let perfectRun = 0;
  let run = 0;
  for (const k of days) {
    run = activeHabits(s).length && allHabitsFraction(s, k) >= 1 ? run + 1 : 0;
    perfectRun = Math.max(perfectRun, run);
  }
  const milestones = s.goals.reduce((a, g) => a + g.milestones.filter((m) => m.done).length, 0);
  const maxGoal = Math.max(0, ...s.goals.map(goalProgress));
  const entries = s.goals.reduce((a, g) => a + (g.metric?.entries.length ?? 0), 0);
  const b = (id: string, emoji: string, name: string, desc: string, earned: boolean): Badge => ({ id, emoji, name, desc, earned });
  return [
    b('first-step', '1', 'Day one', 'Complete a habit for the first time', totalChecks >= 1),
    b('goal-setter', '◎', 'Intent', 'Commit to your first long-term goal', s.goals.length >= 1),
    b('streak-3', '3D', 'Momentum', 'Hold a 3-day streak', best >= 3),
    b('streak-7', '7D', 'One week', 'Hold a 7-day streak', best >= 7),
    b('streak-30', '30D', 'Thirty', 'Hold a 30-day streak', best >= 30),
    b('streak-100', '100D', 'Centurion', 'Hold a 100-day streak', best >= 100),
    b('perfect-day', '✓', 'Clean sweep', 'Complete every habit in a day', perfectDays.length >= 1),
    b('perfect-week', '7/7', 'Flawless week', 'Seven clean sweeps in a row', perfectRun >= 7),
    b('milestone-1', 'M1', 'First milestone', 'Reach your first milestone', milestones >= 1),
    b('milestone-10', 'M10', 'Trailblazer', 'Reach 10 milestones', milestones >= 10),
    b('halfway', '50%', 'Halfway', 'Take a goal past 50%', maxGoal >= 0.5),
    b('summit', '▲', 'Summit', 'Achieve a long-term goal', maxGoal >= 1),
    b('tracker', '↗', 'Measured', 'Log 10 progress measurements', entries >= 10),
    b('checks-100', '100', 'Hundred', '100 habit check-ins', totalChecks >= 100),
    b('checks-500', '500', 'Relentless', '500 habit check-ins', totalChecks >= 500),
  ];
}
