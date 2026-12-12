import { useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import { dayKey, fmtLong, lastNDays } from '../lib/dates';
import { activeGoals, activeHabits, allHabitsFraction, currentStreak, expectedProgress, goalProgress, isDone } from '../lib/stats';
import { Heatmap, MultiRing, Ring } from '../components/viz';
import { Markdown, Sheet } from '../components/ui';
import { badges, computeXP, levelFor } from '../lib/achievements';
import { HabitLogger } from './Habits';
import { dailyFocus, friendlyError } from '../lib/ai';

export function Dashboard({
  openHabit,
  openGoal,
  go,
  startQuiz,
}: {
  startQuiz: () => void;
  openHabit: (id: string) => void;
  openGoal: (id: string) => void;
  go: (tab: 'habits' | 'goals' | 'coach' | 'settings') => void;
}) {
  const { state, update } = useStore();
  const [loadingFocus, setLoadingFocus] = useState(false);
  const [focusErr, setFocusErr] = useState('');
  const [showBadges, setShowBadges] = useState(false);
  const xp = computeXP(state);
  const lvl = levelFor(xp);
  const allBadges = badges(state);
  const earned = allBadges.filter((b) => b.earned);
  const today = dayKey();
  const habits = activeHabits(state);
  const goals = activeGoals(state);

  const todayFrac = allHabitsFraction(state, today);
  const week = lastNDays(7);
  const weekFrac = week.reduce((a, k) => a + allHabitsFraction(state, k), 0) / 7;
  const goalsFrac = goals.length ? goals.reduce((a, g) => a + goalProgress(g), 0) / goals.length : 0;
  const doneToday = habits.filter((h) => isDone(state, h, today)).length;

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const focus = state.dailyFocus?.date === today ? state.dailyFocus.text : null;
  const getFocus = async () => {
    setFocusErr('');
    setLoadingFocus(true);
    try {
      const text = await dailyFocus(state);
      update((s) => ({ ...s, dailyFocus: { date: today, text } }));
    } catch (e) {
      setFocusErr(friendlyError(e));
    } finally {
      setLoadingFocus(false);
    }
  };

  if (!habits.length && !goals.length) {
    return (
      <div className="page">
        <div className="welcome">
          <div className="logo-big">▲</div>
          <h1>Welcome to Ascend</h1>
          <p>Build the habits, chase the goals and become the person you're working to be, with a coach that knows your numbers.</p>
          <button className="btn ai block" onClick={startQuiz}>
            Build my plan
          </button>
          <button className="btn block" onClick={() => go('goals')}>
            Set a long-term goal
          </button>
          <button className="btn block" onClick={() => go('habits')}>
            Add a daily habit
          </button>
          <button className="link mt" onClick={() => go('settings')}>
            Add your API key for the AI coach
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="greet">
        <div className="sub">{fmtLong(today)}</div>
        <h1>
          {greet}
          {state.settings.name ? `, ${state.settings.name}` : ''}
        </h1>
      </div>

      <button className="card level" onClick={() => setShowBadges(true)}>
        <div className="lvl-badge">
          <span>LV</span>
          <b>{lvl.level}</b>
        </div>
        <div className="grow">
          <div className="row between">
            <div className="title">{lvl.title}</div>
            <div className="sub">
              {lvl.into}/{lvl.need}
            </div>
          </div>
          <div className="xpbar">
            <div style={{ width: `${(lvl.into / lvl.need) * 100}%` }} />
          </div>
          <div className="badge-row">
            {earned.slice(-5).map((b) => (
              <span key={b.id} title={b.name} className="medal xs on">
                {b.emoji}
              </span>
            ))}
            <span className="sub">
              {earned.length}/{allBadges.length} ›
            </span>
          </div>
        </div>
      </button>

      <div className="card overview">
        <MultiRing
          size={140}
          rings={[
            { value: todayFrac, color: '#7c5cff' },
            { value: weekFrac, color: '#22c55e' },
            { value: goalsFrac, color: '#f59e0b' },
          ]}
        />
        <div className="legend">
          <div>
            <i style={{ background: '#7c5cff' }} />
            <div>
              <b>{Math.round(todayFrac * 100)}%</b> today
              <div className="sub">
                {doneToday}/{habits.length} habits done
              </div>
            </div>
          </div>
          <div>
            <i style={{ background: '#22c55e' }} />
            <div>
              <b>{Math.round(weekFrac * 100)}%</b> this week
              <div className="sub">habit consistency</div>
            </div>
          </div>
          <div>
            <i style={{ background: '#f59e0b' }} />
            <div>
              <b>{Math.round(goalsFrac * 100)}%</b> goals
              <div className="sub">average progress</div>
            </div>
          </div>
        </div>
      </div>

      <div className="card focus">
        <div className="row between">
          <div className="title">Today's focus</div>
          {focus && (
            <button className="link small" onClick={getFocus} disabled={loadingFocus}>
              {loadingFocus ? '…' : 'Refresh'}
            </button>
          )}
        </div>
        {focus ? (
          <Markdown text={focus} />
        ) : state.settings.apiKey ? (
          <button className="btn ai block mt" onClick={getFocus} disabled={loadingFocus}>
            {loadingFocus ? 'Thinking…' : 'Ask my coach what to focus on'}
          </button>
        ) : (
          <button className="link mt" onClick={() => go('settings')}>
            Add your API key to get daily coaching
          </button>
        )}
        {focusErr && <div className="error mt">{focusErr}</div>}
      </div>

      {habits.length > 0 && (
        <div className="card">
          <div className="row between">
            <div className="title">Today's habits</div>
            <button className="link small" onClick={() => go('habits')}>
              All
            </button>
          </div>
          <ul className="today-list">
            {habits.map((h) => {
              const streak = currentStreak(state, h);
              return (
                <li key={h.id} className={isDone(state, h, today) ? 'done' : ''}>
                  <div className="row gap grow" onClick={() => openHabit(h.id)}>
                    <span className="big-emoji">{h.emoji}</span>
                    <div>
                      <div className="title">{h.name}</div>
                      <div className="sub">
                        {h.kind === 'amount' ? `Goal ${h.target}${h.unit ? ' ' + h.unit : ''} · ` : ''}
                        {streak ? `${streak}-day streak` : 'Start a streak'}
                      </div>
                    </div>
                  </div>
                  <HabitLogger habit={h} />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {goals.length > 0 && (
        <div className="card">
          <div className="row between">
            <div className="title">Your goals</div>
            <button className="link small" onClick={() => go('goals')}>
              All
            </button>
          </div>
          <div className="goal-strip">
            {[...goals].sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999')).map((g) => (
              <button key={g.id} className="goal-mini" onClick={() => openGoal(g.id)} style={{ '--c': g.color } as CSSProperties}>
                <Ring value={goalProgress(g)} size={76} stroke={8} color={g.color} marker={expectedProgress(g)}>
                  <span className="mini-emoji">{g.emoji}</span>
                </Ring>
                <span className="mini-name">{g.name}</span>
                <span className="sub">{Math.round(goalProgress(g) * 100)}%</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {habits.length > 0 && (
        <div className="card">
          <div className="title">All habits, every day</div>
          <div className="sub">Darker means more of your habits got done.</div>
          <div className="mt">
            <Heatmap value={(k) => allHabitsFraction(state, k)} color="#7c5cff" />
          </div>
        </div>
      )}
      <Sheet open={showBadges} onClose={() => setShowBadges(false)} title="Achievements">
        <div className="lvl-hero">
          <div className="lvl-badge big">
            <span>LEVEL</span>
            <b>{lvl.level}</b>
          </div>
          <div className="title">{lvl.title}</div>
          <div className="sub">
            {xp.toLocaleString()} points · {lvl.need - lvl.into} to level {lvl.level + 1}
          </div>
          <div className="sub mt">Points come from showing up: habits completed (+10), streaks, clean sweeps (+15), progress logged (+15), milestones (+60) and goals achieved (+500).</div>
        </div>
        <div className="badge-grid">
          {allBadges.map((b) => (
            <div key={b.id} className={'badge' + (b.earned ? ' earned' : '')}>
              <span className={'medal' + (b.earned ? ' on' : '')}>{b.emoji}</span>
              <b>{b.name}</b>
              <span className="sub">{b.desc}</span>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
