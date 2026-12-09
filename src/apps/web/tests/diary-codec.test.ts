import { generateMasterKey } from '@serenite/crypto';
import { expect, test } from 'vitest';
import type { DiaryRecord } from '../src/features/diary/diary-codec';
import {
  openEntry,
  openRecord,
  openRollup,
  sealEntry,
  sealRecord,
  sealRollup,
} from '../src/features/diary/diary-codec';
import { addDays, periodEnd } from '../src/features/diary/dates';

const key = generateMasterKey();
const record: DiaryRecord = {
  summary: 'A quiet day.',
  mood: 'okay',
  themes: ['rest'],
  plans: [{ text: 'Walk', on: '2026-12-10' }],
};

test('an entry round trips and is bound to its id and owner', async () => {
  const blob = await sealEntry(key, 'u1', 'e1', { text: 'hello', mood: 'good' });
  expect(await openEntry(key, 'u1', 'e1', blob)).toEqual({ text: 'hello', mood: 'good' });
  await expect(openEntry(key, 'u1', 'e2', blob)).rejects.toThrow();
  await expect(openEntry(key, 'u2', 'e1', blob)).rejects.toThrow();
});

test('an entry blob cannot be opened as a record or a rollup', async () => {
  const blob = await sealEntry(key, 'u1', 'e1', { text: 'x', mood: null });
  await expect(openRecord(key, 'u1', 'e1', blob)).rejects.toThrow();
  await expect(openRollup(key, 'u1', 'week', '2026-12-07', blob)).rejects.toThrow();
});

test('records and rollups round trip', async () => {
  expect(await openRecord(key, 'u1', 'e1', await sealRecord(key, 'u1', 'e1', record))).toEqual(
    record,
  );
  const rollup = await sealRollup(key, 'u1', 'week', '2026-12-07', record);
  expect(await openRollup(key, 'u1', 'week', '2026-12-07', rollup)).toEqual(record);
  await expect(openRollup(key, 'u1', 'month', '2026-12-07', rollup)).rejects.toThrow();
});

test('period ends match the service', () => {
  expect(periodEnd('week', '2026-12-07')).toBe('2026-12-13');
  expect(periodEnd('month', '2026-02-01')).toBe('2026-02-28');
  expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
});
