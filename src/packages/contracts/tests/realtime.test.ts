import { expect, test } from 'vitest';
import { RtClientFrame, RtServerFrame } from '../src/index.js';

test('rt auth frame needs a token of 1..4096 chars; unknown frame types are rejected', () => {
  const ok = (f: unknown) => RtClientFrame.safeParse(f).success;
  expect(ok({ type: 'auth', token: 'a' })).toBe(true);
  expect(ok({ type: 'auth', token: 'a'.repeat(4096) })).toBe(true);
  expect(ok({ type: 'auth', token: '' })).toBe(false);
  expect(ok({ type: 'auth', token: 'a'.repeat(4097) })).toBe(false);
  expect(ok({ type: 'auth', token: 'a', extra: 1 })).toBe(false);
  expect(ok({ type: 'ping' })).toBe(false);
});

test('rt server frames carry ids and kinds only', () => {
  const at = '2026-12-07T10:00:00.000Z';
  const ok = (f: unknown) => RtServerFrame.safeParse(f).success;
  expect(ok({ type: 'ready', expiresAt: at })).toBe(true);
  expect(ok({ type: 'reauth' })).toBe(true);
  expect(ok({ type: 'notification', id: 'n', kind: 'session_live', createdAt: at })).toBe(true);
  expect(
    ok({ type: 'notification', id: 'n', kind: 'session_live', createdAt: at, text: 'x' }),
  ).toBe(false);
});
