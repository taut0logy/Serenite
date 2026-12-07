import { createHmacPseudonymizer } from '../../src/infrastructure/hmac-pseudonymizer.js';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { newIds, newKey, seedEveryType, startAnalytics, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAnalytics('analytics_privacy');
});
afterAll(async () => h.stop());
beforeEach(async () => h.reset());

const columns = () =>
  h.rows<{ table_name: string; column_name: string }>(
    `select c.table_name, c.column_name from information_schema.columns c
     join information_schema.tables t using (table_schema, table_name)
     where c.table_schema = 'public' and t.table_type = 'BASE TABLE'`,
  );

test('exit: no column of any analytics table contains the user, assessment, proposal or attendance id', async () => {
  const ids = newIds();
  await seedEveryType(h, ids);
  const secrets = [ids.user, ids.assessment, ids.proposal, ids.attendance];
  const cols = await columns();
  expect(cols.length).toBeGreaterThan(20);
  for (const { table_name: t, column_name: c } of cols) {
    for (const secret of secrets) {
      const n = await h.count(`"${t}"`, `position($1 in "${c}"::text) > 0`, secret);
      expect(n, `${t}.${c} holds ${secret}`).toBe(0);
    }
  }
});

test('the same user id maps to the same pid across event types; another key gives another pid', async () => {
  const ids = newIds();
  await seedEveryType(h, ids);
  const pids = await h.rows<{ pid: string }>(
    `select pid from member union select pid from consent union select pid from assessment_fact
     union select pid from membership_fact union select pid from attendance_fact
     union select pid from rematch_fact`,
  );
  expect(pids).toEqual([{ pid: h.pseudo.user(ids.user) }]);
  expect(createHmacPseudonymizer(newKey()).user(ids.user)).not.toBe(h.pseudo.user(ids.user));
});

test('summary keeps band and days only; riskFlag and riskEscalated are not stored', async () => {
  const ids = newIds();
  await seedEveryType(h, ids);
  const [row] = await h.rows<Record<string, unknown>>('select * from assessment_fact');
  expect(Object.keys(row!).sort()).toEqual(['a_key', 'band', 'completed_day', 'due_day', 'pid']);
  expect(row).toMatchObject({ band: 'MODERATE' });
  expect((await columns()).filter((c) => /risk/i.test(c.column_name))).toEqual([]);
});
