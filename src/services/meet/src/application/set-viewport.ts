import { requireAdmitted } from './ready.js';
import type { Conn } from './deps.js';

export function setViewport(
  conn: Conn,
  data: { visible: Array<{ producerId: string; width: number }>; pinned: string[] },
): Record<string, never> {
  const { room, peerId } = requireAdmitted(conn);
  const x = room.extras.get(peerId);
  if (x) x.viewport = data;
  room.refreshSoon(peerId);
  return {};
}
