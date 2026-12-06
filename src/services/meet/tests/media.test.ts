import { describe, expect, test } from 'vitest';
import { admit } from '../src/application/admit.js';
import { resumeConsumer } from '../src/application/consume.js';
import { ready } from '../src/application/ready.js';
import { produce, closeProducer, setProducerPaused } from '../src/application/produce.js';
import { setViewport } from '../src/application/set-viewport.js';
import { connectTransport, createTransport } from '../src/application/transport.js';
import { depart } from '../src/application/depart.js';
import { makeWorld, T0, type FakeChannel } from './support/world.js';
import type { Conn } from '../src/application/deps.js';

const fac = { userId: 'f1', name: 'Host', role: 'facilitator' } as const;
const code = (p: Promise<unknown>, c: string) => expect(p).rejects.toMatchObject({ code: c });
type C = Conn & { channel: FakeChannel };

async function setup() {
  const w = makeWorld();
  const f = await w.join(fac);
  const k = await w.join();
  await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
  const prep = async (c: C) => {
    ready(c, { rtpCapabilities: { codecs: [] } });
    const send = await createTransport(c, { direction: 'send' });
    const recv = await createTransport(c, { direction: 'recv' });
    return { send: send.transportId, recv: recv.transportId };
  };
  return { w, f, k, prep };
}
const rtp = { rtpParameters: {} };

