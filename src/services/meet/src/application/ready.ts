import type { Conn } from './deps.js';
import { MeetError, type SfuParams } from './ports.js';

export const requireRef = (conn: Conn): NonNullable<Conn['ref']> => {
  if (!conn.ref) throw new MeetError('meet.not_admitted');
  return conn.ref;
};

export const requireAdmitted = (conn: Conn): NonNullable<Conn['ref']> => {
  const ref = requireRef(conn);
  if (!ref.room.state.peers.get(ref.peerId)?.connected) throw new MeetError('meet.not_admitted');
  return ref;
};

export function ready(conn: Conn, data: { rtpCapabilities: SfuParams }): Record<string, never> {
  const { room, peerId } = requireRef(conn);
  const x = room.extras.get(peerId);
  if (x) x.rtp = data.rtpCapabilities;
  if (room.state.peers.has(peerId)) room.refreshSoon(peerId);
  return {};
}
