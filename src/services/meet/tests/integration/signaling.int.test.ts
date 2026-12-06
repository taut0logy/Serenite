/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
import { randomUUID } from 'node:crypto';
import { connect as tcpConnect } from 'node:net';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { createService, type ServiceApp } from '@serenite/service-kit';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createKeyedLock } from '../../src/application/keyed-lock.js';
import { createRoomRegistry } from '../../src/application/room-registry.js';
import type { MeetDeps } from '../../src/application/deps.js';
import type { Sfu } from '../../src/application/ports.js';
import { registerSignaling, type GatewayOptions } from '../../src/http/ws-gateway.js';
import { createJtiLedger } from '../../src/infrastructure/jti-ledger.js';
import { createJwksJoinTokenVerifier } from '../../src/infrastructure/jwks-join-token-verifier.js';
import { createAttendanceStore } from '../../src/infrastructure/prisma-attendance-store.js';
import { createMeetingStore } from '../../src/infrastructure/prisma-meeting-store.js';
import { createMediasoupSfu, type MediasoupSfu } from '../../src/infrastructure/mediasoup-sfu.js';
import { createSessionPasses } from '../../src/infrastructure/session-pass.js';
import { FakeSfu } from '../support/fake-sfu.js';
import { startGroupsKeyStub, NOW, type GroupsKeyStub } from './groups-key-stub.js';
import { startMeetDb } from './harness.js';
import { openClient, type WsClient } from './ws-client.js';

let stub: GroupsKeyStub;
let h: Awaited<ReturnType<typeof startMeetDb>>;
const apps: ServiceApp[] = [];
const clients: WsClient[] = [];
const clock = () => NOW;

async function gateway(
  sfu: Sfu,
  gatewayOpts: GatewayOptions = {},
  override: Partial<MeetDeps> = {},
) {
  const app = await createService({ name: 'meet-test', publicPort: 0, internalPort: 0 });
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
    ...override,
  };
  await registerSignaling(app.public, deps, { helloTimeoutMs: 400, ...gatewayOpts });
  await app.start();
  apps.push(app);
  const port = (app.public.server.address() as AddressInfo).port;
  const port2 = port;
  const connect = async () => {
    const c = await openClient(`ws://127.0.0.1:${port}/v1/meet/ws`);
    clients.push(c);
    return c;
  };
  return { connect, deps, port: port2 };
}

let gw: Awaited<ReturnType<typeof gateway>>;
beforeAll(async () => {
  stub = await startGroupsKeyStub();
  h = await startMeetDb('meet_signaling');
  gw = await gateway(new FakeSfu());
});
afterAll(async () => {
  for (const c of clients) c.socket.close();
  for (const a of apps) await a.stop();
  await stub.stop();
  await h.stop();
});

const join = async (over: Record<string, unknown> = {}) => {
  const c = await gw.connect();
  const reply = await c.request('hello', { joinToken: await stub.mintJoinToken(over) });
  return { c, reply };
};
const fac = (n = 'f1') => ({ sub: n, name: n, role: 'facilitator' });
const occ = (o: string) => ({ occ: o, grp: `g-${o}` });

