import { expect, test } from 'vitest';
import type { NatsConnection } from '@nats-io/transport-node';
import { AppError } from '../src/errors.js';
import { z } from 'zod';
import { createLogger } from '../src/logger.js';
import { createService } from '../src/server.js';
import { natsReady } from '../src/messaging/nats.js';

test('health and readiness', async () => {
  let ready = false;
  const app = await createService({
    name: 't',
    publicPort: 0,
    internalPort: 0,
    readiness: [() => Promise.resolve(ready)],
  });
  expect((await app.internal.inject('/healthz')).statusCode).toBe(200);
  const notReady = await app.internal.inject('/readyz');
  expect(notReady.statusCode).toBe(503);
  expect(notReady.headers['content-type']).toContain('application/problem+json');
  ready = true;
  expect((await app.internal.inject('/readyz')).statusCode).toBe(200);
});

test('unknown route and thrown AppError become problem+json', async () => {
  const app = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  app.public.get('/boom', () => {
    throw new AppError('group.full', 409);
  });
  expect((await app.public.inject('/nope')).json()).toMatchObject({
    status: 404,
    code: 'not_found',
  });
  expect((await app.public.inject('/boom')).json()).toMatchObject({
    status: 409,
    code: 'group.full',
  });
});

test('health routes are not on the public instance', async () => {
  const app = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  expect((await app.public.inject('/healthz')).statusCode).toBe(404);
});

test('malformed JSON becomes a 400 request.invalid problem', async () => {
  const app = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  app.public.post('/x', () => ({}));
  const res = await app.public.inject({
    method: 'POST',
    url: '/x',
    headers: { 'content-type': 'application/json' },
    payload: '{bad',
  });
  expect(res.statusCode).toBe(400);
  expect(res.json()).toMatchObject({ status: 400, code: 'request.invalid' });
  expect(res.json()).not.toHaveProperty('detail');
});

test('natsReady on a closed connection makes /readyz 503', async () => {
  const nc = {
    isClosed: () => true,
    isDraining: () => false,
    status: () => ({ async *[Symbol.asyncIterator]() {} }),
  } as unknown as NatsConnection;
  const app = await createService({
    name: 't',
    publicPort: 0,
    internalPort: 0,
    readiness: [natsReady(nc)],
  });
  expect((await app.internal.inject('/readyz')).statusCode).toBe(503);
});

test('sensitive route bodies never reach logs or problem detail', async () => {
  const lines: string[] = [];
  const logger = createLogger({
    service: 't',
    level: 'trace',
    destination: { write: (s: string) => lines.push(s) },
  });
  const app = await createService({
    name: 't',
    publicPort: 0,
    internalPort: 0,
    logger,
    sensitiveRoutes: ['/secure'],
  });
  app.public.post('/secure/v', { schema: { body: z.object({ n: z.number() }) } }, () => ({}));
  app.public.post('/secure/b', (req) => {
    throw new Error(`failed on ${JSON.stringify(req.body)}`);
  });
  const secret = 'hunter2-value';
  const bad = await app.public.inject({ method: 'POST', url: '/secure/v', payload: { n: secret } });
  const boom = await app.public.inject({
    method: 'POST',
    url: '/secure/b',
    payload: { n: secret },
  });
  expect([bad.statusCode, boom.statusCode]).toEqual([400, 500]);
  expect(lines.join('') + bad.body + boom.body).not.toContain(secret);
});
