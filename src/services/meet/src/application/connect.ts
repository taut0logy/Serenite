import { JOIN_TOKEN_TTL_SECONDS, type HelloReply } from '@serenite/contracts';
import {
  arrive,
  next,
  participantCount,
  removePeer,
  seatOf,
  takeover,
} from '../domain/room-state.js';
import { isOver } from '../domain/meeting-clock.js';
import { canResume } from '../domain/seat.js';
import { iceFor, type Conn, type MeetDeps } from './deps.js';
import { depart, replaceNow } from './depart.js';
import { newExtra, type LiveRoom } from './live-room.js';
import { openAttendance } from './open-attendance.js';
import { MeetError, type Admission } from './ports.js';
import { scheduleRoomTimers, watchFacilitator } from './room-timers.js';

export type HelloData = { joinToken: string } | { sessionPass: string };
type Via = 'token' | 'pass';
const RETRY = Symbol('retry');

// The only place that verifies credentials: cheap refusals come first, the jti is burned last.
export async function authorize<R>(
  deps: MeetDeps,
  hello: HelloData,
  now: Date,
  cheap: (a: Admission, via: Via) => void,
  act: (a: Admission, via: Via) => Promise<R>,
  seated: () => boolean = () => false,
): Promise<R> {
  const token = 'joinToken' in hello;
  const verified = token
    ? await deps.verifier.verify(hello.joinToken)
    : { ...(await deps.passes.verify(hello.sessionPass)), jti: '', expiresAt: now };
  const via: Via = token ? 'token' : 'pass';
  const issuedAt = new Date(verified.expiresAt.getTime() - JOIN_TOKEN_TTL_SECONDS * 1000);
  return deps.locks.run(verified.userId, async () => {
    if (await deps.attendance.isPurged(verified.userId)) throw new MeetError('meet.token_invalid');
    if (token && (await deps.attendance.isBlocked(verified.userId, verified.groupId, issuedAt))) {
      throw new MeetError('meet.token_invalid');
    }
    if (isOver(verified.ends, now)) throw new MeetError('meet.meeting_ended');
    const meeting = await deps.meetings.get(verified.occurrenceId);
    if (meeting?.endedAt) throw new MeetError('meet.meeting_ended');
    if (!meeting && !token) throw new MeetError('meet.session_invalid');
    const other = deps.registry.peerOfUser(verified.userId);
    const elsewhere = other && other.room.state.occurrenceId !== verified.occurrenceId;
    if (elsewhere && other.room.channels.has(other.peerId)) {
      throw new MeetError('meet.already_in_meeting');
    }
    cheap(verified, via);
    if (token && !(await deps.ledger.consume(verified.jti, verified.expiresAt))) {
      throw new MeetError('meet.token_used');
    }
    try {
      if (elsewhere) await depart(deps, other.room, other.peerId, 'disconnected', now);
      const out = await act(verified, via);
      if (token) await deps.attendance.clearBlock(verified.userId, issuedAt).catch(() => undefined);
      return out;
    } catch (err) {
      if (token && !seated()) await deps.ledger.release(verified.jti).catch(() => undefined);
      throw err;
    }
  });
}

async function withRoom<R>(
  deps: MeetDeps,
  a: Admission,
  fn: (room: LiveRoom) => Promise<R>,
): Promise<R> {
  for (let i = 0; i < 3; i++) {
    const room = await deps.registry.open(a);
    const out = await room.serial<R | typeof RETRY>(() =>
      deps.registry.get(a.occurrenceId) === room ? fn(room) : Promise.resolve(RETRY),
    );
    if (out !== RETRY) return out;
  }
  throw new MeetError('meet.unavailable');
}

async function ensureStarted(deps: MeetDeps, room: LiveRoom, now: Date): Promise<void> {
  if (room.started) return;
  await deps.meetings.markStarted(room.state.occurrenceId, now, []);
  room.started = true;
}

async function reply(
  deps: MeetDeps,
  room: LiveRoom,
  peerId: string,
  a: Admission,
  state: 'waiting' | 'admitted',
  now: Date,
): Promise<HelloReply> {
  const admitted = state === 'admitted';
  return {
    state,
    peerId,
    routerRtpCapabilities: room.sfu.rtpCapabilities,
    iceServers: admitted ? iceFor(deps, now) : [],
    ...(admitted && {
      sessionPass: await deps.passes.issue(a, now),
      snapshot: room.snapshotFor(peerId),
    }),
  };
}

function attach(deps: MeetDeps, room: LiveRoom, conn: Conn, peerId: string, a: Admission): void {
  room.channels.set(peerId, conn.channel);
  if (!room.extras.has(peerId)) room.extras.set(peerId, newExtra(a));
  conn.ref = { room, peerId };
  watchFacilitator(deps, room);
}

