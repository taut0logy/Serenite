import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { MIN_CELL, SUPPRESSED_METRICS } from '../../src/domain/suppression.js';
import { ensureReaderGrants } from '../../src/infrastructure/reader-grants.js';
import { FACT_TABLES, startAnalytics, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAnalytics('analytics_report');
});
afterAll(async () => h.stop());
beforeEach(async () => h.reset());

const put = (day: string, metric: string, dim: string, value: number) =>
  h.db.$executeRawUnsafe(
    'insert into daily_metric (day, metric, dim, value) values ($1::date, $2, $3, $4)',
    day,
    metric,
    dim,
    value,
  );

test('report.daily shows 4 MILD as null and 6 MODERATE as 6; signups of 2 are shown', async () => {
  const dir = new URL('../../prisma/migrations/', import.meta.url);
  const name = readdirSync(fileURLToPath(dir)).find((d) => d.endsWith('_report'))!;
  const sql = readFileSync(new URL(`${name}/migration.sql`, dir), 'utf8');
  expect(sql).toContain(`d.value < ${MIN_CELL}`);
  for (const m of SUPPRESSED_METRICS) expect(sql).toContain(`'${m}'`);

  await put('2026-06-08', 'band_mix', 'MILD', 4);
  await put('2026-06-08', 'band_mix', 'MODERATE', 6);
  await put('2026-06-08', 'signups', '', 2);
  await put('2026-06-09', 'band_mix', 'MILD', 3);
  await put('2026-06-09', 'group_fill', 'below_floor', 1);
  const daily = await h.rows<{ metric: string; dim: string; value: bigint | null }>(
    "select metric, dim, value from report.daily where day = '2026-06-08' order by dim",
  );
  expect(daily.map((r) => [r.dim, r.value === null ? null : Number(r.value)])).toEqual([
    ['', 2],
    ['MILD', null],
    ['MODERATE', 6],
  ]);
  const weekly = await h.rows<{ dim: string; value: bigint | null }>(
    "select dim, value from report.weekly where week = '2026-W24' and metric = 'band_mix' order by dim",
  );
  expect(weekly.map((r) => [r.dim, r.value === null ? null : Number(r.value)])).toEqual([
    ['MILD', 7],
    ['MODERATE', 6],
  ]);
});

test('analytics_reader can select report.daily and report.weekly and is denied every public table', async () => {
  await ensureReaderGrants(h.db, pino({ level: 'silent' }));
  const reader = await h.readerClient();
  try {
    await expect(reader.query('select * from report.daily')).resolves.toBeDefined();
    await expect(reader.query('select * from report.weekly')).resolves.toBeDefined();
    for (const table of [...FACT_TABLES, 'daily_metric', 'export_log']) {
      await expect(reader.query(`select * from public.${table}`), table).rejects.toMatchObject({
        code: '42501',
      });
    }
  } finally {
    await reader.end();
  }
});
