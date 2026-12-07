import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startProfile, waitFor, type Harness } from './harness.js';

let h: Harness;
const path = '/v1/profile/research-consent';
const user = () => `user-${randomUUID()}`;
const rows = async (u: string) =>
  Number(
    (
      await h.db.$queryRawUnsafe<Array<{ n: bigint }>>(
        'select count(*) as n from research_consent where user_id = $1',
        u,
      )
    )[0]!.n,
  );

beforeAll(async () => {
  h = await startProfile('profile_int_research');
});
afterAll(async () => {
  await h.stop();
});

test('research consent defaults off; PUT on publishes researchConsent.changed with version 1; PUT on again publishes nothing', async () => {
  const u = user();
  expect(await (await h.call(u, 'GET', path)).json()).toEqual({
    consented: false,
    changedAt: null,
  });
  expect((await h.call(u, 'PUT', path, { consented: false })).status).toBe(200);
  expect(await h.events(u)).toHaveLength(0);

  const on = (await (await h.call(u, 'PUT', path, { consented: true })).json()) as {
    consented: boolean;
    changedAt: string;
  };
  expect(on.consented).toBe(true);
  await h.call(u, 'PUT', path, { consented: true });
  const events = await h.events(u);
  expect(events.map((e) => [e.type, e.version, e.data['consented']])).toEqual([
    ['profile.researchConsent.changed.v1', 1, true],
  ]);
});

test('off after on publishes version 2; no token is 401; calibration consent is unaffected', async () => {
  const u = user();
  await h.call(u, 'PUT', path, { consented: true });
  await h.call(u, 'PUT', path, { consented: false });
  expect((await h.events(u)).map((e) => [e.version, e.data['consented']])).toEqual([
    [1, true],
    [2, false],
  ]);
  expect(await (await h.call(u, 'GET', '/v1/profile/calibration/consent')).json()).toEqual({
    consented: false,
    changedAt: null,
  });
  expect((await h.call(u, 'PUT', path, { consented: 'yes' })).status).toBe(400);
  expect((await fetch(`${h.base}${path}`)).status).toBe(401);
});

test('user deleted removes the research consent row', async () => {
  const u = user();
  await h.call(u, 'PUT', path, { consented: true });
  expect(await rows(u)).toBe(1);
  await h.deleted(h.userDeleted(u));
  await waitFor(async () => (await rows(u)) === 0);
});
