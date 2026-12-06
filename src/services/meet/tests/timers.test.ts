import { describe, expect, test } from 'vitest';
import { admit } from '../src/application/admit.js';
import { disconnect } from '../src/application/depart.js';
import { makeWorld, T0 } from './support/world.js';

const fac = { userId: 'f1', name: 'Host', role: 'facilitator' } as const;

describe('room timers', () => {
  test('time warning at ends - 5 min, time_up at ends; facilitator absent 2 min closes the room but not the meeting', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
    const at = (ms: number) => w.timers.find((t) => t.ms === ms && t.live);
    at(3_300_000)?.fn();
    await w.flush();
    expect(k.conn.channel.last('room.notice')?.data).toMatchObject({ kind: 'time_warning' });
    expect(w.room().notice?.until).toEqual(w.room().ends);

    await disconnect(w.deps, f.conn, T0);
    expect(k.conn.channel.last('room.notice')?.data).toMatchObject({ kind: 'facilitator_absent' });
    at(120_000)?.fn();
    await w.flush();
    expect(k.conn.channel.last('terminal')?.data).toEqual({ reason: 'facilitator_absent' });
    expect(w.registry.get('occ-1')).toBeUndefined();
    expect(w.meetings.get('occ-1')?.endedAt).toBeNull();
    expect(w.timers.filter((t) => t.live)).toHaveLength(0);
  });

  test('a returning facilitator cancels the absence deadline; time_up ends the meeting', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const k = await w.join();
    await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
    await disconnect(w.deps, f.conn, T0);
    const absent = w.timers.find((t) => t.ms === 120_000);
    await w.hello(w.newConn(), { sessionPass: f.reply.sessionPass ?? '' });
    expect(absent?.live).toBe(false);
    w.timers.find((t) => t.ms === 3_600_000 && t.live)?.fn();
    await w.flush();
    expect(k.conn.channel.last('terminal')?.data).toEqual({ reason: 'time_up' });
    expect(k.conn.channel.closed?.code).toBe(4410);
    expect(w.meetings.get('occ-1')?.endReason).toBe('time_up');
    expect(w.rows.map((r) => r.reason)).toEqual(['time_up', 'time_up']);
  });
});
