import { createHmacPseudonymizer } from '../../src/infrastructure/hmac-pseudonymizer.js';
import { UserDeleted } from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { runRollup } from '../../src/application/run-rollup.js';
import { createRollupStore } from '../../src/infrastructure/prisma-rollup-store.js';
import { newKey, startAnalytics, waitFor, type Harness } from './harness.js';
import { newIds, seedEveryType } from './seed.js';

let h: Harness;
beforeAll(async () => {
  h = await startAnalytics('analytics_privacy');
});
afterAll(async () => h.stop());
beforeEach(async () => h.reset());

const columns = () =>
  h.rows<{ table_schema: string; table_name: string; column_name: string }>(
    `select c.table_schema, c.table_name, c.column_name from information_schema.columns c
     join information_schema.tables t using (table_schema, table_name)
     where c.table_schema in ('public', 'kit') and t.table_type = 'BASE TABLE'`,
  );

async function expectNoSecrets(secrets: string[]): Promise<void> {
  const cols = await columns();
  expect(cols.length).toBeGreaterThan(20);
  for (const { table_schema: s, table_name: t, column_name: c } of cols) {
    for (const secret of secrets) {
      const n = await h.count(`"${s}"."${t}"`, `position($1 in "${c}"::text) > 0`, secret);
      expect(n, `${s}.${t}.${c} holds ${secret}`).toBe(0);
    }
  }
}

test('exit: no column of any analytics or kit table contains the user, assessment, proposal or attendance id, even after a purge and a rollup pass', async () => {
  const ids = newIds();
  await seedEveryType(h, ids);
  const secrets = [ids.user, ids.assessment, ids.proposal, ids.attendance];
  await expectNoSecrets(secrets);
  await h.send(UserDeleted, {
    subject: ids.user,
    aggregateVersion: 1,
    data: { userId: ids.user },
  });
  await waitFor(async () => (await h.count('kit.outbox_event', 'published_at is not null')) === 1);
  await runRollup(
    {
      store: createRollupStore(h.db),
      lookbackDays: 60,
      onFamilyFailed: (_, err) => {
        throw err;
      },
      onSuccess: () => undefined,
    },
    new Date('2026-06-30T12:00:00Z'),
  );
  expect(await h.count('kit.outbox_event')).toBe(0);
  await expectNoSecrets(secrets);
});

test('the same user id maps to the same pid across event types; another key gives another pid', async () => {
  const ids = newIds();
  await seedEveryType(h, ids);
  const pids = await h.rows<{ pid: string }>(
    `select pid from member union select pid from consent union select pid from assessment_fact
     union select pid from membership_fact union select pid from attendance_fact
     union select pid from rematch_fact union select pid from diary_fact
     union select pid from companion_risk_fact`,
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
