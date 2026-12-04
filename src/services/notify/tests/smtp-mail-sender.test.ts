import type { NodemailerError } from 'nodemailer';
import { expect, test } from 'vitest';
import { toMailError } from '../src/infrastructure/smtp-mail-sender.js';

const smtpError = (fields: Partial<NodemailerError>): NodemailerError =>
  Object.assign(new Error('raw text with a@example.com'), fields);

test('only a recipient rejection is permanent, and no address leaks into the message', () => {
  const rcpt = toMailError(
    smtpError({
      code: 'EENVELOPE',
      command: 'RCPT TO',
      responseCode: 550,
      permanent: true,
      response: '550 5.1.1 <a@example.com> unknown',
    }),
  );
  expect(rcpt).toMatchObject({ permanent: true, message: 'smtp 550 at RCPT TO' });
  expect(rcpt.detail).toContain('a@example.com');
  expect(rcpt.cause).toBeUndefined();

  const auth = smtpError({
    code: 'EAUTH',
    command: 'AUTH PLAIN',
    responseCode: 535,
    permanent: true,
  });
  const sender = smtpError({
    code: 'EENVELOPE',
    command: 'MAIL FROM',
    responseCode: 550,
    permanent: true,
  });
  const refused = smtpError({ code: 'ESOCKET', command: 'CONN' });
  for (const err of [auth, sender, refused]) {
    const mapped = toMailError(err);
    expect(mapped.permanent).toBe(false);
    expect(mapped.message).not.toContain('@');
  }
});
