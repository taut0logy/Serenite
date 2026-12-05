import { expect, test } from 'vitest';
import { reassessmentStatus } from '../src/application/reassessment-status.js';
import type { AssessmentRow } from '../src/application/ports.js';

const DAY = 86_400_000;
const done = new Date('2026-01-01T00:00:00Z');
const due = async (escalated: boolean, afterMs: number): Promise<boolean> =>
  (
    await reassessmentStatus(
      {
        reader: {
          page: () =>
            Promise.resolve([
              { completedAt: done, riskEscalated: escalated } as unknown as AssessmentRow,
            ]),
        },
        clock: () => new Date(done.getTime() + afterMs),
      },
      'u',
    )
  ).due;

test('due flips exactly at 14 days, and at 7 when escalated', async () => {
  expect(await due(false, 14 * DAY - 1)).toBe(false);
  expect(await due(false, 14 * DAY)).toBe(true);
  expect(await due(true, 7 * DAY - 1)).toBe(false);
  expect(await due(true, 7 * DAY)).toBe(true);
});
