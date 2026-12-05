const SPAN = 3;

// Plain linear map of the estimate over a fixed range; no categories are claimed.
export const barFraction = (theta: number): number =>
  Math.min(1, Math.max(0, (theta + SPAN) / (2 * SPAN)));

const WEEK_MS = 7 * 24 * 3600 * 1000;

export type DueState = 'none' | 'due' | 'soon' | 'later';

export function dueState(
  re: { hasAssessment: boolean; dueAt: string | null; due: boolean },
  now: number,
): DueState {
  if (!re.hasAssessment) return 'none';
  if (re.due) return 'due';
  return re.dueAt && Date.parse(re.dueAt) - now <= WEEK_MS ? 'soon' : 'later';
}