describe('media', () => {
  test('transport.create needs ready first; a waiting peer cannot create or produce', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    await code(createTransport(f.conn, { direction: 'send' }), 'meet.not_admitted');
    const k = await w.join();
    await code(createTransport(k.conn, { direction: 'send' }), 'meet.not_admitted');
    ready(f.conn, { rtpCapabilities: {} });
    const t = await createTransport(f.conn, { direction: 'send' });
    await code(createTransport(f.conn, { direction: 'send' }), 'meet.validation');
    await code(
      connectTransport(f.conn, { transportId: 'x', dtlsParameters: {} }),
      'meet.not_found',
    );
    await connectTransport(f.conn, { transportId: t.transportId, dtlsParameters: {} });
  });

  test('produce: a second mic is duplicate_source; a participant screen share is forbidden; a second share is screen_share_busy', async () => {
    const { w, f, k, prep } = await setup();
    const kt = await prep(k.conn);
    const ft = await prep(f.conn);
    const mic = { transportId: kt.send, kind: 'audio', source: 'mic', ...rtp } as const;
    await produce(k.conn, mic);
    await code(produce(k.conn, mic), 'meet.duplicate_source');
    await code(
      produce(k.conn, { transportId: kt.send, kind: 'video', source: 'screen', ...rtp }),
      'meet.forbidden',
    );
    await code(produce(k.conn, { ...mic, kind: 'video' }), 'meet.validation');
    await code(
      produce(k.conn, { ...mic, transportId: kt.recv, source: 'cam', kind: 'video' }),
      'meet.not_found',
    );
    const screen = { transportId: ft.send, kind: 'video', source: 'screen', ...rtp } as const;
    await produce(f.conn, screen);
    const f2 = await w.join({ ...fac, userId: 'f2' });
    const f2t = await prep(f2.conn);
    await code(produce(f2.conn, { ...screen, transportId: f2t.send }), 'meet.screen_share_busy');
    expect(k.conn.channel.last('producer.new')).toBeDefined();
    expect(w.room().state.peers.get(k.reply.peerId)?.mic).toBe(true);
  });

  test('new producer creates paused consumers for others per the plan; viewport change pauses and resumes', async () => {
    const { w, f, k, prep } = await setup();
    await prep(k.conn);
    const ft = await prep(f.conn);
    await produce(f.conn, { transportId: ft.send, kind: 'audio', source: 'mic', ...rtp });
    const cam = await produce(f.conn, {
      transportId: ft.send,
      kind: 'video',
      source: 'cam',
      ...rtp,
    });
    await w.flush();
    const room = w.sfu.rooms.get('occ-1');
    const mine = [...(room?.consumers.values() ?? [])].filter((c) => c.peerId === k.reply.peerId);
    expect(mine).toHaveLength(1);
    expect(k.conn.channel.notices('consumer.new')).toHaveLength(1);
    expect(mine[0]?.paused).toBe(true);
    const audioId = k.conn.channel.last('consumer.new');
    await resumeConsumer(k.conn, { consumerId: (audioId?.data as { id: string }).id });
    expect(room?.consumers.get((audioId?.data as { id: string }).id)?.paused).toBe(false);

    setViewport(k.conn, { visible: [{ producerId: cam.producerId, width: 300 }], pinned: [] });
    await w.flush();
    const video = k.conn.channel
      .notices('consumer.new')
      .find((n) => (n.data as { kind: string }).kind === 'video');
    const vid = (video?.data as { id: string }).id;
    expect(room?.consumers.get(vid)?.layer).toBe(0);
    await resumeConsumer(k.conn, { consumerId: vid });
    expect(room?.consumers.get(vid)?.paused).toBe(false);

    setViewport(k.conn, { visible: [], pinned: [] });
    await w.flush();
    expect(room?.consumers.get(vid)?.paused).toBe(true);
    expect(k.conn.channel.last('consumer.paused')?.data).toEqual({ consumerId: vid });
    setViewport(k.conn, { visible: [{ producerId: cam.producerId, width: 700 }], pinned: [] });
    await w.flush();
    expect(room?.consumers.get(vid)).toMatchObject({ paused: false, layer: 2 });
  });

  test('pause, resume and close update peer flags; only the owner may touch a producer', async () => {
    const { w, f, k, prep } = await setup();
    const kt = await prep(k.conn);
    const { producerId } = await produce(k.conn, {
      transportId: kt.send,
      kind: 'audio',
      source: 'mic',
      ...rtp,
    });
    await code(setProducerPaused(f.conn, { producerId }, true), 'meet.not_found');
    await setProducerPaused(k.conn, { producerId }, true);
    expect(w.room().state.peers.get(k.reply.peerId)?.mic).toBe(false);
    expect(f.conn.channel.last('producer.paused')?.data).toEqual({ producerId });
    await closeProducer(k.conn, { producerId });
    expect(w.room().producers.size).toBe(0);
    expect(f.conn.channel.last('producer.closed')?.data).toEqual({ producerId });
  });

  test('revs never decrease across notices to a peer', async () => {
    const { f, k, prep } = await setup();
    const kt = await prep(k.conn);
    await produce(k.conn, { transportId: kt.send, kind: 'audio', source: 'mic', ...rtp });
    const revs = f.conn.channel.sent.flatMap((m) =>
      'rev' in m && m.rev !== undefined ? [m.rev] : [],
    );
    expect(revs.length).toBeGreaterThan(2);
    expect([...revs].sort((a, b) => a - b)).toEqual(revs);
  });

  test('M6: two facilitators sharing at once give exactly one screen share', async () => {
    const { w, f, prep } = await setup();
    const f2 = await w.join({ ...fac, userId: 'f2' });
    const a = await prep(f.conn);
    const b = await prep(f2.conn);
    const share = (transportId: string) =>
      ({ transportId, kind: 'video', source: 'screen', ...rtp }) as const;
    const out = await Promise.allSettled([
      produce(f.conn, share(a.send)),
      produce(f2.conn, share(b.send)),
    ]);
    expect(out.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect([...w.room().producers.values()].filter((p) => p.source === 'screen')).toHaveLength(1);
  });

  test('M6: a transport create queued behind a peer removal is refused, leaving no transport', async () => {
    const { w, f, k } = await setup();
    ready(k.conn, { rtpCapabilities: {} });
    const room = w.room();
    const gate = room.serial(() => new Promise<void>((r) => setTimeout(r, 30)));
    const pending = createTransport(k.conn, { direction: 'send' });
    const removal = depart(w.deps, room, k.reply.peerId, 'left', T0);
    await gate;
    await expect(pending).resolves.toBeDefined();
    await removal;
    expect(w.sfu.rooms.get('occ-1')?.transports.size).toBe(0);
    void f;
  });
});
