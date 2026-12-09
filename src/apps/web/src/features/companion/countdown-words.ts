export const COUNTDOWN_MS = 120_000;

export type Left = 'couple' | 'aboutMinute' | 'underMinute' | 'moments';
// Time is told in words and a ring, never as a number.
export function wordsLeft(ms: number): Left {
  if (ms > 90_000) return 'couple';
  if (ms > 45_000) return 'aboutMinute';
  if (ms > 10_000) return 'underMinute';
  return 'moments';
}
