import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  ACCOUNT_REDIRECTS,
  ACCOUNT_TABS,
  emailChangedPath,
  initialsOf,
} from '../src/features/account/account-paths';
import { changeEmailSchema } from '../src/features/account/schemas';

const page = (path: string) => `src/app/[locale]/(site)/(account)${path}/page.tsx`;

test('the old account pages redirect to pages that exist', () => {
  expect(ACCOUNT_REDIRECTS).toEqual({
    index: '/account/profile',
    notifications: '/account/preferences',
    privateEntries: '/account/security',
  });
  for (const target of Object.values(ACCOUNT_REDIRECTS))
    expect(existsSync(page(target))).toBe(true);
  for (const tab of ACCOUNT_TABS) expect(existsSync(page(`/account/${tab}`))).toBe(true);
});

test('the email-change link returns to the profile page in the same language', () => {
  expect(emailChangedPath('en')).toBe('/account/profile?email=changed');
  expect(emailChangedPath('bn')).toBe('/bn/account/profile?email=changed');
});

test('initials come from the first two words', () => {
  expect(initialsOf('  ana maria silva ')).toBe('AM');
  expect(initialsOf('Rafi')).toBe('R');
});

const messages = (key: string) => key;

test('the new email must be valid and different from the current one', () => {
  const schema = changeEmailSchema(messages, 'Me@Example.com');
  expect(schema.safeParse({ email: ' new@example.com ' })).toMatchObject({
    success: true,
    data: { email: 'new@example.com' },
  });
  const same = schema.safeParse({ email: 'me@example.com' });
  expect(same.error?.issues[0]?.message).toBe('email_same');
  expect(schema.safeParse({ email: 'nope' }).error?.issues[0]?.message).toBe('email_invalid');
});
