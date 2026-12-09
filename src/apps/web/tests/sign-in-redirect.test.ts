import { expect, test } from 'vitest';
import { nextOf, signInRedirect, signInUrl } from '../src/features/auth/sign-in-redirect';

test.each([
  ['/account', '', '/sign-in?next=%2Faccount'],
  ['/en/account', '', '/sign-in?next=%2Faccount'],
  ['/bn/account', '?x=1', '/bn/sign-in?next=%2Faccount%3Fx%3D1'],
  ['/account/sessions/a.b', '', '/sign-in?next=%2Faccount%2Fsessions%2Fa.b'],
  ['/', '', null],
  ['/bn/accounts', '', null],
  ['/assessment', '', '/sign-in?next=%2Fassessment'],
  ['/groups/manage/abc', '', '/sign-in?next=%2Fgroups%2Fmanage%2Fabc'],
  ['/bn/assessment', '', '/bn/sign-in?next=%2Fassessment'],
  ['/support', '?setup=1', '/sign-in?next=%2Fsupport%3Fsetup%3D1'],
  ['/bn/support/queue', '', '/bn/sign-in?next=%2Fsupport%2Fqueue'],
  ['/groups/mine', '', '/sign-in?next=%2Fgroups%2Fmine'],
  ['/bn/diary', '', '/bn/sign-in?next=%2Fdiary'],
])('signInRedirect(%j, %j) is %j', (path, search, expected) =>
  expect(signInRedirect(path, search)).toBe(expected),
);

test.each([
  ['/account/private-entries', '?next=%2Fdiary', '/account/private-entries?next=%2Fdiary'],
  ['/bn/account', '?tab=2fa', '/account?tab=2fa'],
  ['/en//evil.com', '', '/'],
])('nextOf(%j, %j) is %j', (path, search, expected) => expect(nextOf(path, search)).toBe(expected));

test('signInUrl keeps the locale prefix and the full current URL', () => {
  expect(signInUrl('/bn/account/private-entries', '?x=1')).toBe(
    '/bn/sign-in?next=%2Faccount%2Fprivate-entries%3Fx%3D1',
  );
});
