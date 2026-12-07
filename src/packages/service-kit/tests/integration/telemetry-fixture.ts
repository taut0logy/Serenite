import { setTimeout as sleep } from 'node:timers/promises';
import { jetstream } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import { defineEvent } from '@serenite/contracts';
import {
  createLogger,
  createService,
  startConsumer,
  startOutboxRelay,
  type SqlDb,
  type SqlTx,
} from '@serenite/service-kit';
import pg from 'pg';
import { z } from 'zod';

const env = (name: string): string => process.env[name] ?? '';
const Pinged = defineEvent({
  service: 'probe',
  aggregate: 'thing',
  name: 'pinged',
  version: 1,
  data: z.object({ n: z.number() }),
});

const pool = new pg.Pool({ connectionString: env('DATABASE_URL') });
const tx = (q: pg.Pool | pg.PoolClient): SqlTx => ({
  $executeRawUnsafe: async (sql, ...v) => (await q.query(sql, v)).rowCount ?? 0,
  $queryRawUnsafe: async <T>(sql: string, ...v: unknown[]) => (await q.query(sql, v)).rows as T,
});
const db: SqlDb = {
  ...tx(pool),
  async $transaction<R>(fn: (t: SqlTx) => Promise<R>): Promise<R> {
    const c = await pool.connect();
    try {
      await c.query('begin');
      const out = await fn(tx(c));
      await c.query('commit');
      return out;
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  },
};

const logger = createLogger({ service: 'fixture', level: 'info' });
const service = await createService({
  name: 'fixture',
  publicPort: Number(env('FIXTURE_PORT')),
  internalPort: Number(env('FIXTURE_INTERNAL_PORT')),
  logger,
});
service.public.get('/v1/things/:id', () => ({ ok: true }));
await service.start();
const base = `http://127.0.0.1:${env('FIXTURE_PORT')}`;
await fetch(`${base}/v1/things/user-7f3a?email=person@example.com`);
await fetch(`http://127.0.0.1:${env('FIXTURE_INTERNAL_PORT')}/readyz`);
await fetch(`http://127.0.0.1:${env('FIXTURE_INTERNAL_PORT')}/healthz`);
logger.info({ password: 'pw-secret', thetas: [0.5], token: 'tok-secret' }, 'fixture log');

const nc = await connect({
  servers: env('NATS_URL'),
  user: 'admin',
  pass: env('NATS_ADMIN_PASSWORD'),
});
const js = jetstream(nc);
const relay = startOutboxRelay({ db, js, log: logger, pollMs: 100 });
const consumer = await startConsumer({
  js,
  db,
  stream: env('FIXTURE_STREAM'),
  durable: env('FIXTURE_DURABLE'),
  def: Pinged,
  log: logger,
  handler: () => Promise.reject(new Error('always fails')),
});
await sleep(Number(env('FIXTURE_LINGER_MS')));
await consumer.stop();
await relay.stop();
await nc.close();
await pool.end();
await service.stop();
process.emit('SIGTERM');
