import type { DeliverMessage } from '@serenite/contracts';
import { CRISIS_RESOURCES, dialable } from '@serenite/crisis';
import { expect, test, vi } from 'vitest';
import { deliverMessage } from '../src/application/deliver-message.js';
import { renderContactMessage } from '../src/domain/contact-templates.js';
import { createSmsLogSender } from '../src/infrastructure/sms-log-sender.js';

const msg = (over: Partial<DeliverMessage> = {}): DeliverMessage => ({
  channel: 'email',
  to: 'friend@example.com',
  template: 'contact_alert',
  locale: 'en',
  params: { senderName: 'Your cousin' },
  ...over,
});

test('the alert says only the sender name, need for support and crisis numbers', () => {
  for (const locale of ['en', 'bn'] as const) {
    const { text, html } = renderContactMessage(msg({ locale }));
    for (const r of CRISIS_RESOURCES.filter((x) => x.kind !== 'health')) {
      expect(text).toContain(dialable(r.number));
    }
    expect(text).toContain('Your cousin');
    expect(html).not.toContain('http');
  }
  expect(renderContactMessage(msg()).text.split('\n\n')).toHaveLength(3);
});

test('the sender name is escaped and the invite needs a safe https link', () => {
  const evil = msg({ params: { senderName: '<b>x</b>' } });
  expect(renderContactMessage(evil).html).toContain('&lt;b&gt;');
  const invite = (link?: string) =>
    msg({ template: 'contact_invite', params: { senderName: 'Ana', ...(link && { link }) } });
  expect(renderContactMessage(invite('https://serenite.app/c/1'), undefined).text).toContain(
    'https://serenite.app/c/1',
  );
  expect(() => renderContactMessage(invite())).toThrow();
  expect(() => renderContactMessage(invite('http://evil.test/'))).toThrow();
});

test('sms goes to the log sender, which logs channel and template but never the number', async () => {
  const lines: Array<Record<string, unknown>> = [];
  const log = { info: (o: Record<string, unknown>) => void lines.push(o) } as never;
  const mail = { send: vi.fn() };
  await deliverMessage(msg({ channel: 'sms', to: '+8801700000000' }), {
    mail,
    sms: createSmsLogSender(log),
  });
  expect(mail.send).not.toHaveBeenCalled();
  expect(lines).toEqual([{ channel: 'sms', template: 'contact_alert' }]);
  expect(JSON.stringify(lines)).not.toContain('8801700000000');
});
