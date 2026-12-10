import { expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  buildEnvelope,
  defineEvent,
  EmailRequested,
  newEventId,
  UserRolesChanged,
} from '../src/index.js';

const Sample = defineEvent({
  service: 'profile',
  aggregate: 'assessment',
  name: 'completed',
  version: 1,
  data: z.object({ userId: z.string() }),
});

test('invalid names are refused', () => {
  const data = z.object({});
  expect(() =>
    defineEvent({ service: 'Profile', aggregate: 'a', name: 'b', version: 1, data }),
  ).toThrow();
  expect(() =>
    defineEvent({ service: 'p', aggregate: 'a', name: 'b', version: 0, data }),
  ).toThrow();
});

test('buildEnvelope produces a valid envelope', () => {
  const e = buildEnvelope(Sample, {
    subject: 'user/1',
    aggregateVersion: 3,
    data: { userId: '1' },
    now: new Date('2026-12-04T10:00:00Z'),
  });
  expect(Sample.envelope.parse(e)).toEqual(e);
  expect(e).toMatchObject({
    specversion: '1.0',
    source: 'profile',
    time: '2026-12-04T10:00:00.000Z',
    aggregateVersion: 3,
  });
});

test('envelope rejects bad data', () => {
  const e = buildEnvelope(Sample, {
    subject: 'user/1',
    aggregateVersion: 1,
    data: { userId: '1' },
  });
  expect(Sample.envelope.safeParse({ ...e, data: { userId: 5 } }).success).toBe(false);
});

test('event ids are uuidv7 and increase', () => {
  const a = newEventId();
  const b = newEventId();
  expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  expect(a < b).toBe(true);
});

test('event ids increase within one millisecond, past counter overflow', () => {
  const spy = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1_000_000);
  try {
    const ids = Array.from({ length: 5000 }, () => newEventId());
    expect(ids.every((id, i) => i === 0 || (ids[i - 1] ?? '') < id)).toBe(true);
  } finally {
    spy.mockRestore();
  }
});

test('roles.changed keeps its dotted subject', () => {
  expect(UserRolesChanged.type).toBe('auth.user.roles.changed.v1');
});

test('malformed event types are refused', () => {
  const data = z.object({});
  const make = (aggregate: string, name: string, version = 1) =>
    defineEvent({ service: 'auth', aggregate, name, version, data });
  expect(() => make('user', 'roles.changed.extra')).toThrow();
  expect(() => make('user', 'roles.changed.v1.x')).toThrow();
  expect(() => make('user', '')).toThrow();
  expect(() => make('', 'changed')).toThrow();
  expect(() => make('user', 'changed', 0)).toThrow();
});

test('EmailRequested accepts each template and rejects mismatched fields', () => {
  const base = { to: 'a@b.co', name: 'A' };
  const url = 'https://x.test/y';
  for (const d of [
    { template: 'verify-email', ...base, url },
    { template: 'reset-password', ...base, url },
    { template: 'account-exists', ...base, signInUrl: url, resetUrl: url },
    { template: 'change-email-verify', ...base, url },
    { template: 'email-changed-notice', ...base, newEmail: 'n@b.co' },
    { template: 'two-factor-reset', ...base },
    { template: 'account-suspended', ...base },
  ])
    expect(EmailRequested.data.safeParse(d).success).toBe(true);
  expect(EmailRequested.data.safeParse({ template: 'verify-email', ...base }).success).toBe(false);
  expect(EmailRequested.data.safeParse({ template: 'account-exists', ...base, url }).success).toBe(
    false,
  );
  expect(EmailRequested.data.safeParse({ template: 'other', ...base, url }).success).toBe(false);
});
