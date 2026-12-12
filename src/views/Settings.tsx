import { useRef, useState } from 'react';
import { useStore } from '../store';
import { DEFAULT_MODEL, emptyState, type AppState } from '../types';
import { Field } from '../components/ui';
import { dayKey } from '../lib/dates';

const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (smartest, recommended)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (faster, about half the cost)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest, cheapest)' },
];

export function SettingsPage({ startQuiz }: { startQuiz: () => void }) {
  const { state, update, replace } = useStore();
  const [showKey, setShowKey] = useState(false);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const s = state.settings;
  const setS = (p: Partial<AppState['settings']>) => update((x) => ({ ...x, settings: { ...x.settings, ...p } }));

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ ...state, settings: { ...state.settings, apiKey: '' } }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ascend-backup-${dayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('Backup downloaded. Save it to Files or iCloud Drive. Your API key is not included.');
  };

  const importData = async (f: File) => {
    try {
      const data = JSON.parse(await f.text()) as AppState;
      if (!Array.isArray(data.habits) || !Array.isArray(data.goals)) throw new Error('bad');
      if (!confirm('Replace everything on this device with the backup?')) return;
      replace({
        ...emptyState(),
        ...data,
        settings: { ...emptyState().settings, ...data.settings, apiKey: state.settings.apiKey || data.settings?.apiKey || '' },
      });
      setMsg('Backup restored.');
    } catch {
      setMsg("That file doesn't look like an Ascend backup.");
    }
  };

  return (
    <div className="page">
      <h1>Settings</h1>

      <div className="card form">
        <div className="title">About you</div>
        <Field label="First name">
          <input value={s.name} onChange={(e) => setS({ name: e.target.value })} />
        </Field>
        <Field label="Anything your coach should know" hint="Age, fitness level, injuries, schedule, what motivates you.">
          <textarea rows={4} value={s.about} onChange={(e) => setS({ about: e.target.value })} placeholder="e.g. 38, run 2x a week, dodgy left knee, can train early mornings and weekends" />
        </Field>
      </div>

      <div className="card form">
        <div className="title">Getting-to-know-you quiz</div>
        <p className="sub">
          {state.profile?.completedAt
            ? `Last taken ${new Date(state.profile.completedAt).toLocaleDateString()}. Retake it whenever life changes to get fresh goal suggestions.`
            : 'Answer a few questions and your coach will suggest short, medium and long-term goals.'}
        </p>
        <button className="btn ai block" onClick={startQuiz}>
          {state.profile?.completedAt ? 'Retake the quiz' : 'Take the quiz'}
        </button>
      </div>

      <div className="card form">
        <div className="title">AI coach</div>
        <Field label="Anthropic API key" hint="Stored only on this device and sent only to Anthropic.">
          <div className="row gap">
            <input
              type={showKey ? 'text' : 'password'}
              value={s.apiKey}
              onChange={(e) => setS({ apiKey: e.target.value.trim() })}
              placeholder="sk-ant-…"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            <button className="btn small" type="button" onClick={() => setShowKey((x) => !x)}>
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>
        </Field>
        <Field label="Model">
          <select value={s.model || DEFAULT_MODEL} onChange={(e) => setS({ model: e.target.value })}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <details className="help">
          <summary>How do I get an API key?</summary>
          <ol>
            <li>
              Go to <a href="https://platform.claude.com" target="_blank" rel="noreferrer">platform.claude.com</a> and sign up.
            </li>
            <li>Add a few dollars of credit under Billing (personal use is usually a few dollars a month).</li>
            <li>Open API Keys, create a key, copy it, and paste it above.</li>
          </ol>
        </details>
      </div>

      <div className="card form">
        <div className="title">Your data</div>
        <p className="sub">Everything lives only on this phone. Download a backup now and then so you never lose your history.</p>
        <button className="btn block" onClick={exportData}>
          Download backup
        </button>
        <button className="btn block" onClick={() => file.current?.click()}>
          Restore from backup
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])}
        />
        {msg && <div className="hint">{msg}</div>}
      </div>

      <div className="card">
        <div className="title">Install on your iPhone</div>
        <ol className="sub">
          <li>Open this page in Safari.</li>
          <li>Tap the Share button, then “Add to Home Screen”.</li>
          <li>Always open Ascend from the home screen icon. It keeps its own data there and works offline.</li>
        </ol>
      </div>

      <button
        className="btn danger block"
        onClick={() => {
          if (confirm('Erase all habits, goals and history on this device? This cannot be undone.')) replace(emptyState());
        }}
      >
        Erase all data
      </button>
      <div className="sub center mt">Ascend v1</div>
    </div>
  );
}
