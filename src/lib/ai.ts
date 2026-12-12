import Anthropic from '@anthropic-ai/sdk';
import type { AppState, CoachMessage, Goal, Profile } from '../types';
import { DEFAULT_MODEL } from '../types';
import { dayKey, lastNDays } from './dates';
import {
  activeGoals,
  activeHabits,
  bestStreak,
  consistency,
  currentStreak,
  daysLeft,
  expectedProgress,
  goalProgress,
  habitValue,
  latestMetric,
} from './stats';

const BETAS = ['server-side-fallback-2026-07-01'];

function client(state: AppState) {
  if (!state.settings.apiKey) throw new Error('Add your Anthropic API key in Settings to use the coach.');
  // This is a personal app: the key belongs to the user and lives only on their own device.
  return new Anthropic({ apiKey: state.settings.apiKey, dangerouslyAllowBrowser: true });
}

const model = (s: AppState) => s.settings.model || DEFAULT_MODEL;

/** A compact, readable snapshot of everything the coach needs to know. */
export function buildContext(s: AppState): string {
  const today = dayKey();
  const days = lastNDays(28);
  const lines: string[] = [];
  lines.push(`Today is ${new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} (${today}).`);
  if (s.settings.name) lines.push(`The user's name is ${s.settings.name}.`);
  if (s.settings.about) lines.push(`About the user (in their words): ${s.settings.about}`);

  if (s.profile) lines.push('\n## Getting-to-know-you quiz answers\n' + describeProfile(s.profile));
  lines.push('\n## Long-term goals');
  const goals = activeGoals(s);
  if (!goals.length) lines.push('(none yet)');
  for (const g of goals) {
    const dl = daysLeft(g);
    const exp = expectedProgress(g);
    lines.push(
      `### ${g.name}` +
        (g.targetDate ? ` (target ${g.targetDate}, ${dl} days left)` : '') +
        ` - progress ${Math.round(goalProgress(g) * 100)}%` +
        (exp !== null ? `, time elapsed ${Math.round(exp * 100)}%` : ''),
    );
    if (g.why) lines.push(`Why it matters: ${g.why}`);
    if (g.metric) {
      const m = g.metric;
      const recent = [...m.entries].sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
      lines.push(
        `Metric "${m.label}": start ${m.start}${m.unit}, target ${m.target}${m.unit}, latest ${latestMetric(g)}${m.unit}.` +
          (recent.length ? ` Recent entries: ${recent.map((e) => `${e.date}=${e.value}${e.note ? ` (${e.note})` : ''}`).join('; ')}` : ''),
      );
    }
    if (g.milestones.length) {
      lines.push('Milestones:');
      for (const m of g.milestones)
        lines.push(`- [${m.done ? 'x' : ' '}] ${m.title}${m.due ? ` (due ${m.due})` : ''}${m.doneAt ? ` (done ${m.doneAt})` : ''}`);
    }
  }

  lines.push('\n## Daily habits (last 28 days, oldest first; 1=done, 0=missed, numbers are amounts logged)');
  const habits = activeHabits(s);
  if (!habits.length) lines.push('(none yet)');
  for (const h of habits) {
    const goal = h.goalId ? s.goals.find((g) => g.id === h.goalId) : undefined;
    const series = days.map((k) => (k < h.createdAt.slice(0, 10) ? '-' : String(habitValue(s, h, k)))).join(',');
    lines.push(
      `- ${h.name}${h.kind === 'amount' ? ` (target ${h.target}${h.unit ? ' ' + h.unit : ''}/day)` : ''}` +
        `${goal ? ` [supports goal: ${goal.name}]` : ''}: current streak ${currentStreak(s, h)}, best ${bestStreak(s, h)}, ` +
        `30-day consistency ${Math.round(consistency(s, h) * 100)}%. Log: ${series}`,
    );
  }
  return lines.join('\n');
}

const COACH_SYSTEM = `You are the personal performance coach inside the user's self-improvement app. You can see their long-term goals (with milestones and metrics) and their daily habit logs.

How to coach:
- Ground every suggestion in their actual data: reference streaks, missed days, progress versus time remaining, and their next milestone.
- Be specific and actionable. When suggesting training, give concrete sessions (day, activity, duration or distance, intensity) that build safely toward their goal and target date.
- Prefer progressive overload and recovery principles; flag when they are behind schedule and offer a realistic catch-up, or when they are at risk of overtraining.
- Keep it encouraging but honest. Celebrate wins briefly, then focus on the next step.
- Format for a phone screen: short paragraphs, bullet lists, and simple tables only when they really help. No long preambles.
- You are not a doctor. For injury, pain, medical or altitude-sickness concerns, recommend seeing a professional.`;

