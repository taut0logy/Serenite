import { canModerate } from '../domain/admission.js';
import type { Conn, MeetDeps } from './deps.js';
import { removeNow } from './depart.js';
import type { LiveRoom } from './live-room.js';
import { MeetError } from './ports.js';
import { requirePeer } from './ready.js';

type Done = Record<string, never>;

function target(conn: Conn, peerId: string): { room: LiveRoom; actor: string } {
  const { room, peerId: actor } = requirePeer(conn);
  if (!canModerate(room.state, actor, 'mute')) throw new MeetError('meet.forbidden');
  if (!room.state.peers.has(peerId)) throw new MeetError('meet.not_found');
  return { room, actor };
}

export async function mute(
  conn: Conn,
  data: { peerId: string; kind: 'mic' | 'cam' },
): Promise<Done> {
  const { room } = target(conn, data.peerId);
  await room.serial(async () => {
    if (!room.state.peers.has(data.peerId)) return;
    const rec = [...room.producers.values()].find(
      (p) => p.peerId === data.peerId && p.source === data.kind && !p.paused,
    );
    if (!rec) return;
    await room.sfu.setProducerPaused(rec.id, true);
    rec.paused = true;
    room.patchPeer(data.peerId, { [data.kind]: false });
    room.notify({ notice: 'muted', data: { kind: data.kind } }, [data.peerId]);
    room.notify({ notice: 'producer.paused', data: { producerId: rec.id } });
    room.notify({ notice: 'peer.updated', data: room.selfView(data.peerId) });
  });
  return {};
}

export function askUnmute(conn: Conn, data: { peerId: string }): Done {
  const { room } = target(conn, data.peerId);
  room.notify({ notice: 'unmute.asked', data: {} }, [data.peerId]);
  return {};
}

export async function remove(
  deps: MeetDeps,
  conn: Conn,
  data: { peerId: string },
  now: Date,
): Promise<Done> {
  const { room, actor } = target(conn, data.peerId);
  if (actor === data.peerId) throw new MeetError('meet.forbidden');
  await room.serial(async () => {
    if (!room.state.peers.has(data.peerId)) return;
    const userId = room.state.peers.get(data.peerId)?.userId;
    if (userId) room.denied.add(userId);
    room.terminate(data.peerId, 'removed');
    await removeNow(deps, room, data.peerId, 'removed', now);
  });
  return {};
}
