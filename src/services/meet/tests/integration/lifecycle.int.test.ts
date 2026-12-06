import { afterAll, beforeAll, expect, test } from 'vitest';
import { reconcileOnBoot } from '../../src/application/reconcile-on-boot.js';
import { sweepMeetings } from '../../src/application/sweep-meetings.js';
import { startGateway } from './gateway.js';
import { NOW, startGroupsKeyStub, type GroupsKeyStub } from './groups-key-stub.js';
import { startMeetDb } from './harness.js';

let stub: GroupsKeyStub;
let h: Awaited<ReturnType<typeof startMeetDb>>;
let gw: Awaited<ReturnType<typeof startGateway>>;
beforeAll(async () => {
  stub = await startGroupsKeyStub();
  h = await startMeetDb('meet_lifecycle');
  gw = await startGateway(stub, h);
});
afterAll(async () => {
  await gw.stop();
  await stub.stop();
  await h.stop();
});

const later = new Date(NOW.getTime() + 61 * 60_000);
const ended = (occ: string) =>
  h.db.$queryRawUnsafe<Array<{ n: number }>>(
    `select count(*)::int as n from kit.outbox_event where subject = $1 and type = 'meet.meeting.ended.v1'`,
    occ,
  );

test('sweeper ends a meeting past its end time once (time_up event), with or without a live room', async () => {
  const f = await gw.open({ sub: 'sf', name: 'Host', role: 'facilitator', occ: 'o-live' });
  expect(f.reply.ok).toBe(true);
  await gw.deps.meetings.ensure({
    userId: 'x',
    name: 'x',
    role: 'participant',
    occurrenceId: 'o-idle',
    groupId: 'grp-1',
    starts: NOW,
    ends: new Date(NOW.getTime() + 60_000),
    hosted: true,
    capacity: 8,
  });
  await sweepMeetings(gw.deps, later);
  await sweepMeetings(gw.deps, later);
  expect((await f.c.next('terminal')).data).toEqual({ reason: 'time_up' });
  expect((await f.c.closed).code).toBe(4410);
  for (const occ of ['o-live', 'o-idle']) {
    expect((await ended(occ))[0]?.n).toBe(1);
    expect((await gw.deps.meetings.get(occ))?.endReason).toBe('time_up');
  }
  expect(gw.deps.registry.get('o-live')).toBeUndefined();
});

test('boot reconcile closes rows left open by a killed process with restart', async () => {
  const f = await gw.open({ sub: 'sk', name: 'Host', role: 'facilitator', occ: 'o-kill' });
  expect(f.reply.ok).toBe(true);
  expect(await reconcileOnBoot(gw.deps, NOW)).toBeGreaterThanOrEqual(1);
  const rows = await h.db.$queryRawUnsafe<Array<{ left_reason: string }>>(
    `select left_reason::text from attendance where user_id = 'sk'`,
  );
  expect(rows.map((r) => r.left_reason)).toEqual(['restart']);
});
