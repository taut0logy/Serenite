import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';
import {
  groupProblemKey,
  groupProblemNext,
  hasResponse,
  isSuggestionGone,
} from '../src/features/groups/problem-message';

const CODES = [
  'group.not_found',
  'group.full',
  'group.limit_reached',
  'group.already_member',
  'group.not_member',
  'group.facilitator_required',
  'eligibility.risk_escalated',
  'eligibility.band_out_of_range',
  'eligibility.assessment_required',
  'eligibility.unavailable',
  'suggestion.not_found',
  'suggestion.not_pending',
];

const lookup = (messages: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)?.[part],
      (messages as { groups: unknown }).groups,
    );

test('every problem code in the plan maps to a message key in en and bn', () => {
  for (const code of [...CODES, 'something.else', undefined]) {
    const key = groupProblemKey(code);
    expect(typeof lookup(en, key), `${code} en`).toBe('string');
    expect(typeof lookup(bn, key), `${code} bn`).toBe('string');
  }
});

test('refusals point to the next action the journeys name', () => {
  expect(groupProblemNext('group.full')).toBe('browse');
  expect(groupProblemNext('group.limit_reached')).toBe('mine');
  expect(groupProblemNext('eligibility.assessment_required')).toBe('checkin');
  expect(groupProblemNext('eligibility.risk_escalated')).toBe('paused');
  expect(groupProblemNext('group.facilitator_required')).toBeNull();
  expect(groupProblemNext(undefined)).toBe('retry');
});

test('only an answered request counts as a response for key renewal', () => {
  expect(hasResponse({ status: 409 })).toBe(true);
  expect(hasResponse(new TypeError('network'))).toBe(false);
});

test('a withdrawn or missing suggestion counts as gone', () => {
  expect(isSuggestionGone({ status: 404, code: 'suggestion.not_found' })).toBe(true);
  expect(isSuggestionGone({ status: 409, code: 'suggestion.not_pending' })).toBe(true);
  expect(isSuggestionGone({ status: 409, code: 'group.full' })).toBe(false);
  expect(isSuggestionGone(new TypeError('network'))).toBe(false);
});
