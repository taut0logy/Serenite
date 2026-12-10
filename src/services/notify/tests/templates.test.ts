import { expect, test } from 'vitest';
import { renderEmail } from '../src/domain/templates.js';
import type { EmailRequest } from '../src/domain/email-request.js';

type Verify = Extract<EmailRequest, { template: 'verify-email' }>;

const verify = (over: Partial<Verify> = {}): Verify => ({
  template: 'verify-email',
  to: 'a@example.com',
  name: 'Ana',
  url: 'https://serenite.app/verify?t=1',
  ...over,
});

test('values are escaped and links must be https', () => {
  expect(renderEmail(verify({ name: '<b>x</b>' }), 'en').html).toContain('&lt;b&gt;');
  expect(renderEmail(verify({ url: 'https://x.test/?a=1&b=2' }), 'en').html).toContain(
    'a=1&amp;b=2',
  );
  expect(() => renderEmail(verify({ url: 'javascript:alert(1)' }), 'en')).toThrow();
  expect(() => renderEmail(verify({ url: 'http://evil.test/' }), 'en')).toThrow();
  expect(() => renderEmail(verify({ url: 'https://user:pw@evil.test/' }), 'en')).toThrow();
});

test('the configured dev origin may use http', () => {
  const dev = 'http://127.0.0.1:8081';
  expect(renderEmail(verify({ url: `${dev}/verify` }), 'en', dev).text).toContain(`${dev}/verify`);
  expect(() => renderEmail(verify({ url: 'http://127.0.0.1:9999/x' }), 'en', dev)).toThrow();
});

test('every template renders subject, html and text', () => {
  const exists: EmailRequest = {
    template: 'account-exists',
    to: 'a@example.com',
    name: 'Ana',
    signInUrl: 'https://serenite.app/sign-in',
    resetUrl: 'https://serenite.app/forgot',
  };
  const reset: EmailRequest = { ...verify(), template: 'reset-password' };
  const plain = { to: 'a@example.com', name: 'Ana' };
  const more: EmailRequest[] = [
    { template: 'two-factor-reset', ...plain },
    { template: 'account-suspended', ...plain },
    { template: 'change-email-verify', ...plain, url: 'https://serenite.app/v?t=1' },
    { template: 'email-changed-notice', ...plain, newEmail: 'new@example.com' },
  ];
  for (const req of [verify(), reset, exists, ...more]) {
    const out = renderEmail(req, 'en');
    expect(out.subject).not.toBe('');
    expect(out.text).toContain('Ana');
  }
  expect(renderEmail(exists, 'en').html).toContain('https://serenite.app/forgot');
});
