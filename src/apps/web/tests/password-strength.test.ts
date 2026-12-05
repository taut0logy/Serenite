import { describe, expect, it } from 'vitest';
import { passwordStrength } from '../src/features/auth/password-strength';

describe('passwordStrength', () => {
  it.each([
    ['', 0],
    ['short1!', 0],
    ['aaaaaaaaaaaaaaaa', 1],
    ['abcdefghijkl', 1],
    ['abcdefghijklmnop', 2],
    ['Abcdefghij1!', 2],
    ['Abcdefghijklmnop1!', 3],
  ] as const)('rates %j as %i', (password, level) =>
    expect(passwordStrength(password)).toBe(level),
  );
});
