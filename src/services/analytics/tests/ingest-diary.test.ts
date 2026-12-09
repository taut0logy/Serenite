import type { DiaryEntrySaved } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { ingestDiary } from '../src/application/ingest-diary.js';
import type { Deps, Event } from '../src/application/ports.js';

const event = { data: { userId: 'u1', day: '2026-03-01' } } as Event<typeof DiaryEntrySaved>;
const deps = (purged: boolean) => {
  const days = new Set<string>();
  const store = {
    isPurged: () => Promise.resolve(purged),
    diaryDay: (f: { pid: string; day: string }) => {
      days.add(`${f.pid}|${f.day}`);
      return Promise.resolve();
    },
  };
  const pseudo = { user: (id: string) => `p-${id}` };
  return { days, deps: { store, pseudo } as unknown as Deps };
};

test('two events for one user and day store one fact under the pid', async () => {
  const { days, deps: d } = deps(false);
  await ingestDiary(d, event);
  await ingestDiary(d, event);
  expect([...days]).toEqual(['p-u1|2026-03-01']);
});

test('a purged pid stores nothing', async () => {
  const { days, deps: d } = deps(true);
  await ingestDiary(d, event);
  expect(days.size).toBe(0);
});
