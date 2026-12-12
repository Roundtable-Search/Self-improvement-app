import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Dashboard } from './views/Dashboard';
import { HabitDetail, HabitsPage } from './views/Habits';
import { GoalDetail, GoalsPage } from './views/Goals';
import { CoachPage } from './views/Coach';
import { SettingsPage } from './views/Settings';
import { Celebrations } from './components/Celebrations';
import { Onboarding } from './views/Onboarding';

type Tab = 'today' | 'habits' | 'goals' | 'coach' | 'settings';
type Detail = { kind: 'habit' | 'goal'; id: string } | null;

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'Today', icon: '◎' },
  { id: 'habits', label: 'Habits', icon: '✓' },
  { id: 'goals', label: 'Goals', icon: '▲' },
  { id: 'coach', label: 'Coach', icon: '✦' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];

export default function App() {
  const { state, ready, update } = useStore();
  const [quiz, setQuiz] = useState(false);
  const [tab, setTab] = useState<Tab>('today');
  const [detail, setDetail] = useState<Detail>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, detail]);

  if (!ready) return <div className="loading">▲</div>;

  const go = (t: Tab) => {
    setDetail(null);
    setTab(t);
  };
  const openHabit = (id: string) => setDetail({ kind: 'habit', id });
  const openGoal = (id: string) => setDetail({ kind: 'goal', id });

  if (quiz || !state.onboarded) {
    return (
      <div className="app">
        <main className="no-tabs">
          <Onboarding
            onDone={() => {
              update((s) => ({ ...s, onboarded: true }));
              setQuiz(false);
              go('today');
            }}
          />
        </main>
        <Celebrations />
      </div>
    );
  }

  let content;
  const habit = detail?.kind === 'habit' ? state.habits.find((h) => h.id === detail.id) : undefined;
  const goal = detail?.kind === 'goal' ? state.goals.find((g) => g.id === detail.id) : undefined;
  if (habit) content = <HabitDetail habit={habit} onBack={() => setDetail(null)} />;
  else if (goal) content = <GoalDetail goal={goal} onBack={() => setDetail(null)} />;
  else if (tab === 'today') content = <Dashboard openHabit={openHabit} openGoal={openGoal} go={go} startQuiz={() => setQuiz(true)} />;
  else if (tab === 'habits') content = <HabitsPage onOpen={openHabit} />;
  else if (tab === 'goals') content = <GoalsPage onOpen={openGoal} />;
  else if (tab === 'coach') content = <CoachPage goSettings={() => go('settings')} />;
  else content = <SettingsPage startQuiz={() => setQuiz(true)} />;

  return (
    <div className="app">
      <main>{content}</main>
      <Celebrations />
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id && !detail ? 'on' : tab === t.id ? 'half' : ''} onClick={() => go(t.id)}>
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
