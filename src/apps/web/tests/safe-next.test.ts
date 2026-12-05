import { expect, test } from 'vitest';
import { safeNext } from '../src/lib/safe-next';

test.each([
  ['/en/account', '/account'],
  ['/bn/account?x=1', '/account?x=1'],
  ['/account', '/account'],
  ['/en', '/'],
  ['/engine', '/engine'],
  ['/en/https://evil.com', '/https://evil.com'],
  ['/en//evil.com', '/account'],
  ['/bn//evil.com', '/account'],
  ['/en/\\evil.com', '/account'],
  ['/en/%2F/evil.com', '/account'],
  ['//evil.com', '/account'],
  ['https://evil.com', '/account'],
  ['evil.com', '/account'],
  [null, '/account'],
])('safeNext(%j) is %j', (input, expected) => expect(safeNext(input)).toBe(expected));
