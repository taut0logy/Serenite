import { expect, test } from 'vitest';
import { context, propagation } from '@opentelemetry/api';
import { createServer } from 'node:http';
import Fastify from 'fastify';
import { createLogger } from '../src/logger.js';
import { currentTraceparent, runWithTraceparent } from '../src/telemetry.js';

test('sensitive fields are redacted', () => {
  const lines: string[] = [];
  const log = createLogger({
    service: 't',
    destination: { write: (s: string) => lines.push(s) },
  });
  log.info(
    {
      req: { headers: { authorization: 'Bearer abc' } },
      body: { password: 'pw', thetas: [1], ok: 1 },
    },
    'x',
  );
  const out = lines.join('');
  expect(out).not.toContain('Bearer abc');
  expect(out).not.toContain('"pw"');
  expect(out).toContain('[redacted]');
  expect(out).toContain('"ok":1');
});

test('traceparent survives a round trip', async () => {
  const tp = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
  expect(currentTraceparent()).toBeUndefined();
  await runWithTraceparent(tp, async () => {
    await Promise.resolve();
    expect(currentTraceparent()).toBe(tp);
  });
});

test('top-level and nested keys are redacted', () => {
  const lines: string[] = [];
  const log = createLogger({ service: 't', destination: { write: (s: string) => lines.push(s) } });
  log.info({ password: 'p1', token: 't1', req: { body: { password: 'p2', thetas: 't2' } } }, 'x');
  const out = lines.join('');
  for (const v of ['p1', 't1', 'p2', 't2']) expect(out).not.toContain(`"${v}"`);
});

test('secrets are redacted at any depth', () => {
  const lines: string[] = [];
  const log = createLogger({ service: 't', destination: { write: (s: string) => lines.push(s) } });
  log.info({
    req: { body: { items: [{ password: 'p1' }] }, headers: { cookie: 'c1', authorization: 'a1' } },
    a: { b: { c: { d: { token: 't1' } } } },
    ok: 'kept',
  });
  const out = lines.join('');
  for (const v of ['p1', 't1', 'c1', 'a1']) expect(out).not.toContain(`"${v}"`);
  expect(out).toContain('kept');
});

test('error cause chain is kept without extra fields', () => {
  const lines: string[] = [];
  const log = createLogger({ service: 't', destination: { write: (s: string) => lines.push(s) } });
  const inner = Object.assign(new Error('inner'), { detail: 'Key (email)=(x@y.z)' });
  log.error({ err: new Error('outer', { cause: inner }) });
  const out = lines.join('');
  expect(out).toContain('inner');
  expect(out).not.toContain('x@y.z');
});

test('errors outside err are allow-listed, keys match case-insensitively, shared refs are not circular', () => {
  const lines: string[] = [];
  const log = createLogger({ service: 't', destination: { write: (s: string) => lines.push(s) } });
  const pgErr = Object.assign(new Error('dup'), { code: '23505', detail: 'row-secret' });
  const shared = { n: 1 };
  log.info({
    error: pgErr,
    list: [pgErr],
    headers: { Authorization: 'a1', 'Set-Cookie': 'c1' },
    a: shared,
    b: shared,
  });
  const out = lines.join('');
  expect(out).toContain('23505');
  expect(out).not.toMatch(/row-secret|"a1"|"c1"|circular/);
});

test('cause chains stop at depth 5', () => {
  const lines: string[] = [];
  const log = createLogger({ service: 't', destination: { write: (s: string) => lines.push(s) } });
  const chain = Array.from({ length: 8 }).reduce<Error | undefined>(
    (cause, _, i) => new Error(`level-${7 - i}`, { cause }),
    undefined,
  );
  log.error({ err: chain });
  const out = lines.join('');
  expect(out).toContain('level-4');
  expect(out).not.toContain('level-5');
});

test('post handlers see the incoming trace after body parsing', async () => {
  const tid = '4bf92f3577b34da6a3ce929d0e0e4736';
  // Mimics instrumentation-http: run the request in the extracted context and bind the request.
  const app = Fastify({
    serverFactory: (handler) =>
      createServer((req, res) => {
        const ctx = propagation.extract(context.active(), req.headers);
        context.with(ctx, () => handler(context.bind(ctx, req), res));
      }),
  });
  app.post('/x', () => ({ tp: currentTraceparent() }));
  await app.listen({ port: 0, host: '127.0.0.1' });
  const res = await fetch(`http://127.0.0.1:${(app.server.address() as { port: number }).port}/x`, {
    method: 'POST',
    headers: { traceparent: `00-${tid}-00f067aa0ba902b7-01`, 'content-type': 'application/json' },
    body: '{}',
  });
  await app.close();
  expect(((await res.json()) as { tp?: string }).tp?.split('-')[1]).toBe(tid);
});

test('join tokens and session passes are redacted', () => {
  const lines: string[] = [];
  const log = createLogger({ service: 't', destination: { write: (s: string) => lines.push(s) } });
  log.info({ joinToken: 'jt1', hello: { sessionPass: 'sp1', pass: 'p1' } }, 'x');
  const out = lines.join('');
  for (const v of ['jt1', 'sp1', 'p1']) expect(out).not.toContain(`"${v}"`);
});
