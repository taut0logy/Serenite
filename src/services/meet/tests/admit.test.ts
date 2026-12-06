import { describe, expect, test } from 'vitest';
import { admit, admitAll, deny } from '../src/application/admit.js';
import { makeWorld, T0 } from './support/world.js';

const fac = { userId: 'f1', name: 'Host', role: 'facilitator' } as const;
const code = (p: Promise<unknown>, c: string) => expect(p).rejects.toMatchObject({ code: c });

describe('admit and deny', () => {
  test('admit sends admitted with a pass to the knocker and an updated waiting list to the facilitator', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
    const msg = k.conn.channel.last('admitted');
    expect(msg?.data).toMatchObject({
      sessionPass: expect.stringMatching(/./) as unknown,
      snapshot: { self: { id: k.reply.peerId }, waiting: [] },
      iceServers: [{ urls: ['stun:example.test'] }],
    });
    expect(f.conn.channel.last('waiting.list')?.data).toEqual({ waiting: [] });
    expect(f.conn.channel.last('peer.joined')?.data).toMatchObject({ id: k.reply.peerId });
    expect(w.rows.filter((r) => r.userId === 'u1')).toHaveLength(1);
  });

  test('admit by a participant of a hosted room and admitAll by a non-moderator are forbidden', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const a = await w.join();
    const b = await w.join({ userId: 'u2' });
    await admit(w.deps, f.conn, { peerId: a.reply.peerId }, T0);
    await code(admit(w.deps, a.conn, { peerId: b.reply.peerId }, T0), 'meet.forbidden');
    await code(admitAll(w.deps, a.conn, T0), 'meet.forbidden');
    await code(admit(w.deps, b.conn, { peerId: b.reply.peerId }, T0), 'meet.not_admitted');
    expect(w.room().state.waiting.size).toBe(1);
  });

  test('two facilitators admitting the same knocker at once: one ok, one not_found, one attendance row', async () => {
    const w = makeWorld();
    const f1 = await w.join(fac);
    const f2 = await w.join({ ...fac, userId: 'f2' });
    const k = await w.join();
    const results = await Promise.allSettled([
      admit(w.deps, f1.conn, { peerId: k.reply.peerId }, T0),
      admit(w.deps, f2.conn, { peerId: k.reply.peerId }, T0),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(w.rows.filter((r) => r.userId === 'u1')).toHaveLength(1);
  });

  test('admitAll with one seat left admits one and leaves the rest waiting', async () => {
    const w = makeWorld();
    const f = await w.join({ ...fac, capacity: 3 });
    for (const u of ['a', 'b', 'c']) await w.join({ userId: u, capacity: 3 });
    await admit(w.deps, f.conn, { peerId: [...w.room().state.waiting.keys()][0] ?? '' }, T0);
    await admit(w.deps, f.conn, { peerId: [...w.room().state.waiting.keys()][0] ?? '' }, T0);
    expect(w.room().state.waiting.size).toBe(1);
    await admitAll(w.deps, f.conn, T0);
    expect(w.room().state.waiting.size).toBe(0);
  });

  test('deny sends terminal denied, closes 4403 and updates the list', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    await deny(f.conn, { peerId: k.reply.peerId });
    expect(k.conn.channel.last('terminal')?.data).toEqual({ reason: 'denied' });
    expect(k.conn.channel.closed?.code).toBe(4403);
    expect(f.conn.channel.last('waiting.list')?.data).toEqual({ waiting: [] });
    expect(w.rows).toHaveLength(1);
  });

  test('a knocker that disconnects leaves the queue', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    const { disconnect } = await import('../src/application/depart.js');
    await disconnect(w.deps, k.conn, T0);
    expect(w.room().state.waiting.size).toBe(0);
    expect(f.conn.channel.last('waiting.list')?.data).toEqual({ waiting: [] });
  });

  test('M7: a knocker whose socket is already closed is not admitted; a failing pass leaves nothing seated', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const gone = await w.join();
    gone.conn.channel.dead = true;
    await code(admit(w.deps, f.conn, { peerId: gone.reply.peerId }, T0), 'meet.not_found');
    expect(w.rows).toHaveLength(1);
    expect(w.room().state.waiting.size).toBe(1);
    gone.conn.channel.dead = false;
    w.faults.passFails = true;
    await expect(admit(w.deps, f.conn, { peerId: gone.reply.peerId }, T0)).rejects.toThrow();
    expect(w.rows).toHaveLength(1);
    expect(w.room().state.waiting.size).toBe(1);
    w.faults.passFails = false;
    await admit(w.deps, f.conn, { peerId: gone.reply.peerId }, T0);
    expect(w.room().state.peers.has(gone.reply.peerId)).toBe(true);
  });
});
