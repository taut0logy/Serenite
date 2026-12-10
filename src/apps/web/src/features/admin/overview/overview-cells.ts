export const METRICS = [
  'signUps',
  'assessments',
  'activeGroups',
  'attendance',
  'diaryWriters',
] as const;

export const RISK_LEVELS = ['concerned', 'urgent', 'emergency'] as const;

export const cellText = (value: number | null, fewer: string, format: (n: number) => string) =>
  value === null ? fewer : format(value);

export const localDate = (day: string) => {
  const [y = NaN, m = NaN, d = NaN] = day.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const grafanaUrl = (raw: string | undefined) =>
  raw && /^https?:\/\//.test(raw) ? raw : null;
