import { describe, expect, test } from 'vitest';
import { admit, admitAll, canModerate, deny } from '../src/domain/admission.js';
import {
  arrive,
  dropPeer,
  newRoom,
  participantCount,
  reconnect,
  removePeer,
  takeover,
  type Arrival,
  type RoomState,
} from '../src/domain/room-state.js';

const now = new Date('2026-12-06T10:00:00Z');
const who = (id: string, role: Arrival['role'] = 'participant', capacity = 3): Arrival => ({
  peerId: id,
  userId: `u-${id}`,
  name: id,
  role,
  capacity,
});
const base = (hosted: boolean, capacity = 3) =>
  newRoom({ occurrenceId: 'o', groupId: 'g', hosted, capacity });
const join = (room: RoomState, a: Arrival): RoomState => {
  const r = arrive(room, a, now);
  if ('error' in r) throw new Error(r.error);
  return r.room;
};
const ok = (r: { room: RoomState } | { error: string }): RoomState => {
  if ('error' in r) throw new Error(r.error);
  return r.room;
};

describe('arrive', () => {
  test('facilitator never waits; participant waits in a hosted room even when it is empty', () => {
    const f = arrive(base(true), who('f', 'facilitator'), now);
    expect('outcome' in f && f.outcome).toBe('admitted');
    const p = arrive(base(true), who('p'), now);
    expect('outcome' in p && p.outcome).toBe('waiting');
  });

  test('first arrival in an empty unhosted room is admitted; second waits', () => {
    const a = arrive(base(false), who('a'), now);
    expect('outcome' in a && a.outcome).toBe('admitted');
    const b = arrive((a as { room: RoomState }).room, who('b'), now);
    expect('outcome' in b && b.outcome).toBe('waiting');
  });

  test('waiting list capped at capacity: next knock is room_full', () => {
    let r = join(base(true, 2), who('f', 'facilitator', 2));
    r = join(r, who('a', 'participant', 2));
    r = join(r, who('b', 'participant', 2));
    expect(arrive(r, who('c', 'participant', 2), now)).toEqual({ error: 'meet.room_full' });
  });

  test('newest capacity claim wins and never evicts', () => {
    let r = join(base(true, 3), who('f', 'facilitator'));
    r = join(r, who('a'));
    r = join(r, who('b'));
    r = ok(admit(r, 'f', 'a', now));
    r = ok(admit(r, 'f', 'b', now));
    r = join(r, who('c', 'participant', 1));
    expect(r.capacity).toBe(1);
    expect(participantCount(r)).toBe(2);
    expect(admit(r, 'f', 'c', now)).toEqual({ error: 'meet.room_full' });
  });

  test('capacity never exceeds the hard ceiling', () => {
    const r = join(base(true, 3), who('f', 'facilitator', 50));
    expect(r.capacity).toBe(12);
  });
});

describe('moderation', () => {
  test('only a facilitator admits in a hosted room; any admitted participant admits in an unhosted one', () => {
    let h = join(base(true), who('f', 'facilitator'));
    h = join(h, who('a'));
    h = ok(admit(h, 'f', 'a', now));
    h = join(h, who('b'));
    expect(canModerate(h, 'a', 'admit')).toBe(false);
    expect(admit(h, 'a', 'b', now)).toEqual({ error: 'meet.forbidden' });
    let u = join(base(false), who('a'));
    u = join(u, who('b'));
    expect(canModerate(u, 'a', 'admit')).toBe(true);
    expect(canModerate(u, 'a', 'deny')).toBe(true);
    expect(canModerate(u, 'a', 'remove')).toBe(false);
    expect(canModerate(u, 'b', 'admit')).toBe(false);
    expect(participantCount(ok(admit(u, 'a', 'b', now)))).toBe(2);
  });

  test('capacity 3: admitAll with 3 waiting admits 2 when 1 participant is in; facilitators not counted', () => {
    let r = join(base(true, 3), who('f', 'facilitator'));
    r = join(r, who('w0', 'participant'));
    r = ok(admit(r, 'f', 'w0', now));
    r = join(r, who('f2', 'facilitator'));
    for (const id of ['w1', 'w2', 'w3']) r = join(r, who(id));
    const res = admitAll(r, 'f', now);
    expect(res.admitted).toEqual(['w1', 'w2']);
    expect(res.left).toBe(1);
    expect(participantCount(res.room)).toBe(3);
  });

  test('admit of an unknown or already admitted peer is not_found; twice from two facilitators admits once', () => {
    let r = join(base(true), who('f', 'facilitator'));
    r = join(r, who('f2', 'facilitator'));
    r = join(r, who('a'));
    expect(admit(r, 'f', 'zzz', now)).toEqual({ error: 'meet.not_found' });
    r = ok(admit(r, 'f', 'a', now));
    expect(admit(r, 'f2', 'a', now)).toEqual({ error: 'meet.not_found' });
    expect(participantCount(r)).toBe(1);
  });

  test('deny removes from waiting', () => {
    let r = join(base(true), who('f', 'facilitator'));
    r = join(r, who('a'));
    r = ok(deny(r, 'f', 'a'));
    expect(r.waiting.size).toBe(0);
    expect(deny(r, 'f', 'a')).toEqual({ error: 'meet.not_found' });
  });
});

describe('presence', () => {
  test('takeover finds the same user in waiting or admitted', () => {
    let r = join(base(true), who('f', 'facilitator'));
    r = join(r, who('a'));
    expect(takeover(r, 'u-a')).toBe('a');
    expect(takeover(r, 'u-f')).toBe('f');
    expect(takeover(r, 'u-x')).toBeNull();
  });

  test('last facilitator drop in a hosted room starts the absence clock; reconnect clears it', () => {
    let r = join(base(true), who('f', 'facilitator'));
    r = join(r, who('f2', 'facilitator'));
    r = dropPeer(r, 'f', now);
    expect(r.facilitatorAbsentSince).toBeNull();
    const later = new Date(now.getTime() + 5000);
    r = dropPeer(r, 'f2', later);
    expect(r.facilitatorAbsentSince).toEqual(later);
    r = reconnect(r, 'f');
    expect(r.facilitatorAbsentSince).toBeNull();
  });

  test('unhosted room never starts the absence clock', () => {
    const r = dropPeer(join(base(false), who('f', 'facilitator')), 'f', now);
    expect(r.facilitatorAbsentSince).toBeNull();
  });

  test('a waiting knocker who drops leaves the queue; removePeer frees the seat', () => {
    let r = join(base(true), who('f', 'facilitator'));
    r = join(r, who('a'));
    r = dropPeer(r, 'a', now);
    expect(r.waiting.size).toBe(0);
    r = ok(admit(join(r, who('b')), 'f', 'b', now));
    r = removePeer(r, 'b', now);
    expect(participantCount(r)).toBe(0);
  });

  test('rev increases on every change', () => {
    let r = base(true);
    const revs = [r.rev];
    const step = (n: RoomState) => {
      r = n;
      revs.push(r.rev);
    };
    step(join(r, who('f', 'facilitator')));
    step(join(r, who('a')));
    step(ok(admit(r, 'f', 'a', now)));
    step(join(r, who('b')));
    step(ok(deny(r, 'f', 'b')));
    step(dropPeer(r, 'a', now));
    step(reconnect(r, 'a'));
    step(removePeer(r, 'a', now));
    expect(revs.every((v, i) => i === 0 || v > revs[i - 1]!)).toBe(true);
  });
});
