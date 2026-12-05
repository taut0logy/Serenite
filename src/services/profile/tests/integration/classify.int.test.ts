import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { SCALES } from '@serenite/assessment-banks';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { ITEMS } from '../../src/domain/items.js';
import { startProfile, waitFor, type Harness } from './harness.js';

let h: Harness;
let provider: Server;
let reply: (res: ServerResponse) => Promise<void>;
const seen: Array<{
  auth: string | undefined;
  url: string | undefined;
  body: { messages: unknown };
}> = [];
const [itemId, item] = [...ITEMS.entries()][0]!;
const path = '/v1/profile/classify';
const user = `user-${randomUUID()}`;
const ok = (content: string) => (res: ServerResponse) => {
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  return Promise.resolve();
};

beforeAll(async () => {
  provider = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      seen.push({
        auth: req.headers.authorization,
        url: req.url,
        body: JSON.parse(raw) as { messages: unknown },
      });
      void reply(res);
    });
  });
  await new Promise<void>((r) => provider.listen(0, '127.0.0.1', r));
  const port = (provider.address() as AddressInfo).port;
  h = await startProfile('profile_int_classify', {
    baseUrl: `http://127.0.0.1:${port}/v1/`,
    apiKey: 'k-test',
    model: 'm-test',
    timeoutMs: 300,
  });
});
afterAll(async () => {
  await h.stop();
  provider.close();
});
beforeEach(() => {
  seen.length = 0;
  reply = ok('1');
});
const classify = async (text: unknown, id: unknown = itemId) => {
  const res = await h.call(user, 'POST', path, { itemId: id, text });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

test('a clear answer maps through the provider, sending the bank labels for the item', async () => {
  expect(await classify('about half the time')).toEqual({
    status: 200,
    body: { optionIndex: 1, riskDetected: false },
  });
  const [call] = seen;
  expect(call).toMatchObject({ auth: 'Bearer k-test', url: '/v1/chat/completions' });
  expect(call!.body).toMatchObject({ model: 'm-test', temperature: 0, max_tokens: 8 });
  const prompt = JSON.stringify(call!.body.messages);
  for (const o of SCALES[item.scaleId]!.options) expect(prompt).toContain(o.label);
});

test('provider down, slow, failing or garbage gives optionIndex null and still 200', async () => {
  for (const r of [
    ok('UNCLEAR'),
    ok('9'),
    (res: ServerResponse) => {
      res.statusCode = 500;
      res.end('boom');
      return Promise.resolve();
    },
    (res: ServerResponse) => {
      res.end('not json');
      return Promise.resolve();
    },
    async (res: ServerResponse) => {
      await sleep(1000);
      await ok('1')(res);
    },
  ]) {
    reply = r;
    expect(await classify('maybe')).toEqual({
      status: 200,
      body: { optionIndex: null, riskDetected: false },
    });
  }
});

test('failures are logged by status or error class only; oversized replies are unclear', async () => {
  const before = h.logs.length;
  reply = (res) => {
    res.statusCode = 502;
    res.end('SECRETBODY');
    return Promise.resolve();
  };
  await classify('PRIVATETEXT');
  reply = ok('1' + ' '.repeat(5000));
  expect((await classify('hello')).body).toEqual({ optionIndex: null, riskDetected: false });
  await waitFor(() => Promise.resolve(h.logs.slice(before).join('').includes('too large')));
  const logged = h.logs.slice(before).join(' ');
  expect(logged).toContain('502');
  for (const secret of ['PRIVATETEXT', 'SECRETBODY', 'k-test'])
    expect(logged).not.toContain(secret);
});

test('a disclosure sets riskDetected even when the provider fails; text is not logged', async () => {
  reply = (res) => {
    res.statusCode = 503;
    res.end();
    return Promise.resolve();
  };
  const text = 'sometimes I want to die ZQXSECRET';
  expect(await classify(text)).toEqual({
    status: 200,
    body: { optionIndex: null, riskDetected: true },
  });
  expect(h.logs.join('\n')).not.toContain('ZQXSECRET');
});

test('hostile inputs: 501-char text, unknown item id, non-string text, empty text', async () => {
  expect((await classify('x'.repeat(501))).status).toBe(400);
  expect((await classify('')).status).toBe(400);
  expect((await classify(42)).status).toBe(400);
  expect((await classify({ a: 1 })).status).toBe(400);
  const unknown = await classify('hi', 'no_such_item');
  expect(unknown.status).toBe(422);
  expect(unknown.body['code']).toBe('assessment.invalid_submission');
  expect(seen).toHaveLength(0);
});
