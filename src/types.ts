export type HabitView = 'heatmap' | 'streak' | 'bars';
export type GoalView = 'climb' | 'roadmap' | 'ring' | 'chart';

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: string;
  /** check = done / not done; amount = log a number (e.g. minutes, glasses) */
  kind: 'check' | 'amount';
  /** daily target for amount habits (check habits treat 1 as done) */
  target: number;
  unit?: string;
  view: HabitView;
  /** optional link to a long-term goal this habit supports */
  goalId?: string;
  createdAt: string;
  archived?: boolean;
}

export interface Milestone {
  id: string;
  title: string;
  due?: string;
  done: boolean;
  doneAt?: string;
  note?: string;
}

export interface MetricEntry {
  date: string;
  value: number;
  note?: string;
}

export interface GoalMetric {
  label: string; // e.g. "Longest run"
  unit: string; // e.g. "km"
  start: number;
  target: number;
  entries: MetricEntry[];
}

export interface Goal {
  id: string;
  name: string;
  emoji: string;
  color: string;
  why?: string;
  targetDate?: string;
  view: GoalView;
  milestones: Milestone[];
  metric?: GoalMetric;
  createdAt: string;
  archived?: boolean;
}

export interface CoachMessage {
  role: 'user' | 'assistant';
  content: string;
  at: string;
}

export interface Settings {
  apiKey: string;
  model: string;
  name: string;
  about: string;
}

export interface Profile {
  ratings: Record<string, number>;
  mood: number; // 1-5
  energy: number; // 1-5
  feelings: string;
  dreams: string[];
  thisYear: string;
  someday: string;
  age: string;
  fitness: string;
  timePerWeek: string;
  constraints: string;
  completedAt?: string;
}

export interface AppState {
  version: 1;
  habits: Habit[];
  /** logs[habitId][YYYY-MM-DD] = value */
  logs: Record<string, Record<string, number>>;
  goals: Goal[];
  coach: CoachMessage[];
  settings: Settings;
  dailyFocus?: { date: string; text: string };
  profile?: Profile;
  onboarded?: boolean;
}

export const DEFAULT_MODEL = 'claude-opus-5-5';

export const emptyState = (): AppState => ({
  version: 1,
  habits: [],
  logs: {},
  goals: [],
  coach: [],
  settings: { apiKey: '', model: DEFAULT_MODEL, name: '', about: '' },
});
