import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { facilitation, startProfile, validBody, type Harness } from './harness.js';

let h: Harness;
const id = (p: string) => `${p}-${randomUUID()}`;
const get = async (actor: string, roles: string[], member: string): Promise<Response> =>
  fetch(`${h.base}/v1/profile/members/${member}/assessments`, {
    headers: { authorization: `Bearer ${await h.roleToken(actor, roles)}` },
  });
const audits = (actor: string) =>
  h.events(actor).then((rows) => rows.filter((e) => e.type === 'profile.admin.action.v1'));

beforeAll(async () => {
  h = await startProfile('profile_int_facilitator');
});
afterAll(async () => {
  facilitation.down = false;
  await h.stop();
});

test('facilitator sees dated bands only, and the view is audited once', async () => {
  const [fac, member] = [id('fac'), id('mem')];
  facilitation.pairs.add(`${fac}:${member}`);
  await h.submit(member, validBody());
  await h.submit(member, validBody());
  const res = await get(fac, ['facilitator'], member);
  expect(res.status).toBe(200);
  const body = (await res.json()) as Array<Record<string, unknown>>;
  expect(body).toHaveLength(2);
  for (const row of body)
    expect(Object.keys(row).sort()).toEqual(['band', 'completedAt', 'instrument']);
  expect(body[0]).toMatchObject({ band: 'MODERATE', instrument: 'phq9-gad7' });
  const events = await audits(fac);
  expect(events).toHaveLength(1);
  expect(events[0]!.data).toMatchObject({
    actorId: fac,
    actorRole: 'facilitator',
    action: 'assessment.history.viewed',
    targetType: 'user',
    targetId: member,
  });
});

test('another group facilitator gets 404 and an admin without the facilitator role 403, no audit', async () => {
  const [other, admin, member] = [id('fac'), id('adm'), id('mem')];
  await h.submit(member, validBody());
  expect((await get(other, ['facilitator'], member)).status).toBe(404);
  expect((await get(admin, ['admin'], member)).status).toBe(403);
  expect(await audits(other)).toHaveLength(0);
  expect(await audits(admin)).toHaveLength(0);
});

test('a plain member is forbidden', async () => {
  expect((await get(id('u'), ['user'], id('mem'))).status).toBe(403);
});

test('groups down fails closed with 503 and no data or audit', async () => {
  const [fac, member] = [id('fac'), id('mem')];
  facilitation.pairs.add(`${fac}:${member}`);
  await h.submit(member, validBody());
  facilitation.down = true;
  try {
    const res = await get(fac, ['facilitator'], member);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe('profile.groups_unavailable');
  } finally {
    facilitation.down = false;
  }
  expect(await audits(fac)).toHaveLength(0);
});
