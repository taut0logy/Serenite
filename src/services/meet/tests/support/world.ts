import type { HelloReply, ServerNotice, ServerReply } from '@serenite/contracts';
import { createKeyedLock } from '../../src/application/keyed-lock.js';
import { createRoomRegistry } from '../../src/application/room-registry.js';
import type { Conn, MeetDeps } from '../../src/application/deps.js';
import { connect, type HelloData } from '../../src/application/connect.js';
import {
  MeetError,
  type Admission,
  type AttendanceStore,
  type JtiLedger,
  type LeftReason,
  type Meeting,
  type MeetingStore,
  type PeerChannel,
  type SessionPasses,
} from '../../src/application/ports.js';
import { FakeSfu } from './fake-sfu.js';

export const T0 = new Date('2026-12-07T18:00:00Z');
export const minutes = (n: number): Date => new Date(T0.getTime() + n * 60_000);

export const admission = (over: Partial<Admission> = {}): Admission => ({
  userId: 'u1',
  name: 'Ayesha',
  role: 'participant',
  occurrenceId: 'occ-1',
  groupId: 'grp-1',
  starts: T0,
  ends: minutes(60),
  hosted: true,
  capacity: 8,
  ...over,
});

interface Row {
  id: string;
  userId: string;
  occurrenceId: string;
  reason: LeftReason | null;
}

export class FakeChannel implements PeerChannel {
  readonly sent: Array<ServerReply | ServerNotice> = [];
  closed: { code: number; reason: string } | null = null;
  dead = false;
  isOpen(): boolean {
    return !this.dead;
  }
  send(m: ServerReply | ServerNotice): void {
    this.sent.push(m);
  }
  close(code: number, reason: string): void {
    this.closed = { code, reason };
  }
  notices(name: string): ServerNotice[] {
    return this.sent.filter((m): m is ServerNotice => 'notice' in m && m.notice === name);
  }
  last(name: string): ServerNotice | undefined {
    return this.notices(name).at(-1);
  }
}

