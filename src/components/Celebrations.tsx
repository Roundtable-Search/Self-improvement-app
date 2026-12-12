import { useEffect, useRef, useState } from 'react';
import { confetti, onCelebrate, type Celebration } from '../lib/celebrate';
import { useStore } from '../store';
import { badges, computeXP, levelFor } from '../lib/achievements';

/** Shows confetti + banners, and announces new badges and level-ups automatically. */
export function Celebrations() {
  const { state, ready } = useStore();
  const [queue, setQueue] = useState<Celebration[]>([]);
  const known = useRef<{ badges: Set<string>; level: number } | null>(null);

  useEffect(
    () =>
      onCelebrate((c) => {
        confetti(c.size);
        if (c.size !== 'small') setQueue((q) => [...q, c]);
      }),
    [],
  );

  // detect newly earned badges / level ups whenever data changes
  useEffect(() => {
    if (!ready) return;
    const earned = new Set(badges(state).filter((b) => b.earned).map((b) => b.id));
    const level = levelFor(computeXP(state)).level;
    const prev = known.current;
    known.current = { badges: earned, level };
    if (!prev) return;
    const fresh = badges(state).filter((b) => b.earned && !prev.badges.has(b.id));
    const add: Celebration[] = [];
    let id = Date.now();
    for (const b of fresh) add.push({ id: id++, emoji: b.emoji, title: `Achievement unlocked: ${b.name}`, body: b.desc, size: 'big' });
    if (level > prev.level) {
      const l = levelFor(computeXP(state));
      add.push({ id: id++, emoji: `L${l.level}`, title: `Level ${l.level} · ${l.title}`, body: 'Your consistency is compounding.', size: 'big' });
    }
    if (add.length) {
      confetti('big');
      setQueue((q) => [...q, ...add]);
    }
  }, [state, ready]);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), current.size === 'epic' ? 4500 : 3200);
    return () => clearTimeout(t);
  }, [current]);

  if (!current) return null;
  return (
    <div className={'celebration ' + current.size} key={current.id} onClick={() => setQueue((q) => q.slice(1))}>
      <div className="medal on">{current.emoji}</div>
      <div>
        <div className="cel-title">{current.title}</div>
        {current.body && <div className="cel-body">{current.body}</div>}
      </div>
    </div>
  );
}
