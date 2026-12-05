import { randomUUID } from 'node:crypto';
import {
  AssessmentCompleted,
  buildEnvelope,
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
  UserDeleted,
} from '@serenite/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  completedData,
  groupData,
  joinedData,
  leftData,
  newId,
  startMatcher,
  waitFor,
  type Harness,
} from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startMatcher('matcher_int_purge');
});
afterAll(async () => {
  await h.stop();
});

const rows = async (u: string) => ({
  profile: await h.n('select count(*) as n from user_profile where user_id = $1', u),
  memberships: await h.n('select count(*) as n from membership where user_id = $1', u),
  purged: await h.n(
    "select count(*) as n from kit.outbox_event where subject = $1 and type = 'matcher.user.purged.v1'",
    u,
  ),
});
const deletion = (u: string) =>
  buildEnvelope(UserDeleted, { subject: u, aggregateVersion: 1, data: { userId: u } });
const seed = async (u: string, g: string) => {
  await h.sendAndWait(AssessmentCompleted, {
    subject: u,
    aggregateVersion: 1,
    data: completedData(u),
  });
  await h.sendAndWait(MembershipJoined, {
    subject: u,
    aggregateVersion: 10,
    data: joinedData(g, u),
  });
};
const sendDeletion = async (u: string) => {
  const env = deletion(u);
  await h.sendRaw(UserDeleted, env);
  await h.processed(env.id);
  return env;
};

test('purge removes rows and emits matcher.user.purged.v1 once; late left/resolved events recreate nothing', async () => {
  const [u, keep, g] = [newId('user'), newId('user'), randomUUID()];
  await h.sendAndWait(GroupChanged, { subject: g, aggregateVersion: 1, data: groupData(g) });
  await seed(u, g);
  await seed(keep, g);
  const keptBefore = await rows(keep);
  expect(await rows(u)).toMatchObject({ profile: 1, memberships: 1 });

  const first = await sendDeletion(u);
  await waitFor(async () => (await rows(u)).purged === 1);
  expect(await rows(u)).toEqual({ profile: 0, memberships: 0, purged: 1 });
  const purgedId = () =>
    h.db.$queryRawUnsafe<Array<{ id: string }>>(
      "select id from kit.outbox_event where subject = $1 and type = 'matcher.user.purged.v1'",
      u,
    );
  const [firstPurged] = await purgedId();

  await h.sendAndWait(MembershipLeft, { subject: u, aggregateVersion: 20, data: leftData(g, u) });
  await sendDeletion(u);
  expect(await rows(u)).toEqual({ profile: 0, memberships: 0, purged: 1 });
  expect(await purgedId()).toEqual([firstPurged]);
  expect(
    await h.n('select count(*) as n from kit.processed_event where event_id = $1::uuid', first.id),
  ).toBe(1);
  expect(await rows(keep)).toEqual(keptBefore);
});

test('assessment and joined events queued behind a purge store nothing', async () => {
  const [u, g] = [newId('user'), randomUUID()];
  await h.sendAndWait(GroupChanged, { subject: g, aggregateVersion: 1, data: groupData(g) });
  await sendDeletion(u);
  await h.sendAndWait(AssessmentCompleted, {
    subject: u,
    aggregateVersion: 1,
    data: completedData(u),
  });
  await h.sendAndWait(MembershipJoined, {
    subject: u,
    aggregateVersion: 10,
    data: joinedData(g, u),
  });
  expect(await rows(u)).toEqual({ profile: 0, memberships: 0, purged: 1 });
});
