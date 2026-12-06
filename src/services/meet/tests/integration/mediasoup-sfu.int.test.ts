import { createServer } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { SfuRoom } from '../../src/application/ports.js';
import { createMediasoupSfu, type MediasoupSfu } from '../../src/infrastructure/mediasoup-sfu.js';

const freeBase = async (): Promise<number> => {
  for (;;) {
    const base = 41000 + Math.floor(Math.random() * 15000);
    const ok = await Promise.all([base, base + 1].map(isFree));
    if (ok.every(Boolean)) return base;
  }
};
const isFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const s = createServer();
    s.once('error', () => resolve(false));
    s.listen(port, () => s.close(() => resolve(true)));
  });

const opus = {
  codecs: [
    { mimeType: 'audio/opus', payloadType: 111, clockRate: 48000, channels: 2, parameters: {} },
  ],
  encodings: [{ ssrc: 11111111 }],
};

let sfu: MediasoupSfu;
beforeAll(async () => {
  sfu = await createMediasoupSfu({
    workers: 2,
    rtcPortBase: await freeBase(),
    announcedAddress: '127.0.0.1',
    logLevel: 'warn',
  });
});
afterAll(async () => sfu.close());

test('rtpCapabilities include opus and VP8; stats count rooms and workers', async () => {
  const a = await sfu.openRoom('caps');
  const codecs = (a.rtpCapabilities['codecs'] as Array<{ mimeType: string }>).map(
    (c) => c.mimeType,
  );
  expect(codecs).toEqual(expect.arrayContaining(['audio/opus', 'video/VP8']));
  expect(await sfu.stats()).toMatchObject({ workers: 2, rooms: 1 });
  await a.close();
  expect((await sfu.stats()).rooms).toBe(0);
});

test('produce on a send transport, consume on a recv transport paused first; producer close notifies the consumer; closePeer frees transports', async () => {
  const room = await sfu.openRoom('media');
  const closed: Array<[string, string]> = [];
  room.onConsumerClosed((p, c) => closed.push([p, c]));
  const send = await room.createTransport('a', 'send');
  const recv = await room.createTransport('b', 'recv');
  expect(send['iceCandidates']).toBeTruthy();
  const pid = await room.produce('a', send.id, 'audio', opus, 'mic');
  const consumer = await room.consume('b', pid, room.rtpCapabilities);
  expect(consumer).toMatchObject({ producerId: pid, kind: 'audio' });
  await room.setConsumerPaused(consumer!.id, false);
  await room.consume('a', pid, room.rtpCapabilities).then((c) => expect(c).toBeNull());
  expect(await room.consume('b', 'missing', room.rtpCapabilities)).toBeNull();
  await room.closeProducer(pid);
  await new Promise((r) => setTimeout(r, 100));
  expect(closed).toEqual([['b', consumer!.id]]);
  await room.closePeer('a');
  await room.closePeer('b');
  await expect(room.connectTransport('b', recv.id, {})).rejects.toThrow();
  await room.close();
});

test('killing a worker fires onRoomLost for its rooms; readiness goes false when none is left', async () => {
  const lostIds: string[] = [];
  sfu.onRoomLost((id) => lostIds.push(id));
  const rooms: SfuRoom[] = [await sfu.openRoom('x'), await sfu.openRoom('y')];
  expect(rooms).toHaveLength(2);
  const [first, second] = sfu.workerPids();
  process.kill(first!);
  await expect.poll(() => lostIds.length).toBe(1);
  expect(sfu.ready()).toBe(true);
  expect((await sfu.stats()).workers).toBe(1);
  process.kill(second!);
  await expect.poll(() => sfu.ready()).toBe(false);
  expect([...lostIds].sort()).toEqual(['x', 'y']);
});
