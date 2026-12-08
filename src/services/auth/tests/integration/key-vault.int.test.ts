import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, type Harness } from './harness.js';

let h: Harness;
let token: string;
beforeAll(async () => {
  h = await startAuth('auth_test_key_vault');
  token = await h.accessToken((await h.verifiedSession('kv@example.com')).cookie);
}, 60_000);
afterAll(() => h?.stop());

const blob = () => randomBytes(48).toString('base64url');
const vault = (version: number) => ({
  version,
  passphraseWrapped: blob(),
  recoveryWrapped: blob(),
  salt: blob(),
});
const put = (body: unknown, as = token) => h.call('/keys', { method: 'PUT', body, token: as });

test('key vault round-trips opaque blobs and is never logged', async () => {
  const missing = await h.call('/keys', { token });
  expect(await missing.json()).toMatchObject({ status: 404, code: 'auth.key_vault_not_found' });

  const first = vault(3);
  expect((await put(first)).status).toBe(204);
  expect(await (await h.call('/keys', { token })).json()).toEqual({ mode: 'passphrase', ...first });

  const stale = vault(2);
  expect(await (await put(stale)).json()).toMatchObject({
    status: 409,
    code: 'auth.key_vault_version_conflict',
  });
  const next = vault(4);
  expect((await put(next)).status).toBe(204);
  expect((await put(vault(4))).status).toBe(409);
  expect(await (await h.call('/keys', { token })).json()).toEqual({ mode: 'passphrase', ...next });

  const other = await h.accessToken((await h.verifiedSession('kv2@example.com')).cookie);
  expect((await h.call('/keys', { token: other })).status).toBe(404);

  const logged = h.logs.join('');
  expect(logged).toContain('/v1/auth/keys');
  for (const k of [first, stale, next]) {
    for (const v of [k.passphraseWrapped, k.recoveryWrapped, k.salt]) {
      expect(logged).not.toContain(v);
    }
  }
});

test('oversized blob is rejected', async () => {
  const res = await put({ ...vault(9), salt: 'a'.repeat(4097) });
  expect(await res.json()).toMatchObject({ status: 400, code: 'request.invalid' });
});

test('key vault needs an access token', async () => {
  expect((await h.call('/keys')).status).toBe(401);
});
