import { randomUUID } from 'node:crypto';
import {
  JOIN_TOKEN_TTL_SECONDS,
  JoinTokenClaims,
  type EligibilitySnapshot,
} from '@serenite/contracts';
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startGroups, waitFor, type Harness } from './harness.js';
import { addUser, joinGroup, code, makeGroup, occurrences } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_token');
});
afterAll(async () => {
  h.setNow(null);
  await h.stop();
});

const snapshot = (userId: string, riskEscalated = false): EligibilitySnapshot => ({
  userId,
  assessmentId: randomUUID(),
  overallSeverity: 'MILD',
  riskEscalated,
  completedAt: new Date().toISOString(),
});
const mint = (userId: string, occurrenceId: string) =>
  h.call(['user'], 'POST', `/v1/groups/occurrences/${occurrenceId}/join-token`, undefined, userId);

// A MILD group needs no lead; its first session and a member who may join it.
async function setup(over: Record<string, unknown> = {}) {
  const g = await makeGroup(h, { maxBand: 'MILD', ...over });
  const [occ] = await occurrences(h, g.id);
  const user = randomUUID();
  await addUser(h, user, 'Sam Rahman');
  await joinGroup(h, user, g.id);
  h.profile.set(user, snapshot(user));
  const open = new Date(Date.parse(occ!.startsAt) - 5 * 60_000);
  h.setNow(open);
  return { g, occ: occ!, user, open };
}

test('a member token carries the contract claims, verifies with the JWKS, expires in 120 s, has a unique jti', async () => {
  const { g, occ, user, open } = await setup();
  const first = await mint(user, occ.id);
  expect(first.status).toBe(201);
  const body = (await first.json()) as { token: string; expiresAt: string; role: string };
  const jwks = createRemoteJWKSet(new URL(`${h.internalBase}/.well-known/jwks.json`));
  const { payload } = await jwtVerify(body.token, jwks, {
    issuer: 'groups',
    audience: 'meet',
    algorithms: ['EdDSA'],
    currentDate: open,
  });
  const claims = JoinTokenClaims.parse(payload);
  expect(claims).toMatchObject({
    sub: user,
    occ: occ.id,
    grp: g.id,
    name: 'Sam',
    role: 'participant',
    waitingRoom: 'everyone',
    capacity: 8,
    starts: Math.floor(Date.parse(occ.startsAt) / 1000),
    ends: Math.floor(Date.parse(occ.endsAt) / 1000),
    hosted: false,
  });
  expect(JOIN_TOKEN_TTL_SECONDS).toBe(120);
  expect(claims.exp).toBe(claims.iat + 120);
  expect(body).toMatchObject({
    role: 'participant',
    expiresAt: new Date(claims.exp * 1000).toISOString(),
  });
  expect(decodeProtectedHeader(body.token)).toMatchObject({ alg: 'EdDSA', typ: 'JWT' });
  expect(decodeProtectedHeader(body.token).kid).toBeTruthy();
  await expect(
    jwtVerify(body.token, jwks, {
      issuer: 'groups',
      audience: 'meet',
      currentDate: new Date(open.getTime() + 125_000),
    }),
  ).rejects.toThrow();

  const second = (await (await mint(user, occ.id)).json()) as { token: string };
  const other = JoinTokenClaims.parse(
    (await jwtVerify(second.token, jwks, { currentDate: open })).payload,
  );
  expect(other.jti).not.toBe(claims.jti);
  expect(await h.count('select count(*) as n from join_token where user_id = $1', user)).toBe(2);
  h.setNow(null);
});

test('the facilitator token has role facilitator and skips membership and eligibility', async () => {
  const { g, occ, user, open } = await setup();
  const lead = randomUUID();
  await addUser(h, lead, 'Lena Lead', ['user', 'facilitator']);
  await h.admin$('PUT', `/v1/groups/${g.id}/facilitator`, { userId: lead });
  h.profile.set(lead, snapshot(lead, true));
  const res = await mint(lead, occ.id);
  expect(res.status).toBe(201);
  const { token, role } = (await res.json()) as { token: string; role: string };
  const jwks = createRemoteJWKSet(new URL(`${h.internalBase}/.well-known/jwks.json`));
  const claims = JoinTokenClaims.parse(
    (await jwtVerify(token, jwks, { currentDate: open })).payload,
  );
  expect([role, claims.role, claims.name]).toEqual(['facilitator', 'facilitator', 'Lena']);
  expect(claims.hosted).toBe(true);
  const member = await mint(user, occ.id);
  const memberClaims = JoinTokenClaims.parse(
    (
      await jwtVerify(((await member.json()) as { token: string }).token, jwks, {
        currentDate: open,
      })
    ).payload,
  );
  expect(memberClaims.hosted).toBe(true);
  h.setNow(null);
});

