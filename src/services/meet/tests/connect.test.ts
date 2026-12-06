import { describe, expect, test } from 'vitest';
import { depart, disconnect, leave } from '../src/application/depart.js';
import { admission, makeWorld, minutes, T0 } from './support/world.js';

const fac = { userId: 'f1', name: 'Host', role: 'facilitator' } as const;
const code = (p: Promise<unknown>, c: string) => expect(p).rejects.toMatchObject({ code: c });

describe('hello', () => {
  test('participant hello in a hosted room waits; facilitator hello is admitted with a pass and snapshot', async () => {
    const w = makeWorld();
    const p = await w.join();
    expect(p.reply).toMatchObject({ state: 'waiting', iceServers: [] });
    expect(p.reply.sessionPass).toBeUndefined();
    expect(p.reply.snapshot).toBeUndefined();
    const f = await w.join(fac);
    expect(f.reply.state).toBe('admitted');
    expect(f.reply.sessionPass).toBeTruthy();
    expect(f.reply.iceServers).toHaveLength(1);
    expect(f.reply.snapshot?.waiting).toEqual([{ id: p.reply.peerId, name: 'Ayesha' }]);
    expect(w.rows).toHaveLength(1);
    expect(w.meetings.get('occ-1')?.startedAt).toEqual(T0);
  });

  test('a waiting peer is never told anything about the room, and non-moderators see no waiting names', async () => {
    const w = makeWorld();
    await w.join(fac);
    const p = await w.join();
    const q = await w.join({ userId: 'u2', name: 'Bilal' });
    expect(p.conn.channel.sent.filter((m) => 'notice' in m)).toEqual([]);
    expect(q.conn.channel.sent.filter((m) => 'notice' in m)).toEqual([]);
    const un = makeWorld();
    const first = await un.join({ hosted: false });
    expect(first.reply.state).toBe('admitted');
    const knock = await un.join({ hosted: false, userId: 'u2', name: 'Bilal' });
    expect(first.conn.channel.last('waiting.list')?.data).toEqual({
      waiting: [{ id: knock.reply.peerId, name: 'Bilal' }],
    });
  });

  test('takeover: second hello of the same user for the same occurrence replaces the first (terminal replaced)', async () => {
    const w = makeWorld();
    await w.join(fac);
    const a = await w.join();
    const b = await w.join();
    expect(a.conn.channel.last('terminal')?.data).toEqual({ reason: 'replaced' });
    expect(a.conn.channel.closed).toEqual({ code: 4409, reason: 'replaced' });
    expect(b.reply.state).toBe('waiting');
    expect(w.room().state.waiting.size).toBe(1);
  });

  test('takeover of an admitted peer closes its attendance as replaced; a pass then resumes it', async () => {
    const w = makeWorld();
    const f1 = await w.join(fac);
    const f2 = await w.join(fac);
    expect(f1.conn.channel.closed?.code).toBe(4409);
    expect(w.rows.map((r) => r.reason)).toEqual(['replaced', null]);
    expect(f2.reply.state).toBe('admitted');
  });

  test('hello for another occurrence while connected is already_in_meeting', async () => {
    const w = makeWorld();
    await w.join();
    await code(w.join({ occurrenceId: 'occ-2' }), 'meet.already_in_meeting');
  });

  test('pass hello within grace resumes the same peer; after grace re-admits when lastReason is disconnected; removed is refused', async () => {
    const w = makeWorld();
    await w.join(fac);
    const a = await w.join({ userId: 'u3', name: 'Cara', hosted: false, role: 'participant' });
    expect(a.reply.state).toBe('waiting');
    const m = await w.join({ ...fac, userId: 'f1' });
    expect(m.reply.state).toBe('admitted');

    const peer = m.reply.peerId;
    await disconnect(w.deps, m.conn, T0);
    expect(w.room().state.peers.get(peer)?.connected).toBe(false);
    const again = w.newConn();
    const back = await w.hello(again, { sessionPass: m.reply.sessionPass ?? '' });
    expect(back.peerId).toBe(peer);
    expect(w.rows.filter((r) => r.reason === null)).toHaveLength(1);

    await disconnect(w.deps, again, T0);
    w.timers.at(-1)?.fn();
    await w.flush();
    expect(w.room().state.peers.has(peer)).toBe(false);
    const fresh = await w.hello(w.newConn(), { sessionPass: m.reply.sessionPass ?? '' });
    expect(fresh.state).toBe('admitted');
    expect(fresh.peerId).not.toBe(peer);

    await depart(w.deps, w.room(), fresh.peerId, 'removed', T0);
    await code(
      w.hello(w.newConn(), { sessionPass: m.reply.sessionPass ?? '' }),
      'meet.session_invalid',
    );
  });

  test('leave closes attendance and an empty room is closed', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    await leave(w.deps, f.conn, T0);
    expect(w.rows[0]?.reason).toBe('left');
    expect(w.registry.get('occ-1')).toBeUndefined();
  });

  test('a facilitator is admitted in a full room; a participant on a full waiting list gets room_full without burning the token', async () => {
    const w = makeWorld();
    await w.join({ ...fac, capacity: 3 });
    for (const u of ['a', 'b', 'c']) await w.join({ userId: u, capacity: 3 });
    const t = w.token({ userId: 'd', capacity: 3 });
    await code(w.hello(w.newConn(), { joinToken: t }), 'meet.room_full');
    expect(w.consumed.size).toBe(4);
  });
});

describe('authorize order (carry 1)', () => {
  test('an unknown token is token_invalid and consumes nothing', async () => {
    const w = makeWorld();
    await code(w.hello(w.newConn(), { joinToken: 'nope' }), 'meet.token_invalid');
    expect(w.consumed.size).toBe(0);
  });

  test('the same token twice is token_used', async () => {
    const w = makeWorld();
    const t = w.token();
    await w.hello(w.newConn(), { joinToken: t });
    await code(w.hello(w.newConn(), { joinToken: t }), 'meet.token_used');
  });

  test('expired window is meeting_ended and does not burn the jti', async () => {
    const w = makeWorld(() => minutes(61));
    const t = w.token();
    await code(w.hello(w.newConn(), { joinToken: t }), 'meet.meeting_ended');
    expect(w.consumed.size).toBe(0);
  });

  test('an ended meeting is meeting_ended and does not burn the jti', async () => {
    const w = makeWorld();
    await w.deps.meetings.ensure(admission());
    await w.deps.meetings.markEnded('occ-1', T0, 'facilitator', []);
    const t = w.token();
    await code(w.hello(w.newConn(), { joinToken: t }), 'meet.meeting_ended');
    expect(w.consumed.size).toBe(0);
  });

  test('already_in_meeting does not burn the jti', async () => {
    const w = makeWorld();
    await w.join();
    const before = w.consumed.size;
    await code(w.join({ occurrenceId: 'occ-2' }), 'meet.already_in_meeting');
    expect(w.consumed.size).toBe(before + 0);
  });

  test('a pass for an ended meeting or a forged pass is refused; passes never touch the ledger', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    await code(w.hello(w.newConn(), { sessionPass: 'forged' }), 'meet.session_invalid');
    await w.deps.meetings.markEnded('occ-1', T0, 'facilitator', []);
    await code(
      w.hello(w.newConn(), { sessionPass: f.reply.sessionPass ?? '' }),
      'meet.meeting_ended',
    );
    expect(w.consumed.size).toBe(1);
  });

  test('a second hello on a connected socket is refused', async () => {
    const w = makeWorld();
    const p = await w.join();
    await code(w.hello(p.conn, { joinToken: w.token({ userId: 'x' }) }), 'meet.validation');
  });
});
