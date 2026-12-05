import { expect, test } from 'vitest';
import { withNext } from '../src/features/auth/next-link';

test.each([
  ['/sign-up', null, '/sign-up'],
  ['/sign-up', '/account/private-entries', '/sign-up?next=%2Faccount%2Fprivate-entries'],
  ['/sign-in?reset=1', '/account?tab=2fa', '/sign-in?reset=1&next=%2Faccount%3Ftab%3D2fa'],
  ['/verify-email?verified=1', '/bn/account', '/verify-email?verified=1&next=%2Faccount'],
  ['/reset-password', '//evil.com', '/reset-password?next=%2Faccount'],
  ['/sign-in', 'https://evil.com', '/sign-in?next=%2Faccount'],
])('withNext(%s, %s) is %s', (path, requested, expected) => {
  expect(withNext(path, requested)).toBe(expected);
});
