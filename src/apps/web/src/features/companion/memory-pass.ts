import type { Bytes } from '@serenite/crypto';
import { ApiProblem } from '../vault/api-problem';
import type { CompanionApi } from './companion-api';
import {
  checkNotebook,
  openNotebook,
  sealNotebook,
  type Line,
  type Notebook,
} from './companion-codec';

export interface PassInput {
  api: Pick<CompanionApi, 'memoryPass' | 'putNotebook' | 'notebook'>;
  key: Bytes;
  userId: string;
  conversationId: string;
  transcript: Line[];
  notebook: Notebook;
  revision: number | null;
}

export type PassResult =
  { kind: 'saved'; notebook: Notebook; revision: number } | { kind: 'skipped' };

const stale = (error: unknown) =>
  error instanceof ApiProblem && (error.status === 412 || error.status === 404);

async function once(input: PassInput, book: Notebook, revision: number | null) {
  const out = checkNotebook(
    await input.api.memoryPass(input.conversationId, input.transcript, book),
  );
  const blob = await sealNotebook(input.key, input.userId, out);
  const saved = await input.api.putNotebook(blob, revision === null ? 'create' : { revision });
  return { kind: 'saved', notebook: out, revision: saved.revision } as const;
}

// On a stale revision the newest notebook is read and the pass runs once more on it.
export async function runMemoryPass(input: PassInput): Promise<PassResult> {
  if (input.transcript.length === 0) return { kind: 'skipped' };
  try {
    return await once(input, input.notebook, input.revision);
  } catch (error) {
    if (!stale(error)) throw error;
  }
  const row = await input.api.notebook();
  const book = row ? await openNotebook(input.key, input.userId, row.blob) : { notes: [] };
  return once(input, book, row ? row.revision : null);
}