export async function streamCoach(
  s: AppState,
  history: CoachMessage[],
  onText: (full: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const c = client(s);
  // Keep the last 20 turns of chat so requests stay small.
  const msgs = history.slice(-20).map((m) => ({ role: m.role, content: m.content }));
  const stream = c.beta.messages.stream(
    {
      model: model(s),
      max_tokens: 16000,
      betas: BETAS,
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: [
        { type: 'text', text: COACH_SYSTEM },
        { type: 'text', text: `Here is the user's current data:\n\n${buildContext(s)}` },
      ],
      messages: msgs,
    },
    { signal },
  );
  let full = '';
  stream.on('text', (delta) => {
    full += delta;
    onText(full);
  });
  const final = await stream.finalMessage();
  if (final.stop_reason === 'refusal') {
    throw new Error("The coach couldn't answer that one. Try rephrasing your question.");
  }
  return full;
}

export interface SuggestedMilestone {
  title: string;
  due: string;
  note: string;
}

/** Ask Claude to break a goal into dated milestones (structured JSON output). */
export async function suggestMilestones(s: AppState, goal: Goal): Promise<SuggestedMilestone[]> {
  const c = client(s);
  const res = await c.beta.messages.create({
    model: model(s),
    max_tokens: 16000,
    betas: BETAS,
    fallbacks: 'default',
    output_config: {
      effort: 'medium',
      format: {
        type: 'json_schema',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['milestones'],
          properties: {
            milestones: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['title', 'due', 'note'],
                properties: {
                  title: { type: 'string', description: 'Short milestone, under 60 characters' },
                  due: { type: 'string', description: 'Target date YYYY-MM-DD' },
                  note: { type: 'string', description: 'One sentence on how to achieve it' },
                },
              },
            },
          },
        },
      },
    },
    system: COACH_SYSTEM,
    messages: [
      {
        role: 'user',
        content:
          `${buildContext(s)}\n\nBreak my goal "${goal.name}"` +
          (goal.targetDate ? ` (target date ${goal.targetDate})` : '') +
          ` into 5-8 progressive, dated milestones from today to the target. ` +
          (goal.milestones.length
            ? `I already have these milestones, so suggest only ones that fill gaps: ${goal.milestones.map((m) => m.title).join('; ')}.`
            : ''),
      },
    ],
  });
  if (res.stop_reason === 'refusal') throw new Error("The coach couldn't suggest milestones for this goal.");
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const parsed = JSON.parse(text) as { milestones: SuggestedMilestone[] };
  return parsed.milestones;
}

/** One short "focus for today" note for the dashboard. */
export async function dailyFocus(s: AppState): Promise<string> {
  const c = client(s);
  const res = await c.beta.messages.create({
    model: model(s),
    max_tokens: 4000,
    betas: BETAS,
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: COACH_SYSTEM,
    messages: [
      {
        role: 'user',
        content: `${buildContext(s)}\n\nGive me my focus for today in at most 3 short bullet points (under 60 words total). Be concrete, tie it to my goals, and mention any streak at risk.`,
      },
    ],
  });
  if (res.stop_reason === 'refusal') throw new Error('No focus available right now.');
  return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
}

export function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'Your API key was rejected. Check it in Settings.';
  if (e instanceof Anthropic.PermissionDeniedError) return "Your API key doesn't have access to this model.";
  if (e instanceof Anthropic.RateLimitError) return 'Too many requests right now. Try again in a minute.';
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the coach. Are you online?";
  if (e instanceof Anthropic.APIError) return `The coach hit an error (${e.status ?? 'unknown'}). ${e.message}`;
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}

export const LIFE_AREAS: { id: string; label: string; emoji: string }[] = [
  { id: 'health', label: 'Health & fitness', emoji: '💪' },
  { id: 'mind', label: 'Mind & mood', emoji: '🧠' },
  { id: 'career', label: 'Career & work', emoji: '💼' },
  { id: 'relationships', label: 'Relationships', emoji: '❤️' },
  { id: 'money', label: 'Finances', emoji: '💰' },
  { id: 'adventure', label: 'Fun & adventure', emoji: '🌍' },
  { id: 'growth', label: 'Learning & growth', emoji: '🌱' },
];

