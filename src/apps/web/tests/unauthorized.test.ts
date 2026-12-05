import { expect, test, vi } from 'vitest';
import { redirectIfUnauthorized } from '../src/features/auth/unauthorized';

test('401 problems redirect to sign-in with the current URL as next; others do not', () => {
  const assign = vi.fn();
  vi.stubGlobal('window', { location: { pathname: '/bn/account', search: '?tab=2fa', assign } });
  redirectIfUnauthorized({ code: 'auth.invalid_password', status: 403 });
  redirectIfUnauthorized(undefined);
  expect(assign).not.toHaveBeenCalled();
  redirectIfUnauthorized({ code: 'auth.unauthorized', status: 401 });
  expect(assign).toHaveBeenCalledWith('/bn/sign-in?next=%2Faccount%3Ftab%3D2fa');
});
