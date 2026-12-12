import type { ReactNode } from 'react';
import { addDays, dayKey, fmtShort, lastNDays, parseDay } from '../lib/dates';

/** Circular progress ring. */
export function Ring({
  value,
  size = 64,
  stroke = 8,
  color = 'var(--accent)',
  track = 'var(--track)',
  marker,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  /** optional 0..1 position for an "expected by now" tick */
  marker?: number | null;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const mAngle = marker != null ? marker * 2 * Math.PI - Math.PI / 2 : null;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray .6s ease' }}
          opacity={v > 0 ? 1 : 0}
        />
        {mAngle !== null && (
          <line
            x1={size / 2 + (r - stroke) * Math.cos(mAngle)}
            y1={size / 2 + (r - stroke) * Math.sin(mAngle)}
            x2={size / 2 + (r + stroke) * Math.cos(mAngle)}
            y2={size / 2 + (r + stroke) * Math.sin(mAngle)}
            stroke="var(--text)"
            strokeWidth={2}
            opacity={0.7}
          />
        )}
      </svg>
      {children && <div className="ring-label">{children}</div>}
    </div>
  );
}

/** Concentric rings (activity-style) for the combined view. */
export function MultiRing({ rings, size = 150 }: { rings: { value: number; color: string }[]; size?: number }) {
  const stroke = Math.max(8, Math.floor(size / (rings.length * 2 + 3)));
  const gap = 3;
  return (
    <svg width={size} height={size}>
      {rings.map((rg, i) => {
        const r = size / 2 - stroke / 2 - i * (stroke + gap);
        const c = 2 * Math.PI * r;
        const v = Math.max(0, Math.min(1, rg.value));
        return (
          <g key={i}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={rg.color} opacity={0.18} strokeWidth={stroke} />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={rg.color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${c * v} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ transition: 'stroke-dasharray .6s ease' }}
              opacity={v > 0 ? 1 : 0}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** GitHub-style calendar heatmap. value(key) returns 0..1. */
export function Heatmap({
  weeks = 17,
  value,
  color,
  onTap,
}: {
  weeks?: number;
  value: (key: string) => number;
  color: string;
  onTap?: (key: string) => void;
}) {
  const today = new Date();
  // start on a Monday so columns are weeks
  const dow = (today.getDay() + 6) % 7;
  const start = addDays(today, -dow - (weeks - 1) * 7);
  const cell = 14;
  const gap = 3;
  const todayKey = dayKey(today);
  const cols = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => dayKey(addDays(start, w * 7 + d))),
  );
  return (
    <div className="heatmap-wrap">
      <svg width={weeks * (cell + gap)} height={7 * (cell + gap) + 14}>
        {cols.map((col, w) => {
          const first = parseDay(col[0]);
          const showMonth = first.getDate() <= 7;
          return (
            <g key={w}>
              {showMonth && (
                <text x={w * (cell + gap)} y={10} className="hm-month">
                  {first.toLocaleDateString(undefined, { month: 'short' })}
                </text>
              )}
              {col.map((k, d) => {
                const future = k > todayKey;
                const v = future ? 0 : value(k);
                return (
                  <rect
                    key={k}
                    x={w * (cell + gap)}
                    y={14 + d * (cell + gap)}
                    width={cell}
                    height={cell}
                    rx={3}
                    fill={v > 0 ? color : 'var(--track)'}
                    opacity={future ? 0.25 : v > 0 ? 0.3 + 0.7 * v : 1}
                    stroke={k === todayKey ? 'var(--text)' : 'none'}
                    strokeWidth={1.5}
                    onClick={() => !future && onTap?.(k)}
                  >
                    <title>{`${fmtShort(k)}: ${Math.round(v * 100)}%`}</title>
                  </rect>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Row of the last n days as dots. */
export function DotRow({ n = 14, value, color }: { n?: number; value: (k: string) => number; color: string }) {
  return (
    <div className="dotrow">
      {lastNDays(n).map((k) => {
        const v = value(k);
        return (
          <span
            key={k}
            className="dot"
            title={fmtShort(k)}
            style={{ background: v > 0 ? color : 'var(--track)', opacity: v > 0 ? 0.35 + 0.65 * v : 1 }}
          />
        );
      })}
    </div>
  );
}

/** Vertical bars for the last n days, with a target line. */
export function Bars({
  n = 14,
  value,
  target,
  color,
  unit,
}: {
  n?: number;
  value: (k: string) => number;
  target: number;
  color: string;
  unit?: string;
}) {
  const days = lastNDays(n);
  const vals = days.map(value);
  const max = Math.max(target * 1.2, ...vals, 1);
  const h = 110;
  const w = 320;
  const bw = w / n - 4;
  const ty = h - (target / max) * h;
  return (
    <svg viewBox={`0 0 ${w} ${h + 18}`} className="bars">
      <line x1={0} x2={w} y1={ty} y2={ty} stroke="var(--muted)" strokeDasharray="4 4" />
      <text x={w - 2} y={ty - 4} textAnchor="end" className="axis">
        target {target}
        {unit ? ` ${unit}` : ''}
      </text>
      {vals.map((v, i) => {
        const bh = (v / max) * h;
        return (
          <g key={days[i]}>
            <rect
              x={i * (bw + 4) + 2}
              y={h - bh}
              width={bw}
              height={Math.max(bh, v > 0 ? 2 : 0)}
              rx={3}
              fill={color}
              opacity={v >= target ? 1 : 0.5}
            />
            {i % 2 === n % 2 && (
              <text x={i * (bw + 4) + 2 + bw / 2} y={h + 14} textAnchor="middle" className="axis">
                {parseDay(days[i]).getDate()}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Line chart of a goal metric over time, with the target and an ideal pace line. */
export function LineChart({
  points,
  start,
  target,
  startDate,
  endDate,
  color,
  unit,
}: {
  points: { date: string; value: number }[];
  start: number;
  target: number;
  startDate: string;
  endDate?: string;
  color: string;
  unit: string;
}) {
  const w = 320;
  const h = 160;
  const pad = { l: 34, r: 10, t: 12, b: 22 };
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const t0 = parseDay(startDate).getTime();
  const lastDate = sorted.at(-1)?.date ?? dayKey();
  const t1 = Math.max(parseDay(endDate ?? lastDate).getTime(), parseDay(lastDate).getTime(), t0 + 86400000 * 7);
  const vals = [start, target, ...sorted.map((p) => p.value)];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const x = (d: string) => pad.l + ((parseDay(d).getTime() - t0) / (t1 - t0)) * (w - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / span) * (h - pad.t - pad.b);
  const series = [{ date: startDate, value: start }, ...sorted];
  const path = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const endKey = endDate ?? dayKey(new Date(t1));
  const todayX = x(dayKey());
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="linechart">
      <line x1={pad.l} x2={w - pad.r} y1={y(target)} y2={y(target)} stroke={color} strokeDasharray="4 4" opacity={0.6} />
      <text x={pad.l + 2} y={y(target) - 4} className="axis">
        goal {target}
        {unit}
      </text>
      {endDate && (
        <line x1={x(startDate)} y1={y(start)} x2={x(endKey)} y2={y(target)} stroke="var(--muted)" strokeDasharray="2 4" />
      )}
      {todayX > pad.l && todayX < w - pad.r && (
        <line x1={todayX} x2={todayX} y1={pad.t} y2={h - pad.b} stroke="var(--muted)" opacity={0.4} />
      )}
      <path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      {series.map((p, i) => (
        <circle key={i} cx={x(p.date)} cy={y(p.value)} r={3.5} fill={color} />
      ))}
      <text x={pad.l - 4} y={y(hi) + 4} textAnchor="end" className="axis">
        {+hi.toFixed(1)}
      </text>
      <text x={pad.l - 4} y={y(lo) + 4} textAnchor="end" className="axis">
        {+lo.toFixed(1)}
      </text>
      <text x={pad.l} y={h - 6} className="axis">
        {fmtShort(startDate)}
      </text>
      <text x={w - pad.r} y={h - 6} textAnchor="end" className="axis">
        {fmtShort(endKey)}
      </text>
    </svg>
  );
}

/** A mountain with a switchback trail: milestones are flags, you are the climber. */
export function Climb({
  progress,
  flags,
  color,
  emoji,
}: {
  progress: number;
  flags: { title: string; done: boolean }[];
  color: string;
  emoji: string;
}) {
  const w = 320;
  const h = 230;
  // switchback trail from base to peak
  const trail: [number, number][] = [
    [40, 215], [250, 200], [90, 170], [230, 145], [115, 118], [205, 96], [140, 72], [178, 52], [160, 30],
  ];
  const segs = trail.slice(1).map((p, i) => Math.hypot(p[0] - trail[i][0], p[1] - trail[i][1]));
  const total = segs.reduce((a, b) => a + b, 0);
  const at = (t: number): [number, number] => {
    let d = Math.max(0, Math.min(1, t)) * total;
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i]) {
        const f = d / segs[i];
        return [trail[i][0] + (trail[i + 1][0] - trail[i][0]) * f, trail[i][1] + (trail[i + 1][1] - trail[i][1]) * f];
      }
      d -= segs[i];
    }
    return trail[trail.length - 1];
  };
  const pts = trail.map((p) => p.join(',')).join(' ');
  // walked portion of the trail
  const walked: [number, number][] = [];
  {
    let d = Math.max(0, Math.min(1, progress)) * total;
    walked.push(trail[0]);
    for (let i = 0; i < segs.length && d > 0; i++) {
      if (d >= segs[i]) walked.push(trail[i + 1]);
      else walked.push(at((segs.slice(0, i).reduce((a, b) => a + b, 0) + d) / total));
      d -= segs[i];
    }
  }
  const me = at(progress);
  const n = flags.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="climb">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.25" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
        <linearGradient id="mtn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--card2)" />
          <stop offset="1" stopColor="var(--track)" />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill="url(#sky)" rx="14" />
      <path d="M-10 228 L95 120 L130 140 L160 22 L215 110 L240 95 L330 228 Z" fill="url(#mtn)" />
      <path d="M160 22 L140 62 L152 56 L160 66 L170 54 L180 60 Z" fill="#fff" opacity="0.85" />
      <polyline points={pts} fill="none" stroke="var(--muted)" strokeWidth="2" strokeDasharray="3 5" opacity="0.6" />
      <polyline
        points={walked.map((p) => p.join(',')).join(' ')}
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {flags.map((f, i) => {
        const [x, y] = at(((i + 1) / n) * 0.97);
        return (
          <g key={i} opacity={f.done ? 1 : 0.55}>
            <line x1={x} y1={y} x2={x} y2={y - 16} stroke={f.done ? color : 'var(--muted)'} strokeWidth="2" />
            <path d={`M${x} ${y - 16} l11 4 l-11 4 z`} fill={f.done ? color : 'var(--muted)'} />
            <title>{f.title}</title>
          </g>
        );
      })}
      <g className="climber" style={{ transform: `translate(${me[0]}px, ${me[1]}px)` }}>
        <circle r="13" fill={color} />
        <circle r="13" fill="none" stroke="#fff" strokeWidth="2" />
        <text textAnchor="middle" dy="5" fontSize="14">
          {emoji}
        </text>
      </g>
    </svg>
  );
}