export function describeProfile(p: Profile): string {
  const moods = ['', 'struggling', 'low', 'okay', 'good', 'great'];
  return [
    `Life satisfaction (1-10): ${LIFE_AREAS.map((a) => `${a.label} ${p.ratings[a.id] ?? '?'}`).join(', ')}.`,
    `Feeling lately: ${moods[p.mood] ?? '?'}; energy ${p.energy}/5.${p.feelings ? ` In their words: ${p.feelings}` : ''}`,
    p.dreams.length ? `Interested in: ${p.dreams.join(', ')}.` : '',
    p.thisYear ? `Wants to achieve this year: ${p.thisYear}` : '',
    p.someday ? `Someday / bucket list: ${p.someday}` : '',
    `Age: ${p.age || 'not given'}. Fitness: ${p.fitness}. Time available: ${p.timePerWeek}.`,
    p.constraints ? `Constraints / injuries: ${p.constraints}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface PlanGoal {
  horizon: 'short' | 'medium' | 'long';
  name: string;
  emoji: string;
  why: string;
  target_date: string;
  milestones: { title: string; due: string }[];
  use_metric: boolean;
  metric: { label: string; unit: string; start: number; target: number };
}
export interface PlanHabit {
  name: string;
  emoji: string;
  kind: 'check' | 'amount';
  target: number;
  unit: string;
  supports_goal: string;
}
export interface Plan {
  summary: string;
  goals: PlanGoal[];
  habits: PlanHabit[];
}

/** Turn quiz answers into suggested short, medium and long-term goals plus daily habits. */
export async function suggestPlan(s: AppState, p: Profile): Promise<Plan> {
  const c = client(s);
  const str = { type: 'string' };
  const res = await c.beta.messages.create({
    model: model(s),
    max_tokens: 16000,
    betas: BETAS,
    fallbacks: 'default',
    output_config: {
      effort: 'medium',
      format: {
        type: 'json_schema',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['summary', 'goals', 'habits'],
          properties: {
            summary: { type: 'string', description: '2-3 warm, specific sentences reflecting back what you heard and the theme of the plan' },
            goals: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['horizon', 'name', 'emoji', 'why', 'target_date', 'milestones', 'use_metric', 'metric'],
                properties: {
                  horizon: { type: 'string', enum: ['short', 'medium', 'long'] },
                  name: { type: 'string', description: 'Short goal name, under 40 characters' },
                  emoji: { type: 'string', description: 'A single emoji' },
                  why: { type: 'string', description: 'One sentence linking it to what the user said' },
                  target_date: { type: 'string', description: 'YYYY-MM-DD' },
                  milestones: {
                    type: 'array',
                    items: {
                      type: 'object',
                      additionalProperties: false,
                      required: ['title', 'due'],
                      properties: { title: str, due: { type: 'string', description: 'YYYY-MM-DD' } },
                    },
                  },
                  use_metric: { type: 'boolean', description: 'true if a single number tracks progress well' },
                  metric: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['label', 'unit', 'start', 'target'],
                    properties: { label: str, unit: str, start: { type: 'number' }, target: { type: 'number' } },
                  },
                },
              },
            },
            habits: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['name', 'emoji', 'kind', 'target', 'unit', 'supports_goal'],
                properties: {
                  name: str,
                  emoji: str,
                  kind: { type: 'string', enum: ['check', 'amount'] },
                  target: { type: 'number', description: '1 for check habits' },
                  unit: { type: 'string', description: 'empty for check habits' },
                  supports_goal: { type: 'string', description: 'exact name of the goal it supports, or empty' },
                },
              },
            },
          },
        },
      },
    },
    system: COACH_SYSTEM,
    messages: [
      {
        role: 'user',
        content:
          `Today is ${dayKey()}. I just answered a getting-to-know-you quiz:\n\n${describeProfile(p)}\n\n` +
          `Suggest a personal plan: 2-3 short-term goals (2-6 weeks), 2-3 medium-term goals (2-6 months) and 1-3 long-term goals (6-24 months). ` +
          `Short-term goals should be quick wins that build momentum toward the longer ones. Prioritise the life areas I rated lowest and the things I said I want. ` +
          `Give each goal 3-6 dated, progressive milestones. Also suggest 3-5 simple daily habits that feed the goals. Be realistic about my time and fitness.`,
      },
    ],
  });
  if (res.stop_reason === 'refusal') throw new Error("The coach couldn't build a plan from that. Try rewording your answers.");
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return JSON.parse(text) as Plan;
}
