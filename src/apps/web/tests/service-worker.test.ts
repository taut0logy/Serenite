import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const isPath = runInNewContext(`${source.slice(0, source.indexOf('const text'))}; isPath`, {
  URL,
  self: { location: { origin: 'https://serenite.test' } },
}) as (url: unknown) => boolean;

test('notification clicks open same-origin paths only', () => {
  expect(isPath('/support/queue/abc')).toBe(true);
  const backslash = String.fromCharCode(92);
  for (const bad of [
    '//evil.test',
    `/${backslash}evil.test`,
    'https://evil.test/',
    'javascript:alert(1)',
    '',
    null,
  ])
    expect(isPath(bad)).toBe(false);
});
