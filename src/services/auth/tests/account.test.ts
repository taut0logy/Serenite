import { expect, test } from 'vitest';
import { isRoleList } from '../src/domain/roles.js';
import { isValidProfile } from '../src/domain/account.js';
import { sessionRevoked } from '../src/application/account-events.js';
import { createAuth } from '../src/infrastructure/better-auth.js';
import type { Db } from '../src/infrastructure/prisma.js';

const now = new Date('2026-12-05T10:00:00Z');

test('date of birth is an ISO date at least 13 years ago', () => {
  const ok = (dateOfBirth: unknown) => isValidProfile({ dateOfBirth }, now);
  expect(ok('2013-12-05')).toBe(true);
  expect(ok(null)).toBe(true);
  expect(ok('2013-12-06')).toBe(false);
  expect(ok('2030-01-01')).toBe(false);
  expect(ok('2000-02-30')).toBe(false);
  expect(ok('01/02/2000')).toBe(false);
  expect(ok('1899-12-31')).toBe(false);
  expect(ok('1900-01-01')).toBe(true);
});

test('image is an https URL', () => {
  expect(isValidProfile({ image: 'https://cdn.example/a.png' }, now)).toBe(true);
  expect(isValidProfile({ image: 'http://cdn.example/a.png' }, now)).toBe(false);
  expect(isValidProfile({ image: 'data:image/png;base64,AA' }, now)).toBe(false);
  expect(isValidProfile({ image: 'javascript:alert(1)' }, now)).toBe(false);
  expect(isValidProfile({ image: 'not a url' }, now)).toBe(false);
});

test('stored role lists hold only known roles', () => {
  expect(isRoleList('user,facilitator')).toBe(true);
  expect(isRoleList('user,root')).toBe(false);
  expect(isRoleList('')).toBe(false);
});

test('a verified social email never links into an existing account', () => {
  const auth = createAuth({
    db: {} as Db,
    clock: () => new Date(),
    config: {
      baseURL: 'http://x',
      secret: 'x'.repeat(32),
      webOrigin: 'http://x',
      socialProviders: {},
    },
  });
  expect(auth.options.account.accountLinking.enabled).toBe(false);
});

test('the denylist outlives the token and its clock tolerance', async () => {
  const published: Array<{ data: { expiresAt: string } }> = [];
  const at = new Date('2026-12-05T10:00:00Z');
  await sessionRevoked(
    {
      publish: (_d, a) => {
        published.push(a as never);
        return Promise.resolve();
      },
    },
    () => at,
    's1',
  );
  expect(Date.parse(published[0]!.data.expiresAt) - at.getTime()).toBe((10 * 60 + 30) * 1000);
});
