import { buildEnvelope, EmailRequested } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { deliverEmail } from '../src/application/deliver-email.js';
import {
  MailError,
  type Delivery,
  type DeliveryLog,
  type MailSender,
} from '../src/application/ports.js';

const event = buildEnvelope(EmailRequested, {
  subject: 'user-1',
  aggregateVersion: 1,
  data: { template: 'verify-email', to: 'A@Example.com', name: 'Ana', url: 'https://s.app/v' },
});

function fakeLog(opts: { suppressed?: boolean; sent?: number } = {}) {
  const records: Delivery[] = [];
  const suppressed: string[] = [];
  const log: DeliveryLog = {
    isSuppressed: () => Promise.resolve(opts.suppressed ?? false),
    sentWithin: () => Promise.resolve(opts.sent ?? 0),
    record: (d) => Promise.resolve(void records.push(d)),
    suppress: (to) => Promise.resolve(void suppressed.push(to)),
  };
  return { log, records, suppressed };
}

const sender = (send: MailSender['send']): MailSender & { calls: number } => {
  const s = { calls: 0, send: (m: Parameters<MailSender['send']>[0]) => (s.calls++, send(m)) };
  return s;
};

test('sends and records the message id', async () => {
  const { log, records } = fakeLog();
  const mail = sender(() => Promise.resolve({ messageId: '<m1>' }));
  await deliverEmail(event, { mail, deliveries: log });
  expect(records).toEqual([
    {
      eventId: event.id,
      template: 'verify-email',
      to: 'a@example.com',
      status: 'sent',
      messageId: '<m1>',
    },
  ]);
});

test('permanent rejection suppresses the address', async () => {
  const { log, records, suppressed } = fakeLog();
  const mail = sender(() =>
    Promise.reject(new MailError('smtp 550 at RCPT TO', true, '550 <a@example.com> unknown')),
  );
  await deliverEmail(event, { mail, deliveries: log });
  expect(records[0]).toMatchObject({ status: 'failed', error: '550 <a@example.com> unknown' });
  expect(suppressed).toEqual(['a@example.com']);
});

test('transient failure throws and records nothing', async () => {
  const { log, records } = fakeLog();
  const mail = sender(() => Promise.reject(new MailError('connection refused', false)));
  await expect(deliverEmail(event, { mail, deliveries: log })).rejects.toThrow('refused');
  expect(records).toEqual([]);
});

test('suppressed and throttled recipients are recorded, not sent', async () => {
  for (const [opts, status] of [
    [{ suppressed: true }, 'suppressed'],
    [{ sent: 5 }, 'throttled'],
  ] as const) {
    const { log, records } = fakeLog(opts);
    const mail = sender(() => Promise.resolve({ messageId: 'x' }));
    await deliverEmail(event, { mail, deliveries: log });
    expect(mail.calls).toBe(0);
    expect(records[0]?.status).toBe(status);
  }
});
