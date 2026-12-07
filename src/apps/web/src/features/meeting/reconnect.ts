import type { TerminalReason } from '@serenite/contracts';

const BACKOFF_MS = [1000, 2000, 4000, 8000];
const STEADY_MS = 10_000;
const RESUMABLE = new Set([0, 1001, 1006, 1011, 4429, 4503]);

const CLOSE_REASON: Record<number, TerminalReason> = {
  4401: 'removed',
  4403: 'removed',
  4409: 'replaced',
  4410: 'ended',
};
const TERMINAL: Record<TerminalReason, true> = {
  denied: true,
  removed: true,
  paused: true,
  membership_ended: true,
  account_deleted: true,
  replaced: true,
  ended: true,
  time_up: true,
  facilitator_absent: true,
  media_failed: true,
};

export const terminalOfClose = (code: number, reason: string): TerminalReason | undefined =>
  code === 4403 && Object.hasOwn(TERMINAL, reason)
    ? (reason as TerminalReason)
    : CLOSE_REASON[code];

export const nextDelay = (attempt: number) => BACKOFF_MS[attempt] ?? STEADY_MS;

export const shouldResume = (code: number, reason: string) =>
  RESUMABLE.has(code) && reason !== 'session_invalid';
