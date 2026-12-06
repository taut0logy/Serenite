import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { purgeUser } from '../../src/application/purge-user.js';
import { createGroupStore } from '../../src/infrastructure/prisma-group-store.js';
import { createSupportStore } from '../../src/infrastructure/prisma-support-store.js';
import { createUserDirectory } from '../../src/infrastructure/prisma-user-directory.js';
import { createUserPurge } from '../../src/infrastructure/prisma-user-purge.js';
import { lockUser } from '../../src/infrastructure/user-lock.js';
import { groupBody, startGroups, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_purge');
});
afterAll(async () => {
  await h.stop();
});

const user = () => `user-${randomUUID()}`;
const purgedCount = (u: string) =>
  h.count(
    "select count(*) as n from kit.outbox_event where subject = $1 and type = 'groups.user.purged.v1'",
    u,
  );
const processed = async (id: string) =>
  (await h.count('select count(*) as n from kit.processed_event where event_id = $1::uuid', id)) >
  0;

test('purge: directory row, facilitator assignment, idempotency and outbox rows by subject gone; purged emitted once on replay', async () => {
  const [u, keep] = [user(), user()];
  for (const id of [u, keep]) {
    await h.register(id, 'Some Person', 10);
    await h.setRoles(id, ['user', 'facilitator'], 11);
  }
  await waitFor(async () => (await h.count('select count(*) as n from user_directory')) === 2);
  await waitFor(
    async () =>
      (await h.count(
        "select count(*) as n from user_directory where 'facilitator' = any(roles)",
      )) === 2,
  );
  const group = (await (await h.admin$('POST', '/v1/groups', groupBody())).json()) as {
    id: string;
  };
  await h.admin$('PUT', `/v1/groups/${group.id}/facilitator`, { userId: u });
  // The user's own request leaves a kit idempotency row; a stray outbox row stands for later services.
  await h.call(['admin'], 'POST', '/v1/groups', groupBody({ name: 'by-u' }), u);
  await h.db.$executeRawUnsafe(
    `insert into kit.outbox_event (id, type, subject, envelope, published_at)
     values ($1::uuid, 'groups.membership.joined.v1', $2, '{}'::jsonb, now())`,
    randomUUID(),
    u,
  );
  const mine = () => h.count('select count(*) as n from kit.idempotency_key where user_id = $1', u);
  expect(await mine()).toBe(1);

  const deleted = await h.remove(u);
  await waitFor(async () => (await purgedCount(u)) === 1);
  expect(await h.count('select count(*) as n from user_directory where user_id = $1', u)).toBe(0);
  expect(await mine()).toBe(0);
  expect(
    await h.count(
      "select count(*) as n from kit.outbox_event where subject = $1 and type <> 'groups.user.purged.v1'",
      u,
    ),
  ).toBe(0);
  expect(await h.count('select count(*) as n from user_directory where user_id = $1', keep)).toBe(
    1,
  );
  const led = (await h.events(group.id)).at(-1)!;
  expect(led.data).toMatchObject({ facilitatorId: null });
  expect(led.version).toBe(3);

  // Consumers are sequential: once the second deletion is handled, the replay of the first has been too.
  const replay = await h.remove(u);
  await waitFor(() => processed(replay.id));
  const late = await h.rename(u, 'Back Again', 9_999_999_999_999);
  await waitFor(() => processed(late.id));
  expect(await purgedCount(u)).toBe(1);
  expect(await h.count('select count(*) as n from user_directory where user_id = $1', u)).toBe(0);
  expect(await processed(deleted.id)).toBe(true);
  expect((await h.events(group.id)).length).toBe(3);

  // The tombstone, not the purged outbox row, is what blocks resurrection and a second purged event.
  expect(await h.count('select count(*) as n from purged_user where user_id = $1', u)).toBe(1);
  await h.db.$executeRawUnsafe('delete from kit.outbox_event where subject = $1', u);
  const again = await h.rename(u, 'Back Again Too', 9_999_999_999_998);
  const third = await h.remove(u);
  await waitFor(async () => (await processed(again.id)) && (await processed(third.id)));
  expect(await h.count('select count(*) as n from user_directory where user_id = $1', u)).toBe(0);
  expect(await purgedCount(u)).toBe(0);
});

test('purge takes the user lock before any group lock', async () => {
  const u = user();
  await h.register(u, 'Some Person', 10);
  await h.setRoles(u, ['user', 'facilitator'], 11);
  await waitFor(
    async () =>
      (await h.count(
        "select count(*) as n from user_directory where user_id = $1 and 'facilitator' = any(roles)",
        u,
      )) === 1,
  );
  const group = (await (await h.admin$('POST', '/v1/groups', groupBody())).json()) as {
    id: string;
  };
  await h.admin$('PUT', `/v1/groups/${group.id}/facilitator`, { userId: u });

  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let held!: () => void;
  const holding = new Promise<void>((resolve) => (held = resolve));
  const holder = h.db.$transaction(async (tx) => {
    await lockUser(tx, u);
    held();
    await gate;
  });
  await holding;
  const purging = h.db.$transaction((tx) =>
    purgeUser(
      {
        directory: createUserDirectory(tx),
        groups: createGroupStore(tx),
        support: createSupportStore(tx),
        clock: () => new Date(),
        purge: createUserPurge(tx),
      },
      u,
    ),
  );
  await new Promise((resolve) => setTimeout(resolve, 500));
  await h.db.$transaction((tx) =>
    tx.$queryRawUnsafe(
      'select 1 from support_group where id = $1::uuid for update nowait',
      group.id,
    ),
  );
  release();
  await Promise.all([holder, purging]);
  expect(await h.count('select count(*) as n from purged_user where user_id = $1', u)).toBe(1);
});
