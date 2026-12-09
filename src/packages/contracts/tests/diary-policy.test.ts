import { expect, test } from 'vitest';
import { DiaryEntrySaved, SERVICE_POLICY, STREAMS, UserDeleted } from '../src/index.js';

test('diary publishes its own subjects and consumes only user.deleted', () => {
  expect(SERVICE_POLICY.diary.publish).toEqual(['diary.>']);
  expect(SERVICE_POLICY.diary.consume).toEqual([
    { stream: 'AUTH', filter: UserDeleted.type, durable: 'diary-user-deleted' },
  ]);
  expect(STREAMS).toContainEqual({ name: 'DIARY', subjects: ['diary.>'], maxAgeHours: 720 });
});

test('analytics consumes the redacted diary event', () => {
  expect(SERVICE_POLICY.analytics.consume).toContainEqual({
    stream: 'DIARY',
    filter: DiaryEntrySaved.type,
    durable: 'analytics-diary-saved',
  });
});

test('diary.entry.saved carries ids and a day only', () => {
  expect(DiaryEntrySaved.data.safeParse({ userId: 'u', day: '2026-12-08' }).success).toBe(true);
  expect(
    DiaryEntrySaved.data.safeParse({ userId: 'u', day: '2026-12-08', mood: 'low' }).success,
  ).toBe(false);
  expect(DiaryEntrySaved.data.safeParse({ userId: 'u', day: '08-12-2026' }).success).toBe(false);
});
