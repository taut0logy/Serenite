const BACKOFF_MS = [1000, 2000, 4000, 8000];
const STEADY_MS = 10_000;
const RESUMABLE = new Set([0, 1001, 1006, 1011, 4429, 4503]);

export const nextDelay = (attempt: number) => BACKOFF_MS[attempt] ?? STEADY_MS;

export const shouldResume = (code: number, reason: string) =>
  RESUMABLE.has(code) && reason !== 'session_invalid';
