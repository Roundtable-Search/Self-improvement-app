import { useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import type { Habit, HabitView } from '../types';
import { dayKey, fmtLong, uid } from '../lib/dates';
import { activeGoals, activeHabits, bestStreak, consistency, currentStreak, dayFraction, habitValue, isDone } from '../lib/stats';
import { COLORS, EMOJIS, HABIT_TEMPLATES } from '../lib/templates';
import { Bars, DotRow, Heatmap, Ring } from '../components/viz';
import { celebrate, STREAK_MILESTONES } from '../lib/celebrate';
import { allHabitsFraction } from '../lib/stats';
import { ColorPicker, EmojiPicker, Field, Segmented, Sheet } from '../components/ui';

export const HABIT_VIEWS: { value: HabitView; label: string }[] = [
  { value: 'heatmap', label: 'Heatmap' },
  { value: 'streak', label: 'Streak' },
  { value: 'bars', label: 'Bars' },
];

/** Tap control to log today (or any day) for a habit. */
export function HabitLogger({ habit, day = dayKey() }: { habit: Habit; day?: string }) {
  const { state, update } = useStore();
  const v = habitValue(state, habit, day);
  const done = isDone(state, habit, day);
  const set = (val: number) => {
    const threshold = habit.kind === 'check' ? 1 : Math.max(habit.target, 1);
    if (!done && val >= threshold) {
      const next = { ...state, logs: { ...state.logs, [habit.id]: { ...(state.logs[habit.id] ?? {}), [day]: val } } };
      const streak = currentStreak(next, habit);
      const allDone = activeHabits(next).length > 1 && allHabitsFraction(next, day) >= 1;
      if (allDone && day === dayKey())
        celebrate({ emoji: '✓', title: 'Clean sweep', body: 'Every habit complete today. This is how big goals are won.', size: 'big' });
      else if (STREAK_MILESTONES.includes(streak) && day === dayKey())
        celebrate({ emoji: `${streak}D`, title: `${streak}-day streak`, body: `${habit.name}, ${streak} days without a miss.`, size: 'big' });
      else celebrate({ emoji: habit.emoji, title: '', size: 'small' });
    }
    update((s) => {
      s.logs[habit.id] = { ...(s.logs[habit.id] ?? {}) };
      if (val <= 0) delete s.logs[habit.id][day];
      else s.logs[habit.id][day] = val;
      return s;
    });
  };
  if (habit.kind === 'check') {
    return (
      <button
        className={'check' + (done ? ' on' : '')}
        style={{ '--c': habit.color } as CSSProperties}
        onClick={() => set(done ? 0 : 1)}
        aria-label={done ? 'Mark not done' : 'Mark done'}
      >
        {done ? '✓' : ''}
      </button>
    );
  }
  const step = habit.target >= 1000 ? 1000 : habit.target >= 50 ? 5 : 1;
  return (
    <div className="stepper" style={{ '--c': habit.color } as CSSProperties}>
      <button onClick={() => set(Math.max(0, v - step))} aria-label="Less">
        −
      </button>
      <input
        inputMode="decimal"
        value={v || ''}
        placeholder="0"
        onChange={(e) => set(Number(e.target.value.replace(/[^\d.]/g, '')) || 0)}
      />
      <button className={done ? 'on' : ''} onClick={() => set(v + step)} aria-label="More">
        +
      </button>
    </div>
  );
}

export function HabitVisual({ habit, view }: { habit: Habit; view: HabitView }) {
  const { state } = useStore();
  const frac = (k: string) => dayFraction(state, habit, k);
  if (view === 'heatmap') return <Heatmap value={frac} color={habit.color} />;
  if (view === 'bars')
    return (
      <Bars
        value={(k) => habitValue(state, habit, k)}
        target={habit.kind === 'check' ? 1 : habit.target}
        color={habit.color}
        unit={habit.unit}
      />
    );
  const cur = currentStreak(state, habit);
  return (
    <div className="streak-view">
      <div className="flame" style={{ color: habit.color }}>
        <span className="flame-n">{cur}</span>
        <span className="flame-l">day streak</span>
      </div>
      <DotRow n={21} value={frac} color={habit.color} />
    </div>
  );
}

export function HabitCard({ habit, onOpen }: { habit: Habit; onOpen: () => void }) {
  const { state } = useStore();
  return (
    <div className="card habit-card">
      <div className="row between" onClick={onOpen}>
        <div className="row gap">
          <span className="big-emoji">{habit.emoji}</span>
          <div>
            <div className="title">{habit.name}</div>
            <div className="sub">
              {currentStreak(state, habit)} day streak · {Math.round(consistency(state, habit) * 100)}% last 30 days
            </div>
          </div>
        </div>
        <div onClick={(e) => e.stopPropagation()}>
          <HabitLogger habit={habit} />
        </div>
      </div>
      <div onClick={onOpen} className="habit-visual">
        <HabitVisual habit={habit} view={habit.view} />
      </div>
    </div>
  );
}

export function HabitForm({ initial, onDone }: { initial?: Habit; onDone: () => void }) {
  const { state, update } = useStore();
  const [h, setH] = useState<Habit>(
    initial ?? {
      id: uid(),
      name: '',
      emoji: '🎯',
      color: COLORS[state.habits.length % COLORS.length],
      kind: 'check',
      target: 1,
      view: 'heatmap',
      createdAt: new Date().toISOString(),
    },
  );
  const patch = (p: Partial<Habit>) => setH((x) => ({ ...x, ...p }));
  const save = () => {
    if (!h.name.trim()) return;
    update((s) => {
      const i = s.habits.findIndex((x) => x.id === h.id);
      if (i >= 0) s.habits[i] = h;
      else s.habits.push(h);
      return s;
    });
    onDone();
  };
  return (
    <div className="form">
      {!initial && (
        <>
          <div className="field-label">Quick start</div>
          <div className="chips">
            {HABIT_TEMPLATES.map((t) => (
              <button key={t.name} className="chip" type="button" onClick={() => patch({ ...t })}>
                {t.emoji} {t.name}
              </button>
            ))}
          </div>
        </>
      )}
      <Field label="Name">
        <input value={h.name} onChange={(e) => patch({ name: e.target.value })} placeholder="e.g. Meditate" />
      </Field>
      <Field label="Type">
        <Segmented
          value={h.kind}
          onChange={(kind) => patch({ kind, target: kind === 'check' ? 1 : Math.max(h.target, 1) })}
          options={[
            { value: 'check', label: 'Done / not done' },
            { value: 'amount', label: 'Track an amount' },
          ]}
        />
      </Field>
      {h.kind === 'amount' && (
        <div className="row gap">
          <Field label="Daily target">
            <input inputMode="decimal" value={h.target} onChange={(e) => patch({ target: Number(e.target.value) || 0 })} />
          </Field>
          <Field label="Unit">
            <input value={h.unit ?? ''} onChange={(e) => patch({ unit: e.target.value })} placeholder="min, km, glasses" />
          </Field>
        </div>
      )}
      <Field label="Show it as">
        <Segmented value={h.view} onChange={(view) => patch({ view })} options={HABIT_VIEWS} />
      </Field>
      <Field label="Supports goal (optional)">
        <select value={h.goalId ?? ''} onChange={(e) => patch({ goalId: e.target.value || undefined })}>
          <option value="">None</option>
          {activeGoals(state).map((g) => (
            <option key={g.id} value={g.id}>
              {g.emoji} {g.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Icon">
        <EmojiPicker value={h.emoji} emojis={EMOJIS} onChange={(emoji) => patch({ emoji })} />
      </Field>
      <Field label="Colour">
        <ColorPicker value={h.color} colors={COLORS} onChange={(color) => patch({ color })} />
      </Field>
      <button className="btn primary block" onClick={save} disabled={!h.name.trim()}>
        {initial ? 'Save changes' : 'Add habit'}
      </button>
    </div>
  );
}

export function HabitDetail({ habit, onBack }: { habit: Habit; onBack: () => void }) {
  const { state, update } = useStore();
  const [view, setView] = useState<HabitView>(habit.view);
  const [editing, setEditing] = useState(false);
  const [logDay, setLogDay] = useState<string | null>(null);
  const cons = consistency(state, habit);
  const goal = habit.goalId ? state.goals.find((g) => g.id === habit.goalId) : undefined;
  return (
    <div className="page">
      <div className="detail-head">
        <button className="link" onClick={onBack}>
          ‹ Back
        </button>
        <button className="link" onClick={() => setEditing(true)}>
          Edit
        </button>
      </div>
      <div className="hero" style={{ '--c': habit.color } as CSSProperties}>
        <span className="hero-emoji">{habit.emoji}</span>
        <h1>{habit.name}</h1>
        {goal && (
          <div className="sub">
            Supports {goal.emoji} {goal.name}
          </div>
        )}
      </div>
      <div className="stats3">
        <div>
          <b>{currentStreak(state, habit)}</b>
          <span>current streak</span>
        </div>
        <div>
          <b>{bestStreak(state, habit)}</b>
          <span>best streak</span>
        </div>
        <div>
          <Ring value={cons} size={52} stroke={6} color={habit.color}>
            <small>{Math.round(cons * 100)}%</small>
          </Ring>
          <span>30 days</span>
        </div>
      </div>
      <div className="card">
        <div className="row between">
          <div className="title">Today</div>
          <HabitLogger habit={habit} />
        </div>
      </div>
      <div className="card">
        <Segmented value={view} onChange={setView} options={HABIT_VIEWS} />
        <div className="habit-visual mt">
          {view === 'heatmap' ? (
            <>
              <Heatmap value={(k) => dayFraction(state, habit, k)} color={habit.color} onTap={setLogDay} />
              <div className="hint">Tap any day to log or fix it.</div>
            </>
          ) : (
            <HabitVisual habit={habit} view={view} />
          )}
        </div>
        {view !== habit.view && (
          <button
            className="btn small mt"
            onClick={() =>
              update((s) => {
                s.habits.find((x) => x.id === habit.id)!.view = view;
                return s;
              })
            }
          >
            Use this view on my habit card
          </button>
        )}
      </div>
      <Sheet open={!!logDay} onClose={() => setLogDay(null)} title={logDay ? fmtLong(logDay) : ''}>
        {logDay && (
          <div className="row between">
            <span>{habit.name}</span>
            <HabitLogger habit={habit} day={logDay} />
          </div>
        )}
      </Sheet>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit habit">
        <HabitForm initial={habit} onDone={() => setEditing(false)} />
        <div className="danger-zone">
          <button
            className="btn"
            onClick={() => {
              update((s) => {
                const x = s.habits.find((y) => y.id === habit.id)!;
                x.archived = !x.archived;
                return s;
              });
              setEditing(false);
              onBack();
            }}
          >
            {habit.archived ? 'Restore habit' : 'Archive habit'}
          </button>
          <button
            className="btn danger"
            onClick={() => {
              if (!confirm(`Delete "${habit.name}" and all its history?`)) return;
              update((s) => {
                s.habits = s.habits.filter((y) => y.id !== habit.id);
                delete s.logs[habit.id];
                return s;
              });
              onBack();
            }}
          >
            Delete
          </button>
        </div>
      </Sheet>
    </div>
  );
}

export function HabitsPage({ onOpen }: { onOpen: (id: string) => void }) {
  const { state } = useStore();
  const [adding, setAdding] = useState(false);
  const habits = activeHabits(state);
  const archived = state.habits.filter((h) => h.archived);
  return (
    <div className="page">
      <div className="page-head">
        <h1>Daily habits</h1>
        <button className="btn primary small" onClick={() => setAdding(true)}>
          + Add
        </button>
      </div>
      {!habits.length && (
        <div className="empty card">
          <p>Build the small things that add up. Start with one or two habits, like meditation or exercise.</p>
          <button className="btn primary" onClick={() => setAdding(true)}>
            Add your first habit
          </button>
        </div>
      )}
      {habits.map((h) => (
        <HabitCard key={h.id} habit={h} onOpen={() => onOpen(h.id)} />
      ))}
      {!!archived.length && (
        <details className="archived">
          <summary>Archived ({archived.length})</summary>
          {archived.map((h) => (
            <div key={h.id} className="card row gap" onClick={() => onOpen(h.id)}>
              <span>{h.emoji}</span> {h.name}
            </div>
          ))}
        </details>
      )}
      <Sheet open={adding} onClose={() => setAdding(false)} title="New habit">
        <HabitForm onDone={() => setAdding(false)} />
      </Sheet>
    </div>
  );
}
