import type { JetStreamClient } from '@nats-io/jetstream';
import { defineEvent } from '@serenite/contracts';
import pino from 'pino';
import { z } from 'zod';
import { expect, test } from 'vitest';
import { startConsumer } from '../src/messaging/consumer.js';
import type { SqlTx } from '../src/messaging/sql.js';

const Ping = defineEvent({
  service: 'test',
  aggregate: 'thing',
  name: 'pinged',
  version: 1,
  data: z.object({ n: z.number() }),
});

// A consumer whose message iterator ends at once, as if the server dropped it.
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

// A Prisma-like tx with extra methods must reach the handler without casts.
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
