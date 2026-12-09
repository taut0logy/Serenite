import { generateMasterKey } from '@serenite/crypto';
import { expect, test, vi } from 'vitest';
import { openNotebook, sealNotebook, type Note } from '../src/features/companion/companion-codec';
import { purgeDiaryNotes } from '../src/features/companion/purge-diary-notes';

const note = (id: string, source: Note['source']): Note => ({
  id,
  kind: 'hard',
  text: id,
  source,
  lastReferenced: '2026-01-01',
  archived: false,
});

test('deleting the diary removes only diary notes, with If-Match', async () => {
  const key = generateMasterKey();
  const blob = await sealNotebook(key, 'u1', {
    notes: [note('a', 'diary'), note('b', 'chat'), note('c', 'user')],
  });
  const putNotebook = vi.fn().mockResolvedValue({ revision: 4 });
  await purgeDiaryNotes(key, 'u1', {
    notebook: () => Promise.resolve({ blob, revision: 3 }),
    putNotebook,
  });
  const [sent, pre] = putNotebook.mock.calls[0] as [string, unknown];
  expect(pre).toEqual({ revision: 3 });
  expect((await openNotebook(key, 'u1', sent)).notes.map((n) => n.id)).toEqual(['b', 'c']);
});
