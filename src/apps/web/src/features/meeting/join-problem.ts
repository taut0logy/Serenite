export type JoinNext = 'group' | 'paused' | 'checkin' | 'retry' | 'mine' | 'none';

const PROBLEMS = {
  'occurrence.not_found': { key: 'notMember', next: 'group' },
  'group.not_member': { key: 'notMember', next: 'group' },
  'eligibility.risk_escalated': { key: 'risk', next: 'paused' },
  'eligibility.assessment_required': { key: 'assessment', next: 'checkin' },
  'eligibility.unavailable': { key: 'unavailable', next: 'retry' },
  'occurrence.not_open': { key: 'notOpen', next: 'group' },
  'occurrence.ended': { key: 'ended', next: 'mine' },
  'occurrence.cancelled': { key: 'cancelled', next: 'mine' },
  'occurrence.overlap': { key: 'overlap', next: 'mine' },
  'group.facilitator_required': { key: 'facilitator', next: 'group' },
  'meet.validation': { key: 'generic', next: 'retry' },
  'meet.token_invalid': { key: 'tokenInvalid', next: 'retry' },
  'meet.token_expired': { key: 'tokenInvalid', next: 'retry' },
  'meet.token_used': { key: 'tokenInvalid', next: 'retry' },
  'meet.session_invalid': { key: 'tokenInvalid', next: 'retry' },
  'meet.already_in_meeting': { key: 'alreadyIn', next: 'none' },
  'meet.meeting_ended': { key: 'ended', next: 'mine' },
  'meet.room_full': { key: 'roomFull', next: 'retry' },
  'meet.not_admitted': { key: 'generic', next: 'retry' },
  'meet.forbidden': { key: 'forbidden', next: 'group' },
  'meet.not_found': { key: 'generic', next: 'retry' },
  'meet.rate_limited': { key: 'rateLimited', next: 'retry' },
  'meet.duplicate_source': { key: 'generic', next: 'retry' },
  'meet.screen_share_busy': { key: 'generic', next: 'retry' },
  'meet.chat_off': { key: 'generic', next: 'retry' },
  'meet.poll_open': { key: 'generic', next: 'retry' },
  'meet.unavailable': { key: 'unavailable', next: 'retry' },
} as const satisfies Record<string, { key: string; next: JoinNext }>;

type Entry = { key: string; next: JoinNext };
const known = (code: string | undefined): Entry | undefined =>
  code ? (PROBLEMS as Record<string, Entry>)[code] : undefined;

export const JOIN_PROBLEM_CODES = Object.keys(PROBLEMS);

type ProblemKey = `problems.${(typeof PROBLEMS)[keyof typeof PROBLEMS]['key']}`;

export const joinProblemKey = (code: string | undefined): ProblemKey =>
  `problems.${known(code)?.key ?? 'generic'}` as ProblemKey;

export const joinProblemNext = (code: string | undefined): JoinNext => known(code)?.next ?? 'retry';
