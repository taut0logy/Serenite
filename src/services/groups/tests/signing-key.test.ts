import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { calculateJwkThumbprint } from 'jose';
import { expect, test } from 'vitest';
import { DEV_SIGNING_KEY, loadSigningKey } from '../src/infrastructure/signing-key.js';

const fresh = () =>
  generateKeyPairSync('ed25519')
    .privateKey.export({ type: 'pkcs8', format: 'der' })
    .toString('base64');

test('loadSigningKey: round trip, kid is the thumbprint, empty and dev key refused in production', async () => {
  const { privateKey, publicJwk, kid } = await loadSigningKey({ GROUPS_SIGNING_KEY: fresh() });
  expect(privateKey.type).toBe('private');
  expect(publicJwk).not.toHaveProperty('d');
  expect(publicJwk.kid).toBe(kid);
  expect(kid).toBe(await calculateJwkThumbprint(publicJwk));

  await expect(loadSigningKey({})).rejects.toThrow();
  await expect(loadSigningKey({ GROUPS_SIGNING_KEY: ' ' })).rejects.toThrow();
  const dev = { GROUPS_SIGNING_KEY: DEV_SIGNING_KEY };
  await expect(loadSigningKey(dev)).resolves.toBeDefined();
  await expect(loadSigningKey({ ...dev, NODE_ENV: 'production' })).rejects.toThrow(/development/);
  expect(readFileSync(new URL('../.env.example', import.meta.url), 'utf8')).toContain(
    `GROUPS_SIGNING_KEY=${DEV_SIGNING_KEY}`,
  );
});
