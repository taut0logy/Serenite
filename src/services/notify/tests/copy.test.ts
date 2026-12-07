import { NOTIFICATION_KINDS } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { renderNotificationEmail, renderPush } from '../src/domain/copy.js';

const SUPPORT = ['support_request', 'support_message', 'support_claimed', 'support_reply'] as const;

test('every kind renders in en and bn with no outside names, group names or message text', () => {
  for (const locale of ['en', 'bn'] as const) {
    for (const kind of NOTIFICATION_KINDS) {
      const mail = renderNotificationEmail(kind, locale, 'https://s.test/x', 'Ana');
      const push = renderPush(kind, locale, '/support');
      expect(mail.subject).toBe(push.body);
      expect(mail.text).toContain('https://s.test/x');
      expect(mail.text).toContain('Ana');
      expect(push.tag).toBe(kind);
    }
  }
  const lines = new Set(SUPPORT.map((k) => renderPush(k, 'en', '/support').body));
  expect([...lines]).toEqual(['You have a new message on Serenite']);
  expect(renderPush('session_reminder_24h', 'en', '/g').body).toBe(
    'You have a group session coming up',
  );
});

test('the recipient name is escaped in the email body', () => {
  expect(renderNotificationEmail('reassess_due', 'en', 'https://s.test/x', '<b>').html).toContain(
    '&lt;b&gt;',
  );
});

test('renderPush url is /bn-prefixed for bn and starts with a single slash', () => {
  expect(renderPush('reassess_due', 'bn', '/assessment').url).toBe('/bn/assessment');
  expect(renderPush('reassess_due', 'en', '/assessment').url).toBe('/assessment');
  expect(() => renderPush('reassess_due', 'en', '//evil.test')).toThrow();
  expect(() => renderPush('reassess_due', 'bn', 'https://evil.test')).toThrow();
});
