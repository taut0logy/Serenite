import { expect, test, vi } from 'vitest';
import type { NatsConnection } from '@nats-io/transport-node';
import { AppError } from '../src/errors.js';
import { createLogger } from '../src/logger.js';
import { createService } from '../src/server.js';
import { problemResponses, registerOpenApi } from '../src/openapi.js';
import { z } from 'zod';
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

test('natsReady is false until a pending connection resolves', async () => {
  let resolve: (nc: NatsConnection) => void = () => undefined;
  const ready = natsReady(new Promise<NatsConnection>((r) => (resolve = r)));
  expect(await ready()).toBe(false);
  resolve({
    isClosed: () => false,
    isDraining: () => false,
    status: () => ({ async *[Symbol.asyncIterator]() {} }),
  } as unknown as NatsConnection);
  await new Promise((r) => setImmediate(r));
  expect(await ready()).toBe(true);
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
  const echo = (req: { body: unknown }) => {
    throw new AppError('x.bad', 422, `got ${JSON.stringify(req.body)}`);
  };
  app.public.post('/secure/v', echo);
  app.public.post('/open/v', echo);
  app.public.post('/secure/b', (req) => {
    throw new Error(`failed on ${JSON.stringify(req.body)}`);
  });
  const secret = 'hunter2-value';
  const post = (url: string) => app.public.inject({ method: 'POST', url, payload: { n: secret } });
  const open = await post('/open/v');
  expect(open.body).toContain(secret);
  lines.length = 0;
  const bad = await post('/secure/v');
  const boom = await post('/secure/b');
  expect([bad.statusCode, boom.statusCode]).toEqual([422, 500]);
  expect(lines.join('') + bad.body + boom.body).not.toContain(secret);
});

test('request logs carry the route template, never the raw url', async () => {
  const lines: string[] = [];
  const logger = createLogger({
    service: 't',
    destination: { write: (s: string) => lines.push(s) },
  });
  const app = await createService({ name: 't', publicPort: 0, internalPort: 0, logger });
  app.public.get('/reset/:token', () => ({}));
  await app.public.inject('/reset/path-secret?code=query-secret');
  const incoming = lines.find((l) => l.includes('incoming request')) ?? '';
  expect(incoming).toContain('"route":"/reset/:token"');
  expect(lines.join('')).not.toMatch(/path-secret|query-secret/);
});

test('500 logs keep message and code but drop driver detail', async () => {
  const lines: string[] = [];
  const logger = createLogger({
    service: 't',
    destination: { write: (s: string) => lines.push(s) },
  });
  const app = await createService({ name: 't', publicPort: 0, internalPort: 0, logger });
  app.public.get('/db', () => {
    throw Object.assign(new Error('duplicate key value'), {
      code: '23505',
      detail: 'Key (email)=(row-secret) already exists.',
      where: 'where-secret',
      parameters: ['param-secret'],
    });
  });
  expect((await app.public.inject('/db')).statusCode).toBe(500);
  const out = lines.join('');
  expect(out).toContain('duplicate key value');
  expect(out).toContain('23505');
  expect(out).not.toMatch(/row-secret|where-secret|param-secret/);
});

test('the default logger is silent under vitest', async () => {
  vi.stubEnv('LOG_LEVEL', undefined);
  vi.stubEnv('VITEST', 'true');
  const app = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  expect(app.public.log.level).toBe('silent');
  vi.unstubAllEnvs();
});

test('openapi document lists zod routes', async () => {
  const app = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  registerOpenApi(app.public, { title: 't', version: '1.0.0' });
  await app.public.register((r) => {
    r.post(
      '/v1/things',
      {
        schema: {
          body: z.object({ name: z.string() }),
          security: [{ bearer: [] }],
          response: problemResponses(401),
        },
      },
      () => ({}),
    );
  });
  await app.public.ready();
  const doc = app.public.swagger() as {
    components: { securitySchemes: Record<string, unknown> };
    paths: Record<string, { post: { requestBody?: unknown; responses: Record<string, unknown> } }>;
  };
  const post = doc.paths['/v1/things']?.post;
  expect(post?.requestBody).toBeDefined();
  expect(doc.components.securitySchemes['bearer']).toEqual({
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });
  expect(JSON.stringify(post?.responses['401'])).toContain('application/problem+json');
});
