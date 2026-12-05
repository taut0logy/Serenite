import { expect, test } from 'vitest';
import { displayName } from '../src/domain/display-name.js';

test('displayName: first word, 40 chars, Member when empty or null', () => {
  expect(displayName('  Rahim   Uddin ')).toBe('Rahim');
  expect(displayName('x'.repeat(60))).toBe('x'.repeat(40));
  expect(displayName('')).toBe('Member');
  expect(displayName('   ')).toBe('Member');
  expect(displayName(null)).toBe('Member');
});
