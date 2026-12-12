import { useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import type { Goal, GoalView, Milestone } from '../types';
import { addDays, dayKey, fmtShort, parseDay, uid } from '../lib/dates';
import {
  activeGoals,
  daysLeft,
  expectedProgress,
  goalProgress,
  horizonOf,
  latestMetric,
  metricProgress,
  nextMilestone,
} from '../lib/stats';
import { COLORS, EMOJIS, GOAL_TEMPLATES } from '../lib/templates';
import { Climb, LineChart, Ring } from '../components/viz';
import { celebrate } from '../lib/celebrate';
import { ColorPicker, EmojiPicker, Field, Segmented, Sheet } from '../components/ui';
import { friendlyError, suggestMilestones, type SuggestedMilestone } from '../lib/ai';

export const GOAL_VIEWS: { value: GoalView; label: string }[] = [
  { value: 'climb', label: 'Climb' },
  { value: 'roadmap', label: 'Roadmap' },
  { value: 'ring', label: 'Ring' },
  { value: 'chart', label: 'Chart' },
];

const pct = (v: number) => `${Math.round(v * 100)}%`;

function paceLabel(g: Goal): { text: string; tone: 'good' | 'warn' | 'neutral' } | null {
  const exp = expectedProgress(g);
  if (exp === null) return null;
  const diff = goalProgress(g) - exp;
  if (diff >= 0.05) return { text: 'Ahead of pace', tone: 'good' };
  if (diff <= -0.1) return { text: 'Behind pace', tone: 'warn' };
  return { text: 'On pace', tone: 'neutral' };
}

export function GoalCard({ goal, onOpen }: { goal: Goal; onOpen: () => void }) {
  const p = goalProgress(goal);
  const dl = daysLeft(goal);
  const next = nextMilestone(goal);
  const pace = paceLabel(goal);
  return (
    <div className="card goal-card" onClick={onOpen} style={{ '--c': goal.color } as CSSProperties}>
      <div className="row gap">
        <Ring value={p} size={68} stroke={8} color={goal.color} marker={expectedProgress(goal)}>
          <b>{pct(p)}</b>
        </Ring>
        <div className="grow">
          <div className="title">
            {goal.emoji} {goal.name}
          </div>
          <div className="sub">
            {dl !== null ? (dl >= 0 ? `${dl} days to go` : `${-dl} days past target`) : 'No target date'}
            {pace && <span className={'pill ' + pace.tone}>{pace.text}</span>}
          </div>
          {next && <div className="next">Next: {next.title}</div>}
        </div>
      </div>
    </div>
  );
}

function Roadmap({ goal, onToggle }: { goal: Goal; onToggle: (m: Milestone) => void }) {
  const firstOpen = goal.milestones.findIndex((m) => !m.done);
  return (
    <ol className="roadmap" style={{ '--c': goal.color } as CSSProperties}>
      {goal.milestones.map((m, i) => (
        <li key={m.id} className={(m.done ? 'done ' : '') + (i === firstOpen ? 'current' : '')}>
          <button className="node" onClick={() => onToggle(m)} aria-label="Toggle milestone">
            {m.done ? '✓' : i + 1}
          </button>
          <div className="rm-body" onClick={() => onToggle(m)}>
            <div className="rm-title">{m.title}</div>
            <div className="sub">
              {m.done && m.doneAt ? `Done ${fmtShort(m.doneAt)}` : m.due ? `Target ${fmtShort(m.due)}` : ''}
              {m.note ? (m.due || m.doneAt ? ' · ' : '') + m.note : ''}
            </div>
          </div>
        </li>
      ))}
      <li className="finish">
        <span className="node">🏁</span>
        <div className="rm-body">
          <div className="rm-title">{goal.name}</div>
          {goal.targetDate && <div className="sub">{fmtShort(goal.targetDate)}</div>}
        </div>
      </li>
    </ol>
  );
}

function GoalVisual({ goal, view, onToggle }: { goal: Goal; view: GoalView; onToggle: (m: Milestone) => void }) {
  if (view === 'climb') {
    const p = goalProgress(goal);
    const next = nextMilestone(goal);
    return (
      <div>
        <Climb progress={p} flags={goal.milestones} color={goal.color} emoji={goal.emoji} />
        <div className="climb-caption">
          <b>{pct(p)}</b> of the way up
          {next ? <span className="sub"> · next flag: {next.title}</span> : p >= 1 ? <span className="sub"> · summit reached!</span> : null}
        </div>
      </div>
    );
  }
  if (view === 'roadmap') {
    return goal.milestones.length ? (
      <Roadmap goal={goal} onToggle={onToggle} />
    ) : (
      <div className="hint">Add milestones below to see your roadmap.</div>
    );
  }
  if (view === 'chart') {
    if (!goal.metric) return <div className="hint">Add a metric to this goal (Edit) to chart it over time.</div>;
    return (
      <LineChart
        points={goal.metric.entries}
        start={goal.metric.start}
        target={goal.metric.target}
        startDate={goal.createdAt.slice(0, 10)}
        endDate={goal.targetDate}
        color={goal.color}
        unit={goal.metric.unit}
      />
    );
  }
  const mp = metricProgress(goal);
  const done = goal.milestones.filter((m) => m.done).length;
  return (
    <div className="ring-view">
      <Ring value={goalProgress(goal)} size={180} stroke={16} color={goal.color} marker={expectedProgress(goal)}>
        <div className="ring-big">{pct(goalProgress(goal))}</div>
        <div className="sub">complete</div>
      </Ring>
      <div className="ring-legend">
        {goal.milestones.length > 0 && (
          <div>
            <b>
              {done}/{goal.milestones.length}
            </b>{' '}
            milestones
          </div>
        )}
        {goal.metric && mp !== null && (
          <div>
            <b>
              {latestMetric(goal)}
              {goal.metric.unit}
            </b>{' '}
            of {goal.metric.target}
            {goal.metric.unit} {goal.metric.label.toLowerCase()}
          </div>
        )}
        {expectedProgress(goal) !== null && <div className="sub">Tick marks where you'd be on a steady pace.</div>}
      </div>
    </div>
  );
}

export function GoalForm({ initial, onDone }: { initial?: Goal; onDone: (id: string) => void }) {
  const { state, update } = useStore();
  const [g, setG] = useState<Goal>(
    initial ?? {
      id: uid(),
      name: '',
      emoji: '🎯',
      color: COLORS[(state.goals.length + 3) % COLORS.length],
      view: 'ring',
      milestones: [],
      createdAt: new Date().toISOString(),
    },
  );
  const patch = (p: Partial<Goal>) => setG((x) => ({ ...x, ...p }));
  const applyTemplate = (t: (typeof GOAL_TEMPLATES)[number]) => {
    const target = addDays(new Date(), Math.round(t.months * 30.4));
    const n = t.milestones.length;
    patch({
      name: t.name === 'Custom goal' ? '' : t.name,
      emoji: t.emoji,
      view: t.view,
      targetDate: dayKey(target),
      metric: t.metric ? { ...t.metric, entries: [] } : undefined,
      milestones: t.milestones.map((title, i) => ({
        id: uid(),
        title,
        done: false,
        due: dayKey(addDays(new Date(), Math.round(((i + 1) / n) * t.months * 30.4))),
      })),
    });
  };
  const save = () => {
    if (!g.name.trim()) return;
    update((s) => {
      const i = s.goals.findIndex((x) => x.id === g.id);
      if (i >= 0) s.goals[i] = g;
      else s.goals.push(g);
      return s;
    });
    onDone(g.id);
  };
  return (
    <div className="form">
      {!initial && (
        <>
          <div className="field-label">Start from a template</div>
          <div className="chips">
            {GOAL_TEMPLATES.map((t) => (
              <button key={t.name} className="chip" type="button" onClick={() => applyTemplate(t)}>
                {t.emoji} {t.name}
              </button>
            ))}
          </div>
        </>
      )}
      <Field label="Goal">
        <input value={g.name} onChange={(e) => patch({ name: e.target.value })} placeholder="e.g. Run a marathon" />
      </Field>
      <Field label="Target date">
        <input type="date" value={g.targetDate ?? ''} onChange={(e) => patch({ targetDate: e.target.value || undefined })} />
      </Field>
      <Field label="Why it matters to you" hint="Your coach uses this to keep you motivated.">
        <textarea rows={2} value={g.why ?? ''} onChange={(e) => patch({ why: e.target.value })} />
      </Field>
      <Field label="Show it as">
        <Segmented value={g.view} onChange={(view) => patch({ view })} options={GOAL_VIEWS} />
      </Field>
      <Field label="Track a number (optional)" hint="e.g. longest run in km, weight in kg, longest hike in hours">
        {g.metric ? (
          <div className="metric-grid">
            <input value={g.metric.label} placeholder="Label" onChange={(e) => patch({ metric: { ...g.metric!, label: e.target.value } })} />
            <input value={g.metric.unit} placeholder="Unit" onChange={(e) => patch({ metric: { ...g.metric!, unit: e.target.value } })} />
            <input
              inputMode="decimal"
              value={g.metric.start}
              placeholder="Start"
              onChange={(e) => patch({ metric: { ...g.metric!, start: Number(e.target.value) || 0 } })}
            />
            <input
              inputMode="decimal"
              value={g.metric.target}
              placeholder="Target"
              onChange={(e) => patch({ metric: { ...g.metric!, target: Number(e.target.value) || 0 } })}
            />
            <span className="sub">label · unit · start · target</span>
            <button type="button" className="link" onClick={() => patch({ metric: undefined })}>
              Remove
            </button>
          </div>
        ) : (
          <button type="button" className="btn small" onClick={() => patch({ metric: { label: 'Progress', unit: '', start: 0, target: 10, entries: [] } })}>
            + Add a metric
          </button>
        )}
      </Field>
      <Field label="Icon">
        <EmojiPicker value={g.emoji} emojis={EMOJIS} onChange={(emoji) => patch({ emoji })} />
      </Field>
      <Field label="Colour">
        <ColorPicker value={g.color} colors={COLORS} onChange={(color) => patch({ color })} />
      </Field>
      {!initial && g.milestones.length > 0 && (
        <div className="hint">{g.milestones.length} milestones will be added. You can edit them after.</div>
      )}
      <button className="btn primary block" onClick={save} disabled={!g.name.trim()}>
        {initial ? 'Save changes' : 'Create goal'}
      </button>
    </div>
  );
}

export function GoalDetail({ goal, onBack }: { goal: Goal; onBack: () => void }) {
  const { state, update } = useStore();
  const [view, setView] = useState<GoalView>(goal.view);
  const [editing, setEditing] = useState(false);
  const [newMs, setNewMs] = useState('');
  const [entry, setEntry] = useState({ date: dayKey(), value: '', note: '' });
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestedMilestone[] | null>(null);
  const [err, setErr] = useState('');
  const habits = state.habits.filter((h) => h.goalId === goal.id && !h.archived);

  const mut = (fn: (g: Goal) => void) =>
    update((s) => {
      fn(s.goals.find((x) => x.id === goal.id)!);
      return s;
    });
  const toggle = (m: Milestone) => {
    if (!m.done) {
      const doneCount = goal.milestones.filter((x) => x.done).length + 1;
      const after = { ...goal, milestones: goal.milestones.map((x) => (x.id === m.id ? { ...x, done: true } : x)) };
      if (goalProgress(after) >= 1)
        celebrate({ emoji: '▲', title: `${goal.name}: achieved`, body: 'You set it, you worked for it, you did it. Take this one in.', size: 'epic' });
      else
        celebrate({
          emoji: `${doneCount}/${goal.milestones.length}`,
          title: 'Milestone reached',
          body: `${m.title} · ${doneCount} of ${goal.milestones.length} for ${goal.name}`,
          size: 'big',
        });
    }
    mut((g) => {
      const x = g.milestones.find((y) => y.id === m.id)!;
      x.done = !x.done;
      x.doneAt = x.done ? dayKey() : undefined;
    });
  };
  const sortByDue = (ms: Milestone[]) =>
    ms.sort((a, b) => (a.done === b.done ? (a.due ?? '9999').localeCompare(b.due ?? '9999') : a.done ? -1 : 1));

  const askAI = async () => {
    setErr('');
    setSuggesting(true);
    try {
      setSuggestions(await suggestMilestones(state, goal));
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setSuggesting(false);
    }
  };

  const dl = daysLeft(goal);
  const pace = paceLabel(goal);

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
      <div className="hero" style={{ '--c': goal.color } as CSSProperties}>
        <span className="hero-emoji">{goal.emoji}</span>
        <h1>{goal.name}</h1>
        <div className="sub">
          {goal.targetDate ? `${fmtShort(goal.targetDate)} · ${dl! >= 0 ? `${dl} days to go` : `${-dl!} days past`}` : 'No target date'}
          {pace && <span className={'pill ' + pace.tone}>{pace.text}</span>}
        </div>
        {goal.why && <p className="why">“{goal.why}”</p>}
      </div>

      <div className="card">
        <Segmented value={view} onChange={setView} options={GOAL_VIEWS} />
        <div className="mt">
          <GoalVisual goal={goal} view={view} onToggle={toggle} />
        </div>
        {view !== goal.view && (
          <button className="btn small mt" onClick={() => mut((g) => (g.view = view))}>
            Use this view on my goal card
          </button>
        )}
      </div>

      {goal.metric && (
        <div className="card">
          <div className="title">
            Log {goal.metric.label.toLowerCase()} ({goal.metric.unit})
          </div>
          <div className="row gap mt">
            <input type="date" value={entry.date} onChange={(e) => setEntry({ ...entry, date: e.target.value })} />
            <input
              inputMode="decimal"
              placeholder={String(latestMetric(goal) ?? '')}
              value={entry.value}
              onChange={(e) => setEntry({ ...entry, value: e.target.value })}
              style={{ width: 90 }}
            />
          </div>
          <input className="mt" placeholder="Note (optional)" value={entry.note} onChange={(e) => setEntry({ ...entry, note: e.target.value })} />
          <button
            className="btn primary block mt"
            disabled={entry.value === '' || isNaN(Number(entry.value))}
            onClick={() => {
              const m = goal.metric!;
              const v = Number(entry.value);
              const up = m.target >= m.start;
              const best = m.entries.length ? (up ? Math.max(...m.entries.map((e) => e.value)) : Math.min(...m.entries.map((e) => e.value))) : m.start;
              if ((up && v >= m.target) || (!up && v <= m.target))
                celebrate({ emoji: '◎', title: 'Target reached', body: `${v}${m.unit} ${m.label.toLowerCase()}. Outstanding.`, size: 'epic' });
              else if (up ? v > best : v < best)
                celebrate({ emoji: 'PB', title: 'New personal best', body: `${m.label}: ${v}${m.unit}`, size: 'big' });
              else celebrate({ emoji: '', title: '', size: 'small' });
              mut((g) => g.metric!.entries.push({ date: entry.date, value: Number(entry.value), note: entry.note || undefined }));
              setEntry({ date: dayKey(), value: '', note: '' });
            }}
          >
            Save entry
          </button>
          {goal.metric.entries.length > 0 && (
            <ul className="entries">
              {[...goal.metric.entries]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 6)
                .map((e, i) => (
                  <li key={i}>
                    <span>{fmtShort(e.date)}</span>
                    <b>
                      {e.value}
                      {goal.metric!.unit}
                    </b>
                    <span className="sub">{e.note}</span>
                    <button
                      className="link small"
                      onClick={() => mut((g) => (g.metric!.entries = g.metric!.entries.filter((x) => !(x.date === e.date && x.value === e.value))))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <div className="card">
        <div className="row between">
          <div className="title">Milestones</div>
          <button className="btn small ai" onClick={askAI} disabled={suggesting}>
            {suggesting ? 'Thinking…' : 'Suggest with AI'}
          </button>
        </div>
        {err && <div className="error mt">{err}</div>}
        {suggestions && (
          <div className="suggestions mt">
            <div className="sub">Tap to add the ones you like:</div>
            {suggestions.map((s, i) => (
              <button
                key={i}
                className="suggestion"
                onClick={() => {
                  mut((g) => {
                    g.milestones.push({ id: uid(), title: s.title, due: s.due, note: s.note, done: false });
                    sortByDue(g.milestones);
                  });
                  setSuggestions((x) => x!.filter((_, j) => j !== i));
                }}
              >
                <b>+ {s.title}</b>
                <span className="sub">
                  {s.due && !isNaN(parseDay(s.due).getTime()) ? fmtShort(s.due) + ' · ' : ''}
                  {s.note}
                </span>
              </button>
            ))}
            <button className="link" onClick={() => setSuggestions(null)}>
              Dismiss
            </button>
          </div>
        )}
        <ul className="ms-list">
          {goal.milestones.map((m) => (
            <li key={m.id} className={m.done ? 'done' : ''}>
              <button className={'check sm' + (m.done ? ' on' : '')} style={{ '--c': goal.color } as CSSProperties} onClick={() => toggle(m)}>
                {m.done ? '✓' : ''}
              </button>
              <div className="grow">
                <input
                  className="ms-title"
                  value={m.title}
                  onChange={(e) =>
                    mut((g) => {
                      g.milestones.find((y) => y.id === m.id)!.title = e.target.value;
                    })
                  }
                />
                {m.done ? (
                  <div className="sub">{m.doneAt ? `Done ${fmtShort(m.doneAt)}` : 'Done'}</div>
                ) : (
                <input
                  type="date"
                  className={'ms-date' + (m.due ? '' : ' empty')}
                  value={m.due ?? ''}
                  onChange={(e) =>
                    mut((g) => {
                      g.milestones.find((y) => y.id === m.id)!.due = e.target.value || undefined;
                    })
                  }
                />
                )}
              </div>
              <button className="link small" onClick={() => mut((g) => (g.milestones = g.milestones.filter((y) => y.id !== m.id)))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        <form
          className="row gap mt"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newMs.trim()) return;
            mut((g) => g.milestones.push({ id: uid(), title: newMs.trim(), done: false }));
            setNewMs('');
          }}
        >
          <input value={newMs} onChange={(e) => setNewMs(e.target.value)} placeholder="Add a milestone" />
          <button className="btn small" type="submit">
            Add
          </button>
        </form>
      </div>

      {habits.length > 0 && (
        <div className="card">
          <div className="title">Daily habits feeding this goal</div>
          {habits.map((h) => (
            <div key={h.id} className="sub">
              {h.emoji} {h.name}
            </div>
          ))}
        </div>
      )}

      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit goal">
        <GoalForm initial={goal} onDone={() => setEditing(false)} />
        <div className="danger-zone">
          <button
            className="btn"
            onClick={() => {
              mut((g) => (g.archived = !g.archived));
              setEditing(false);
              onBack();
            }}
          >
            {goal.archived ? 'Restore goal' : 'Archive goal'}
          </button>
          <button
            className="btn danger"
            onClick={() => {
              if (!confirm(`Delete "${goal.name}"?`)) return;
              update((s) => {
                s.goals = s.goals.filter((y) => y.id !== goal.id);
                s.habits.forEach((h) => h.goalId === goal.id && (h.goalId = undefined));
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

export function GoalsPage({ onOpen }: { onOpen: (id: string) => void }) {
  const { state } = useStore();
  const [adding, setAdding] = useState(false);
  const goals = activeGoals(state);
  const archived = state.goals.filter((g) => g.archived);
  return (
    <div className="page">
      <div className="page-head">
        <h1>Goals</h1>
        <button className="btn primary small" onClick={() => setAdding(true)}>
          + Add
        </button>
      </div>
      {!goals.length && (
        <div className="empty card">
          <p>The big stuff: a marathon, a triathlon, Kilimanjaro. Templates come with milestones ready to go.</p>
          <button className="btn primary" onClick={() => setAdding(true)}>
            Add your first goal
          </button>
        </div>
      )}
      {(
        [
          ['short', 'Short term', 'Next 2 months'],
          ['medium', 'Medium term', '2 to 7 months'],
          ['long', 'Long term', 'The big ones'],
        ] as const
      ).map(([hz, label, sub]) => {
        const gs = goals.filter((g) => horizonOf(g) === hz);
        if (!gs.length) return null;
        return (
          <div key={hz} className="horizon">
            <div className="horizon-head">
              <b>{label}</b> <span className="sub">{sub}</span>
            </div>
            {gs.map((g) => (
              <GoalCard key={g.id} goal={g} onOpen={() => onOpen(g.id)} />
            ))}
          </div>
        );
      })}
      {!!archived.length && (
        <details className="archived">
          <summary>Archived ({archived.length})</summary>
          {archived.map((g) => (
            <div key={g.id} className="card row gap" onClick={() => onOpen(g.id)}>
              <span>{g.emoji}</span> {g.name}
            </div>
          ))}
        </details>
      )}
      <Sheet open={adding} onClose={() => setAdding(false)} title="New goal">
        <GoalForm
          onDone={(id) => {
            setAdding(false);
            onOpen(id);
          }}
        />
      </Sheet>
    </div>
  );
}
