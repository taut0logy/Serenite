import { expect, test } from 'vitest';
import { safeNext } from '../src/lib/safe-next';

test.each([
  ['/en/account', '/account'],
  ['/bn/account?x=1', '/account?x=1'],
  ['/account', '/account'],
  ['/en', '/'],
  ['/engine', '/engine'],
  ['/en/https://evil.com', '/https://evil.com'],
  ['/en//evil.com', '/home'],
  ['/bn//evil.com', '/home'],
  ['/en/\\evil.com', '/home'],
  ['/en/%2F/evil.com', '/home'],
  ['//evil.com', '/home'],
  ['https://evil.com', '/home'],
  ['evil.com', '/home'],
  [null, '/home'],
])('safeNext(%j) is %j', (input, expected) => expect(safeNext(input)).toBe(expected));
