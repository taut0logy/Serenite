import { expect, test } from 'vitest';
import { moveRefusal } from '../src/domain/move-rules.js';

test('a waitlist admits a move into a full group and nothing else', () => {
  expect(moveRefusal('full', true)).toBeNull();
  expect(moveRefusal('full', false)).toBe('full');
  expect(moveRefusal('blocked', true)).toBe('blocked');
  expect(moveRefusal('leads_group', true)).toBe('leads_group');
  expect(moveRefusal(null, false)).toBeNull();
});
