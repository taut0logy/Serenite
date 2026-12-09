import { CRISIS_RESOURCES } from '@serenite/crisis';
import { expect, test } from 'vitest';
import {
  activateDue,
  cancelCrisis,
  draftCrisis,
  publicCrisis,
  signCrisis,
} from '../src/application/crisis-numbers.js';
import type { CrisisStore, CrisisVersion } from '../src/application/crisis-ports.js';
import { responderReachability } from '../src/application/responder-reachability.js';
import { NotifyError, type PendingEvent } from '../src/application/ports.js';

const HOUR = 3_600_000;
const t0 = new Date('2026-12-10T00:00:00Z');
const at = (hours: number, min = 0) => new Date(t0.getTime() + hours * HOUR + min * 60_000);
const entry = {
  id: 'e1',
  name: { en: 'Line', bn: 'লাইন' },
  number: '999',
  kind: 'emergency' as const,
};

function fake(otherAdmins: number) {
  const rows = new Map<string, CrisisVersion>();
  const events: PendingEvent[] = [];
  let n = 0;
  const store: CrisisStore = {
    active: () => Promise.resolve([...rows.values()].find((r) => r.status === 'active') ?? null),
    open: () =>
      Promise.resolve([...rows.values()].filter((r) => ['draft', 'pending'].includes(r.status))),
    dueIds: (now) =>
      Promise.resolve(
        [...rows.values()]
          .filter((r) => r.status === 'pending' && r.liveAt! <= now)
          .map((r) => r.id),
      ),
    tx: (work) =>
      work({
        lock: (id) => Promise.resolve(rows.get(id) ?? null),
        insertDraft(entries, draftedBy) {
          const row: CrisisVersion = {
            id: `v${(n += 1)}`,
            entries,
            status: 'draft',
            draftedBy,
            signedBy: null,
            signedAt: null,
            liveAt: null,
            verifiedOn: null,
            createdAt: t0,
          };
          rows.set(row.id, row);
          return Promise.resolve(row);
        },
        markSigned(id, s) {
          rows.set(id, { ...rows.get(id)!, status: 'pending', ...s, verifiedOn: s.verifiedOn });
          return Promise.resolve();
        },
        activate(id) {
          for (const r of rows.values()) if (r.status === 'active') r.status = 'retired';
          rows.get(id)!.status = 'active';
          return Promise.resolve();
        },
        cancel(id) {
          rows.get(id)!.status = 'cancelled';
          return Promise.resolve();
        },
        adminsExcluding: () => Promise.resolve(otherAdmins),
        emit(e) {
          events.push(...e);
          return Promise.resolve();
        },
      }),
  };
  return { store, rows, events };
}

const ann = { actorId: 'ann', requestId: 'r' };
const bob = { actorId: 'bob', requestId: 'r' };
const body = { reason: 'called them', verifiedOn: '2026-12-09' };
const actions = (events: PendingEvent[]) =>
  events.map((e) => (e.data as { action: string }).action);

test('a single admin goes live at 24 h and not a minute before', async () => {
  const { store, rows } = fake(0);
  const d = await draftCrisis(store, ann, [entry], t0);
  await signCrisis(store, ann, d.id, body, t0);
  expect(rows.get(d.id)!.status).toBe('pending');
  expect(await activateDue(store, at(23, 59))).toBe(0);
  expect(rows.get(d.id)!.status).toBe('pending');
  expect(await activateDue(store, at(24))).toBe(1);
  expect(rows.get(d.id)!.status).toBe('active');
});

test('cancelling at 23 h keeps the previous active version', async () => {
  const { store, rows, events } = fake(0);
  const first = await draftCrisis(store, ann, [entry], t0);
  await signCrisis(store, bob, first.id, body, t0);
  const next = await draftCrisis(store, ann, [{ ...entry, number: '998' }], t0);
  await signCrisis(store, ann, next.id, body, t0);
  await cancelCrisis(store, ann, next.id, 'wrong number', at(23));
  expect(await activateDue(store, at(25))).toBe(0);
  expect(rows.get(first.id)!.status).toBe('active');
  expect(rows.get(next.id)!.status).toBe('cancelled');
  expect(actions(events)).toContain('crisis.cancelled');
});

test('with a second admin the drafter cannot sign and the other signature is immediate', async () => {
  const { store, rows, events } = fake(1);
  const d = await draftCrisis(store, ann, [entry], t0);
  await expect(signCrisis(store, ann, d.id, body, t0)).rejects.toMatchObject({
    code: 'crisis.second_admin_required',
  });
  await signCrisis(store, bob, d.id, body, t0);
  expect(rows.get(d.id)!.status).toBe('active');
  expect(actions(events)).toEqual(['crisis.drafted', 'crisis.signed', 'crisis.activated']);
});

test('a draft missing a bn name or note is refused', async () => {
  const { store } = fake(0);
  const bad = [{ ...entry, name: { en: 'Line' } }];
  await expect(draftCrisis(store, ann, bad, t0)).rejects.toBeInstanceOf(NotifyError);
  const note = [{ ...entry, note: { en: 'Open' } }];
  await expect(draftCrisis(store, ann, note, t0)).rejects.toBeInstanceOf(NotifyError);
});

test('the public list falls back to the package when empty or when the store fails', async () => {
  const { store } = fake(0);
  const empty = await publicCrisis(store);
  expect(empty.entries.map((e) => e.number)).toEqual(CRISIS_RESOURCES.map((r) => r.number));
  expect(empty.failed).toBe(false);
  const broken = await publicCrisis({ ...store, active: () => Promise.reject(new Error('db')) });
  expect(broken.failed).toBe(true);
  expect(broken.entries).toHaveLength(CRISIS_RESOURCES.length);
});

test('fewer than two reachable responders is flagged', async () => {
  const row = (userId: string, push: boolean, email: boolean) => ({
    userId,
    name: userId,
    push,
    email,
    lastActiveAt: null,
  });
  const read = (rows: ReturnType<typeof row>[]) => ({ list: () => Promise.resolve(rows) });
  expect(
    (await responderReachability(read([row('a', true, false), row('b', false, false)])))
      .fewerThanTwo,
  ).toBe(true);
  expect(
    (await responderReachability(read([row('a', true, false), row('b', false, true)])))
      .fewerThanTwo,
  ).toBe(false);
});
