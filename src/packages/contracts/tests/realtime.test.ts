import { expect, test } from 'vitest';
import { RtServerFrame } from '../src/index.js';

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
