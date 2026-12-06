import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { SignJWT } from 'jose';
import { createJwksJoinTokenVerifier } from '../../src/infrastructure/jwks-join-token-verifier.js';
import { createJtiLedger } from '../../src/infrastructure/jti-ledger.js';
import { startGroupsKeyStub, NOW, type GroupsKeyStub } from './groups-key-stub.js';
import { startMeetDb } from './harness.js';

let stub: GroupsKeyStub;
let h: Awaited<ReturnType<typeof startMeetDb>>;
const verifier = (cooldownMs = 0) =>
  createJwksJoinTokenVerifier({ jwksUrl: stub.url(), clock: () => NOW, cooldownMs });
const refused = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });

beforeAll(async () => {
  stub = await startGroupsKeyStub();
  h = await startMeetDb('meet_verifier');
});
afterAll(async () => {
  await stub.stop().catch(() => undefined);
  await h.stop();
});

describe('join token verification', () => {
  test('exit: a replayed jti is refused as token_used, also after a fresh verifier (restart)', async () => {
    const token = await stub.mintJoinToken();
    const a = await verifier().verify(token);
    expect(a).toMatchObject({ userId: 'user-1', occurrenceId: 'occ-1', role: 'participant' });
    expect(await createJtiLedger(h.db).consume(a.jti, a.expiresAt)).toBe(true);

    const restarted = await verifier().verify(token);
    expect(await createJtiLedger(h.db).consume(restarted.jti, restarted.expiresAt)).toBe(false);
  });

  test('exit: a token from an untrusted key is token_invalid', async () => {
    const other = await stub.untrustedSigner();
    await refused(verifier().verify(await stub.mintJoinToken({}, other)), 'meet.token_invalid');
  });

  test('wrong aud or iss, alg HS256, missing claims, long exp, expired token', async () => {
    const v = verifier();
    await refused(v.verify(await stub.mintJoinToken({ aud: 'other' })), 'meet.token_invalid');
    await refused(v.verify(await stub.mintJoinToken({ iss: 'auth' })), 'meet.token_invalid');
    await refused(v.verify(await stub.mintJoinToken({ starts: undefined })), 'meet.token_invalid');
    await refused(v.verify(await stub.mintJoinToken({ jti: undefined })), 'meet.token_invalid');
    const iat = Math.floor(NOW.getTime() / 1000);
    await refused(v.verify(await stub.mintJoinToken({ exp: iat + 600 })), 'meet.token_invalid');
    await refused(
      v.verify(await stub.mintJoinToken({ iat: iat + 600, exp: iat + 720 })),
      'meet.token_invalid',
    );
    await refused(
      v.verify(await stub.mintJoinToken({ iat: iat - 300, exp: iat - 180 })),
      'meet.token_expired',
    );
    const hs = await new SignJWT(stub.claims({}))
      .setProtectedHeader({ alg: 'HS256' })
      .sign(new Uint8Array(32));
    await refused(v.verify(hs), 'meet.token_invalid');
    await refused(v.verify('not-a-jwt'), 'meet.token_invalid');
  });

  test('a rotated key is picked up; JWKS down is unavailable for an unknown key and nothing is consumed', async () => {
    const v = verifier();
    const first = await stub.mintJoinToken();
    await v.verify(first);
    const rotated = await stub.rotate();
    const second = await stub.mintJoinToken({}, rotated);
    await expect(v.verify(second)).resolves.toMatchObject({ userId: 'user-1' });

    const third = await stub.mintJoinToken({}, rotated);
    await stub.stop();
    await refused(verifier().verify(third), 'meet.unavailable');
    const jtis = await h.db.usedJoinToken.count();
    expect(jtis).toBe(1);
    await stub.restart();
  });
});

describe('join token hardening', () => {
  test('a tampered signature and a future nbf are refused', async () => {
    const v = verifier();
    const token = await stub.mintJoinToken();
    const [h, p, s] = token.split('.');
    const flipped = s!.startsWith('A') ? `B${s!.slice(1)}` : `A${s!.slice(1)}`;
    await refused(v.verify(`${h}.${p}.${flipped}`), 'meet.token_invalid');
    const payload = Buffer.from(JSON.stringify({ ...stub.claims({}), sub: 'user-2' })).toString(
      'base64url',
    );
    await refused(v.verify(`${h}.${payload}.${s}`), 'meet.token_invalid');
    const nbf = Math.floor(NOW.getTime() / 1000) + 60;
    await refused(v.verify(await stub.mintJoinToken({ nbf })), 'meet.token_invalid');
  });

  test('concurrent consume of one jti has exactly one winner', async () => {
    const ledger = createJtiLedger(h.db);
    const jti = '00000000-0000-4000-8000-0000000000aa';
    const wins = await Promise.all(
      Array.from({ length: 8 }, () => ledger.consume(jti, new Date(NOW.getTime() + 120_000))),
    );
    expect(wins.filter(Boolean)).toHaveLength(1);
  });
});