describe('signaling gateway', () => {
  test('exit: the same join token on a second socket is token_used and closes 4409', async () => {
    const token = await stub.mintJoinToken({ ...occ('o-reuse'), sub: 'r1' });
    const a = await gw.connect();
    expect((await a.request('hello', { joinToken: token })).ok).toBe(true);
    const b = await gw.connect();
    const r = await b.request('hello', { joinToken: token });
    expect(r.error?.code).toBe('meet.token_used');
    expect(await b.closed).toMatchObject({ code: 4409 });
  });

  test('exit: a token from an untrusted key closes 4401 token_invalid', async () => {
    const other = await stub.untrustedSigner();
    const c = await gw.connect();
    const r = await c.request('hello', {
      joinToken: await stub.mintJoinToken(occ('o-key'), other),
    });
    expect(r.error?.code).toBe('meet.token_invalid');
    expect(await c.closed).toMatchObject({ code: 4401 });
  });

  test('no hello within the timeout drops the socket; malformed frames answer meet.validation; a 70 KiB frame closes the socket', async () => {
    const idle = await gw.connect();
    expect(await idle.closed).toMatchObject({ code: 1006 });
    const c = await gw.connect();
    c.sendRaw('not json');
    await expect.poll(() => c.inbox.length).toBe(1);
    expect(c.inbox[0]?.error?.code).toBe('meet.validation');
    expect((await c.request('produce', {})).error?.code).toBe('meet.validation');
    expect((await c.request('room.sync')).error?.code).toBe('meet.not_admitted');
    c.sendRaw(
      JSON.stringify({ id: 9, method: 'hello', data: { joinToken: 'x'.repeat(70 * 1024) } }),
    );
    expect([1006, 1009]).toContain((await c.closed).code);
  });

  test('member waits, facilitator admits, member receives admitted; attendance open event published once', async () => {
    const o = occ('o-admit');
    const f = await join({ ...fac('fa'), ...o });
    expect(f.reply.data).toMatchObject({ state: 'admitted' });
    const m = await join({ sub: 'm1', ...o });
    expect(m.reply.data).toMatchObject({ state: 'waiting', iceServers: [] });
    const list = await f.c.next('waiting.list');
    expect(list.data.waiting).toEqual([{ id: m.reply.data.peerId, name: 'Ayesha' }]);
    expect((await f.c.request('admit', { peerId: m.reply.data.peerId })).ok).toBe(true);
    const admitted = await m.c.next('admitted');
    expect(admitted.data.sessionPass).toBeTruthy();
    expect(admitted.data.iceServers).toHaveLength(1);
    const opens = (await h.events('m1')).filter((e) => e.type === 'meet.attendance.recorded.v1');
    expect(opens).toHaveLength(1);
  });

  test('two facilitator sockets admit the same knocker at once: one ok, one not_found, one attendance row', async () => {
    const o = occ('o-race');
    const f1 = await join({ ...fac('ra'), ...o });
    const f2 = await join({ ...fac('rb'), ...o });
    const k = await join({ sub: 'k1', ...o });
    const id = k.reply.data.peerId;
    const rs = await Promise.all([
      f1.c.request('admit', { peerId: id }),
      f2.c.request('admit', { peerId: id }),
    ]);
    expect(rs.map((r) => (r.ok ? true : r.error?.code)).sort()).toEqual(
      ['meet.not_found', true].sort(),
    );
    const rows = await h.db.attendance.count({ where: { userId: 'k1' } });
    expect(rows).toBe(1);
  });

  test('admitAll with one seat left admits one and leaves the rest waiting', async () => {
    const o = { ...occ('o-all'), capacity: 3 };
    const f = await join({ ...fac('aa'), ...o });
    const ks = [];
    for (const n of ['p1', 'p2', 'p3']) ks.push(await join({ sub: n, ...o }));
    await f.c.request('admit', { peerId: ks[0]?.reply.data.peerId });
    const p4 = await join({ sub: 'p4', ...o });
    await f.c.request('admit', { peerId: ks[1]?.reply.data.peerId });
    expect((await f.c.request('admitAll')).ok).toBe(true);
    const sync = await f.c.request('room.sync');
    expect(sync.data.waiting).toHaveLength(1);
    const roles = (sync.data.peers as Array<{ role: string }>).map((p) => p.role);
    expect(roles.filter((r) => r === 'participant')).toHaveLength(3);
    expect(p4.c.inbox.some((n) => n.notice === 'admitted')).toBe(false);
  });

  test('admitAll by a non-moderator is meet.forbidden', async () => {
    const o = occ('o-forbid');
    const f = await join({ ...fac('fo'), ...o });
    const m = await join({ sub: 'fm', ...o });
    await f.c.request('admit', { peerId: m.reply.data.peerId });
    await m.c.next('admitted');
    expect((await m.c.request('admitAll')).error?.code).toBe('meet.forbidden');
  });

  test('waiting peer calling produce gets not_admitted; chat over the rate limit gets rate_limited then 4429', async () => {
    const o = occ('o-rate');
    const f = await join({ ...fac('xa'), ...o });
    const w = await join({ sub: 'xw', ...o });
    const r = await w.c.request('produce', {
      transportId: 't',
      kind: 'audio',
      rtpParameters: {},
      source: 'mic',
    });
    expect(r.error?.code).toBe('meet.not_admitted');
    const codes: Array<string | undefined> = [];
    for (let i = 0; i < 8; i++)
      codes.push((await f.c.request('chat.send', { text: 'hi' })).error?.code);
    expect(codes.slice(0, 5)).not.toContain('meet.rate_limited');
    expect(codes.slice(5, 7)).toEqual(['meet.rate_limited', 'meet.rate_limited']);
    expect((await f.c.closed).code).toBe(4429);
  });

  test('hello for an ended meeting is meeting_ended', async () => {
    const o = occ('o-ended');
    const store = createMeetingStore(h.db);
    await store.ensure({
      userId: 'e1',
      name: 'E',
      role: 'participant',
      occurrenceId: 'o-ended',
      groupId: 'g-o-ended',
      starts: NOW,
      ends: new Date(NOW.getTime() + 3600_000),
      hosted: true,
      capacity: 8,
    });
    await store.markEnded('o-ended', NOW, 'facilitator', []);
    const c = await gw.connect();
    const r = await c.request('hello', {
      joinToken: await stub.mintJoinToken({ sub: 'e1', ...o }),
    });
    expect(r.error?.code).toBe('meet.meeting_ended');
    expect(await c.closed).toMatchObject({ code: 4410 });
  });

  test('leave closes attendance and the socket', async () => {
    const f = await join({ ...fac('la'), ...occ('o-leave') });
    expect((await f.c.request('leave')).ok).toBe(true);
    expect(await f.c.closed).toMatchObject({ code: 1000 });
    await expect
      .poll(() => h.db.attendance.count({ where: { userId: 'la', leftReason: 'left' } }))
      .toBe(1);
  });
});

