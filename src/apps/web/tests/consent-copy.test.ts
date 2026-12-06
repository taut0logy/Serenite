import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';

const FORBIDDEN = [
  /anonym/i,
  /unlink/i,
  /cannot be traced/i,
  /encrypt/i,
  /(can|may) delete your contributions/i,
  /বেনামী|বেনামি|এনক্রিপ্ট|অজ্ঞাত|শনাক্ত করা যাবে না|খুঁজে পাওয়া যাবে না/,
];

const strings = (c: typeof en.results.consent) => [
  ...Object.values(c).filter((v): v is string => typeof v === 'string'),
  ...Object.values(c.points),
];

// One distinctive phrase per required disclosure; dropping a point fails its language.
const REQUIRED = {
  en: {
    noAccountId: /without your account id/,
    plain: /plain item answers, with the date and how long each answer took/,
    match: /full access to our database could match/,
    logs: /logs record your IP address and the time/,
    withdraw: /stop sending future answers\. We cannot take back/,
    keep: /not deleted when you delete your account/,
    confirm: /confirm below/,
  },
  bn: {
    noAccountId: /অ্যাকাউন্ট আইডি ছাড়াই/,
    plain: /পড়ার মতো প্রশ্নভিত্তিক উত্তর.*তারিখ.*কত সময় লেগেছে/,
    match: /পূর্ণ প্রবেশাধিকার.*মেলাতে পারেন/,
    logs: /লগে.*আইপি ঠিকানা এবং সময়/,
    withdraw: /আর উত্তর পাঠানো হবে না.*ফেরত নেওয়া যায় না/,
    keep: /অ্যাকাউন্ট মুছে ফেললেও.*মোছা হয় না/,
    confirm: /নিচে নিশ্চিত করবেন/,
  },
} as const;

test.each([
  ['en', en],
  ['bn', bn],
] as const)('%s consent copy makes no forbidden claim', (_, messages) => {
  const copy = strings(messages.results.consent).join('\n');
  expect(FORBIDDEN.filter((re) => re.test(copy))).toEqual([]);
});

test.each([
  ['en', en],
  ['bn', bn],
] as const)('%s consent points carry every required disclosure', (lang, messages) => {
  const points = messages.results.consent.points as Record<string, string>;
  for (const [key, re] of Object.entries(REQUIRED[lang])) expect(points[key]).toMatch(re);
});

const GLOBAL_CLAIM =
  /(?<!detailed )answers (stay|are|remain) encrypted|your answers are encrypted|আপনার উত্তর এনক্রিপ্টেড|আপনার উত্তর (আপনার ডিভাইসেই )?এনক্রিপ্ট/;

const leaves = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [];

test.each([
  ['en', en],
  ['bn', bn],
] as const)('%s assessment copy makes no blanket encryption claim', (_, messages) => {
  expect(leaves(messages.assessment).filter((t) => GLOBAL_CLAIM.test(t))).toEqual([]);
});
