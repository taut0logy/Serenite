import { expect, test } from 'vitest';
import { exportAudit, InvalidCursorError, listAudit } from '../src/application/list-audit.js';
import { purgeAudit } from '../src/application/purge-audit.js';
import type { AuditStore } from '../src/application/ports.js';
import { decodeCursor, encodeCursor, toCsv, type AuditEntry } from '../src/domain/audit.js';

const entry = (n: number, extra: Partial<AuditEntry> = {}): AuditEntry => ({
  id: `id-${String(n).padStart(3, '0')}`,
  at: new Date(Date.UTC(2026, 0, 1) + n * 1000).toISOString(),
  actorId: 'a',
  actorRole: 'admin',
  action: 'x.y',
  targetType: 'user',
  targetId: 't',
  service: 'auth',
  requestId: 'r',
  ...extra,
});

const memory = (rows: AuditEntry[]): AuditStore & { added: AuditEntry[]; cutoff?: Date } => {
  const added: AuditEntry[] = [];
  const store: AuditStore & { added: AuditEntry[]; cutoff?: Date } = {
    added,
    append: (e) => {
      added.push(e);
      return Promise.resolve();
    },
    list: (_f, limit, after) =>
      Promise.resolve(
        [...rows]
          .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
          .filter((r) => !after || r.at < after.at || (r.at === after.at && r.id < after.id))
          .slice(0, limit),
      ),
    purgeBefore: (c) => {
      store.cutoff = c;
      return Promise.resolve(0);
    },
  };
  return store;
};

test('cursor walk pages 50, 50, 20 newest first', async () => {
  const store = memory(Array.from({ length: 120 }, (_, i) => entry(i)));
  const sizes: number[] = [];
  let cursor: string | undefined;
  do {
    const page = await listAudit(store, {}, cursor);
    sizes.push(page.items.length);
    cursor = page.next;
  } while (cursor);
  expect(sizes).toEqual([50, 50, 20]);
});

test('cursor round trips and garbage is rejected', async () => {
  const c = { at: '2026-01-01T00:00:00.000Z', id: 'abc' };
  expect(decodeCursor(encodeCursor(c))).toEqual(c);
  expect(decodeCursor('###')).toBeNull();
  await expect(listAudit(memory([]), {}, 'bad')).rejects.toBeInstanceOf(InvalidCursorError);
});

test('export audits itself after reading and csv escapes formulas and quotes', async () => {
  const store = memory([entry(1, { reason: '=1+1 "hi"' })]);
  const { csv } = await exportAudit(
    { store, clock: () => new Date('2026-02-01T00:00:00Z'), newId: () => 'exp-1' },
    { userId: 'u1', role: 'admin' },
    {},
    'req-1',
  );
  expect(store.added).toMatchObject([{ id: 'exp-1', action: 'audit.exported', actorId: 'u1' }]);
  expect(csv).toContain(`"'=1+1 ""hi"""`);
  expect(csv).not.toContain('exp-1');
  expect(toCsv([]).split('\r\n')[0]).toContain('requestId');
});

test('purge cutoff is 730 days back', async () => {
  const store = memory([]);
  await purgeAudit({ store, clock: () => new Date('2026-12-10T00:00:00Z') });
  expect(store.cutoff?.toISOString()).toBe('2024-12-10T00:00:00.000Z');
});

test('export flags truncation at the row cap and says so in the audit row', async () => {
  const store = memory(Array.from({ length: 10_001 }, (_, i) => entry(i)));
  const out = await exportAudit(
    { store, clock: () => new Date(), newId: () => 'e' },
    { userId: 'u', role: 'admin' },
    {},
    'r',
  );
  expect(out.truncated).toBe(true);
  expect(out.csv.trim().split('\r\n')).toHaveLength(10_001);
  expect(store.added[0]?.reason).toContain('truncated');
});
