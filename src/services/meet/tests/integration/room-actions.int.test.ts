/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { createLogger, createService, type ServiceApp } from '@serenite/service-kit';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { MeetDeps } from '../../src/application/deps.js';
import { watchRoomLoss } from '../../src/application/end-meeting.js';
import { createKeyedLock } from '../../src/application/keyed-lock.js';
import { createRoomRegistry } from '../../src/application/room-registry.js';
import type { Sfu } from '../../src/application/ports.js';
import { registerSignaling } from '../../src/http/ws-gateway.js';
import { createJtiLedger } from '../../src/infrastructure/jti-ledger.js';
import { createJwksJoinTokenVerifier } from '../../src/infrastructure/jwks-join-token-verifier.js';
import { createMediasoupSfu, type MediasoupSfu } from '../../src/infrastructure/mediasoup-sfu.js';
import { createAttendanceStore } from '../../src/infrastructure/prisma-attendance-store.js';
import { createMeetingStore } from '../../src/infrastructure/prisma-meeting-store.js';
import { createSessionPasses } from '../../src/infrastructure/session-pass.js';
import { FakeSfu } from '../support/fake-sfu.js';
import { NOW, startGroupsKeyStub, type GroupsKeyStub } from './groups-key-stub.js';
import { startMeetDb } from './harness.js';
import { openClient, type WsClient } from './ws-client.js';

let stub: GroupsKeyStub;
let h: Awaited<ReturnType<typeof startMeetDb>>;
const apps: ServiceApp[] = [];
const clients: WsClient[] = [];
const logLines: string[] = [];
const clock = () => NOW;

async function gateway(sfu: Sfu) {
  const logger = createLogger({
    service: 'meet-test',
    level: 'debug',
    destination: { write: (line: string) => void logLines.push(line) },
  });
  const app = await createService({ name: 'meet-test', publicPort: 0, internalPort: 0, logger });
  const deps: MeetDeps = {
    verifier: createJwksJoinTokenVerifier({ jwksUrl: stub.url(), clock, cooldownMs: 0 }),
    ledger: createJtiLedger(h.db),
    passes: createSessionPasses(new Uint8Array(32).fill(7), clock),
    meetings: createMeetingStore(h.db),
    attendance: createAttendanceStore(h.db),
    registry: createRoomRegistry(sfu, 'viewport'),
    locks: createKeyedLock(),
    timers: {
      after: (ms, fn) => {
        const t = setTimeout(fn, ms);
        t.unref();
        return () => clearTimeout(t);
      },
    },
    clock,
    newId: randomUUID,
    iceServers: () => [{ urls: ['stun:127.0.0.1:3478'] }],
    graceMs: 30_000,
    endWarningMs: 300_000,
    facilitatorAbsenceMs: 120_000,
    log: () => undefined,
  };
  watchRoomLoss(deps, sfu);
  await registerSignaling(app.public, deps, { helloTimeoutMs: 400 });
  await app.start();
  apps.push(app);
  const port = (app.public.server.address() as AddressInfo).port;
  const open = async (over: Record<string, unknown>) => {
    const c = await openClient(`ws://127.0.0.1:${port}/v1/meet/ws`);
    clients.push(c);
    const reply = await c.request('hello', { joinToken: await stub.mintJoinToken(over) });
    return { c, reply };
  };
  const resume = async (sessionPass: string) => {
    const c = await openClient(`ws://127.0.0.1:${port}/v1/meet/ws`);
    clients.push(c);
    return { c, reply: await c.request('hello', { sessionPass }) };
  };
  return { deps, open, resume };
}

let gw: Awaited<ReturnType<typeof gateway>>;
beforeAll(async () => {
  stub = await startGroupsKeyStub();
  h = await startMeetDb('meet_actions');
  gw = await gateway(new FakeSfu());
});
afterAll(async () => {
  for (const c of clients) c.socket.close();
  for (const a of apps) await a.stop();
  await stub.stop();
  await h.stop();
});

const fac = (n: string, o: string) => ({
  sub: n,
  name: n,
  role: 'facilitator',
  occ: o,
  grp: `g-${o}`,
});
const member = (n: string, o: string) => ({ sub: n, name: n, occ: o, grp: `g-${o}` });
const admitted = async (f: WsClient, m: Awaited<ReturnType<typeof gw.open>>) => {
  await f.request('admit', { peerId: m.reply.data.peerId });
  return m.c.next('admitted');
};

async function everythingStored(needle: string): Promise<number> {
  const tables = await h.db.$queryRawUnsafe<Array<{ s: string; t: string }>>(
    `select table_schema as s, table_name as t from information_schema.tables
     where table_schema in ('public','kit') and table_type = 'BASE TABLE'`,
  );
  let hits = 0;
  for (const { s, t } of tables) {
    const rows = await h.db.$queryRawUnsafe<Array<{ x: string }>>(
      `select query_to_xml('select * from ${s}.${t}', false, false, '')::text as x`,
    );
    if (rows[0]?.x.includes(needle)) hits++;
  }
  return hits;
}

