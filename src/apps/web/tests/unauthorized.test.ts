import { afterEach, expect, test, vi } from 'vitest';
import { problemKey } from '../src/features/auth/problem';
import { redirectIfUnauthorized } from '../src/features/auth/unauthorized';

const at = (pathname: string, search = '') => {
  const assign = vi.fn();
  vi.stubGlobal('window', { location: { pathname, search, assign } });
  return assign;
};
afterEach(() => vi.unstubAllGlobals());

test.each([
  { code: 'auth.missing_token', status: 401 },
  { code: 'auth.invalid_token', status: 401 },
  { code: 'auth.unauthorized', status: 401 },
])('authenticated call with %j goes to sign-in with the current URL and an expired flag', (e) => {
  const assign = at('/bn/account', '?tab=2fa');
  redirectIfUnauthorized(e);
  expect(assign).toHaveBeenCalledWith('/bn/sign-in?next=%2Faccount%3Ftab%3D2fa&expired=1');
});

test('other errors and the sign-in page itself never redirect', () => {
  const assign = at('/account');
  redirectIfUnauthorized({ code: 'auth.invalid_password', status: 403 });
  redirectIfUnauthorized({ code: 'auth.invalid_code', status: 401 });
  redirectIfUnauthorized({ code: 'auth.invalid_password', status: 401 });
  redirectIfUnauthorized(undefined);
  redirectIfUnauthorized(new TypeError('network'));
  const onSignIn = at('/bn/sign-in', '?next=%2Faccount');
  redirectIfUnauthorized({ code: 'auth.missing_token', status: 401 });
  expect(assign).not.toHaveBeenCalled();
  expect(onSignIn).not.toHaveBeenCalled();
});

test('service-kit 401 codes get the session-ended copy, link tokens keep theirs', () => {
  expect(problemKey({ code: 'auth.missing_token', status: 401 })).toBe('unauthorized');
  expect(problemKey({ code: 'auth.invalid_token', status: 401 })).toBe('unauthorized');
  expect(problemKey({ code: 'auth.invalid_token', status: 400 })).toBe('invalid_token');
});
