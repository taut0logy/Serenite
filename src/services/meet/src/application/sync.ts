import type { RoomSnapshot } from '@serenite/contracts';
import { requireAdmitted } from './ready.js';
import type { Conn } from './deps.js';

export const sync = (conn: Conn): RoomSnapshot => {
  const { room, peerId } = requireAdmitted(conn);
  return room.snapshotFor(peerId);
};
