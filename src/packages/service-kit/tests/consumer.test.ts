import type { JetStreamClient } from '@nats-io/jetstream';
import { defineEvent } from '@serenite/contracts';
import pino from 'pino';
import { z } from 'zod';
import { expect, test } from 'vitest';
import { deadLetterPayload, startConsumer } from '../src/messaging/consumer.js';
import type { SqlTx } from '../src/messaging/sql.js';

const Ping = defineEvent({
  service: 'test',
  aggregate: 'thing',
  name: 'pinged',
  version: 1,
  data: z.object({ n: z.number() }),
});

const fakeJs = (filter: string) =>
  ({
    consumers: {
      get: () =>
        Promise.resolve({
          info: () => Promise.resolve({ config: { filter_subject: filter } }),
          consume: () =>
            Promise.resolve({ close: () => Promise.resolve(), async *[Symbol.asyncIterator]() {} }),
        }),
    },
  }) as unknown as JetStreamClient;

interface RichTx extends SqlTx {
  thing: { create(): Promise<void> };
}
const db = { $transaction: <R>(fn: (tx: RichTx) => Promise<R>): Promise<R> => fn({} as RichTx) };
const opts = (filter: string) => ({
  js: fakeJs(filter),
  db,
  stream: 'TEST',
  durable: 'c1',
  def: Ping,
  log: pino({ level: 'silent' }),
  handler: (_e: unknown, tx: RichTx) => tx.thing.create(),
});

test('a durable filtering another subject fails at startup', async () => {
  await expect(startConsumer(opts('test.thing.other.v1'))).rejects.toThrow(/c1.*other/);
});

test('readiness goes false when the consume loop exits on its own', async () => {
  const c = await startConsumer(opts(Ping.type));
  await new Promise((r) => setImmediate(r));
  expect(await c.ready()).toBe(false);
});

test('an email dead letter keeps the envelope ids but drops the body, other subjects are untouched', () => {
  const bytes = (v: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(v));
  const text = (b: Uint8Array): string => new TextDecoder().decode(b);
  const envelope = { id: 'e1', type: 'auth.email.requested.v1', data: { url: 'https://x/reset' } };
  const out = text(deadLetterPayload('auth.email.requested.v1', bytes(envelope)));
  expect(JSON.parse(out)).toEqual({ ...envelope, data: {} });
  expect(out).not.toContain('reset');
  expect(
    deadLetterPayload('auth.email.requested.v1', new TextEncoder().encode('{bad')),
  ).toHaveLength(0);
  const other = bytes({ id: 'e2', data: { a: 1 } });
  expect(deadLetterPayload('groups.x.v1', other)).toBe(other);
});
