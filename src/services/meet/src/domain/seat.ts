export type LeftReason =
  | 'left'
  | 'disconnected'
  | 'removed'
  | 'paused'
  | 'membership_ended'
  | 'account_deleted'
  | 'replaced'
  | 'meeting_ended'
  | 'time_up'
  | 'facilitator_absent'
  | 'media_failed'
  | 'restart';

const RESUMABLE: ReadonlySet<string> = new Set([
  'disconnected',
  'replaced',
  'media_failed',
  'restart',
]);

export const canResume = (last: LeftReason | null | 'none'): boolean =>
  last === null || RESUMABLE.has(last);
