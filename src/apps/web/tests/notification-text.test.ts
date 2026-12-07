import { NOTIFICATION_KINDS } from '@serenite/contracts';
import { expect, test } from 'vitest';
import bn from '../src/i18n/messages/bn.json';
import en from '../src/i18n/messages/en.json';
import { notificationKey } from '../src/features/notifications/notification-text';

test('every notification kind has an en and bn message key', () => {
  for (const kind of NOTIFICATION_KINDS) {
    const name = notificationKey(kind).replace('text.', '');
    expect(en.notifications.text).toHaveProperty(name);
    expect(bn.notifications.text).toHaveProperty(name);
  }
});
