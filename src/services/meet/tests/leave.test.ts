import { describe, expect, test } from 'vitest';
import { admit, deny } from '../src/application/admit.js';
import { disconnect, leave } from '../src/application/depart.js';
import { endMeeting } from '../src/application/end-meeting.js';
import { makeWorld, T0 } from './support/world.js';

const fac = { userId: 'f1', name: 'Host', role: 'facilitator' } as const;

describe('leave, disconnect and end', () => {
  test('drop then resume inside grace keeps the peer id and one attendance row', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    await disconnect(w.deps, f.conn, T0);
    const back = await w.hello(w.newConn(), { sessionPass: f.reply.sessionPass ?? '' });
    expect(back.peerId).toBe(f.reply.peerId);
    expect(w.rows).toHaveLength(1);
    expect(w.rows[0]?.reason).toBeNull();
  });

  test('grace expiry closes attendance as disconnected once and announces peer.left', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
    await disconnect(w.deps, k.conn, T0);
    const grace = w.timers.at(-1);
    expect(grace?.ms).toBe(30_000);
    grace?.fn();
    grace?.fn();
    await w.flush();
    expect(w.rows.find((r) => r.userId === 'u1')?.reason).toBe('disconnected');
    const left = f.conn.channel.notices('peer.left').filter((n) => 'data' in n);
    expect(left).toHaveLength(1);
    expect(left[0]?.data).toEqual({ peerId: k.reply.peerId });
  });

  test('leave of the last peer closes the room; the meeting row survives a reopen', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    await leave(w.deps, f.conn, T0);
    expect(w.registry.get('occ-1')).toBeUndefined();
    const again = await w.join(fac);
    expect(again.reply.state).toBe('admitted');
    expect(w.meetings.size).toBe(1);
  });

  test('end for everyone: terminal ended 4410, meeting ended once, attendance meeting_ended', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
    await endMeeting(w.deps, f.conn, T0);
    for (const c of [f, k]) {
      expect(c.conn.channel.last('terminal')?.data).toEqual({ reason: 'ended' });
      expect(c.conn.channel.closed?.code).toBe(4410);
    }
    expect(w.rows.map((r) => r.reason)).toEqual(['meeting_ended', 'meeting_ended']);
    expect(w.meetings.get('occ-1')?.endReason).toBe('facilitator');
    expect(w.registry.get('occ-1')).toBeUndefined();
  });

  test('carry c: endRoom closes every attendance row even when one close fails', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
    const bad = w.rows.find((r) => r.userId === 'f1')?.id;
    const real = w.deps.attendance.close.bind(w.deps.attendance);
    w.deps.attendance.close = (id, at, reason, ev) =>
      id === bad ? Promise.reject(new Error('db down')) : real(id, at, reason, ev);
    await expect(endMeeting(w.deps, f.conn, T0)).rejects.toThrow('db down');
    expect(w.rows.find((r) => r.id === bad)?.reason).toBeNull();
    expect(w.rows.filter((r) => r.reason === 'meeting_ended')).toHaveLength(1);
    expect(w.registry.get('occ-1')).toBeUndefined();
  });

  test('carry d: a denied user stays denied after the room closes and reopens', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    const pass = k.reply.peerId;
    await deny(f.conn, { peerId: pass });
    await leave(w.deps, f.conn, T0);
    expect(w.registry.get('occ-1')).toBeUndefined();
    await w.join(fac);
    expect(w.room().denied.has('u1')).toBe(true);
  });
});