describe('room actions', () => {
  test('chat reaches every admitted peer and never appears in logs, the database or any outbox row', async () => {
    const o = 'o-chat';
    const secret = 'zq-secret-marker-91';
    const f = await gw.open(fac('ca', o));
    const m1 = await gw.open(member('cm1', o));
    const m2 = await gw.open(member('cm2', o));
    await admitted(f.c, m1);
    await admitted(f.c, m2);
    expect((await m1.c.request('chat.send', { text: secret })).ok).toBe(true);
    for (const c of [f.c, m1.c, m2.c]) {
      expect((await c.next('chat.message')).data.text).toBe(secret);
    }
    const poll = await f.c.request('poll.create', { question: `${secret}?`, options: ['a', 'b'] });
    expect(poll.ok).toBe(true);
    await m1.c.request('reaction.send', { emoji: 'heart' });
    expect((await m2.c.next('reaction')).data).toMatchObject({ emoji: 'heart' });
    await f.c.request('leave');
    await f.c.closed;
    expect(logLines.join('')).not.toContain(secret);
    expect(await everythingStored(secret)).toBe(0);
    expect(await everythingStored(o)).toBeGreaterThan(0);
  });

  test('leave of the last peer closes the room; a new hello reopens it with the same meeting row', async () => {
    const o = 'o-reopen';
    const f = await gw.open(fac('ra', o));
    expect((await f.c.request('leave')).ok).toBe(true);
    await f.c.closed;
    await expect.poll(() => gw.deps.registry.get(o)).toBeUndefined();
    const again = await gw.open(fac('ra', o));
    expect(again.reply.data.state).toBe('admitted');
    expect(await h.db.meeting.count({ where: { occurrenceId: o } })).toBe(1);
  });

  test('end for everyone: all sockets get terminal ended and close 4410; ended event once; attendance closed meeting_ended', async () => {
    const o = 'o-end';
    const f = await gw.open(fac('ea', o));
    const m = await gw.open(member('em', o));
    await admitted(f.c, m);
    expect((await m.c.request('end')).error?.code).toBe('meet.forbidden');
    void f.c.request('end');
    expect((await m.c.next('terminal')).data).toEqual({ reason: 'ended' });
    expect(await m.c.closed).toMatchObject({ code: 4410 });
    expect(await f.c.closed).toMatchObject({ code: 4410 });
    const ended = (await h.events(o)).filter((e) => e.type.includes('meeting.ended'));
    expect(ended).toHaveLength(1);
    await expect
      .poll(() =>
        h.db.attendance.count({ where: { occurrenceId: o, leftReason: 'meeting_ended' } }),
      )
      .toBe(2);
    const late = await gw.open(member('em', o));
    expect(late.reply.error?.code).toBe('meet.meeting_ended');
  });

  test('socket dropped during transport setup resumes with the pass and gets fresh transports', async () => {
    const o = 'o-drop';
    const f = await gw.open(fac('da', o));
    const caps = f.reply.data.routerRtpCapabilities;
    await f.c.request('ready', { rtpCapabilities: caps });
    const first = await f.c.request('transport.create', { direction: 'send' });
    expect(first.ok).toBe(true);
    f.c.socket.close();
    await f.c.closed;
    await expect
      .poll(() => gw.deps.registry.get(o)?.state.peers.get(f.reply.data.peerId)?.connected)
      .toBe(false);
    const back = await gw.resume(f.reply.data.sessionPass);
    expect(back.reply.data.peerId).toBe(f.reply.data.peerId);
    await back.c.request('ready', { rtpCapabilities: caps });
    const second = await back.c.request('transport.create', { direction: 'send' });
    expect(second.ok).toBe(true);
    expect(second.data.transportId).not.toBe(first.data.transportId);
    expect(await h.db.attendance.count({ where: { occurrenceId: o } })).toBe(1);
  });
});

describe('media worker loss', () => {
  let sfu: MediasoupSfu;
  beforeAll(async () => {
    for (;;) {
      const base = 41000 + Math.floor(Math.random() * 15000);
      const free = await Promise.all(
        [base, base + 1].map(
          (p) =>
            new Promise<boolean>((resolve) => {
              const s = createServer();
              s.once('error', () => resolve(false));
              s.listen(p, () => s.close(() => resolve(true)));
            }),
        ),
      );
      if (!free.every(Boolean)) continue;
      sfu = await createMediasoupSfu({
        workers: 2,
        rtcPortBase: base,
        announcedAddress: '127.0.0.1',
        logLevel: 'warn',
      });
      break;
    }
  });
  afterAll(async () => sfu.close());

  test('worker killed mid-room: peers get media_failed and can resume onto a new router', async () => {
    const real = await gateway(sfu);
    const o = 'o-lost';
    const f = await real.open(fac('wa', o));
    const m = await real.open(member('wm', o));
    await f.c.request('admit', { peerId: m.reply.data.peerId });
    const admittedNotice = await m.c.next('admitted');
    process.kill(sfu.workerPids()[0] as number);
    for (const c of [f.c, m.c]) {
      expect((await c.next('terminal')).data).toEqual({ reason: 'media_failed' });
      expect(await c.closed).toMatchObject({ code: 1011 });
    }
    await expect
      .poll(() => h.db.attendance.count({ where: { occurrenceId: o, leftReason: 'media_failed' } }))
      .toBe(2);
    const back = await real.resume(f.reply.data.sessionPass);
    expect(back.reply.data.state).toBe('admitted');
    expect(back.reply.data.routerRtpCapabilities.codecs.length).toBeGreaterThan(0);
    const again = await real.resume(admittedNotice.data.sessionPass);
    expect(again.reply.data.state).toBe('admitted');
    await back.c.request('ready', { rtpCapabilities: back.reply.data.routerRtpCapabilities });
    expect((await back.c.request('transport.create', { direction: 'send' })).ok).toBe(true);
  });
});
