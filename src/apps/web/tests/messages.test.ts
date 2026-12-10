import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';

const SAME_AS_ENGLISH = new Set([
  'metadata.title',
  'shell.brand',
  'locale.names.en',
  'locale.names.bn',
  'landing.closing.product',
  'landing.closing.english',
  'landing.closing.bangla',
  'landing.hero.companion.q',
  'landing.hero.companion.a',
]);

function leaves(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  return Object.entries(node as object).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
}

const english = new Map(leaves(en));
const bangla = new Map(leaves(bn));

test('en and bn define the same keys', () => {
  expect([...bangla.keys()].sort()).toEqual([...english.keys()].sort());
});

test('bn values are filled in and translated', () => {
  const bad = [...bangla].filter(
    ([key, value]) =>
      value.trim() === '' || (value === english.get(key) && !SAME_AS_ENGLISH.has(key)),
  );
  expect(bad.map(([key]) => key)).toEqual([]);
});
