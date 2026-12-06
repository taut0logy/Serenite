import {
  admit as admitPeer,
  admitAll as admitEveryone,
  canModerate,
  deny as denyPeer,
} from '../domain/admission.js';
import { iceFor, type Conn, type MeetDeps } from './deps.js';
import type { LiveRoom } from './live-room.js';
import { openAttendance } from './open-attendance.js';
import { MeetError } from './ports.js';

const moderated = (conn: Conn): { room: LiveRoom; peerId: string } => {
  if (!conn.ref || !conn.ref.room.state.peers.has(conn.ref.peerId)) {
    throw new MeetError('meet.not_admitted');
  }
  return conn.ref;
};

async function seat(
  deps: MeetDeps,
  room: LiveRoom,
  actor: string,
  target: string,
  now: Date,
): Promise<void> {
  const first = admitPeer(room.state, actor, target, now);
  if ('error' in first) throw new MeetError(first.error);
  const x = room.extras.get(target);
  if (!x || !room.channels.get(target)?.isOpen()) throw new MeetError('meet.not_found');
  const sessionPass = await deps.passes.issue(x.admission, now);
  if (!room.started) {
    await deps.meetings.markStarted(room.state.occurrenceId, now, []);
    room.started = true;
  }
  const attendanceId = await openAttendance(deps, x.admission, now);
  const second = admitPeer(room.state, actor, target, now);
  if ('error' in second) {
    await deps.attendance.close(attendanceId, now, 'left', []);
    throw new MeetError(second.error);
  }
  room.state = second.room;
  room.denied.delete(x.admission.userId);
  x.attendanceId = attendanceId;
  const peer = room.snapshotFor(target);
  room.channels.get(target)?.send({
    notice: 'admitted',
    data: { sessionPass, snapshot: peer, iceServers: iceFor(deps, now) },
  });
  const others = room.admittedIds().filter((id) => id !== target);
  room.notify({ notice: 'peer.joined', data: peer.self }, others);
  room.broadcastWaiting(target);
}

export async function admit(
  deps: MeetDeps,
  conn: Conn,
  data: { peerId: string },
  now: Date,
): Promise<Record<string, never>> {
  const { room, peerId } = moderated(conn);
  await room.serial(() => seat(deps, room, peerId, data.peerId, now));
  return {};
}

export async function admitAll(
  deps: MeetDeps,
  conn: Conn,
  now: Date,
): Promise<Record<string, never>> {
  const { room, peerId } = moderated(conn);
  await room.serial(async () => {
    if (!canModerate(room.state, peerId, 'admit')) throw new MeetError('meet.forbidden');
    for (const target of admitEveryone(room.state, peerId, now).admitted) {
      await seat(deps, room, peerId, target, now).catch((err: unknown) => {
        if (!(err instanceof MeetError && err.code === 'meet.not_found')) throw err;
      });
    }
  });
  return {};
}

export async function deny(conn: Conn, data: { peerId: string }): Promise<Record<string, never>> {
  const { room, peerId } = moderated(conn);
  await room.serial(() => {
    const r = denyPeer(room.state, peerId, data.peerId);
    if ('error' in r) throw new MeetError(r.error);
    const userId = room.extras.get(data.peerId)?.admission.userId;
    if (userId) room.denied.add(userId);
    room.state = r.room;
    room.terminate(data.peerId, 'denied');
    room.extras.delete(data.peerId);
    room.broadcastWaiting();
    return Promise.resolve();
  });
  return {};
}
