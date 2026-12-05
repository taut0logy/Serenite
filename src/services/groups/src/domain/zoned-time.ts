const DAY_MS = 86_400_000;

export const isTimeZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
};

const formatter = (timeZone: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

// Wall-clock fields of an instant in the zone, read back as if they were UTC.
const wallAsUtc = (instant: Date, timeZone: string): number => {
  const p = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(instant)
      .map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  return Date.UTC(p['year']!, p['month']! - 1, p['day'], p['hour'], p['minute'], p['second']);
};

const offsetMs = (instant: Date, timeZone: string): number =>
  wallAsUtc(instant, timeZone) - Math.floor(instant.getTime() / 1000) * 1000;

export const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
export const fromDayNumber = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);
export const addDays = (date: string, n: number): string => fromDayNumber(dayNumber(date) + n);
export const weekdayOf = (date: string): number => new Date(dayNumber(date) * DAY_MS).getUTCDay();

export const localDate = (instant: Date, timeZone: string): string =>
  new Date(wallAsUtc(instant, timeZone)).toISOString().slice(0, 10);

// A nonexistent local time moves forward by the gap; an ambiguous one takes the earlier instant.
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const before = offsetMs(new Date(wall - DAY_MS), timeZone);
  const after = offsetMs(new Date(wall + DAY_MS), timeZone);
  const valid = [before, after]
    .map((o) => wall - o)
    .filter((t) => offsetMs(new Date(t), timeZone) === wall - t);
  return new Date(valid.length > 0 ? Math.min(...valid) : wall - before);
}
