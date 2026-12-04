import { expect, test } from 'vitest';
import { isRoleList } from '../src/domain/roles.js';
import { isValidProfile } from '../src/domain/account.js';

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