describe('pre-auth limits', () => {
  test('a hello that never finishes authenticating is dropped at the deadline', async () => {
    const slow = await gateway(
      new FakeSfu(),
      { helloTimeoutMs: 10_000, authDeadlineMs: 150 },
      { verifier: { verify: () => new Promise(() => undefined) } },
    );
    const c = await slow.connect();
    void c.request('hello', { joinToken: 'x' });
    const t0 = Date.now();
    expect(await c.closed).toMatchObject({ code: 1006 });
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  test('a burst of frames is throttled before parsing and then closes the socket 4429', async () => {
    const c = await gw.connect();
    for (let i = 0; i < 200; i++) c.sendRaw('{"id":1,"method":"room.sync","data":{}}');
    expect(await c.closed).toMatchObject({ code: 4429 });
  });

  test('sockets beyond the pre-auth cap are dropped without holding a slot', async () => {
    const tiny = await gateway(new FakeSfu(), { helloTimeoutMs: 10_000, maxPreAuth: 1 });
    const first = await tiny.connect();
    for (let i = 0; i < 3; i++)
      expect(await (await tiny.connect()).closed).toMatchObject({ code: 1006 });
    first.socket.close();
    await first.closed;
    const next = await tiny.connect();
    void next.request('hello', { joinToken: 'x' });
    expect((await next.closed).code).not.toBe(1006);
  });
});

describe('keep-alive', () => {
  test('pings go out and a socket that never answers is dropped after the silence limit', async () => {
    const quiet = await gateway(new FakeSfu(), {
      helloTimeoutMs: 10_000,
      pingMs: 50,
      silentMs: 200,
    });
    const sock = tcpConnect(quiet.port, '127.0.0.1');
    const chunks: Buffer[] = [];
    sock.on('data', (d: Buffer) => chunks.push(d));
    const lines = [
      'GET /v1/meet/ws HTTP/1.1',
      'Host: x',
      'Upgrade: websocket',
      'Connection: Upgrade',
      'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
      'Sec-WebSocket-Version: 13',
      '',
      '',
    ];
    sock.write(lines.join(String.fromCharCode(13, 10)));
    const t0 = Date.now();
    await new Promise<void>((resolve) => sock.on('close', () => resolve()));
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(Buffer.concat(chunks).includes(Buffer.from([0x89, 0x00]))).toBe(true);
  });
});

describe('with the real mediasoup adapter', () => {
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
        workers: 1,
        rtcPortBase: base,
        announcedAddress: '127.0.0.1',
        logLevel: 'warn',
      });
      break;
    }
  });
  afterAll(async () => sfu.close());

  test('hello, admit, ready, transport.create returns ICE parameters from a real router', async () => {
    const real = await gateway(sfu);
    const open = async (over: Record<string, unknown>) => {
      const c = await real.connect();
      const reply = await c.request('hello', { joinToken: await stub.mintJoinToken(over) });
      return { c, reply };
    };
    const f = await open({ ...fac('ma'), ...occ('o-real') });
    expect(f.reply.data.routerRtpCapabilities.codecs.length).toBeGreaterThan(0);
    expect(
      (await f.c.request('ready', { rtpCapabilities: f.reply.data.routerRtpCapabilities })).ok,
    ).toBe(true);
    const t = await f.c.request('transport.create', { direction: 'send' });
    expect(t.data.iceCandidates.length).toBeGreaterThan(0);
    expect(t.data.dtlsParameters.fingerprints.length).toBeGreaterThan(0);
  });
});
