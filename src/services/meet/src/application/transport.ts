import { requireAdmitted } from './ready.js';
import type { Conn } from './deps.js';
import { MeetError, type SfuParams } from './ports.js';

const own = (conn: Conn, transportId: string) => {
  const { room, peerId } = requireAdmitted(conn);
  if (!room.extras.get(peerId)?.transports.has(transportId)) throw new MeetError('meet.not_found');
  return { room, peerId };
};

export async function createTransport(conn: Conn, data: { direction: 'send' | 'recv' }) {
  const { room } = requireAdmitted(conn);
  return room.serial(async () => {
    const { peerId } = requireAdmitted(conn);
    const x = room.extras.get(peerId);
    if (!x?.rtp) throw new MeetError('meet.not_admitted');
    if ([...x.transports.values()].includes(data.direction)) throw new MeetError('meet.validation');
    const t = await room.sfu.createTransport(peerId, data.direction);
    x.transports.set(t.id, data.direction);
    if (data.direction === 'recv') room.refreshSoon(peerId);
    return {
      transportId: t.id,
      iceParameters: t['iceParameters'] as SfuParams,
      iceCandidates: t['iceCandidates'] as SfuParams[],
      dtlsParameters: t['dtlsParameters'] as SfuParams,
    };
  });
}

export async function connectTransport(
  conn: Conn,
  data: { transportId: string; dtlsParameters: SfuParams },
): Promise<Record<string, never>> {
  const { room, peerId } = own(conn, data.transportId);
  await room.sfu.connectTransport(peerId, data.transportId, data.dtlsParameters);
  return {};
}

export async function restartIce(conn: Conn, data: { transportId: string }) {
  const { room, peerId } = own(conn, data.transportId);
  return { iceParameters: await room.sfu.restartIce(peerId, data.transportId) };
}
