import { expect, test } from 'vitest';
import { parseSecrets } from '../src/config.js';
import { createAesKeySealer } from '../src/infrastructure/aes-key-sealer.js';

const good = 'x'.repeat(32);

test('accepts long random secrets', () => {
  expect(parseSecrets({ BETTER_AUTH_SECRET: good, ALTCHA_HMAC_KEY: good })).toBeDefined();
});

test.each([
  ['empty', ''],
  ['short', 'abc'],
  ['placeholder', 'change-me-better-auth-secret-32-chars-min'],
])('refuses a %s signing or HMAC secret', (_, value) => {
  expect(() => parseSecrets({ BETTER_AUTH_SECRET: value, ALTCHA_HMAC_KEY: good })).toThrow();
  expect(() => parseSecrets({ BETTER_AUTH_SECRET: good, ALTCHA_HMAC_KEY: value })).toThrow();
});

test.each(['', 'change-me', 'Y2hhbmdlLW1l'])('refuses the key encryption key %j', (key) => {
  expect(() => createAesKeySealer('k', key)).toThrow();
});
