import { expect, test } from 'vitest';
import { parseProviders, socialError } from '../src/features/auth/social-providers';

test.each([
  [undefined, []],
  ['', []],
  ['google', ['google']],
  [' GitHub , google ', ['google', 'github']],
  ['google,google,facebook', ['google']],
  ['google github', ['google', 'github']],
])('parseProviders(%j) is %j', (raw, expected) => {
  expect(parseProviders(raw)).toEqual(expected);
});

test.each([
  [null, null],
  ['account_not_linked', 'linkExists'],
  ['unable_to_link_account', 'linkExists'],
  ['access_denied', 'cancelled'],
  ['state_mismatch', 'failed'],
  ['anything', 'failed'],
])('socialError(%j) is %j', (code, expected) => {
  expect(socialError(code)).toBe(expected);
});
