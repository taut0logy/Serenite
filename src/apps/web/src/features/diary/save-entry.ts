import { ApiProblem } from '../vault/api-problem';
import type { DiaryApi, Locale } from './diary-api';
import { DiaryProblem } from './diary-problem';
import {
  openEntry,
  sealEntry,
  sealRecord,
  type DiaryRecord,
  type EntryBody,
  type Mood,
} from './diary-codec';
import type { Bytes } from '@serenite/crypto';

export interface SaveInput {
  api: Pick<DiaryApi, 'analyze' | 'putEntry' | 'entries'>;
  key: Bytes;
  userId: string;
  entryId: string;
  day: string;
  text: string;
  mood: Mood | null;
  revision: number | null;
  today: string;
  locale: Locale;
}

export type SaveResult =
  | { kind: 'saved'; revision: number; concern: boolean; recordPending: boolean }
  | { kind: 'conflict'; revision: number | null; theirs: EntryBody | null };

const status = (error: unknown) => (error instanceof ApiProblem ? error.status : null);

// A 401 propagates so the caller can keep the draft and ask for a new sign-in.
async function analyse(
  input: SaveInput,
): Promise<{ concern: boolean; record: DiaryRecord | null }> {
  try {
    const out = await input.api.analyze(input.text, input.today, input.locale);
    return { concern: out.concern, record: out.record };
  } catch (error) {
    if (status(error) === 401) throw error;
    return { concern: error instanceof DiaryProblem && error.concern, record: null };
  }
}

async function readTheirs(input: SaveInput): Promise<EntryBody | null> {
  try {
    const rows = await input.api.entries(input.day, input.day);
    const row = rows.find((r) => r.id === input.entryId);
    return row ? await openEntry(input.key, input.userId, row.id, row.entry) : null;
  } catch {
    return null;
  }
}

export async function saveEntry(input: SaveInput): Promise<SaveResult> {
  const { concern, record } = await analyse(input);
  const entry = await sealEntry(input.key, input.userId, input.entryId, {
    text: input.text,
    mood: input.mood,
  });
  const sealed = record && (await sealRecord(input.key, input.userId, input.entryId, record));
  try {
    const saved = await input.api.putEntry(
      input.entryId,
      { day: input.day, entry, record: sealed },
      input.revision === null ? 'create' : { revision: input.revision },
    );
    return { kind: 'saved', revision: saved.revision, concern, recordPending: record === null };
  } catch (error) {
    if (status(error) !== 412 && status(error) !== 404) throw error;
    const revision = error instanceof DiaryProblem ? error.revision : null;
    const theirs = await readTheirs(input);
    if (revision !== null && theirs?.text === input.text && theirs.mood === input.mood)
      return { kind: 'saved', revision, concern, recordPending: record === null };
    return { kind: 'conflict', revision, theirs };
  }
}
