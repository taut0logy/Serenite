import { expect, test } from 'vitest';
import { stripLocale } from '../src/lib/strip-locale';

test.each([
  ['/en/account', '/account'],
  ['/bn/account?x=1', '/account?x=1'],
  ['/account', '/account'],
  ['/en', '/'],
  ['/bn?x=1', '/?x=1'],
  ['/engine', '/engine'],
  ['/bn-news/a', '/bn-news/a'],
  ['/en/en/account', '/en/account'],
])('stripLocale(%j) is %j', (path, expected) => expect(stripLocale(path)).toBe(expected));
