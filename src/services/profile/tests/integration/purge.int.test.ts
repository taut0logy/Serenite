import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startProfile, validBody, waitFor, type Harness } from './harness.js';

let h: Harness;
const user = () => `user-${randomUUID()}`;
const n = async (sql: string, ...args: unknown[]): Promise<number> =>
  Number((await h.db.$queryRawUnsafe<Array<{ n: bigint }>>(sql, ...args))[0]!.n);
const rows = (u: string) => ({
  assessments: n('select count(*) as n from assessment where user_id = $1', u),
  drafts: n('select count(*) as n from assessment_draft where user_id = $1', u),
  keys: n('select count(*) as n from kit.idempotency_key where user_id = $1', u),
  outbox: n(
    "select count(*) as n from kit.outbox_event where subject = $1 and type <> 'profile.user.purged.v1'",
    u,
  ),
  consent: n('select count(*) as n from calibration_consent where user_id = $1', u),
  purged: n(
    "select count(*) as n from kit.outbox_event where subject = $1 and type = 'profile.user.purged.v1'",
    u,
  ),
});
const snapshot = async (u: string) => {
  const r = rows(u);
  return {
    assessments: await r.assessments,
    drafts: await r.drafts,
    keys: await r.keys,
    outbox: await r.outbox,
    consent: await r.consent,
    purged: await r.purged,
  };
};

async function seed(u: string): Promise<void> {
  expect((await h.submit(u, validBody())).status).toBe(201);
  expect(
    (await h.call(u, 'PUT', '/v1/profile/calibration/consent', { consented: true })).status,
  ).toBe(200);
  await h.call(u, 'PUT', '/v1/profile/assessment-draft', {
    sittingId: randomUUID(),
    expectedVersion: 0,
    blob: 'AAECAw',
  });
  await waitFor(
    async () =>
      (await n(
        'select count(*) as n from kit.outbox_event where subject = $1 and published_at is null',
        u,
      )) === 0,
  );
}

beforeAll(async () => {
  h = await startProfile('profile_int_purge');
});
afterAll(async () => {
  await h.stop();
});

test('user deletion removes assessments, draft, consent, idempotency and published outbox rows; emits purged once; replay is a no-op', async () => {
  const [u, keep, marker] = [user(), user(), user()];
  await seed(u);
  await seed(keep);
  expect(await snapshot(u)).toMatchObject({
    assessments: 1,
    drafts: 1,
    keys: 1,
    outbox: 3,
    consent: 1,
  });
  const keptBefore = await snapshot(keep);

  const envelope = h.userDeleted(u);
  await h.deleted(envelope);
  await waitFor(async () => (await snapshot(u)).purged === 1);
  expect(await snapshot(u)).toEqual({
    assessments: 0,
    drafts: 0,
    keys: 0,
    outbox: 0,
    consent: 0,
    purged: 1,
  });

  const purgedId = () =>
    h.db.$queryRawUnsafe<Array<{ id: string }>>(
      "select id from kit.outbox_event where subject = $1 and type = 'profile.user.purged.v1'",
      u,
    );
  const [firstPurged] = await purgedId();

  // The consumer is sequential: once the marker user is purged the replay has been handled.
  await h.deleted(envelope);
  await seed(marker);
  await h.deleted(h.userDeleted(marker));
  await waitFor(async () => (await snapshot(marker)).purged === 1);
  await h.deleted(h.userDeleted(u));
  const another = user();
  await h.deleted(h.userDeleted(another));
  await waitFor(async () => (await snapshot(another)).purged === 1);
  expect(await purgedId()).toEqual([firstPurged]);
  expect(
    await n('select count(*) as n from kit.processed_event where event_id = $1::uuid', envelope.id),
  ).toBe(1);
  expect(await snapshot(keep)).toEqual(keptBefore);
});
