import { expect, test } from 'vitest';
import { parseSecrets } from '../src/config.js';
import { createAesKeySealer } from '../src/infrastructure/aes-key-sealer.js';

const good = 'x'.repeat(32);
const kek = Buffer.alloc(32, 1).toString('base64');
const base = { BETTER_AUTH_SECRET: good, ALTCHA_HMAC_KEY: good, KEY_ENCRYPTION_KEY: kek };

test('accepts long random secrets', () => {
  expect(parseSecrets(base)).toBeDefined();
});

test.each([
  ['empty', ''],
  ['short', 'abc'],
  ['placeholder', 'change-me-better-auth-secret-32-chars-min'],
])('refuses a %s signing or HMAC secret', (_, value) => {
  expect(() => parseSecrets({ ...base, BETTER_AUTH_SECRET: value })).toThrow();
  expect(() => parseSecrets({ ...base, ALTCHA_HMAC_KEY: value })).toThrow();
});

test.each(['', 'change-me', 'Y2hhbmdlLW1l'])('refuses the key encryption key %j', (key) => {
  expect(() => createAesKeySealer('k', key)).toThrow();
});

test('production refuses the development example secrets', () => {
  const dev = {
    BETTER_AUTH_SECRET: 'dev-better-auth-secret-0123456789abcdef',
    ALTCHA_HMAC_KEY: 'dev-altcha-hmac-key-0123456789abcdefgh',
    KEY_ENCRYPTION_KEY: Buffer.from('dev-key-encryption-key-change-me').toString('base64'),
  };
  expect(() => parseSecrets({ ...dev, NODE_ENV: 'development' })).not.toThrow();
  for (const key of Object.keys(dev)) {
    expect(() =>
      parseSecrets({ ...base, ...{ [key]: dev[key as keyof typeof dev] }, NODE_ENV: 'production' }),
    ).toThrow();
  }
  expect(parseSecrets({ ...base, NODE_ENV: 'production' })).toBeDefined();
});
