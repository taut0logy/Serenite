export type Next =
  'browse' | 'recommendations' | 'mine' | 'retry' | 'checkin' | 'paused' | 'member' | null;

const PROBLEMS = {
  'group.full': { key: 'problems.full', next: 'browse' },
  'group.limit_reached': { key: 'problems.limit', next: 'mine' },
  'eligibility.band_out_of_range': { key: 'problems.band', next: 'recommendations' },
  'group.facilitator_required': { key: 'problems.facilitator', next: null },
  'group.leads_group': { key: 'problems.leadsGroup', next: null },
  'eligibility.assessment_required': { key: 'problems.assessment', next: 'checkin' },
  'eligibility.risk_escalated': { key: 'problems.risk', next: 'paused' },
  'eligibility.unavailable': { key: 'problems.unavailable', next: 'retry' },
  'group.already_member': { key: 'problems.member', next: 'member' },
  'group.not_found': { key: 'problems.notFound', next: 'browse' },
  'group.not_member': { key: 'problems.notMember', next: 'mine' },
  'suggestion.not_found': { key: 'problems.suggestionGone', next: 'mine' },
  'suggestion.not_pending': { key: 'problems.suggestionGone', next: 'mine' },
} as const satisfies Record<string, { key: string; next: Next }>;

type Entry = { key: string; next: Next };
const known = (code: string | undefined): Entry | undefined =>
  code ? (PROBLEMS as Record<string, Entry>)[code] : undefined;

export type ProblemMessageKey =
  (typeof PROBLEMS)[keyof typeof PROBLEMS]['key'] | 'problems.generic';

export const groupProblemKey = (code: string | undefined): ProblemMessageKey =>
  (known(code)?.key as ProblemMessageKey | undefined) ?? 'problems.generic';

export const groupProblemNext = (code: string | undefined): Next =>
  (known(code) ?? { next: 'retry' as Next }).next;

export const problemCode = (error: unknown): string | undefined => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
};

// A response with a status was cached by the server (4xx), so the next try needs a new key.
export const hasResponse = (error: unknown): boolean =>
  typeof (error as { status?: unknown } | null)?.status === 'number';

export const isSuggestionGone = (error: unknown): boolean => {
  const code = problemCode(error);
  return code === 'suggestion.not_found' || code === 'suggestion.not_pending';
};
