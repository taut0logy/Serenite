import { expect, test } from 'vitest';
import { formatOccurrence } from '../src/features/groups/format-occurrence';

const start = '2026-12-10T14:00:00.000Z';
const end = '2026-12-10T15:00:00.000Z';

test('formatOccurrence shows the group zone only when it differs and formats bn digits', () => {
  const same = formatOccurrence(start, end, 'en', 'Asia/Dhaka', 'Asia/Dhaka');
  expect(same.zoneNote).toBeNull();
  expect(same.when).toMatch(/8:00.*9:00/);

  const other = formatOccurrence(start, end, 'en', 'Europe/London', 'Asia/Dhaka');
  expect(other.when).toMatch(/2:00.*3:00/);
  expect(other.zoneNote).toMatch(/8:00.*Asia\/Dhaka/);

  const bangla = formatOccurrence(start, end, 'bn', 'Asia/Dhaka', 'Asia/Dhaka');
  expect(bangla.when).toMatch(/[০-৯]/);
  expect(bangla.when).not.toMatch(/\d/);
});
