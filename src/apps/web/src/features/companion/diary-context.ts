import type { Bytes } from '@serenite/crypto';
import { addDays } from '../diary/dates';
import type { DiaryApi } from '../diary/diary-api';
import { openRecord, openRollup, type Kind } from '../diary/diary-codec';

const DAYS = 14;
const WEEKS = 28;
const MONTHS = 180;

export interface DiaryContext {
  daily: string[];
  weekly: string[];
  monthly: string[];
}

async function summaries<T extends { blob: string; start: string; kind: string }>(
  rows: T[],
  open: (row: T) => Promise<{ summary: string }>,
) {
  const out = await Promise.all(
    rows.map((r) =>
      open(r).then(
        (o) => `${r.start}: ${o.summary}`,
        () => null,
      ),
    ),
  );
  return out.filter((s): s is string => s !== null);
}

// Best effort: the conversation goes ahead without the diary when it cannot be read.
export async function diaryContext(
  api: Pick<DiaryApi, 'entries' | 'rollups'>,
  key: Bytes,
  userId: string,
  today: string,
): Promise<DiaryContext | undefined> {
  try {
    const entries = await api.entries(addDays(today, -DAYS), today);
    const daily = (
      await Promise.all(
        entries.map((e) =>
          e.record
            ? openRecord(key, userId, e.id, e.record).then(
                (r) => `${e.day}: ${r.summary}`,
                () => null,
              )
            : Promise.resolve(null),
        ),
      )
    ).filter((s): s is string => s !== null);
    const rollups = await api.rollups(addDays(today, -MONTHS), today);
    const of = (kind: Kind, from: string) =>
      summaries(
        rollups.filter((r) => r.kind === kind && r.start >= from),
        (r) => openRollup(key, userId, kind, r.start, r.blob),
      );
    return {
      daily,
      weekly: await of('week', addDays(today, -WEEKS)),
      monthly: await of('month', addDays(today, -MONTHS)),
    };
  } catch {
    return undefined;
  }
}
