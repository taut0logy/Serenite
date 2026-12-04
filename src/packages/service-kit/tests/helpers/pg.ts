import type pg from 'pg';
import './nats.js';
import type { SqlDb, SqlTx } from '../../src/messaging/sql.js';

export const testDatabaseUrl = (): string =>
  process.env['DATABASE_URL_TEST'] ??
  `postgres://postgres:${process.env['POSTGRES_PASSWORD'] ?? ''}@${process.env['PG_HOST'] ?? '127.0.0.1'}:5432/scratch`;

const runner = (q: pg.Pool | pg.PoolClient): SqlTx => ({
  $executeRawUnsafe: async (query, ...values) => (await q.query(query, values)).rowCount ?? 0,
  $queryRawUnsafe: async <T>(query: string, ...values: unknown[]) =>
    (await q.query(query, values)).rows as T,
});

export const pgAsSqlDb = (pool: pg.Pool): SqlDb => ({
  ...runner(pool),
  async $transaction<R>(fn: (tx: SqlTx) => Promise<R>): Promise<R> {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const out = await fn(runner(client));
      await client.query('commit');
      return out;
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  },
});
