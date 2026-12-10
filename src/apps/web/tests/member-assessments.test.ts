import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';
import { memberProblemKind } from '../src/features/groups/member-problem';

test.each([
  [{ status: 404 }, 'notFound'],
  [{ status: 503, code: 'profile.groups_unavailable' }, 'unavailable'],
  [{ status: 500 }, 'loadFailed'],
  [new Error('network'), 'loadFailed'],
])('problem %j maps to %s', (error, kind) => expect(memberProblemKind(error)).toBe(kind));

test('every state and every band has words in both languages', () => {
  for (const messages of [en, bn]) {
    for (const key of ['notFound', 'unavailable', 'loadFailed', 'empty'] as const)
      expect(messages.groups.memberAssessments[key]).not.toBe('');
    for (const band of ['MINIMAL', 'MILD', 'MODERATE', 'SEVERE'] as const)
      expect(messages.results.band[band].label).not.toBe('');
  }
});
