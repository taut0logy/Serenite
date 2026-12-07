import { MeetErrorCode } from '@serenite/contracts';
import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';
import { JOIN_PROBLEM_CODES, joinProblemKey } from '../src/features/meeting/join-problem';

const GROUPS_MINT_CODES = [
  'occurrence.not_found',
  'occurrence.cancelled',
  'occurrence.not_open',
  'occurrence.ended',
  'occurrence.overlap',
  'eligibility.risk_escalated',
  'eligibility.assessment_required',
  'eligibility.unavailable',
  'group.facilitator_required',
];

test('every groups mint code and meet error code maps to an en and bn message key', () => {
  const codes = [...GROUPS_MINT_CODES, ...MeetErrorCode.options];
  for (const code of codes) {
    const key = joinProblemKey(code);
    expect(JOIN_PROBLEM_CODES).toContain(code);
    for (const messages of [en, bn]) {
      const found = key
        .split('.')
        .reduce<unknown>((n, part) => (n as Record<string, unknown>)[part], messages.meeting);
      expect(typeof found, `${code} -> ${key}`).toBe('string');
    }
  }
  expect(joinProblemKey('nope')).toBe('problems.generic');
  expect(joinProblemKey(undefined)).toBe('problems.generic');
});
