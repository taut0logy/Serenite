import type { AddressInfo } from 'node:net';
import type { DeliverMessage } from '@serenite/contracts';
import { CRISIS_RESOURCES, dialable } from '@serenite/crisis';
import {
  createLogger,
  createService,
  createServiceTokenVerifier,
  signServiceToken,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, type CryptoKey } from 'jose';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { registerInternalRoutes } from '../../src/http/internal-routes.js';
import { createSmsLogSender } from '../../src/infrastructure/sms-log-sender.js';
import { SmtpMailSender } from '../../src/infrastructure/smtp-mail-sender.js';

const MAILPIT = 'http://127.0.0.1:8025';
const logs: string[] = [];
let base = '';
let assistantKey: CryptoKey;
let otherKey: CryptoKey;
let stop: () => Promise<void>;

const body = (over: Partial<DeliverMessage> = {}): DeliverMessage => ({
  channel: 'email',
  to: `alert-${Date.now()}@example.com`,
  template: 'contact_alert',
  locale: 'en',
  params: { senderName: 'Your cousin' },
  ...over,
});
const send = async (token: string | null, b: DeliverMessage) =>
  fetch(`${base}/internal/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(b),
  });
const sign = (issuer: string, privateKey: CryptoKey) =>
  signServiceToken({ issuer, audience: 'notify', privateKey, kid: 'k1' });

beforeAll(async () => {
  const [a, o] = [await generateKeyPair('EdDSA'), await generateKeyPair('EdDSA')];
  assistantKey = a.privateKey;
  otherKey = o.privateKey;
  const jwk = async (k: CryptoKey) => ({ ...(await exportJWK(k)), kid: 'k1' });
  const log = createLogger({
    service: 'notify',
    level: 'info',
    destination: { write: (l: string) => void logs.push(l) },
  });
  const app = await createService({ name: 'notify', publicPort: 0, internalPort: 0, logger: log });
  registerInternalRoutes(app.internal, {
    mail: new SmtpMailSender('smtp://127.0.0.1:1025', 'Serenite <no-reply@serenite.test>'),
    sms: createSmsLogSender(log),
    verify: createServiceTokenVerifier({
      audience: 'notify',
      trusted: {
        assistant: createLocalJWKSet({ keys: [await jwk(a.publicKey)] }),
      },
    }),
  });
  await app.start();
  base = `http://127.0.0.1:${(app.internal.server.address() as AddressInfo).port}`;
  stop = () => app.stop();
}, 60_000);
afterAll(() => stop());

test('no token or a token from another issuer is 401', async () => {
  expect((await send(null, body())).status).toBe(401);
  expect((await send(await sign('groups', otherKey), body())).status).toBe(401);
  expect((await send(await sign('assistant', otherKey), body())).status).toBe(401);
});

test('an email alert reaches the mailbox with crisis numbers and is accepted with 202', async () => {
  const b = body();
  expect((await send(await sign('assistant', assistantKey), b)).status).toBe(202);
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${b.to}`)}`);
  const { messages } = (await res.json()) as { messages: Array<{ ID: string }> };
  expect(messages).toHaveLength(1);
  const mail = (await (await fetch(`${MAILPIT}/api/v1/message/${messages[0]!.ID}`)).json()) as {
    Text: string;
  };
  for (const r of CRISIS_RESOURCES.filter((x) => x.kind !== 'health')) {
    expect(mail.Text).toContain(dialable(r.number));
  }
  expect(mail.Text).toContain('Your cousin');
});

test('sms is accepted and the log holds channel and template but not the number', async () => {
  const b = body({ channel: 'sms', to: '+8801799999999' });
  expect((await send(await sign('assistant', assistantKey), b)).status).toBe(202);
  expect(logs.join('\n')).toContain('contact_alert');
  expect(logs.join('\n')).not.toContain('8801799999999');
});
