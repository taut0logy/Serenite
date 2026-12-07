/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
import { randomUUID } from 'node:crypto';
import { jetstream, jetstreamManager, AckPolicy, DeliverPolicy } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import {
  buildEnvelope,
  GroupChanged,
  MembershipLeft,
  SERVICE_POLICY,
  SupportOpened,
  UserDeleted,
  type EventDef,
} from '@serenite/contracts';
import { createLogger } from '@serenite/service-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startMeetConsumers } from '../../src/infrastructure/consumers.js';
import { startGateway } from './gateway.js';
import { NOW, startGroupsKeyStub, type GroupsKeyStub } from './groups-key-stub.js';
import { startMeetDb } from './harness.js';
import type { WsClient } from './ws-client.js';

let stub: GroupsKeyStub;
let h: Awaited<ReturnType<typeof startMeetDb>>;
let gw: Awaited<ReturnType<typeof startGateway>>;
let consumers: Awaited<ReturnType<typeof startMeetConsumers>>;
let admin: Awaited<ReturnType<typeof connect>>;
let jsm: Awaited<ReturnType<typeof jetstreamManager>>;
const made: Array<[string, string]> = [];
const seqs: Array<[string, number]> = [];
const tag = randomUUID().slice(0, 8);
const durable = (d: string) => `meet_int_${tag}_${d}`;

beforeAll(async () => {
  stub = await startGroupsKeyStub();
  h = await startMeetDb('meet_consumers');
  gw = await startGateway(stub, h);
  admin = await connect({
    servers: process.env['NATS_URL'] ?? '',
    user: 'admin',
    pass: process.env['NATS_ADMIN_PASSWORD'] ?? '',
  });
  jsm = await jetstreamManager(admin);
  for (const c of SERVICE_POLICY.meet.consume) {
    await jsm.consumers.add(c.stream, {
      durable_name: durable(c.durable),
      ack_policy: AckPolicy.Explicit,
      deliver_policy: DeliverPolicy.New,
      filter_subject: c.filter,
    });
    made.push([c.stream, durable(c.durable)]);
  }
  consumers = await startMeetConsumers({
    js: jetstream(admin),
    db: h.db,
    deps: gw.deps,
    log: createLogger({ service: 'meet-consumers-test', level: 'error' }),
    durable,
  });
});
afterAll(async () => {
  await consumers.stop();
  await gw.stop();
  for (const [s, d] of made) await jsm.consumers.delete(s, d).catch(() => false);
  for (const [s, n] of seqs) await jsm.streams.deleteMessage(s, n).catch(() => false);
  await admin.close();
  await stub.stop();
  await h.stop();
});

const publish = async <T>(stream: string, def: EventDef<T>, subject: string, data: T) => {
  const envelope = buildEnvelope(def, { subject, aggregateVersion: 1, data });
  const ack = await jetstream(admin).publish(def.type, JSON.stringify(envelope), {
    msgID: randomUUID(),
  });
  seqs.push([stream, ack.seq]);
};
const at = () => new Date().toISOString();
const fac = (n: string, o: string) => ({
  sub: n,
  name: n,
  role: 'facilitator',
  occ: o,
  grp: `g-${o}`,
});
const member = (n: string, o: string) => ({ sub: n, name: n, occ: o, grp: `g-${o}` });
async function seated(o: string, m: string) {
  const f = await gw.open(fac(`f-${o}`, o));
  const x = await gw.open(member(m, o));
  await f.c.request('admit', { peerId: x.reply.data.peerId });
  await x.c.next('admitted');
  return { f: f.c, x: x.c };
}
const reasonOf = async (u: string) =>
  (
    await h.db.$queryRawUnsafe<Array<{ r: string | null }>>(
      'select left_reason::text as r from attendance where user_id = $1',
      u,
    )
  ).map((r) => r.r);
async function until(cond: () => Promise<boolean>) {
  for (let i = 0; i < 300 && !(await cond()); i++) await new Promise((r) => setTimeout(r, 50));
  expect(await cond()).toBe(true);
}
const terminal = async (c: WsClient) => ({
  reason: (await c.next('terminal')).data.reason as string,
  code: (await c.closed).code,
});

test('membership.left for the group removes the member with terminal membership_ended; other groups untouched', async () => {
  const { x } = await seated('o-left', 'm-left');
  await publish('GROUPS', MembershipLeft, 'm-left', {
    groupId: 'g-elsewhere',
    userId: 'm-left',
    leftAt: at(),
    reason: 'left',
  });
  await publish('GROUPS', MembershipLeft, 'm-left', {
    groupId: 'g-o-left',
    userId: 'm-left',
    leftAt: at(),
    reason: 'left',
  });
  expect(await terminal(x)).toEqual({ reason: 'membership_ended', code: 4403 });
  await until(async () => (await reasonOf('m-left'))[0] === 'membership_ended');
});

test('support.opened removes the member from the room with terminal paused, never removed', async () => {
  const { x } = await seated('o-pause', 'm-pause');
  await publish('GROUPS', SupportOpened, 'm-pause', {
    threadId: randomUUID(),
    memberId: 'm-pause',
    openedAt: at(),
  });
  expect(await terminal(x)).toEqual({ reason: 'paused', code: 4403 });
  await until(async () => (await reasonOf('m-pause'))[0] === 'paused');
});

