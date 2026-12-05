import { SERVICE_POLICY } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { requirePasswords } from '../nats/passwords.ts';

const full = Object.fromEntries(
  ['ADMIN', ...Object.keys(SERVICE_POLICY).map((s) => s.toUpperCase())].map((n) => [
    `NATS_${n}_PASSWORD`,
    'secret',
  ]),
);

test('every NATS user needs a non-empty password', () => {
  expect(() => requirePasswords(full)).not.toThrow();
  expect(() => requirePasswords({ ...full, NATS_AUTH_PASSWORD: '' })).toThrow(/NATS_AUTH_PASSWORD/);
  expect(() => requirePasswords({})).toThrow(/NATS_ADMIN_PASSWORD/);
});
