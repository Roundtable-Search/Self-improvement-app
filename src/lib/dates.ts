export const dayKey = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const parseDay = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number): Date => {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
};

export const daysBetween = (a: Date, b: Date): number =>
  Math.round((parseDay(dayKey(b)).getTime() - parseDay(dayKey(a)).getTime()) / 86400000);

/** last n day keys ending today, oldest first */
export const lastNDays = (n: number, end: Date = new Date()): string[] =>
  Array.from({ length: n }, (_, i) => dayKey(addDays(end, i - n + 1)));

export const fmtShort = (key: string): string =>
  parseDay(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export const fmtLong = (key: string): string =>
  parseDay(key).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export const uid = (): string =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));
