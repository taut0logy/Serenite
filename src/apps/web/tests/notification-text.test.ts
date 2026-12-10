import { NOTIFICATION_KINDS } from '@serenite/contracts';
import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';
import { announcementText, notificationKey } from '../src/features/notifications/notification-text';

test('every notification kind has an en and bn message key', () => {
  for (const kind of NOTIFICATION_KINDS) {
    const name = notificationKey(kind).replace('text.', '');
    expect(en.notifications.text).toHaveProperty(name);
    expect(bn.notifications.text).toHaveProperty(name);
  }
});

test('an announcement shows in the reader language and falls back to the other one', () => {
  const a = { title: { en: 'Hello', bn: 'নমস্কার' }, body: { en: 'Body', bn: ' ' } };
  expect(announcementText(a, 'bn')).toEqual({ title: 'নমস্কার', body: 'Body' });
  expect(announcementText(a, 'en')).toEqual({ title: 'Hello', body: 'Body' });
});
