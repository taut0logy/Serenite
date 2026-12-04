import { expect, test } from 'vitest';
import { signInRedirect } from '../src/features/auth/sign-in-redirect';

test.each([
  ['/account', '', '/sign-in?next=%2Faccount'],
  ['/en/account', '', '/sign-in?next=%2Faccount'],
  ['/bn/account', '?x=1', '/bn/sign-in?next=%2Faccount%3Fx%3D1'],
  ['/account/sessions/a.b', '', '/sign-in?next=%2Faccount%2Fsessions%2Fa.b'],
  ['/', '', null],
  ['/bn/accounts', '', null],
])('signInRedirect(%j, %j) is %j', (path, search, expected) =>
  expect(signInRedirect(path, search)).toBe(expected),
);
