import { generateMasterKey } from '@serenite/crypto';
import { expect, test, vi } from 'vitest';
import { DiaryProblem } from '../src/features/diary/diary-problem';
import { sealEntry } from '../src/features/diary/diary-codec';
import { saveEntry, type SaveInput } from '../src/features/diary/save-entry';

const key = generateMasterKey();
const record = { summary: 'Short.', mood: null, themes: [], plans: [] };

function input(over: Partial<SaveInput['api']> = {}, revision: number | null = null): SaveInput {
  return {
    api: {
      analyze: vi.fn().mockResolvedValue({ concern: false, record }),
      putEntry: vi.fn().mockResolvedValue({ id: 'e1', day: '2026-12-09', revision: 1 }),
      entries: vi.fn().mockResolvedValue([]),
      ...over,
    },
    key,
    userId: 'u1',
    entryId: 'e1',
    day: '2026-12-09',
    text: 'my words',
    mood: 'good',
    revision,
    today: '2026-12-09',
    locale: 'en',
  };
}

test('analyse then create with an encrypted entry and record', async () => {
  const i = input();
  const out = await saveEntry(i);
  expect(out).toEqual({ kind: 'saved', revision: 1, concern: false, recordPending: false });
  const [, body, pre] = vi.mocked(i.api.putEntry).mock.calls[0]!;
  expect(pre).toBe('create');
  expect(JSON.stringify(body)).not.toContain('my words');
  expect(body.record).toEqual(expect.any(String));
});

test('an analyse failure still saves with record null', async () => {
  const i = input({ analyze: vi.fn().mockRejectedValue(new Error('down')) });
  const out = await saveEntry(i);
  expect(out).toMatchObject({ kind: 'saved', recordPending: true });
  expect(vi.mocked(i.api.putEntry).mock.calls[0]![1].record).toBeNull();
});

test('a rate limit keeps the concern flag and saves with record null', async () => {
  const i = input(
    { analyze: vi.fn().mockRejectedValue(new DiaryProblem('diary.rate_limited', 429, true, null)) },
    3,
  );
  const out = await saveEntry(i);
  expect(out).toMatchObject({ kind: 'saved', concern: true, recordPending: true });
  expect(vi.mocked(i.api.putEntry).mock.calls[0]![2]).toEqual({ revision: 3 });
});

test('an expired session surfaces and nothing is saved', async () => {
  const i = input({
    analyze: vi.fn().mockRejectedValue(new DiaryProblem('auth.invalid_token', 401, false, null)),
  });
  await expect(saveEntry(i)).rejects.toMatchObject({ status: 401 });
  expect(i.api.putEntry).not.toHaveBeenCalled();
});

test('a 412 returns the saved version and never overwrites', async () => {
  const theirs = await sealEntry(key, 'u1', 'e1', { text: 'their words', mood: null });
  const i = input(
    {
      putEntry: vi
        .fn()
        .mockRejectedValue(new DiaryProblem('diary.revision_conflict', 412, false, 4)),
      entries: vi
        .fn()
        .mockResolvedValue([
          { id: 'e1', day: '2026-12-09', revision: 4, entry: theirs, record: null },
        ]),
    },
    2,
  );
  const out = await saveEntry(i);
  expect(out).toEqual({
    kind: 'conflict',
    revision: 4,
    theirs: { text: 'their words', mood: null },
  });
  expect(i.api.putEntry).toHaveBeenCalledTimes(1);
});

test('a 412 for the same text counts as saved', async () => {
  const same = await sealEntry(key, 'u1', 'e1', { text: 'my words', mood: 'good' });
  const i = input({
    putEntry: vi.fn().mockRejectedValue(new DiaryProblem('diary.revision_conflict', 412, false, 1)),
    entries: vi
      .fn()
      .mockResolvedValue([{ id: 'e1', day: '2026-12-09', revision: 1, entry: same, record: null }]),
  });
  expect(await saveEntry(i)).toMatchObject({ kind: 'saved', revision: 1 });
});
