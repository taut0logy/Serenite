import { expect, test } from 'vitest';
import { honeypotFilled, isDisposableEmail } from '../src/domain/sign-up-policy.js';

test('listed domains and their subdomains are disposable, case-insensitively', () => {
  expect(isDisposableEmail('x@mailinator.com')).toBe(true);
  expect(isDisposableEmail('x@Sub.MAILINATOR.com')).toBe(true);
  expect(isDisposableEmail('x@example.com')).toBe(false);
  expect(isDisposableEmail('x@serenite-mailinator.com')).toBe(false);
});

test('honeypot counts as filled for anything but an absent or empty value', () => {
  expect(honeypotFilled(undefined)).toBe(false);
  expect(honeypotFilled('')).toBe(false);
  expect(honeypotFilled(' ')).toBe(true);
  expect(honeypotFilled('https://spam.example')).toBe(true);
});
