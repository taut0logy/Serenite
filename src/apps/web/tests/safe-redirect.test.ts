import { expect, test } from 'vitest';
import { safeRedirect } from '../src/lib/safe-redirect';

test.each([
  '//evil.com',
  'https://evil.com',
  '/\\evil.com',
  'javascript:x',
  '/%5Cevil.com',
  '/%5cevil.com',
  '/%2F%2Fevil.com',
  '/%252F%252Fevil.com',
  '/\t/evil.com',
  '/\n/evil.com',
  '/%09/evil.com',
  '/\u0000/evil.com',
  ' /account',
  'evil.com',
  '',
  null,
])('safeRedirect rejects %j', (t) => expect(safeRedirect(t)).toBe('/'));

test('safeRedirect keeps same-origin paths', () =>
  expect(safeRedirect('/account?tab=2fa')).toBe('/account?tab=2fa'));

test('safeRedirect keeps a literal percent that is not an escape', () =>
  expect(safeRedirect('/search?q=100%')).toBe('/search?q=100%'));

test('safeRedirect uses the given fallback', () =>
  expect(safeRedirect('//evil.com', '/account')).toBe('/account'));
