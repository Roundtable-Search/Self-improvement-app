export type CelebrationSize = 'small' | 'big' | 'epic';

export interface Celebration {
  id: number;
  emoji: string;
  title: string;
  body?: string;
  size: CelebrationSize;
}

type Listener = (c: Celebration) => void;
const listeners = new Set<Listener>();
let n = 0;

export const onCelebrate = (l: Listener) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Fire confetti and, for big moments, a banner. */
export function celebrate(c: Omit<Celebration, 'id'>) {
  const full = { ...c, id: ++n };
  listeners.forEach((l) => l(full));
  try {
    navigator.vibrate?.(c.size === 'small' ? 15 : [20, 40, 30]);
  } catch {
    /* not supported */
  }
}

/** Lightweight confetti burst on a full-screen canvas. */
export function confetti(size: CelebrationSize, origin?: { x: number; y: number }) {
  if (size === 'small' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '100' });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const colors = ['#7c5cff', '#a78bfa', '#c026d3', '#f5c451', '#ffffff'];
  const count = size === 'big' ? 70 : 160;
  const ox = origin?.x ?? innerWidth / 2;
  const oy = origin?.y ?? innerHeight * 0.35;
  const parts = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2;
    const sp = 6 + Math.random() * (size === 'epic' ? 10 : 6);
    return {
      x: ox,
      y: oy,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 5,
      r: 3 + Math.random() * 4,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.4,
      c: colors[(Math.random() * colors.length) | 0],
    };
  });
  const life = 2200;
  const t0 = performance.now();
  const frame = (t: number) => {
    const el = t - t0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.25;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - el / life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.r * 0.4, -p.r, p.r * 0.8, p.r * 2);
      ctx.restore();
    }
    if (el < life) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];
