import { describe, expect, test } from 'vitest';
import { admit } from '../src/application/admit.js';
import { disconnect } from '../src/application/depart.js';
import { revokeUser } from '../src/application/revoke-user.js';
import { makeWorld, T0 } from './support/world.js';

const fac = { userId: 'f1', name: 'Host', role: 'facilitator' } as const;

describe('revokeUser', () => {
  test('drops a waiting entry silently, ends an admitted or grace-window peer with the reason, ignores absent users', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const waiting = await w.join({ userId: 'u2', name: 'Waiting' });
    await revokeUser(w.deps, 'u2', 'all', 'paused', T0);
    expect(waiting.conn.channel.notices('terminal')).toHaveLength(0);
    expect(waiting.conn.channel.closed?.code).toBe(4403);
    expect(w.room().state.waiting.size).toBe(0);

    const m = await w.join({ userId: 'u3', name: 'Member' });
    await admit(w.deps, f.conn, { peerId: m.reply.peerId }, T0);
    await revokeUser(w.deps, 'u3', { groupId: 'other' }, 'membership_ended', T0);
    expect(m.conn.channel.closed).toBeNull();
    await revokeUser(w.deps, 'u3', { groupId: 'grp-1' }, 'membership_ended', T0);
    expect(m.conn.channel.last('terminal')?.data).toEqual({ reason: 'membership_ended' });
    expect(w.rows.find((r) => r.userId === 'u3')?.reason).toBe('membership_ended');
    expect(f.conn.channel.notices('peer.left').length).toBeGreaterThan(0);

    const g = await w.join({ userId: 'u4', name: 'Dropped' });
    await admit(w.deps, f.conn, { peerId: g.reply.peerId }, T0);
    await disconnect(w.deps, g.conn, T0);
    await revokeUser(w.deps, 'u4', 'all', 'account_deleted', T0);
    expect(w.rows.find((r) => r.userId === 'u4')?.reason).toBe('account_deleted');
    await expect(revokeUser(w.deps, 'nobody', 'all', 'paused', T0)).resolves.toBeUndefined();
  });

  test('a session pass cannot resume after revocation, in grace or after grace expiry', async () => {
    const w = makeWorld();
    const f = await w.join(fac);
    const a = await w.join({ userId: 'u2', name: 'In grace' });
    const b = await w.join({ userId: 'u3', name: 'Expired' });
    for (const x of [a, b]) await admit(w.deps, f.conn, { peerId: x.reply.peerId }, T0);
    await disconnect(w.deps, a.conn, T0);
    await disconnect(w.deps, b.conn, T0);
    w.timers.at(-1)?.fn();
    await w.flush();
    expect(w.rows.find((r) => r.userId === 'u3')?.reason).toBe('disconnected');
    await revokeUser(w.deps, 'u2', 'all', 'paused', T0);
    await revokeUser(w.deps, 'u3', 'all', 'paused', T0);
    for (const x of [a, b]) {
      await expect(
        w.hello(w.newConn(), { sessionPass: x.reply.sessionPass ?? '' }),
      ).rejects.toMatchObject({ code: 'meet.session_invalid' });
    }
  });
});
