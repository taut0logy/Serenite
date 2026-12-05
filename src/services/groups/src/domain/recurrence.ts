import { addDays, dayNumber, isTimeZone, localDate, weekdayOf, zonedToUtc } from './zoned-time.js';

export interface Schedule {
  cadence: 'weekly' | 'biweekly' | 'monthly';
  weekday?: number | undefined;
  dayOfMonth?: number | undefined;
  time: string;
  durationMinutes: number;
  timezone: string;
  anchorDate: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const monthLength = (date: string): number => {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const weekStart = (date: string): number => dayNumber(date) - weekdayOf(date);

export function isValidSchedule(rule: Schedule): boolean {
  const anchor = rule.anchorDate;
  const real =
    DATE_RE.test(anchor) && Number.isFinite(dayNumber(anchor)) && addDays(anchor, 0) === anchor;
  const day = rule.cadence === 'monthly' ? rule.dayOfMonth : rule.weekday;
  return real && isTimeZone(rule.timezone) && day !== undefined;
}

const falls = (rule: Schedule, date: string): boolean => {
  if (date < rule.anchorDate) return false;
  if (rule.cadence === 'monthly') {
    return Number(date.slice(8)) === Math.min(rule.dayOfMonth!, monthLength(date));
  }
  if (weekdayOf(date) !== rule.weekday) return false;
  return rule.cadence === 'weekly' || (weekStart(date) - weekStart(rule.anchorDate)) % 14 === 0;
};

// UTC starts with from <= slot < to.
export function slots(rule: Schedule, from: Date, to: Date): Date[] {
  const last = localDate(to, rule.timezone);
  const out: Date[] = [];
  for (let d = localDate(from, rule.timezone); d <= last; d = addDays(d, 1)) {
    if (!falls(rule, d)) continue;
    const start = zonedToUtc(d, rule.time, rule.timezone);
    if (start >= from && start < to) out.push(start);
  }
  return out;
}
