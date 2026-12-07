import { generateKeyPairSync } from 'node:crypto';
import { expect, test } from 'vitest';
import { loadVapid } from '../src/infrastructure/vapid-key.js';

const pem = (type: 'ec' | 'ed25519', namedCurve?: string): string =>
  Buffer.from(
    (type === 'ec'
      ? generateKeyPairSync('ec', { namedCurve: namedCurve! })
      : generateKeyPairSync('ed25519')
    ).privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString(),
  ).toString('base64');

const env = (key: string, subject = 'mailto:ops@serenite.test') => ({
  NOTIFY_VAPID_PRIVATE_KEY: key,
  NOTIFY_VAPID_SUBJECT: subject,
});

test('vapid: a P-256 PKCS8 key yields a 65-byte public key; another curve throws', () => {
  const v = loadVapid(env(pem('ec', 'prime256v1')))!;
  expect(Buffer.from(v.publicKey, 'base64url')).toHaveLength(65);
  expect(Buffer.from(v.privateKey, 'base64url')).toHaveLength(32);
  expect(() => loadVapid(env(pem('ec', 'secp384r1')))).toThrow(/P-256/);
  expect(() => loadVapid(env(pem('ed25519')))).toThrow(/P-256/);
});

test('vapid: subject must be mailto or https; empty disables push except in production', () => {
  const key = pem('ec', 'prime256v1');
  expect(() => loadVapid(env(key, 'http://x.test'))).toThrow();
  expect(() => loadVapid({ NOTIFY_VAPID_PRIVATE_KEY: key })).toThrow();
  expect(loadVapid({ NOTIFY_VAPID_SUBJECT: 'mailto:ops@serenite.test' })).toBeNull();
  expect(() =>
    loadVapid({ NODE_ENV: 'production', NOTIFY_VAPID_SUBJECT: 'mailto:ops@serenite.test' }),
  ).toThrow();
  expect(loadVapid({})).toBeNull();
  expect(() => loadVapid({ NODE_ENV: 'production' })).toThrow();
});
