import { expect, test } from 'vitest';
import { facilitatorDeadline } from '../src/domain/meeting-clock.js';

const ends = new Date('2026-12-06T11:00:00Z');

test('facilitatorDeadline is null without an absence, else since plus the limit', () => {
  expect(facilitatorDeadline(null, 1000)).toBeNull();
  expect(facilitatorDeadline(ends, 1000)).toEqual(new Date(ends.getTime() + 1000));
});
