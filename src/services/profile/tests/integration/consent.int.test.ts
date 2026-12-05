import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startProfile, waitFor, type Harness } from './harness.js';

let h: Harness;
const path = '/v1/profile/calibration/consent';

beforeAll(async () => {
  h = await startProfile('profile_int_consent');
});
afterAll(async () => {
  await h.stop();
});

test('consent change emits one event; same value emits none; unauthenticated is 401', async () => {
  const u = `user-${randomUUID()}`;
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
  expect(await h.events(u)).toHaveLength(1);

  await h.call(u, 'PUT', path, { consented: false });
  const events = await h.events(u);
  expect(events.map((e) => [e.type, e.version, e.data['consented']])).toEqual([
    ['profile.consent.changed.v1', 1, true],
    ['profile.consent.changed.v1', 2, false],
  ]);
  expect(await (await h.call(u, 'GET', path)).json()).toMatchObject({ consented: false });
  await waitFor(async () => (await h.events(u)).length === 2);
  expect((await h.call(u, 'PUT', path, { consented: 'yes' })).status).toBe(400);
  expect((await fetch(`${h.base}${path}`)).status).toBe(401);
});
