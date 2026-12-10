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
import { deliverMessage } from '../src/application/deliver-message.js';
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
  const state = { signerIsAdmin: true };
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
        isAdmin: () => Promise.resolve(state.signerIsAdmin),
        emit(e) {
          events.push(...e);
          return Promise.resolve();
        },
      }),
  };
  return { store, rows, events, state };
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

test('a draft with only health lines is refused', async () => {
  const { store } = fake(0);
  const health = [{ ...entry, kind: 'health' as const }];
  await expect(draftCrisis(store, ann, health, t0)).rejects.toBeInstanceOf(NotifyError);
});

test('verifiedOn must be between two years ago and today', async () => {
  const { store } = fake(0);
  const d = await draftCrisis(store, ann, [entry], t0);
  for (const verifiedOn of ['2026-12-12', '2024-12-01']) {
    await expect(signCrisis(store, ann, d.id, { ...body, verifiedOn }, t0)).rejects.toBeInstanceOf(
      NotifyError,
    );
  }
  await signCrisis(store, ann, d.id, { ...body, verifiedOn: '2026-12-10' }, t0);
});

test('a pending version is cancelled by the loop when its signer is no longer admin', async () => {
  const { store, rows, events, state } = fake(0);
  const d = await draftCrisis(store, ann, [entry], t0);
  await signCrisis(store, ann, d.id, body, t0);
  state.signerIsAdmin = false;
  expect(await activateDue(store, at(24))).toBe(0);
  expect(rows.get(d.id)!.status).toBe('cancelled');
  const last = events.at(-1)!.data as { actorId: string; reason: string; action: string };
  expect([last.action, last.actorId, last.reason]).toEqual([
    'crisis.cancelled',
    'system',
    'signer no longer admin',
  ]);
});

test('a malformed active entry gives the package list and a failed flag', async () => {
  const { store, rows } = fake(0);
  const d = await draftCrisis(store, ann, [entry], t0);
  await signCrisis(store, bob, d.id, body, t0);
  rows.get(d.id)!.entries = [{ id: 'x', number: '1', kind: 'crisis' }] as never;
  const warned: string[] = [];
  const res = await publicCrisis(store, (m) => warned.push(m));
  expect(res.failed).toBe(true);
  expect(res.entries).toHaveLength(CRISIS_RESOURCES.length);
  expect(warned).toHaveLength(1);
});

test('contact alerts still send when the store fails or an entry is malformed', async () => {
  const msg = {
    channel: 'email' as const,
    to: 'f@example.com',
    template: 'contact_alert' as const,
    locale: 'bn' as const,
    params: { senderName: 'Sam' },
  };
  const sent: string[] = [];
  const deps = {
    mail: {
      send: (m: { text: string }) => (sent.push(m.text), Promise.resolve({ messageId: '1' })),
    },
    sms: { send: () => Promise.resolve() },
  };
  const { store, rows } = fake(0);
  await deliverMessage(msg, {
    ...deps,
    crisis: { ...store, active: () => Promise.reject(new Error('db')) },
  });
  const d = await draftCrisis(store, ann, [entry], t0);
  await signCrisis(store, bob, d.id, body, t0);
  rows.get(d.id)!.entries = [{ id: 'x' }] as never;
  await deliverMessage(msg, { ...deps, crisis: store });
  expect(sent).toHaveLength(2);
  for (const text of sent) expect(text).toContain('999');
});
