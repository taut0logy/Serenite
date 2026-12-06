import type { TerminalReason } from '@serenite/contracts';
import { dropPeer, removePeer } from '../domain/room-state.js';
import type { Conn, MeetDeps } from './deps.js';
import { peerView, type LiveRoom } from './live-room.js';
import { MeetError, type LeftReason } from './ports.js';

const RETRIES = 3;

async function closeWithRetry(fn: () => Promise<boolean>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await fn();
      return;
    } catch (err) {
      if (attempt >= RETRIES) throw err;
      await new Promise((r) => setTimeout(r, 50 * attempt));
    }
  }
}

export async function removeNow(
  deps: MeetDeps,
  room: LiveRoom,
  peerId: string,
  reason: LeftReason,
  now: Date,
): Promise<void> {
  const wasAdmitted = room.state.peers.has(peerId);
  if (!wasAdmitted && !room.state.waiting.has(peerId)) return;
  const x = room.extras.get(peerId);
  x?.cancelGrace?.();
  const attendanceId = x?.attendanceId;
  let failure: unknown;
  try {
    const closed = await room.closeMedia(peerId);
    room.state = removePeer(room.state, peerId, now);
    room.channels.delete(peerId);
    room.extras.delete(peerId);
    for (const producerId of closed)
      room.notify({ notice: 'producer.closed', data: { producerId } });
    if (wasAdmitted) room.notify({ notice: 'peer.left', data: { peerId } });
    else room.broadcastWaiting();
    if (room.state.peers.size === 0 && room.state.waiting.size === 0) {
      await deps.registry.close(room.state.occurrenceId, 'ended');
    }
  } catch (err) {
    failure = err;
  }
  try {
    if (attendanceId) {
      await closeWithRetry(() => deps.attendance.close(attendanceId, now, reason, []));
    }
  } catch (err) {
    failure ??= err;
  }
  if (failure) throw failure instanceof Error ? failure : new Error('removal failed');
}

export const replaceNow = async (
  deps: MeetDeps,
  room: LiveRoom,
  peerId: string,
  now: Date,
): Promise<void> => {
  const ch = room.channels.get(peerId);
  const attendanceReason = room.state.peers.has(peerId) ? 'replaced' : 'left';
  await removeNow(deps, room, peerId, attendanceReason, now);
  ch?.send({ notice: 'terminal', data: { reason: 'replaced' } });
  ch?.close(4409, 'replaced');
};

export const depart = (
  deps: MeetDeps,
  room: LiveRoom,
  peerId: string,
  reason: LeftReason,
  now: Date,
): Promise<void> => room.serial(() => removeNow(deps, room, peerId, reason, now));

export const leave = async (
  deps: MeetDeps,
  conn: Conn,
  now: Date,
): Promise<Record<string, never>> => {
  if (!conn.ref) throw new MeetError('meet.not_admitted');
  await depart(deps, conn.ref.room, conn.ref.peerId, 'left', now);
  return {};
};

export function disconnect(deps: MeetDeps, conn: Conn, now: Date): Promise<void> {
  const ref = conn.ref;
  if (!ref) return Promise.resolve();
  const { room, peerId } = ref;
  return room.serial(async () => {
    if (room.channels.get(peerId) !== conn.channel) return;
    room.channels.delete(peerId);
    if (room.state.waiting.has(peerId)) return removeNow(deps, room, peerId, 'disconnected', now);
    const peer = room.state.peers.get(peerId);
    if (!peer?.connected) return;
    const closed = await room.closeMedia(peerId);
    room.state = dropPeer(room.state, peerId, now);
    room.patchPeer(peerId, { mic: false, cam: false, sharing: false });
    for (const producerId of closed)
      room.notify({ notice: 'producer.closed', data: { producerId } });
    const dropped = room.state.peers.get(peerId);
    if (dropped) room.notify({ notice: 'peer.updated', data: peerView(dropped) });
    const x = room.extras.get(peerId);
    if (x) {
      const gen = {};
      x.graceGen = gen;
      x.cancelGrace = deps.timers.after(deps.graceMs, () => {
        void room
          .serial(async () => {
            const stale = room.extras.get(peerId)?.graceGen !== gen;
            if (stale || room.state.peers.get(peerId)?.connected !== false) return;
            await removeNow(deps, room, peerId, 'disconnected', deps.clock());
          })
          .catch(() => undefined);
      });
    }
  });
}

export async function endRoom(
  deps: MeetDeps,
  room: LiveRoom,
  terminal: TerminalReason,
  left: LeftReason,
  now: Date,
): Promise<void> {
  await room.serial(async () => {
    try {
      for (const x of room.extras.values()) {
        x.cancelGrace?.();
        if (x.attendanceId) await deps.attendance.close(x.attendanceId, now, left, []);
      }
    } finally {
      await deps.registry.close(room.state.occurrenceId, terminal);
    }
  });
}
