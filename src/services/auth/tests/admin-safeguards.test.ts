import { expect, test } from 'vitest';
import {
  AdminRuleError,
  assertNotLastAdmin,
  assertNotSelf,
} from '../src/domain/admin-safeguards.js';
import { isActiveAdmin, isSuspended } from '../src/domain/admin-users.js';

const now = new Date('2026-12-10T00:00:00Z');
const code = (fn: () => void): string | undefined => {
  try {
    fn();
  } catch (err) {
    return err instanceof AdminRuleError ? `${err.code}:${err.status}` : 'other';
  }
};

test('acting on yourself is refused', () => {
  expect(code(() => assertNotSelf('a', 'a'))).toBe('admin.self_action:409');
  expect(code(() => assertNotSelf('a', 'b'))).toBeUndefined();
});

test('the last active admin is protected, other targets are not', () => {
  expect(code(() => assertNotLastAdmin(true, 1))).toBe('admin.last_admin:409');
  expect(code(() => assertNotLastAdmin(true, 2))).toBeUndefined();
  expect(code(() => assertNotLastAdmin(false, 1))).toBeUndefined();
});

test('a ban counts until it expires', () => {
  const day = 24 * 60 * 60 * 1000;
  expect(isSuspended({ banned: true, banExpires: null }, now)).toBe(true);
  expect(isSuspended({ banned: true, banExpires: new Date(now.getTime() + day) }, now)).toBe(true);
  expect(isSuspended({ banned: true, banExpires: new Date(now.getTime() - day) }, now)).toBe(false);
  expect(isSuspended({ banned: false, banExpires: null }, now)).toBe(false);
  const admin = { roles: ['user', 'admin'] as const, banned: true, banExpires: null };
  expect(isActiveAdmin({ ...admin, roles: [...admin.roles] }, now)).toBe(false);
});
