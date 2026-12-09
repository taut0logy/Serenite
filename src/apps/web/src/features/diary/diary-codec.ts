import type { DiaryPaths } from '@serenite/api-client';
import { decryptJson, encryptJson, makeContext, type Bytes } from '@serenite/crypto';

export const MOODS = ['very_low', 'low', 'okay', 'good', 'great'] as const;
export type Mood = (typeof MOODS)[number];
export type Kind = 'week' | 'month';
export type DiaryRecord =
  DiaryPaths['/v1/diary/analyze']['post']['responses']['200']['content']['application/json']['record'] &
    object;
export interface EntryBody {
  text: string;
  mood: Mood | null;
}

const entryContext = (userId: string, id: string) => makeContext('diary-entry', userId, id);
const recordContext = (userId: string, id: string) => makeContext('diary-record', userId, id);
const rollupContext = (userId: string, kind: Kind, start: string) =>
  makeContext('diary-rollup', userId, `${kind}-${start}`);

const isMood = (value: unknown): value is Mood => MOODS.includes(value as Mood);

function checkEntry(body: EntryBody): EntryBody {
  if (typeof body?.text !== 'string' || (body.mood !== null && !isMood(body.mood)))
    throw new Error('unreadable entry');
  return { text: body.text, mood: body.mood };
}

function checkRecord(record: DiaryRecord): DiaryRecord {
  if (typeof record?.summary !== 'string') throw new Error('unreadable record');
  return {
    summary: record.summary,
    mood: isMood(record.mood) ? record.mood : null,
    themes: Array.isArray(record.themes) ? record.themes.filter((t) => typeof t === 'string') : [],
    plans: Array.isArray(record.plans)
      ? record.plans.filter((p) => typeof p?.text === 'string')
      : [],
  };
}

export const sealEntry = (key: Bytes, userId: string, id: string, body: EntryBody) =>
  encryptJson(key, body, entryContext(userId, id));

export const openEntry = async (key: Bytes, userId: string, id: string, blob: string) =>
  checkEntry(await decryptJson<EntryBody>(key, blob, entryContext(userId, id)));

export const sealRecord = (key: Bytes, userId: string, id: string, record: DiaryRecord) =>
  encryptJson(key, record, recordContext(userId, id));

export const openRecord = async (key: Bytes, userId: string, id: string, blob: string) =>
  checkRecord(await decryptJson<DiaryRecord>(key, blob, recordContext(userId, id)));

export const sealRollup = (
  key: Bytes,
  userId: string,
  kind: Kind,
  start: string,
  record: DiaryRecord,
) => encryptJson(key, record, rollupContext(userId, kind, start));

export const openRollup = async (
  key: Bytes,
  userId: string,
  kind: Kind,
  start: string,
  blob: string,
) => checkRecord(await decryptJson<DiaryRecord>(key, blob, rollupContext(userId, kind, start)));
