import { generateMasterKey } from '@serenite/crypto';
import { expect, test, vi } from 'vitest';
import { CompanionProblem } from '../src/features/companion/companion-problem';
import {
  openNotebook,
  sealNotebook,
  type Notebook,
} from '../src/features/companion/companion-codec';
import { followUps } from '../src/features/companion/follow-ups';
import { runMemoryPass, type PassInput } from '../src/features/companion/memory-pass';
import { seedNotes } from '../src/features/companion/seed-notes';

const key = generateMasterKey();
const note = (over: object) => ({
  id: 'n1',
  kind: 'helps',
  text: 'Walking helps.',
  date: null,
  source: 'chat',
  lastReferenced: '2026-12-09',
  archived: false,
  ...over,
});
const mine: Notebook = { notes: [note({}) as never] };
const theirs: Notebook = { notes: [note({ id: 'n2', text: 'Tea.' }) as never] };

const text = {
  band: (b: string) => `band ${b.toLowerCase()}`,
  priority: (p: string) => `area ${p}`,
};

test('seed notes use words only and skip the band after a risk escalation', () => {
  const latest = {
    overallSeverity: 'MODERATE',
    riskEscalated: false,
    priorities: ['sleep', 'mood', 'worry'],
  } as const;
  const notes = seedNotes(latest, text, '2026-12-09');
  expect(notes.map((n) => n.text)).toEqual(['band moderate', 'area sleep', 'area mood']);
  expect(notes.every((n) => n.source === 'seed' && !/\d/.test(n.text))).toBe(true);
  expect(
    seedNotes({ ...latest, riskEscalated: true }, text, '2026-12-09').map((n) => n.text),
  ).toEqual(['area sleep', 'area mood']);
  expect(seedNotes(null, text, '2026-12-09')).toEqual([]);
});

test('only plans on or before today are follow-ups', () => {
  const book: Notebook = {
    notes: [
      note({ id: 'a', kind: 'plan', text: 'Call Ana', date: '2026-12-08' }),
      note({ id: 'b', kind: 'plan', text: 'Later', date: '2026-12-20' }),
      note({ id: 'c', kind: 'plan', text: 'Gone', date: '2026-12-01', archived: true }),
      note({ id: 'd', kind: 'goal', text: 'Goal', date: '2026-12-01' }),
    ] as never,
  };
  expect(followUps(book, '2026-12-09')).toEqual(['Call Ana']);
});

test('the notebook is sealed and an unreadable one is refused', async () => {
  const blob = await sealNotebook(key, 'u1', mine);
  expect(blob).not.toContain('Walking');
  expect(await openNotebook(key, 'u1', blob)).toEqual(mine);
  await expect(openNotebook(key, 'u2', blob)).rejects.toThrow();
});

function input(over: Partial<PassInput['api']> = {}, revision: number | null = 3): PassInput {
  return {
    api: {
      memoryPass: vi
        .fn()
        .mockImplementation((_id, _t, book: Notebook) =>
          Promise.resolve({ notes: [...book.notes, note({ id: 'new' })] }),
        ),
      putNotebook: vi.fn().mockResolvedValue({ revision: 4 }),
      notebook: vi.fn(),
      ...over,
    },
    key,
    userId: 'u1',
    conversationId: 'c1',
    transcript: [{ role: 'user', text: 'hi' }],
    notebook: mine,
    revision,
  };
}

test('the pass result is saved with If-Match semantics', async () => {
  const i = input();
  const out = await runMemoryPass(i);
  expect(out).toMatchObject({ kind: 'saved', revision: 4 });
  expect(vi.mocked(i.api.putNotebook).mock.calls[0]![1]).toEqual({ revision: 3 });
});

test('a stale revision reloads the notebook and retries once', async () => {
  const stale = new CompanionProblem('assistant.revision_conflict', 412, 5);
  const blob = await sealNotebook(key, 'u1', theirs);
  const put = vi.fn().mockRejectedValueOnce(stale).mockResolvedValueOnce({ revision: 6 });
  const i = input({ putNotebook: put, notebook: vi.fn().mockResolvedValue({ blob, revision: 5 }) });
  const out = await runMemoryPass(i);
  expect(out).toMatchObject({ kind: 'saved', revision: 6 });
  expect(vi.mocked(i.api.memoryPass).mock.calls[1]![2]).toEqual(theirs);
  expect(put.mock.calls[1]![1]).toEqual({ revision: 5 });
});

test('a second conflict is reported, and an empty transcript is skipped', async () => {
  const stale = new CompanionProblem('assistant.revision_conflict', 412, 5);
  const blob = await sealNotebook(key, 'u1', theirs);
  const i = input({
    putNotebook: vi.fn().mockRejectedValue(stale),
    notebook: vi.fn().mockResolvedValue({ blob, revision: 5 }),
  });
  await expect(runMemoryPass(i)).rejects.toBe(stale);
  expect(await runMemoryPass({ ...input(), transcript: [] })).toEqual({ kind: 'skipped' });
});
