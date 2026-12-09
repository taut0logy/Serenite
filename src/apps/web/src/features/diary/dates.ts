const DAY = 86_400_000;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const localToday = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

export const addDays = (day: string, days: number) => iso(utc(day) + days * DAY);

export function periodEnd(kind: 'week' | 'month', start: string) {
  if (kind === 'week') return addDays(start, 6);
  const d = new Date(utc(start));
  return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
}

export const weekStart = (day: string) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));

export const monthStart = (day: string) => `${day.slice(0, 8)}01`;

export function addMonths(day: string, months: number) {
  const d = new Date(utc(day));
  return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
}
