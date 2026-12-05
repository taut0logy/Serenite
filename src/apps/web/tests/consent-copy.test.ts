import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';

const FORBIDDEN = [
  /anonym/i,
  /unlink/i,
  /cannot be traced/i,
  /encrypt/i,
  /(can|may) delete your contributions/i,
  /বেনামী|বেনামি|এনক্রিপ্ট|অজ্ঞাতনামা/,
];

const text = (c: typeof en.results.consent) =>
  [c.description, c.offNote, c.intro, ...Object.values(c.points), c.understand].join('\n');

test.each([
  ['en', en],
  ['bn', bn],
])('%s consent copy makes no forbidden claim', (_, messages) => {
  const copy = text(messages.results.consent);
  expect(FORBIDDEN.filter((re) => re.test(copy))).toEqual([]);
});

test('en consent copy carries every required disclosure', () => {
  const copy = text(en.results.consent);
  for (const re of [
    /without your account id/,
    /plain item answers, with the date and how long/,
    /full access to our database could match/,
    /logs record your IP address and the time/,
    /stop sending future answers\. We cannot take back/,
    /not deleted when you delete your account/,
    /confirm below/,
  ])
    expect(copy).toMatch(re);
});