test('refusals: non-member 404, escalated 403, unavailable 503, no assessment 403, lead missing 409, cancelled, early, ended, overlap', async () => {
  const { g, occ, user, open } = await setup();
  const expectRefusal = async (userId: string, id: string, status: number, problem: string) => {
    const res = await mint(userId, id);
    expect([res.status, await code(res)]).toEqual([status, problem]);
  };
  await expectRefusal(randomUUID(), occ.id, 404, 'occurrence.not_found');
  const staff = randomUUID();
  await addUser(h, staff, 'Fay Staff', ['user', 'facilitator']);
  const asStaff = await h.call(
    ['user', 'facilitator'],
    'POST',
    `/v1/groups/occurrences/${occ.id}/join-token`,
    undefined,
    staff,
  );
  expect([asStaff.status, await code(asStaff)]).toEqual([404, 'occurrence.not_found']);
  await expectRefusal(user, randomUUID(), 404, 'occurrence.not_found');
  h.profile.set(user, snapshot(user, true));
  await expectRefusal(user, occ.id, 403, 'eligibility.risk_escalated');
  h.profile.set(user, 'error');
  await expectRefusal(user, occ.id, 503, 'eligibility.unavailable');
  h.profile.set(user, 'none');
  await expectRefusal(user, occ.id, 403, 'eligibility.assessment_required');
  h.profile.set(user, snapshot(user));

  h.setNow(new Date(Date.parse(occ.startsAt) - 11 * 60_000));
  await expectRefusal(user, occ.id, 409, 'occurrence.not_open');
  h.setNow(new Date(occ.endsAt));
  await expectRefusal(user, occ.id, 409, 'occurrence.ended');
  h.setNow(open);
  await h.db.$executeRawUnsafe(
    "update occurrence set status = 'cancelled' where id = $1::uuid",
    occ.id,
  );
  await expectRefusal(user, occ.id, 409, 'occurrence.cancelled');
  expect(await h.count('select count(*) as n from join_token where user_id = $1', user)).toBe(0);

  const needsLead = await makeGroup(h, { maxBand: 'MODERATE' });
  const [lone] = await occurrences(h, needsLead.id);
  await joinGroup(h, user, needsLead.id);
  await expectRefusal(user, lone!.id, 409, 'group.facilitator_required');

  const twin = await makeGroup(h, { maxBand: 'MILD' });
  const [twinOcc] = await occurrences(h, twin.id);
  await joinGroup(h, user, twin.id);
  const clean = await makeGroup(h, { maxBand: 'MILD' });
  const [cleanOcc] = await occurrences(h, clean.id);
  await joinGroup(h, user, clean.id);
  h.setNow(new Date(Date.parse(twinOcc!.startsAt) - 5 * 60_000));
  expect((await mint(user, twinOcc!.id)).status).toBe(201);
  await expectRefusal(user, cleanOcc!.id, 409, 'occurrence.overlap');
  h.setNow(new Date(Date.parse(twinOcc!.startsAt) + 6 * 60_000));
  expect((await mint(user, cleanOcc!.id)).status).toBe(201);
  h.setNow(null);
  expect(g.id).toBeTruthy();
});

test('two concurrent mints for overlapping sessions: one token, one occurrence.overlap', async () => {
  const { occ, user, g } = await setup();
  const twin = await makeGroup(h, { maxBand: 'MILD' });
  const [twinOcc] = await occurrences(h, twin.id);
  await joinGroup(h, user, twin.id);
  expect(g.id).not.toBe(twin.id);
  const results = await Promise.all([mint(user, occ.id), mint(user, twinOcc!.id)]);
  expect(results.map((r) => r.status).toSorted()).toEqual([201, 409]);
  expect(await h.count('select count(*) as n from join_token where user_id = $1', user)).toBe(1);
  h.setNow(null);
});

test('purge removes the user token log', async () => {
  const { occ, user } = await setup();
  expect((await mint(user, occ.id)).status).toBe(201);
  h.setNow(null);
  await h.remove(user);
  await waitFor(
    async () =>
      (await h.count('select count(*) as n from join_token where user_id = $1', user)) === 0,
  );
});
