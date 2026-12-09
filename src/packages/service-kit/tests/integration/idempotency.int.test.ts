import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  createService,
  createUserTokenVerifier,
  registerIdempotency,
  userAuth,
  KIT_DDL,
  type ServiceApp,
} from '../../src/index.js';
import { pgAsSqlDb, testDatabaseUrl } from '../helpers/pg.js';

const pool = new pg.Pool({ connectionString: testDatabaseUrl() });
let app: ServiceApp;
let privateKey: CryptoKey;
let calls = 0;
let failNext = false;

const token = (sub: string) =>
  new SignJWT({
    sid: 's1',
    roles: ['user'],
    auth_time: Math.floor(Date.now() / 1000),
    amr: ['pwd'],
  })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
    .setSubject(sub)
    .setIssuer('auth')
    .setAudience('serenite-api')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(privateKey);

const post = async (url: string, body: unknown, key: string, user = 'user-a') =>
  app.public.inject({
    method: 'POST',
    url,
    payload: body as object,
    headers: { 'idempotency-key': key, authorization: `Bearer ${await token(user)}` },
  });

beforeAll(async () => {
  const pair = await generateKeyPair('EdDSA');
  privateKey = pair.privateKey;
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1' }] });
  await pool.query('drop schema if exists kit cascade');
  await pool.query(KIT_DDL);
  app = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  userAuth(app.public, createUserTokenVerifier({ keys }));
  registerIdempotency(app.public, pgAsSqlDb(pool));
  app.public.post('/things', { config: { idempotent: true } }, (_req, reply) => {
    calls++;
    if (failNext) {
      failNext = false;
      throw new Error('boom');
    }
    return reply.status(201).send({ id: calls });
  });
});

afterAll(async () => {
  await app.stop();
  await pool.end();
});

test('same key and body replays without running the handler again', async () => {
  const before = calls;
  const first = await post('/things', { n: 1 }, 'k1');
  const again = await post('/things', { n: 1 }, 'k1');
  expect(again.statusCode).toBe(first.statusCode);
  expect(again.json()).toEqual(first.json());
  expect(calls - before).toBe(1);
});

test('same key with a different body is refused', async () => {
  await post('/things', { n: 1 }, 'k2');
  expect((await post('/things', { n: 2 }, 'k2')).json()).toMatchObject({
    status: 422,
    code: 'idempotency.key_reused',
  });
});

test('a server error frees the key for a retry', async () => {
  failNext = true;
  expect((await post('/things', { n: 3 }, 'k3')).statusCode).toBe(500);
  expect((await post('/things', { n: 3 }, 'k3')).statusCode).toBe(201);
});

test('keys are scoped per user', async () => {
  const before = calls;
  await post('/things', { n: 4 }, 'k4', 'user-a');
  await post('/things', { n: 4 }, 'k4', 'user-b');
  expect(calls - before).toBe(2);
});

test('a key still in progress answers 409', async () => {
  await pool.query(
    "insert into kit.idempotency_key (user_id, route, key, request_hash) values ('user-a', 'POST /things', 'k5', $1)",
    [(await import('node:crypto')).createHash('sha256').update('{"n":5}').digest('hex')],
  );
  expect((await post('/things', { n: 5 }, 'k5')).json()).toMatchObject({
    status: 409,
    code: 'idempotency.in_progress',
  });
});

test('a claim abandoned past its lease is taken over', async () => {
  await pool.query(
    "insert into kit.idempotency_key (user_id, route, key, request_hash, created_at) values ('user-a', 'POST /things', 'k9', 'x', now() - interval '61 seconds')",
  );
  const before = calls;
  expect((await post('/things', { n: 9 }, 'k9')).statusCode).toBe(201);
  expect(calls - before).toBe(1);
});

test('an expired key is overwritten', async () => {
  await post('/things', { n: 6 }, 'k6');
  await pool.query(
    "update kit.idempotency_key set created_at = now() - interval '25 hours' where key = 'k6'",
  );
  const before = calls;
  expect((await post('/things', { n: 7 }, 'k6')).statusCode).toBe(201);
  expect(calls - before).toBe(1);
});

test('empty and oversized keys are refused', async () => {
  const before = calls;
  for (const key of ['', 'x'.repeat(256)]) {
    const res = await post('/things', { n: 8 }, key);
    expect(res.json()).toMatchObject({ status: 400, code: 'idempotency.invalid_key' });
  }
  expect(calls).toBe(before);
});
