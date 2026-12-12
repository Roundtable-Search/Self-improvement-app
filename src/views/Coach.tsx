import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import type { CoachMessage } from '../types';
import { friendlyError, streamCoach } from '../lib/ai';
import { Markdown } from '../components/ui';
import { activeGoals } from '../lib/stats';

export function CoachPage({ goSettings }: { goSettings: () => void }) {
  const { state, update } = useStore();
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [state.coach.length, streaming]);

  const goals = activeGoals(state);
  const prompts = [
    'What should I focus on today?',
    'Review my last two weeks honestly',
    ...goals.slice(0, 3).map((g) => `Plan my training this week for: ${g.name}`),
    'Which habit should I add next?',
  ];

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || streaming !== null) return;
    setErr('');
    setInput('');
    const userMsg: CoachMessage = { role: 'user', content, at: new Date().toISOString() };
    const history = [...state.coach, userMsg];
    update((s) => ({ ...s, coach: history }));
    setStreaming('');
    abort.current = new AbortController();
    try {
      const reply = await streamCoach(state, history, setStreaming, abort.current.signal);
      update((s) => ({ ...s, coach: [...s.coach, { role: 'assistant', content: reply, at: new Date().toISOString() }] }));
    } catch (e) {
      if (!abort.current?.signal.aborted) setErr(friendlyError(e));
      // drop the unanswered question so the history keeps alternating roles
      update((s) => ({ ...s, coach: s.coach.filter((m) => m !== userMsg && !(m.at === userMsg.at && m.role === 'user')) }));
      setInput(content);
    } finally {
      setStreaming(null);
      abort.current = null;
    }
  };

  if (!state.settings.apiKey) {
    return (
      <div className="page">
        <h1>Coach</h1>
        <div className="card empty">
          <p>Your AI coach reads your habits and goals and tells you what to do next, like this week's training plan for your marathon.</p>
          <p className="sub">It needs an Anthropic API key, which stays on this device.</p>
          <button className="btn primary" onClick={goSettings}>
            Add API key
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page coach">
      <div className="page-head">
        <h1>Coach</h1>
        {state.coach.length > 0 && (
          <button
            className="link small"
            onClick={() => confirm('Clear the conversation?') && update((s) => ({ ...s, coach: [] }))}
          >
            New chat
          </button>
        )}
      </div>
      <div className="chat">
        {!state.coach.length && streaming === null && (
          <div className="sub center">Your coach can see all your goals, milestones and habit history. Ask anything.</div>
        )}
        {state.coach.map((m, i) => (
          <div key={i} className={'bubble ' + m.role}>
            {m.role === 'assistant' ? <Markdown text={m.content} /> : m.content}
          </div>
        ))}
        {streaming !== null && (
          <div className="bubble assistant">{streaming ? <Markdown text={streaming} /> : <span className="typing">●●●</span>}</div>
        )}
        {err && <div className="error">{err}</div>}
        <div ref={bottom} />
      </div>
      {streaming === null && (
        <div className="chips scroll-x">
          {prompts.map((p) => (
            <button key={p} className="chip" onClick={() => send(p)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <textarea
          rows={1}
          value={input}
          placeholder="Ask your coach…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
              e.preventDefault();
              send(input);
            }
          }}
        />
        {streaming !== null ? (
          <button type="button" className="btn" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="submit" className="btn primary" disabled={!input.trim()}>
            Send
          </button>
        )}
      </form>
    </div>
  );
}
