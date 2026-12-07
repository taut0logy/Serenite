import { NOTIFICATION_KINDS } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { KIND_SPEC } from '../src/domain/kinds.js';

test('every kind has a spec; staff kinds are high urgency', () => {
  for (const kind of NOTIFICATION_KINDS) expect(KIND_SPEC[kind].lifetimeMs).toBeGreaterThan(0);
  expect(KIND_SPEC.support_message).toMatchObject({ staff: true, urgency: 'high' });
  expect(KIND_SPEC.session_live.lifetimeMs).toBe(30 * 60_000);
});
