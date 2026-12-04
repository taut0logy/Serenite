import { expect, test } from 'vitest';
import { safeRedirect } from '../src/lib/safe-redirect';

test.each([
  '//evil.com',
  '///evil.com',
  'https://evil.com',
  '/\\evil.com',
  'javascript:x',
  '/%5Cevil.com',
  '/%5cevil.com',
  '/%5Cevil.com%',
  '/%2F%2Fevil.com',
  '/%2F%2Fevil.com%',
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

test.each(['/account?tab=2fa', '/search?q=100%', '/.//evil.com', '/x?u=https://e.com'])(
  'safeRedirect keeps %j',
  (t) => expect(safeRedirect(t)).toBe(t),
);

test('safeRedirect rejects over-long targets', () =>
  expect(safeRedirect(`/${'a'.repeat(2048)}`)).toBe('/'));

test('safeRedirect rejects non-string input', () =>
  expect(safeRedirect(['/account'] as unknown as string)).toBe('/'));

test('safeRedirect uses the given fallback', () =>
  expect(safeRedirect('//evil.com', '/account')).toBe('/account'));
