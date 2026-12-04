import { expect, test, vi } from 'vitest';
import { z } from 'zod';
import { buildEnvelope, defineEvent, newEventId } from '../src/index.js';

const Sample = defineEvent({
  service: 'profile',
  aggregate: 'assessment',
  name: 'completed',
  version: 1,
  data: z.object({ userId: z.string() }),
});

test('type follows the subject convention', () => {
  expect(Sample.type).toBe('profile.assessment.completed.v1');
});

test('invalid names are refused', () => {
  const data = z.object({});
  expect(() =>
    defineEvent({ service: 'Profile', aggregate: 'a', name: 'b', version: 1, data }),
  ).toThrow();
  expect(() =>
    defineEvent({ service: 'p', aggregate: 'a', name: 'b', version: 0, data }),
  ).toThrow();
});

test('buildEnvelope produces a valid envelope', () => {
  const e = buildEnvelope(Sample, {
    subject: 'user/1',
    aggregateVersion: 3,
    data: { userId: '1' },
    now: new Date('2026-12-04T10:00:00Z'),
  });
  expect(Sample.envelope.parse(e)).toEqual(e);
  expect(e).toMatchObject({
    specversion: '1.0',
    source: 'profile',
    time: '2026-12-04T10:00:00.000Z',
    aggregateVersion: 3,
  });
});

test('envelope rejects bad data', () => {
  const e = buildEnvelope(Sample, {
    subject: 'user/1',
    aggregateVersion: 1,
    data: { userId: '1' },
  });
  expect(Sample.envelope.safeParse({ ...e, data: { userId: 5 } }).success).toBe(false);
});

test('event ids are uuidv7 and increase', () => {
  const a = newEventId();
  const b = newEventId();
  expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  expect(a < b).toBe(true);
});

test('event ids increase within one millisecond, past counter overflow', () => {
  const spy = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1_000_000);
  try {
    const ids = Array.from({ length: 5000 }, () => newEventId());
    expect(ids.every((id, i) => i === 0 || (ids[i - 1] ?? '') < id)).toBe(true);
  } finally {
    spy.mockRestore();
  }
});
