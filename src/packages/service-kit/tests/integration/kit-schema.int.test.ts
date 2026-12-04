import pg from 'pg';
import { afterAll, expect, test } from 'vitest';
import { dbReady, ensureKitSchema } from '../../src/messaging/sql.js';
import { pgAsSqlDb, testDatabaseUrl } from '../helpers/pg.js';

const pool = new pg.Pool({ connectionString: testDatabaseUrl() });
const db = pgAsSqlDb(pool);

afterAll(() => pool.end());

test('kit tables live in the kit schema, created idempotently before the db is ready', async () => {
  await pool.query('drop schema if exists kit cascade');
  await expect(dbReady(db)()).rejects.toThrow();
  await Promise.all([ensureKitSchema(db), ensureKitSchema(db)]);
  await ensureKitSchema(db);
  await expect(dbReady(db)()).resolves.toBe(true);
  const { rows } = await pool.query<{ t: string }>(
    "select table_name t from information_schema.tables where table_schema = 'kit' order by 1",
  );
  expect(rows.map((r) => r.t)).toEqual(['idempotency_key', 'outbox_event', 'processed_event']);
});
