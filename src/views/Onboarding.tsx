import { useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import type { Goal, Habit, Profile } from '../types';
import { addDays, dayKey, fmtShort, uid } from '../lib/dates';
import { COLORS, GOAL_TEMPLATES, HABIT_TEMPLATES } from '../lib/templates';
import { friendlyError, LIFE_AREAS, suggestPlan, type Plan, type PlanGoal } from '../lib/ai';
import { Segmented } from '../components/ui';
import { celebrate } from '../lib/celebrate';

const DREAMS = [
  'Run a marathon',
  'Complete a triathlon',
  'Climb a mountain',
  'Lose weight',
  'Build strength',
  'Meditate daily',
  'Sleep better',
  'Eat well',
  'Read more',
  'Learn a new skill',
  'Advance my career',
  'Build wealth',
  'Travel more',
  'Invest in relationships',
  'Drink less',
  'Less screen time',
];

const MOODS = ['Struggling', 'Low', 'Okay', 'Good', 'Thriving'];
const ENERGY = ['Drained', 'Low', 'Steady', 'High', 'Charged'];

const emptyProfile = (): Profile => ({
  ratings: Object.fromEntries(LIFE_AREAS.map((a) => [a.id, 5])),
  mood: 3,
  energy: 3,
  feelings: '',
  dreams: [],
  thisYear: '',
  someday: '',
  age: '',
  fitness: 'Some exercise',
  timePerWeek: '3-5 hours',
  constraints: '',
});

/** Without an API key, build a sensible starter plan from the chosen interests and templates. */
function fallbackPlan(p: Profile): Plan {
  const pick = (needle: string) => GOAL_TEMPLATES.find((t) => t.name.toLowerCase().includes(needle));
  const goals: PlanGoal[] = [];
  const add = (needle: string, horizon: PlanGoal['horizon']) => {
    const t = pick(needle);
    if (!t) return;
    const months = horizon === 'short' ? 1 : t.months;
    goals.push({
      horizon,
      name: t.name,
      emoji: t.emoji,
      why: 'You said this matters to you.',
      target_date: dayKey(addDays(new Date(), Math.round(months * 30.4))),
      milestones: t.milestones.slice(0, 6).map((title, i, a) => ({
        title,
        due: dayKey(addDays(new Date(), Math.round(((i + 1) / a.length) * months * 30.4))),
      })),
      use_metric: !!t.metric,
      metric: t.metric ?? { label: '', unit: '', start: 0, target: 0 },
    });
  };
  if (p.dreams.some((d) => d.includes('marathon'))) add('marathon', 'long');
  if (p.dreams.some((d) => d.includes('triathlon'))) add('triathlon', 'long');
  if (p.dreams.some((d) => d.includes('mountain'))) add('kilimanjaro', 'long');
  if (p.dreams.some((d) => d.includes('weight'))) add('weight', 'medium');
  goals.push({
    horizon: 'short',
    name: 'Build a 2-week habit streak',
    emoji: '⚡',
    why: 'Quick wins build the momentum for everything else.',
    target_date: dayKey(addDays(new Date(), 14)),
    milestones: [
      { title: '3 days in a row', due: dayKey(addDays(new Date(), 3)) },
      { title: '7 days in a row', due: dayKey(addDays(new Date(), 7)) },
      { title: '14 days in a row', due: dayKey(addDays(new Date(), 14)) },
    ],
    use_metric: false,
    metric: { label: '', unit: '', start: 0, target: 0 },
  });
  const habitNames = ['Exercise', 'Meditate', 'Sleep by 11pm', 'Drink water'];
  if (p.dreams.some((d) => d.includes('Read'))) habitNames.push('Read');
  if (p.dreams.some((d) => d.includes('Drink less'))) habitNames.push('No alcohol');
  return {
    summary: 'Here is a starter plan based on your answers. Add your API key in Settings for a fully personalised plan from your AI coach.',
    goals,
    habits: HABIT_TEMPLATES.filter((h) => habitNames.includes(h.name)).map((h) => ({
      name: h.name,
      emoji: h.emoji,
      kind: h.kind,
      target: h.target,
      unit: h.unit ?? '',
      supports_goal: '',
    })),
  };
}

const HORIZONS: { id: PlanGoal['horizon']; label: string; sub: string }[] = [
  { id: 'short', label: 'Short term', sub: 'Next few weeks · quick wins' },
  { id: 'medium', label: 'Medium term', sub: 'Next few months' },
  { id: 'long', label: 'Long term', sub: 'The big ones' },
];

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { state, update } = useStore();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Profile>(state.profile ?? emptyProfile());
  const [name, setName] = useState(state.settings.name);
  const [apiKey, setApiKey] = useState(state.settings.apiKey);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const patch = (x: Partial<Profile>) => setP((v) => ({ ...v, ...x }));
  const TOTAL = 6;

  const build = async () => {
    setErr('');
    setLoading(true);
    setStep(5);
    const snapshot = { ...state, settings: { ...state.settings, apiKey, name } };
    update((s) => ({ ...s, settings: { ...s.settings, apiKey, name }, profile: { ...p, completedAt: new Date().toISOString() } }));
    try {
      const result = apiKey ? await suggestPlan(snapshot, p) : fallbackPlan(p);
      setPlan(result);
      setPicked(new Set([...result.goals.map((g) => 'g:' + g.name), ...result.habits.map((h) => 'h:' + h.name)]));
    } catch (e) {
      setErr(friendlyError(e));
      const fb = fallbackPlan(p);
      setPlan(fb);
      setPicked(new Set([...fb.goals.map((g) => 'g:' + g.name), ...fb.habits.map((h) => 'h:' + h.name)]));
    } finally {
      setLoading(false);
    }
  };

  const accept = () => {
    if (!plan) return;
    update((s) => {
      const now = new Date().toISOString();
      const nameToId: Record<string, string> = {};
      let ci = s.goals.length + s.habits.length;
      for (const g of plan.goals) {
        if (!picked.has('g:' + g.name)) continue;
        const goal: Goal = {
          id: uid(),
          name: g.name,
          emoji: g.emoji || '🎯',
          color: COLORS[ci++ % COLORS.length],
          why: g.why,
          targetDate: /^\d{4}-\d{2}-\d{2}$/.test(g.target_date) ? g.target_date : undefined,
          view: g.use_metric ? 'chart' : g.horizon === 'short' ? 'roadmap' : 'climb',
          milestones: g.milestones.map((m) => ({ id: uid(), title: m.title, due: /^\d{4}-\d{2}-\d{2}$/.test(m.due) ? m.due : undefined, done: false })),
          metric: g.use_metric && g.metric.target !== g.metric.start ? { ...g.metric, entries: [] } : undefined,
          createdAt: now,
        };
        nameToId[g.name] = goal.id;
        s.goals.push(goal);
      }
      for (const h of plan.habits) {
        if (!picked.has('h:' + h.name)) continue;
        const habit: Habit = {
          id: uid(),
          name: h.name,
          emoji: h.emoji || '✅',
          color: COLORS[ci++ % COLORS.length],
          kind: h.kind,
          target: h.kind === 'check' ? 1 : Math.max(1, h.target),
          unit: h.unit || undefined,
          view: h.kind === 'amount' ? 'bars' : 'streak',
          goalId: nameToId[h.supports_goal],
          createdAt: now,
        };
        s.habits.push(habit);
      }
      return s;
    });
    celebrate({ emoji: '▲', title: 'Your plan is live', body: 'Show up daily. The results compound.', size: 'epic' });
    onDone();
  };

  const toggle = (k: string) =>
    setPicked((x) => {
      const n = new Set(x);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <div className="page onboarding">
      <div className="ob-top">
        {step > 0 && step < 5 && (
          <button className="link" onClick={() => setStep(step - 1)}>
            ‹ Back
          </button>
        )}
        <div className="ob-progress">
          <div style={{ width: `${((step + 1) / TOTAL) * 100}%` }} />
        </div>
        {step < 5 && (
          <button className="link small" onClick={onDone}>
            Skip
          </button>
        )}
      </div>

      {step === 0 && (
        <div className="ob-step">
          <div className="logo-big">▲</div>
          <h1>Design your next chapter</h1>
          <p className="sub">Five minutes on where you are, how you feel and what you want. Your coach turns it into a focused plan of short, medium and long-term goals.</p>
          <label className="field">
            <span className="field-label">What should I call you?</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First name" />
          </label>
          <button className="btn primary block" onClick={() => setStep(1)}>
            Let's go
          </button>
        </div>
      )}

      {step === 1 && (
        <div className="ob-step">
          <h1>Where are you today?</h1>
          <p className="sub">Be honest. Rate each area from 1 (needs serious work) to 10 (thriving).</p>
          {LIFE_AREAS.map((a) => (
            <div key={a.id} className="rate">
              <div className="row between">
                <span>{a.label}</span>
                <b className="rate-n">{p.ratings[a.id]}</b>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={p.ratings[a.id]}
                onChange={(e) => patch({ ratings: { ...p.ratings, [a.id]: Number(e.target.value) } })}
                style={{ '--v': `${((p.ratings[a.id] - 1) / 9) * 100}%` } as CSSProperties}
              />
            </div>
          ))}
          <button className="btn primary block" onClick={() => setStep(2)}>
            Next
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="ob-step">
          <h1>How are you feeling?</h1>
          <div className="field-label">Lately my mood is</div>
          <div className="moods">
            {MOODS.map((m, i) => (
              <button key={m} className={'mood' + (p.mood === i + 1 ? ' on' : '')} onClick={() => patch({ mood: i + 1 })}>
                {m}
              </button>
            ))}
          </div>
          <div className="field-label">My energy is</div>
          <div className="moods">
            {ENERGY.map((m, i) => (
              <button key={m} className={'mood' + (p.energy === i + 1 ? ' on' : '')} onClick={() => patch({ energy: i + 1 })}>
                {m}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field-label">Anything on your mind? (optional)</span>
            <textarea rows={3} value={p.feelings} onChange={(e) => patch({ feelings: e.target.value })} placeholder="e.g. work is stressful, I want more energy, I feel unfit since having kids…" />
          </label>
          <button className="btn primary block" onClick={() => setStep(3)}>
            Next
          </button>
        </div>
      )}

      {step === 3 && (
        <div className="ob-step">
          <h1>What would you love to achieve?</h1>
          <p className="sub">Select everything that matters to you.</p>
          <div className="chips">
            {DREAMS.map((d) => (
              <button
                key={d}
                className={'chip' + (p.dreams.includes(d) ? ' on' : '')}
                onClick={() => patch({ dreams: p.dreams.includes(d) ? p.dreams.filter((x) => x !== d) : [...p.dreams, d] })}
              >
                {d}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field-label">This year I want to…</span>
            <textarea rows={2} value={p.thisYear} onChange={(e) => patch({ thisYear: e.target.value })} placeholder="e.g. run my first marathon and feel fitter than at 30" />
          </label>
          <label className="field">
            <span className="field-label">Someday I'd love to…</span>
            <textarea rows={2} value={p.someday} onChange={(e) => patch({ someday: e.target.value })} placeholder="e.g. climb Kilimanjaro with my kids" />
          </label>
          <button className="btn primary block" onClick={() => setStep(4)}>
            Next
          </button>
        </div>
      )}

      {step === 4 && (
        <div className="ob-step">
          <h1>A few practical things</h1>
          <label className="field">
            <span className="field-label">Age</span>
            <input inputMode="numeric" value={p.age} onChange={(e) => patch({ age: e.target.value })} />
          </label>
          <div className="field-label">Current fitness</div>
          <Segmented
            value={p.fitness}
            onChange={(fitness) => patch({ fitness })}
            options={['Mostly inactive', 'Some exercise', 'Active', 'Very fit'].map((v) => ({ value: v, label: v }))}
          />
          <div className="field-label">Time for yourself each week</div>
          <Segmented
            value={p.timePerWeek}
            onChange={(timePerWeek) => patch({ timePerWeek })}
            options={['1-2 hours', '3-5 hours', '6-10 hours', '10+ hours'].map((v) => ({ value: v, label: v }))}
          />
          <label className="field">
            <span className="field-label">Injuries, health or schedule limits (optional)</span>
            <textarea rows={2} value={p.constraints} onChange={(e) => patch({ constraints: e.target.value })} placeholder="e.g. dodgy knee, travel for work Mon-Wed" />
          </label>
          {!state.settings.apiKey && (
            <label className="field">
              <span className="field-label">Anthropic API key (for your AI coach)</span>
              <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value.trim())} placeholder="sk-ant-… (optional, add later in Settings)" autoComplete="off" />
            </label>
          )}
          <button className="btn ai block" onClick={build}>
            Build my plan
          </button>
        </div>
      )}

      {step === 5 && (
        <div className="ob-step">
          {loading || !plan ? (
            <div className="ob-loading">
              <div className="spinner">▲</div>
              <h2>Your coach is building your plan…</h2>
              <p className="sub">Looking at where you are, how you feel and where you want to go.</p>
            </div>
          ) : (
            <>
              <h1>Your plan{name ? `, ${name}` : ''}</h1>
              {err && <div className="error">{err} Here's a starter plan instead.</div>}
              <p className="plan-summary">{plan.summary}</p>
              {HORIZONS.map((hz) => {
                const gs = plan.goals.filter((g) => g.horizon === hz.id);
                if (!gs.length) return null;
                return (
                  <div key={hz.id} className="horizon">
                    <div className="horizon-head">
                      <b>{hz.label}</b> <span className="sub">{hz.sub}</span>
                    </div>
                    {gs.map((g) => (
                      <button key={g.name} className={'plan-item' + (picked.has('g:' + g.name) ? ' on' : '')} onClick={() => toggle('g:' + g.name)}>
                        <span className="pi-check">{picked.has('g:' + g.name) ? '✓' : ''}</span>
                        <span className="pi-emoji">{g.emoji}</span>
                        <span className="grow">
                          <b>{g.name}</b>
                          <span className="sub">
                            {g.target_date ? `By ${fmtShort(g.target_date)} · ` : ''}
                            {g.milestones.length} milestones
                          </span>
                          <span className="sub">{g.why}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                );
              })}
              {plan.habits.length > 0 && (
                <div className="horizon">
                  <div className="horizon-head">
                    <b>Daily habits</b> <span className="sub">The small things that get you there</span>
                  </div>
                  {plan.habits.map((h) => (
                    <button key={h.name} className={'plan-item' + (picked.has('h:' + h.name) ? ' on' : '')} onClick={() => toggle('h:' + h.name)}>
                      <span className="pi-check">{picked.has('h:' + h.name) ? '✓' : ''}</span>
                      <span className="pi-emoji">{h.emoji}</span>
                      <span className="grow">
                        <b>{h.name}</b>
                        {h.kind === 'amount' && (
                          <span className="sub">
                            {h.target} {h.unit} a day
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button className="btn primary block" onClick={accept} disabled={!picked.size}>
                Start with {picked.size} selected
              </button>
              <button className="link mt" onClick={() => setStep(1)}>
                Change my answers
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
