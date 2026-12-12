import type { GoalMetric, GoalView, HabitView } from '../types';

export const COLORS = ['#7c5cff', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#3b82f6', '#84cc16', '#f97316', '#14b8a6'];

export interface HabitTemplate {
  name: string;
  emoji: string;
  kind: 'check' | 'amount';
  target: number;
  unit?: string;
  view: HabitView;
}

export const HABIT_TEMPLATES: HabitTemplate[] = [
  { name: 'Meditate', emoji: '🧘', kind: 'amount', target: 10, unit: 'min', view: 'heatmap' },
  { name: 'Exercise', emoji: '🏃', kind: 'check', target: 1, view: 'streak' },
  { name: 'Drink water', emoji: '💧', kind: 'amount', target: 8, unit: 'glasses', view: 'bars' },
  { name: 'Read', emoji: '📚', kind: 'amount', target: 20, unit: 'pages', view: 'heatmap' },
  { name: 'Sleep by 11pm', emoji: '😴', kind: 'check', target: 1, view: 'streak' },
  { name: 'No alcohol', emoji: '🚫', kind: 'check', target: 1, view: 'streak' },
  { name: 'Stretch / mobility', emoji: '🤸', kind: 'check', target: 1, view: 'heatmap' },
  { name: 'Steps', emoji: '👟', kind: 'amount', target: 10000, unit: 'steps', view: 'bars' },
];

export interface GoalTemplate {
  name: string;
  emoji: string;
  view: GoalView;
  months: number;
  why?: string;
  metric?: Omit<GoalMetric, 'entries'>;
  milestones: string[];
}

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    name: 'Run a marathon',
    emoji: '🏅',
    view: 'chart',
    months: 6,
    metric: { label: 'Longest run', unit: 'km', start: 5, target: 42.2 },
    milestones: [
      'Run 5 km without stopping',
      'Run 10 km',
      'Run 3 times a week for 4 weeks',
      'Complete a half marathon (21.1 km)',
      'Long run of 30 km',
      'Long run of 32-35 km',
      'Taper for 2-3 weeks',
      'Race day: finish 42.2 km',
    ],
  },
  {
    name: 'Complete a triathlon',
    emoji: '🏊',
    view: 'roadmap',
    months: 6,
    milestones: [
      'Swim 400 m continuously',
      'Ride 20 km comfortably',
      'Run 5 km comfortably',
      'First brick session (bike → run)',
      'Open water swim practice',
      'Swim 1.5 km continuously',
      'Ride 40 km at race effort',
      'Run 10 km after a bike session',
      'Race day: finish the triathlon',
    ],
  },
  {
    name: 'Climb Kilimanjaro',
    emoji: '🏔️',
    view: 'climb',
    months: 9,
    metric: { label: 'Longest hike', unit: 'hours', start: 1, target: 8 },
    milestones: [
      'Book the trip and route',
      'Medical check-up and vaccinations',
      'Hike 3 hours with a 10 kg pack',
      'Back-to-back hiking weekend',
      'Buy and break in boots and gear',
      'Hike 6+ hours with elevation gain',
      'Practice day at altitude (if possible)',
      'Summit Uhuru Peak (5,895 m)',
    ],
  },
  {
    name: 'Lose weight',
    emoji: '⚖️',
    view: 'chart',
    months: 4,
    metric: { label: 'Weight', unit: 'kg', start: 90, target: 82 },
    milestones: ['Track food for 2 weeks', 'Lose the first 2 kg', 'Halfway there', 'Reach target weight'],
  },
  {
    name: 'Custom goal',
    emoji: '🎯',
    view: 'climb',
    months: 3,
    milestones: [],
  },
];

export const EMOJIS = ['🎯', '🏃', '🧘', '💪', '🏊', '🚴', '🏔️', '🏅', '📚', '💧', '😴', '🥗', '🧠', '✍️', '💰', '🎸', '🌱', '❤️', '🚫', '👟', '⚖️', '🤸', '☀️', '🔥'];
