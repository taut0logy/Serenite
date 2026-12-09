import type { RiskFlagged } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { ingestCompanionRisk } from '../src/application/ingest-companion-risk.js';
import type { Deps, Event } from '../src/application/ports.js';

const event = {
  id: 'e1',
  data: { userId: 'u1', level: 3, at: '2026-03-01T23:30:00.000Z' },
} as Event<typeof RiskFlagged>;
const deps = (purged: boolean) => {
  const facts: unknown[] = [];
  const store = {
    isPurged: () => Promise.resolve(purged),
    companionRisk: (f: unknown) => {
      facts.push(f);
      return Promise.resolve();
    },
  };
  const pseudo = { user: (id: string) => `p-${id}` };
  return { facts, deps: { store, pseudo } as unknown as Deps };
};

test('a flag stores the level and utc day under the pid and the event id', async () => {
  const { facts, deps: d } = deps(false);
  await ingestCompanionRisk(d, event);
  expect(facts).toEqual([{ key: 'e1', pid: 'p-u1', level: 3, day: '2026-03-01' }]);
});

test('a purged pid stores nothing', async () => {
  const { facts, deps: d } = deps(true);
  await ingestCompanionRisk(d, event);
  expect(facts).toEqual([]);
});
