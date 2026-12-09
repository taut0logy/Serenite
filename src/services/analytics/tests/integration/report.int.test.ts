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

const shown = (rows: Array<{ dim: string; value: bigint | null }>) =>
  rows.map((r) => [r.dim, r.value === null ? null : Number(r.value)]);

test('weekly nulls a whole family when one cell is under the minimum; daily carries no suppressed metric', async () => {
  const dir = new URL('../../prisma/migrations/', import.meta.url);
  const name = readdirSync(fileURLToPath(dir)).find((d) => d.endsWith('_companion_risk_fact'))!;
  const sql = readFileSync(new URL(`${name}/migration.sql`, dir), 'utf8');
  expect(sql).toContain(`< ${MIN_CELL}`);
  for (const m of SUPPRESSED_METRICS) expect(sql).toContain(`'${m}'`);

  await put('2026-06-08', 'band_mix', 'MILD', 4);
  await put('2026-06-08', 'band_mix', 'MODERATE', 6);
  await put('2026-06-08', 'signups', '', 2);
  await put('2026-06-15', 'band_mix', 'MILD', 5);
  await put('2026-06-15', 'band_mix', 'MODERATE', 7);
  await put('2026-06-08', 'policy_retention', 'v1:direct:joined', 9);
  await put('2026-06-08', 'policy_retention', 'v1:direct:active_28d', 2);
  await put('2026-06-08', 'policy_retention', 'v1:rematch:joined', 8);
  await put('2026-06-08', 'retention', 'joined', 17);
  await put('2026-06-08', 'retention', 'active_28d', 2);
  await put('2026-06-08', 'policy_attendance', 'v1:direct:attended', 2);
  await put('2026-06-08', 'policy_attendance', 'v1:rematch:attended', 7);
  await put('2026-06-08', 'attendance', 'attended', 9);
  await put('2026-06-08', 'attendance', 'held', 6);
  await put('2026-06-08', 'companion_risk', '2', 6);
  await put('2026-06-08', 'companion_risk', '3', 2);
  const daily = await h.rows<{ metric: string; dim: string; value: bigint }>(
    "select metric, dim, value from report.daily where day = '2026-06-08'",
  );
  expect(daily.map((r) => [r.metric, Number(r.value)])).toEqual([['signups', 2]]);
  const band = (week: string) =>
    h.rows<{ dim: string; value: bigint | null }>(
      `select dim, value from report.weekly where week = '${week}' and metric = 'band_mix' order by dim`,
    );
  expect(shown(await band('2026-W24'))).toEqual([
    ['MILD', null],
    ['MODERATE', null],
  ]);
  const risk = await h.rows<{ dim: string; value: bigint | null }>(
    "select dim, value from report.weekly where metric = 'companion_risk' order by dim",
  );
  expect(shown(risk)).toEqual([
    ['2', null],
    ['3', null],
  ]);
  expect(shown(await band('2026-W25'))).toEqual([
    ['MILD', 5],
    ['MODERATE', 7],
  ]);
  const split = await h.rows<{ metric: string; dim: string; value: bigint | null }>(
    `select metric, dim, value from report.weekly
     where metric in ('retention', 'policy_retention', 'attendance', 'policy_attendance')
     order by metric, dim`,
  );
  expect(split.map((r) => [r.metric, ...shown([r])[0]!])).toEqual([
    ['attendance', 'attended', null],
    ['attendance', 'held', 6],
    ['policy_attendance', 'v1:direct:attended', null],
    ['policy_attendance', 'v1:rematch:attended', null],
    ['policy_retention', 'v1:direct:active_28d', null],
    ['policy_retention', 'v1:direct:joined', 9],
    ['policy_retention', 'v1:rematch:joined', 8],
    ['retention', 'active_28d', null],
    ['retention', 'joined', 17],
  ]);
});

test('analytics_reader can select report.daily and report.weekly and is denied every public table', async () => {
  await ensureReaderGrants(h.db, pino({ level: 'silent' }));
  const reader = await h.readerClient();
  try {
    await expect(reader.query('select * from report.daily')).resolves.toBeDefined();
    await expect(reader.query('select * from report.weekly')).resolves.toBeDefined();
    await expect(reader.query('create temp table t (a int)')).rejects.toMatchObject({
      code: '25006',
    });
    for (const table of [...FACT_TABLES, 'daily_metric', 'export_log']) {
      await expect(reader.query(`select * from public.${table}`), table).rejects.toMatchObject({
        code: '42501',
      });
    }
  } finally {
    await reader.end();
  }
});