test('a join token issued before a pause is refused; a later one is accepted', async () => {
  const { x } = await seated('o-stale', 'm-stale');
  const stale = await stub.mintJoinToken(member('m-stale', 'o-stale'));
  await publish('GROUPS', SupportOpened, 'm-stale', {
    threadId: randomUUID(),
    memberId: 'm-stale',
    openedAt: at(),
  });
  expect(await terminal(x)).toEqual({ reason: 'paused', code: 4403 });
  const old = await gw.open({}, stale);
  expect(old.reply).toMatchObject({ ok: false, error: { code: 'meet.token_invalid' } });
  const later = Math.floor(NOW.getTime() / 1000) + 3;
  const fresh = await gw.open({ ...member('m-stale', 'o-stale'), iat: later, exp: later + 120 });
  expect(fresh.reply.ok).toBe(true);
});

test('user.deleted ends the peer, purges attendance and emits meet.user.purged.v1 once on replay', async () => {
  const { x } = await seated('o-del', 'm-del');
  const purged = async () =>
    (await h.events('m-del')).filter((e) => e.type === 'meet.user.purged.v1').length;
  await publish('AUTH', UserDeleted, 'm-del', { userId: 'm-del' });
  expect((await terminal(x)).reason).toBe('account_deleted');
  await until(async () => (await purged()) === 1);
  expect(await reasonOf('m-del')).toEqual([]);
  await publish('AUTH', UserDeleted, 'm-del', { userId: 'm-del' });
  await new Promise((r) => setTimeout(r, 1500));
  expect(await purged()).toBe(1);
  expect((await h.events('m-del')).map((e) => e.type)).toEqual(['meet.user.purged.v1']);
});

test('a join token minted before deletion is refused after the purge and leaves no trace', async () => {
  const token = await stub.mintJoinToken(member('m-gone', 'o-gone'));
  await publish('AUTH', UserDeleted, 'm-gone', { userId: 'm-gone' });
  await until(async () => (await h.events('m-gone')).some((e) => e.type === 'meet.user.purged.v1'));
  const { reply } = await gw.open({}, token);
  expect(reply.ok).toBe(false);
  expect(reply.error?.code).toBe('meet.token_invalid');
  expect(await reasonOf('m-gone')).toEqual([]);
  expect((await h.events('m-gone')).map((e) => e.type)).toEqual(['meet.user.purged.v1']);
});

test('a failing handler is never acked and is redelivered', async () => {
  const tag2 = randomUUID().slice(0, 8);
  const name = (d: string) => `meet_int_${tag2}_${d}`;
  const policy = SERVICE_POLICY.meet.consume.filter((c) => c.filter === MembershipLeft.type);
  for (const c of SERVICE_POLICY.meet.consume) {
    await jsm.consumers.add(c.stream, {
      durable_name: name(c.durable),
      ack_policy: AckPolicy.Explicit,
      max_deliver: 5,
      backoff: [1, 10, 60, 600].map((x) => x * 1_000_000_000),
      deliver_policy: DeliverPolicy.New,
      filter_subject: c.filter,
    });
    made.push([c.stream, name(c.durable)]);
  }
  const broken = {
    ...gw.deps,
    registry: {
      ...gw.deps.registry,
      peerOfUser: () => {
        throw new Error('boom');
      },
    },
  };
  const failing = await startMeetConsumers({
    js: jetstream(admin),
    db: h.db,
    deps: broken,
    log: createLogger({ service: 'meet-failing-test', level: 'silent' }),
    durable: name,
  });
  await publish('GROUPS', MembershipLeft, 'm-fail', {
    groupId: 'g-x',
    userId: 'm-fail',
    leftAt: at(),
    reason: 'left',
  });
  const durableName = name(policy[0]?.durable ?? '');
  await until(async () => {
    const info = await jsm.consumers.info('GROUPS', durableName);
    return info.delivered.consumer_seq >= 2;
  });
  const info = await jsm.consumers.info('GROUPS', durableName);
  expect(info.ack_floor.consumer_seq).toBe(0);
  await failing.stop();
});

test('group.changed removes a replaced or archived-group facilitator and refuses their pass', async () => {
  const group = (o: string, facilitatorId: string | null, status: 'active' | 'archived') => ({
    groupId: `g-${o}`,
    status,
    seed: {},
    minBand: 'MINIMAL' as const,
    maxBand: 'SEVERE' as const,
    capacity: 8,
    facilitatorId,
    facilitatorMissingSince: null,
  });
  const { f, x } = await seated('o-fac', 'm-fac');
  const f2 = await gw.open(fac('f-o-fac2', 'o-fac2'));
  await publish('GROUPS', GroupChanged, 'g-o-fac', group('o-fac', 'f-o-fac', 'active'));
  await publish('GROUPS', GroupChanged, 'g-o-fac', group('o-fac', 'f-new', 'active'));
  expect(await terminal(f)).toEqual({ reason: 'membership_ended', code: 4403 });
  expect(x.socket.readyState).toBe(WebSocket.OPEN);
  await publish('GROUPS', GroupChanged, 'g-o-fac2', group('o-fac2', null, 'archived'));
  expect((await terminal(f2.c)).reason).toBe('membership_ended');
  const again = await gw.resume(f2.reply.data.sessionPass as string);
  expect(again.reply).toMatchObject({ ok: false, error: { code: 'meet.session_invalid' } });
});
