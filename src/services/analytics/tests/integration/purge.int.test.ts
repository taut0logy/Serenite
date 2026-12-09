import { UserCreated, UserDeleted, ResearchConsentChanged } from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startAnalytics, waitFor, type Harness } from './harness.js';
import { newIds, seedEveryType } from './seed.js';

let h: Harness;
beforeAll(async () => {
  h = await startAnalytics('analytics_purge');
});
afterAll(async () => h.stop());
beforeEach(async () => h.reset());

const PERSON_TABLES = [
  'member',
  'consent',
  'assessment_fact',
  'membership_fact',
  'attendance_fact',
  'rematch_fact',
  'diary_fact',
  'companion_risk_fact',
];
const deleted = (userId: string) =>
  h.send(UserDeleted, { subject: userId, aggregateVersion: 1, data: { userId } });

test('user deleted removes every fact and the consent for that pid, later events for it are ignored, purged event once on replay', async () => {
  const ids = newIds();
  const sentinel = newIds().user;
  const pid = h.pseudo.user(ids.user);
  await seedEveryType(h, ids);
  await deleted(ids.user);
  await waitFor(async () => (await h.count('purged_user', 'pid = $1', pid)) === 1);
  for (const t of PERSON_TABLES) expect(await h.count(t), t).toBe(0);

  await h.send(UserCreated, {
    subject: ids.user,
    aggregateVersion: 1,
    data: { userId: ids.user, createdAt: '2026-03-02T00:00:00.000Z' },
  });
  await h.send(ResearchConsentChanged, {
    subject: ids.user,
    aggregateVersion: 9,
    data: { userId: ids.user, consented: true, changedAt: '2026-03-02T00:00:00.000Z' },
  });
  await deleted(ids.user);
  await deleted(sentinel);
  await waitFor(async () => (await h.count('purged_user')) === 2);
  await waitFor(async () => (await h.events()).some((e) => e.data['userId'] === sentinel));
  for (const t of PERSON_TABLES) expect(await h.count(t), t).toBe(0);
  const purged = (await h.events()).filter((e) => e.data['userId'] === ids.user);
  expect(purged.map((e) => e.type)).toEqual(['analytics.user.purged.v1']);
});