export function makeWorld(now: () => Date = () => T0) {
  const sfu = new FakeSfu();
  const tokens = new Map<string, Admission & { jti: string; expiresAt: Date }>();
  const consumed = new Set<string>();
  const rows: Row[] = [];
  const blocked = new Map<string, Date>();
  const meetings = new Map<string, Meeting>();
  const passes = new Map<string, Admission>();
  const timers: Array<{ ms: number; fn: () => void; live: boolean }> = [];
  let seq = 0;
  const faults = { closeFails: false, ensureFails: false, passFails: false };

  const ledger: JtiLedger = {
    consume: (jti) => Promise.resolve(!consumed.has(jti) && !!consumed.add(jti)),
    release: (jti) => Promise.resolve(void consumed.delete(jti)),
    prune: () => Promise.resolve(0),
  };
  const meetingStore: MeetingStore = {
    ensure(a) {
      if (faults.ensureFails) return Promise.reject(new Error('db down'));
      const m: Meeting = meetings.get(a.occurrenceId) ?? {
        occurrenceId: a.occurrenceId,
        groupId: a.groupId,
        startsAt: a.starts,
        endsAt: a.ends,
        hosted: a.hosted,
        startedAt: null,
        endedAt: null,
        endReason: null,
        version: 0,
      };
      meetings.set(a.occurrenceId, m);
      return Promise.resolve(m);
    },
    get: (id) => Promise.resolve(meetings.get(id) ?? null),
    markStarted(id, at) {
      const m = meetings.get(id);
      if (m && !m.startedAt) meetings.set(id, { ...m, startedAt: at, version: m.version + 1 });
      return Promise.resolve();
    },
    markEnded(id, at, reason) {
      const m = meetings.get(id);
      if (m) meetings.set(id, { ...m, endedAt: at, endReason: reason });
      return Promise.resolve();
    },
    due: () => Promise.resolve([]),
  };
  const attendance: AttendanceStore = {
    open(a) {
      if (rows.some((r) => r.userId === a.userId && r.reason === null)) {
        return Promise.reject(new MeetError('meet.already_in_meeting'));
      }
      const id = `att-${++seq}`;
      rows.push({ id, userId: a.userId, occurrenceId: a.occurrenceId, reason: null });
      return Promise.resolve(id);
    },
    close(id, _at, reason) {
      if (faults.closeFails) return Promise.reject(new Error('db down'));
      const r = rows.find((x) => x.id === id && x.reason === null);
      if (r) r.reason = reason;
      return Promise.resolve(!!r);
    },
    lastReason(userId, occ) {
      const r = rows.filter((x) => x.userId === userId && x.occurrenceId === occ).at(-1);
      return Promise.resolve(r ? r.reason : 'none');
    },
    closeOpenOf(userId, _at, reason) {
      const open = rows.filter((r) => r.userId === userId && r.reason === null);
      for (const r of open) r.reason = reason;
      return Promise.resolve(open.length);
    },
    revoke(userId, _groupId, _reason, at) {
      blocked.set(userId, at);
      return Promise.resolve();
    },
    isBlocked: (userId, _groupId, since) => {
      const at = blocked.get(userId);
      return Promise.resolve(at !== undefined && (!since || at >= since));
    },
    clearBlock: (userId, before) => {
      if ((blocked.get(userId) ?? before) < before) blocked.delete(userId);
      return Promise.resolve();
    },
    isPurged: () => Promise.resolve(false),
    closeAllOpen: () => Promise.resolve(0),
    purge: () => Promise.resolve(),
  };
  const sessionPasses: SessionPasses = {
    issue(a) {
      if (faults.passFails) return Promise.reject(new Error('sign failed'));
      const p = `pass-${++seq}`;
      passes.set(p, a);
      return Promise.resolve(p);
    },
    verify(p) {
      const a = passes.get(p);
      return a ? Promise.resolve(a) : Promise.reject(new MeetError('meet.session_invalid'));
    },
  };
  const registry = createRoomRegistry(sfu, 'viewport');
  const deps: MeetDeps = {
    verifier: {
      verify(t) {
        const a = tokens.get(t);
        return a ? Promise.resolve(a) : Promise.reject(new MeetError('meet.token_invalid'));
      },
    },
    ledger,
    passes: sessionPasses,
    meetings: meetingStore,
    attendance,
    registry,
    locks: createKeyedLock(),
    timers: {
      after(ms, fn) {
        const t = { ms, fn, live: true };
        timers.push(t);
        return () => void (t.live = false);
      },
    },
    clock: now,
    newId: () => `peer-${++seq}`,
    iceServers: () => [{ urls: ['stun:example.test'] }],
    graceMs: 30_000,
    endWarningMs: 300_000,
    facilitatorAbsenceMs: 120_000,
    log: () => undefined,
  };

  const token = (over: Partial<Admission> = {}, jti = `jti-${++seq}`): string => {
    const t = `tok-${seq++}`;
    tokens.set(t, { ...admission(over), jti, expiresAt: minutes(2) });
    return t;
  };
  const newConn = (): Conn & { channel: FakeChannel } => ({
    channel: new FakeChannel(),
    ref: null,
  });
  const hello = (conn: Conn, data: HelloData): Promise<HelloReply> =>
    connect(deps, conn, data, now());
  const join = async (over: Partial<Admission> = {}) => {
    const conn = newConn();
    const reply = await hello(conn, { joinToken: token(over) });
    return { conn, reply };
  };
  const flush = async (occ = 'occ-1') => {
    await new Promise((r) => setImmediate(r));
    await registry.get(occ)?.lock.run('consumers', () => Promise.resolve());
  };
  return {
    sfu,
    deps,
    rows,
    meetings,
    consumed,
    faults,
    timers,
    registry,
    token,
    newConn,
    hello,
    join,
    flush,
    room: (occ = 'occ-1') => {
      const r = registry.get(occ);
      if (!r) throw new Error('no live room');
      return r;
    },
  };
}
