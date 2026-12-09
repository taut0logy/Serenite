import type { Bytes } from '@serenite/crypto';
import { ApiProblem } from '../vault/api-problem';
import type { DiaryApi, Locale } from './diary-api';
import { DiaryProblem } from './diary-problem';
import { openEntry, openRecord, sealRecord, sealRollup, type DiaryRecord } from './diary-codec';
import { addDays, periodEnd } from './dates';

const PENDING_DAYS = 31;
const MAX_RECORDS = 31;

export interface MaintainInput {
  api: DiaryApi;
  key: Bytes;
  userId: string;
  today: string;
  locale: Locale;
  onConcern: () => void;
  onSaved: () => void;
  cancelled: () => boolean;
}

const limited = (error: unknown) => error instanceof ApiProblem && error.status === 429;

export async function fillPendingRecords(input: MaintainInput) {
  const { api, key, userId } = input;
  const rows = await api.entries(addDays(input.today, -PENDING_DAYS), input.today);
  for (const row of rows) {
    if (row.record !== null || input.cancelled()) continue;
    try {
      const body = await openEntry(key, userId, row.id, row.entry);
      const out = await api.analyze(body.text, input.today, input.locale);
      if (out.concern) input.onConcern();
      if (!out.record) continue;
      const record = await sealRecord(key, userId, row.id, out.record);
      await api.putEntry(
        row.id,
        { day: row.day, entry: row.entry, record },
        { revision: row.revision },
      );
      input.onSaved();
    } catch (error) {
      if (error instanceof DiaryProblem && error.concern) input.onConcern();
      if (limited(error)) return;
    }
  }
}

async function periodRecords(input: MaintainInput, start: string, end: string) {
  const rows = await input.api.entries(start, end);
  const records: DiaryRecord[] = [];
  for (const row of rows) {
    if (row.record === null) continue;
    try {
      records.push(await openRecord(input.key, input.userId, row.id, row.record));
    } catch {
      continue;
    }
  }
  return records.slice(0, MAX_RECORDS);
}

export async function fillDueRollups(input: MaintainInput) {
  const { api, key, userId } = input;
  for (const { kind, start } of await api.due(input.today)) {
    if (input.cancelled()) return;
    if (kind !== 'week' && kind !== 'month') continue;
    try {
      const end = periodEnd(kind, start);
      const records = await periodRecords(input, start, end);
      if (records.length === 0) continue;
      const { record } = await api.analyzeRollup(kind, records, input.locale);
      if (!record) continue;
      const existing = (await api.rollups(start, end)).find(
        (r) => r.kind === kind && r.start === start,
      );
      const blob = await sealRollup(key, userId, kind, start, record);
      await api.putRollup(kind, start, blob, existing ? { revision: existing.revision } : 'create');
    } catch (error) {
      if (limited(error)) return;
    }
  }
}

export async function maintain(input: MaintainInput) {
  await fillPendingRecords(input);
  await fillDueRollups(input);
}
