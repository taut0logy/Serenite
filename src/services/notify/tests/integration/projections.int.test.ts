import { randomUUID } from 'node:crypto';
import {
  GroupChanged,
  MembershipJoined,
  MembershipLeft,
  SupportClaimed,
  SupportClosed,
  SupportOpened,
  UserRegistered,
  UserRolesChanged,
} from '@serenite/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createProjectionStore } from '../../src/infrastructure/prisma-projection-store.js';
import { startNotify, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startNotify('notify_int_projections');
}, 60_000);
afterAll(async () => {
  await h?.stop();
});

const id = () => randomUUID();
const store = () => createProjectionStore(h.db);
const at = () => new Date().toISOString();
const joined = (groupId: string, userId: string) => ({
  groupId,
  userId,
  joinedAt: at(),
  assessmentId: 'a',
  assessmentCompletedAt: at(),
});
const left = (groupId: string, userId: string) => ({
  groupId,
  userId,
  leftAt: at(),
  reason: 'left' as const,
});
const group = (groupId: string, over: Record<string, unknown> = {}) => ({
  groupId,
  status: 'active' as const,
  seed: {},
  minBand: 'MILD' as const,
  maxBand: 'MODERATE' as const,
  capacity: 8,
  facilitatorId: null,
  facilitatorMissingSince: null,
  ...over,
});
const ids = async (groupId: string) =>
  (await store().members(groupId)).map((m) => `${m.role}:${m.userId}`).sort();

// Events on one durable are handled in order, so a later marker proves the earlier one was applied.
const marker = async (groupId: string) => {
  const m = id();
  await h.publish(MembershipJoined, groupId, 1, joined(groupId, m));
  await waitFor(async () => (await ids(groupId)).includes(`member:${m}`));
};

test('membership joined then left; an older joined replay does not re-add the member', async () => {
  const [g, u, other] = [id(), id(), id()];
  await h.publish(MembershipJoined, g, 1, joined(g, u));
  await waitFor(async () => (await ids(g)).length === 1);
  await h.publish(MembershipLeft, g, 2, left(g, u));
  await waitFor(async () => (await ids(g)).length === 0);
  await h.publish(MembershipJoined, g, 1, joined(g, u));
  await marker(other);
  await marker(g);
  expect(await ids(g)).toHaveLength(1);
  expect(await ids(g)).not.toContain(`member:${u}`);
  await h.publish(MembershipJoined, g, 3, joined(g, u));
  await waitFor(async () => (await ids(g)).includes(`member:${u}`));
});

test('group archived drops every member and the facilitator; facilitator change moves the role', async () => {
  const [g, m, f1, f2] = [id(), id(), id(), id()];
  await h.publish(MembershipJoined, g, 1, joined(g, m));
  await h.publish(GroupChanged, g, 1, group(g, { facilitatorId: f1 }));
  await waitFor(async () => (await ids(g)).length === 2);
  expect(await ids(g)).toEqual([`facilitator:${f1}`, `member:${m}`].sort());
  await h.publish(GroupChanged, g, 2, group(g, { facilitatorId: f2 }));
  await waitFor(async () => (await ids(g)).includes(`facilitator:${f2}`));
  expect(await ids(g)).toEqual([`facilitator:${f2}`, `member:${m}`].sort());
  await h.publish(GroupChanged, g, 3, group(g, { status: 'archived', facilitatorId: f2 }));
  await waitFor(async () => (await ids(g)).length === 0);
  await h.publish(GroupChanged, g, 2, group(g, { facilitatorId: f1 }));
  await h.publish(GroupChanged, id(), 1, group(id()));
  await waitFor(async () => (await h.count('select count(*) as n from group_state')) >= 2);
  expect(await ids(g)).toEqual([]);
});

test('support opened, claimed, closed: paused while open or claimed; holder known while claimed', async () => {
  const [member, thread, responder] = [id(), id(), id()];
  const state = async () => ({
    paused: (await store().paused([member])).has(member),
    holder: await store().holder(thread),
  });
  await h.publish(SupportOpened, member, 10, {
    threadId: thread,
    memberId: member,
    openedAt: at(),
  });
  await waitFor(async () => (await state()).paused);
  expect(await state()).toEqual({ paused: true, holder: null });
  await h.publish(SupportClaimed, member, 20, {
    threadId: thread,
    memberId: member,
    responderId: responder,
    claimedAt: at(),
  });
  await waitFor(async () => (await state()).holder === responder);
  expect((await state()).paused).toBe(true);
  await h.publish(SupportClosed, member, 30, {
    threadId: thread,
    memberId: member,
    closedAt: at(),
  });
  await waitFor(async () => !(await state()).paused);
  expect(await state()).toEqual({ paused: false, holder: null });
  await h.publish(SupportOpened, member, 10, {
    threadId: thread,
    memberId: member,
    openedAt: at(),
  });
  const other = id();
  await h.publish(SupportOpened, other, 1, { threadId: id(), memberId: other, openedAt: at() });
  await waitFor(async () => (await store().paused([other])).has(other));
  expect((await state()).paused).toBe(false);
});

test('roles changed to responder makes the user a staff recipient; removing the role drops it', async () => {
  const [u, late] = [id(), id()];
  await h.publish(UserRolesChanged, late, 50, { userId: late, roles: ['user', 'admin'] });
  await h.publish(UserRegistered, late, 5, {
    userId: late,
    name: 'Late',
    email: 'Late@Example.com',
  });
  await waitFor(async () => (await store().recipient(late))?.email === 'late@example.com');
  expect(await store().recipient(late)).toMatchObject({ roles: ['user', 'admin'], name: 'Late' });
  expect(await store().usersWithRole('admin')).toContain(late);

  await h.publish(UserRolesChanged, u, 10, { userId: u, roles: ['user', 'responder'] });
  await waitFor(async () => (await store().usersWithRole('responder')).includes(u));
  await h.publish(UserRolesChanged, u, 11, { userId: u, roles: ['user'] });
  await waitFor(async () => !(await store().usersWithRole('responder')).includes(u));
  await h.publish(UserRolesChanged, u, 10, { userId: u, roles: ['user', 'responder'] });
  const mark = id();
  await h.publish(UserRolesChanged, mark, 1, { userId: mark, roles: ['user'] });
  await waitFor(async () => (await store().recipient(mark)) !== null);
  await h.publish(UserRegistered, u, 1, { userId: u, name: 'U', email: 'u@example.com' });
  await waitFor(async () => (await store().recipient(u))?.name === 'U');
  expect(await store().usersWithRole('responder')).not.toContain(u);
});
