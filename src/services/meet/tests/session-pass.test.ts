import { SignJWT } from 'jose';
import { describe, expect, test } from 'vitest';
import type { Admission } from '../src/application/ports.js';
import { createSessionPasses } from '../src/infrastructure/session-pass.js';

const secret = new Uint8Array(32).fill(9);
const now = new Date('2026-12-07T18:00:00Z');
const admission = (over: Partial<Admission> = {}): Admission => ({
  userId: 'u1',
  name: 'Ayesha',
  role: 'participant',
  occurrenceId: 'occ1',
  groupId: 'g1',
  starts: new Date('2026-12-07T18:00:00Z'),
  ends: new Date('2026-12-07T19:00:00Z'),
  hosted: true,
  capacity: 8,
  ...over,
});
const claims = (a: Admission) => ({
  occ: a.occurrenceId,
  grp: a.groupId,
  name: a.name,
  role: a.role,
  hosted: a.hosted,
  capacity: a.capacity,
  starts: a.starts.getTime() / 1000,
  ends: a.ends.getTime() / 1000,
});
const decode = (jwt: string) =>
  JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString()) as {
    iat: number;
    exp: number;
  };

describe('session pass', () => {
  const passes = (at = now) => createSessionPasses(secret, () => at);

  test('round trip; a join token, a tampered pass and an expired pass are refused', async () => {
    const a = admission();
    const pass = await passes().issue(a, now);
    await expect(passes().verify(pass)).resolves.toEqual({
      ...a,
      issuedAt: new Date(Math.floor(now.getTime() / 1000) * 1000),
    });

    const wrongKind = await new SignJWT(claims(a))
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject('u1')
      .setIssuer('meet')
      .setExpirationTime('5m')
      .sign(secret);
    await expect(passes().verify(wrongKind)).rejects.toMatchObject({
      code: 'meet.session_invalid',
    });

    const [h, , s] = pass.split('.');
    const forged = Buffer.from(JSON.stringify({ ...decode(pass), sub: 'u2' })).toString(
      'base64url',
    );
    await expect(passes().verify(`${h}.${forged}.${s}`)).rejects.toMatchObject({
      code: 'meet.session_invalid',
    });
    await expect(
      createSessionPasses(new Uint8Array(32).fill(1), () => now).verify(pass),
    ).rejects.toMatchObject({ code: 'meet.session_invalid' });

    const later = new Date(a.ends.getTime() + 15 * 60_000 + 1000);
    await expect(passes(later).verify(pass)).rejects.toMatchObject({
      code: 'meet.session_invalid',
    });
  });

  test('pass exp is min(ends + 15 min, iat + 4 h)', async () => {
    const short = await passes().issue(admission(), now);
    expect(decode(short).exp).toBe(admission().ends.getTime() / 1000 + 900);
    const long = admission({ ends: new Date('2026-12-08T18:00:00Z') });
    const pass = await passes().issue(long, now);
    expect(decode(pass).exp).toBe(now.getTime() / 1000 + 4 * 3600);
  });
});
