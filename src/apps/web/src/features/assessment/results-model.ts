const SPAN = 3;

export type DomainLevel = 'low' | 'typical' | 'elevated' | 'high';

// Maps a latent estimate to a bar fraction and a plain label; the number itself is never shown.
export function domainLevel(theta: number): { fraction: number; level: DomainLevel } {
  const fraction = Math.min(1, Math.max(0, (theta + SPAN) / (2 * SPAN)));
  const level = theta < -0.5 ? 'low' : theta < 0.5 ? 'typical' : theta < 1.5 ? 'elevated' : 'high';
  return { fraction, level };
}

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
