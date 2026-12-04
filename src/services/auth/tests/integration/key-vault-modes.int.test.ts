import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, type Harness } from './harness.js';

const STALE_MS = 10 * 60 * 1000;
let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_key_vault_modes');
}, 60_000);
afterAll(() => h?.stop());

let n = 0;
const user = async (ageMs = 0) => {
  const { cookie, userId } = await h.socialSession(`modes${++n}@example.com`, ageMs);
  return { token: await h.accessToken(cookie), userId };
};
const blob = () => randomBytes(48).toString('base64url');
const passphrase = (version: number) => ({
  version,
  passphraseWrapped: blob(),
  recoveryWrapped: blob(),
  salt: blob(),
});
const managed = (version: number) => ({
  version,
  masterKey: randomBytes(32).toString('base64url'),
});
const put = (token: string, body: unknown) => h.call('/keys', { method: 'PUT', body, token });
const putManaged = (token: string, body: unknown) =>
  h.call('/keys/managed', { method: 'PUT', body, token });
const get = async (token: string): Promise<unknown> => (await h.call('/keys', { token })).json();

test('managed key round-trips only to its owner', async () => {
  const a = await user();
  const key = managed(1);
  expect((await putManaged(a.token, key)).status).toBe(204);
  expect(await get(a.token)).toEqual({ mode: 'managed', ...key });
  const row = await h.db.wrappedKey.findUnique({ where: { userId: a.userId } });
  expect(Buffer.from(row!.managedKey!).includes(Buffer.from(key.masterKey, 'base64url'))).toBe(
    false,
  );

  const b = await user();
  expect(await get(b.token)).toMatchObject({ status: 404, code: 'auth.key_vault_not_found' });
  expect((await h.call('/keys/managed', { method: 'PUT', body: key })).status).toBe(401);
});

test('switching managed to passphrase deletes the sealed key', async () => {
  const a = await user();
  expect((await putManaged(a.token, managed(1))).status).toBe(204);
  const vault = passphrase(2);
  expect((await put(a.token, vault)).status).toBe(204);
  expect(await get(a.token)).toEqual({ mode: 'passphrase', ...vault });
  expect(await h.db.wrappedKey.findUnique({ where: { userId: a.userId } })).toMatchObject({
    mode: 'passphrase',
    managedKey: null,
    managedKeyId: null,
  });

  expect((await putManaged(a.token, managed(3))).status).toBe(204);
  expect(await h.db.wrappedKey.findUnique({ where: { userId: a.userId } })).toMatchObject({
    mode: 'managed',
    managedKeyId: 'test-kek-1',
    passphraseWrapped: null,
    recoveryWrapped: null,
    salt: null,
  });
});

test('switching modes needs a fresh session', async () => {
  const a = await user(STALE_MS);
  expect((await putManaged(a.token, managed(1))).status).toBe(204);
  expect((await putManaged(a.token, managed(2))).status).toBe(204);
  expect(await (await put(a.token, passphrase(3))).json()).toMatchObject({
    status: 403,
    code: 'auth.reauthentication_required',
  });
  expect(await get(a.token)).toMatchObject({ mode: 'managed', version: 2 });

  const b = await user(STALE_MS);
  expect((await put(b.token, passphrase(1))).status).toBe(204);
  expect((await put(b.token, passphrase(2))).status).toBe(204);
  expect(await (await putManaged(b.token, managed(3))).json()).toMatchObject({
    status: 403,
    code: 'auth.reauthentication_required',
  });
});

test('version never goes backwards across modes', async () => {
  const a = await user();
  expect((await putManaged(a.token, managed(5))).status).toBe(204);
  expect(await (await put(a.token, passphrase(4))).json()).toMatchObject({
    status: 409,
    code: 'auth.key_vault_version_conflict',
  });
  expect(await (await putManaged(a.token, managed(4))).json()).toMatchObject({ status: 409 });
  expect(await get(a.token)).toMatchObject({ version: 5 });
});

test('the database refuses a row that mixes modes', async () => {
  const a = await user();
  expect((await put(a.token, passphrase(1))).status).toBe(204);
  await expect(
    h.db.$executeRaw`update wrapped_key set managed_key = ${Buffer.alloc(1)}, managed_key_id = 'x'
      where user_id = ${a.userId}`,
  ).rejects.toThrow('wrapped_key_mode_fields');
  await expect(
    h.db.$executeRaw`update wrapped_key set mode = 'managed' where user_id = ${a.userId}`,
  ).rejects.toThrow('wrapped_key_mode_fields');
});

test('key material is never logged', async () => {
  const a = await user();
  const key = managed(1);
  expect((await putManaged(a.token, key)).status).toBe(204);
  const sealed = Buffer.from(
    (await h.db.wrappedKey.findUnique({ where: { userId: a.userId } }))!.managedKey!,
  );
  await get(a.token);
  expect((await put(a.token, passphrase(2))).status).toBe(204);
  const bad = await putManaged(a.token, { version: 3, masterKey: `${key.masterKey}x` });
  expect(await bad.json()).toMatchObject({ status: 400, code: 'request.invalid' });

  const logged = h.logs.join('');
  expect(logged).toContain('/v1/auth/keys/managed');
  expect(logged).toContain('"from":"managed","to":"passphrase"');
  const raw = Buffer.from(key.masterKey, 'base64url');
  for (const s of [
    key.masterKey,
    ...[raw, sealed].flatMap((b) => [b.toString('base64'), b.toString('hex')]),
  ]) {
    expect(logged).not.toContain(s);
  }
});

test('a mode switch from a session that no longer exists needs reauthentication', async () => {
  const a = await user();
  expect((await putManaged(a.token, managed(1))).status).toBe(204);
  await h.db.session.deleteMany({ where: { userId: a.userId } });
  expect(await (await put(a.token, passphrase(2))).json()).toMatchObject({
    status: 403,
    code: 'auth.reauthentication_required',
  });
});

test('a sealed key under an unknown server key id is unavailable', async () => {
  const a = await user();
  const key = managed(1);
  expect((await putManaged(a.token, key)).status).toBe(204);
  await h.db.wrappedKey.update({
    where: { userId: a.userId },
    data: { managedKeyId: 'retired-kek-0' },
  });
  const res = await h.call('/keys', { token: a.token });
  const body = await res.text();
  expect(JSON.parse(body)).toMatchObject({ status: 500, code: 'auth.key_vault_unavailable' });
  expect(JSON.parse(body)).not.toHaveProperty('detail');
  for (const s of [body, h.logs.join('')]) {
    expect(s).not.toContain('retired-kek-0');
    expect(s).not.toContain(key.masterKey);
  }
  expect(h.logs.join('')).toContain('auth.key_vault_unavailable');
});