function precheckFull(deps: MeetDeps, a: Admission, now: Date): void {
  const room = deps.registry.get(a.occurrenceId);
  if (!room) return;
  const old = takeover(room.state, a.userId);
  const state = old ? removePeer(room.state, old, now) : room.state;
  const arrival = {
    peerId: 'probe',
    userId: a.userId,
    name: a.name,
    role: a.role,
    capacity: room.state.capacity,
  };
  if ('error' in arrive(state, arrival, now)) throw new MeetError('meet.room_full');
}

export async function connect(
  deps: MeetDeps,
  conn: Conn,
  hello: HelloData,
  now: Date,
): Promise<HelloReply> {
  if (conn.ref) throw new MeetError('meet.validation');
  return authorize(
    deps,
    hello,
    now,
    (a, via) => {
      if (via === 'token') precheckFull(deps, a, now);
    },
    async (a, via) => {
      const meeting = via === 'token' ? await deps.meetings.ensure(a) : null;
      return withRoom(deps, a, (room) => {
        if (meeting) room.ends = meeting.endsAt;
        scheduleRoomTimers(deps, room);
        return via === 'token'
          ? seatToken(deps, room, conn, a, now)
          : seatPass(deps, room, conn, a, now);
      });
    },
    () => conn.ref !== null,
  );
}

async function seatToken(
  deps: MeetDeps,
  room: LiveRoom,
  conn: Conn,
  a: Admission,
  now: Date,
): Promise<HelloReply> {
  room.denied.delete(a.userId);
  const old = takeover(room.state, a.userId);
  if (old) await replaceNow(deps, room, old, now);
  const peerId = deps.newId();
  const { capacity } = room.state;
  const arrival = { peerId, userId: a.userId, name: a.name, role: a.role, capacity };
  const first = arrive(room.state, arrival, now);
  if ('error' in first) throw new MeetError(first.error);
  if (first.outcome === 'waiting') {
    room.state = first.room;
    attach(deps, room, conn, peerId, a);
    room.broadcastWaiting();
    return reply(deps, room, peerId, a, 'waiting', now);
  }
  await ensureStarted(deps, room, now);
  const attendanceId = await openAttendance(deps, a, now);
  const second = arrive(room.state, arrival, now);
  if ('error' in second) {
    await deps.attendance.close(attendanceId, now, 'left', []);
    throw new MeetError(second.error);
  }
  room.state = second.room;
  attach(deps, room, conn, peerId, a);
  const x = room.extras.get(peerId);
  if (x) x.attendanceId = attendanceId;
  announce(room, peerId);
  return reply(deps, room, peerId, a, 'admitted', now);
}

function announce(room: LiveRoom, peerId: string): void {
  const peer = room.state.peers.get(peerId);
  if (!peer) return;
  const others = room.admittedIds().filter((id) => id !== peerId);
  room.notify({ notice: 'peer.joined', data: room.selfView(peerId) }, others);
  room.broadcastWaiting(peerId);
}

async function seatPass(
  deps: MeetDeps,
  room: LiveRoom,
  conn: Conn,
  a: Admission,
  now: Date,
): Promise<HelloReply> {
  if (await deps.attendance.isBlocked(a.userId, a.groupId, null)) {
    throw new MeetError('meet.session_invalid');
  }
  const existing = takeover(room.state, a.userId);
  const held = existing ? room.state.peers.get(existing) : undefined;
  if (room.denied.has(a.userId) || (existing && !held)) throw new MeetError('meet.session_invalid');
  if (existing && held && !held.connected) {
    room.extras.get(existing)?.cancelGrace?.();
    const x = room.extras.get(existing);
    if (x) {
      x.cancelGrace = null;
      x.graceGen = null;
    }
    room.state = next(room.state, {
      peers: new Map(room.state.peers).set(existing, { ...held, connected: true }),
      facilitatorAbsentSince:
        held.role === 'facilitator' ? null : room.state.facilitatorAbsentSince,
    });
    attach(deps, room, conn, existing, a);
    room.notify(
      { notice: 'peer.updated', data: room.selfView(existing) },
      room.admittedIds().filter((id) => id !== existing),
    );
    return reply(deps, room, existing, a, 'admitted', now);
  }
  if (existing) await replaceNow(deps, room, existing, now);
  const last = await deps.attendance.lastReason(a.userId, a.occurrenceId);
  if (!canResume(last)) throw new MeetError('meet.session_invalid');
  if (a.role === 'participant' && participantCount(room.state) >= room.state.capacity) {
    throw new MeetError('meet.room_full');
  }
  await ensureStarted(deps, room, now);
  const attendanceId = await openAttendance(deps, a, now);
  const peerId = deps.newId();
  room.state = next(room.state, {
    peers: new Map(room.state.peers).set(peerId, seatOf({ peerId, ...a }, a.role, now)),
    facilitatorAbsentSince: a.role === 'facilitator' ? null : room.state.facilitatorAbsentSince,
  });
  attach(deps, room, conn, peerId, a);
  const x = room.extras.get(peerId);
  if (x) x.attendanceId = attendanceId;
  announce(room, peerId);
  return reply(deps, room, peerId, a, 'admitted', now);
}
