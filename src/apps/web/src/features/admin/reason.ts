export const REASON_MAX = 500;

export type ReasonIssue = 'required' | 'tooLong';

export function reasonIssue(reason: string): ReasonIssue | null {
  const trimmed = reason.trim();
  if (!trimmed) return 'required';
  return trimmed.length > REASON_MAX ? 'tooLong' : null;
}

export const typedMatches = (typed: string, expected: string) =>
  typed.trim().toLowerCase() === expected.trim().toLowerCase();
