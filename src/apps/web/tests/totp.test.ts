import { expect, test } from 'vitest';
import { totp } from './e2e/support/totp';

// RFC 6238 appendix B, SHA-1 secret "12345678901234567890", last six digits of the 8-digit codes
const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

test.each([
  [59, '287082'],
  [1111111109, '081804'],
  [1234567890, '005924'],
])('matches the RFC 6238 vector at %i s', (seconds, code) => {
  expect(totp(secret, seconds * 1000)).toBe(code);
});

test('ignores spaces and lower case in the shown secret', () => {
  expect(totp('gezd gnbv gy3t qojq gezd gnbv gy3t qojq', 59_000)).toBe('287082');
});
