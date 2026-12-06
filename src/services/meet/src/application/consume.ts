import { requireAdmitted } from './ready.js';
import type { Conn } from './deps.js';
import { MeetError } from './ports.js';

export async function resumeConsumer(
  conn: Conn,
  data: { consumerId: string },
): Promise<Record<string, never>> {
  const { room, peerId } = requireAdmitted(conn);
  if (!(await room.resumeConsumer(peerId, data.consumerId))) throw new MeetError('meet.not_found');
  return {};
}
