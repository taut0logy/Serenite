import { requireAdmitted } from './ready.js';
import type { Conn } from './deps.js';
import { MeetError, type MediaSource, type SfuParams } from './ports.js';

const FLAG = { mic: 'mic', cam: 'cam', screen: 'sharing' } as const;
const KIND = { mic: 'audio', cam: 'video', screen: 'video' } as const;

type ProduceData = {
  transportId: string;
  kind: 'audio' | 'video';
  rtpParameters: SfuParams;
  source: MediaSource;
};

export const produce = (conn: Conn, data: ProduceData): Promise<{ producerId: string }> =>
  requireAdmitted(conn).room.serial(() => produceNow(conn, data));

async function produceNow(conn: Conn, data: ProduceData): Promise<{ producerId: string }> {
  const { room, peerId } = requireAdmitted(conn);
  const peer = room.state.peers.get(peerId);
  const x = room.extras.get(peerId);
  if (!peer || !x) throw new MeetError('meet.not_admitted');
  if (x.transports.get(data.transportId) !== 'send') throw new MeetError('meet.not_found');
  if (KIND[data.source] !== data.kind) throw new MeetError('meet.validation');
  if (data.source === 'screen' && peer.role !== 'facilitator')
    throw new MeetError('meet.forbidden');
  const mine = [...x.producers].some((id) => room.producers.get(id)?.source === data.source);
  if (mine) throw new MeetError('meet.duplicate_source');
  const shared = [...room.producers.values()].some((p) => p.source === 'screen');
  if (data.source === 'screen' && shared) throw new MeetError('meet.screen_share_busy');
  const id = await room.sfu.produce(
    peerId,
    data.transportId,
    data.kind,
    data.rtpParameters,
    data.source,
  );
  const rec = { id, peerId, kind: data.kind, source: data.source, paused: false };
  room.producers.set(id, rec);
  x.producers.add(id);
  room.patchPeer(peerId, { [FLAG[data.source]]: true });
  room.notify({ notice: 'peer.updated', data: room.selfView(peerId) });
  room.notify({ notice: 'producer.new', data: rec });
  room.refreshSoon();
  return { producerId: id };
}

const owned = (conn: Conn, producerId: string) => {
  const { room, peerId } = requireAdmitted(conn);
  const rec = room.producers.get(producerId);
  if (rec?.peerId !== peerId) throw new MeetError('meet.not_found');
  return { room, peerId, rec };
};

export async function setProducerPaused(
  conn: Conn,
  data: { producerId: string },
  paused: boolean,
): Promise<Record<string, never>> {
  const { room, peerId, rec } = owned(conn, data.producerId);
  await room.sfu.setProducerPaused(rec.id, paused);
  rec.paused = paused;
  if (rec.source !== 'screen') room.patchPeer(peerId, { [FLAG[rec.source]]: !paused });
  else room.bump();
  room.notify({
    notice: paused ? 'producer.paused' : 'producer.resumed',
    data: { producerId: rec.id },
  });
  room.notify({ notice: 'peer.updated', data: room.selfView(peerId) });
  return {};
}

export async function closeProducer(
  conn: Conn,
  data: { producerId: string },
): Promise<Record<string, never>> {
  const { room, peerId, rec } = owned(conn, data.producerId);
  await room.sfu.closeProducer(rec.id);
  room.producers.delete(rec.id);
  room.extras.get(peerId)?.producers.delete(rec.id);
  room.patchPeer(peerId, { [FLAG[rec.source]]: false });
  room.notify({ notice: 'producer.closed', data: { producerId: rec.id } });
  room.notify({ notice: 'peer.updated', data: room.selfView(peerId) });
  return {};
}
