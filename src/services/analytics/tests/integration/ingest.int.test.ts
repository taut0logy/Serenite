import { MembershipJoined, MembershipLeft, ResearchConsentChanged } from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startAnalytics, waitFor, type Harness } from './harness.js';
import { newIds } from './seed.js';

let h: Harness;
beforeAll(async () => {
  h = await startAnalytics('analytics_ingest');
});
afterAll(async () => h.stop());
beforeEach(async () => h.reset());

const T = '2026-03-01T20:30:00.000Z';
const consent = (userId: string, consented: boolean, version: number) =>
  h.send(ResearchConsentChanged, {
    subject: userId,
    aggregateVersion: version,
    data: { userId, consented, changedAt: T },
  });

test('an older research consent version after a newer one is ignored', async () => {
  const [a, sentinel] = [newIds().user, newIds().user];
  await consent(a, false, 5);
  await consent(a, true, 3);
  await consent(sentinel, true, 1);
  await waitFor(async () => (await h.count('consent', 'pid = $1', h.pseudo.user(sentinel))) === 1);
  const [row] = await h.rows<{ consented: boolean; version: number }>(
    'select consented, version from consent where pid = $1',
    h.pseudo.user(a),
  );
  expect(row).toEqual({ consented: false, version: 5 });
});

test('membership joined then left; a replayed joined does not reopen it; a left ahead of its joined closes it on retry; missing placement is unknown', async () => {
  const [{ user, group }, other] = [newIds(), newIds()];
  const pid = h.pseudo.user(user);
  const joined = (userId: string) =>
    h.send(MembershipJoined, {
      subject: group,
      aggregateVersion: 1,
      data: {
        groupId: group,
        userId,
        joinedAt: T,
        assessmentId: 'a',
        assessmentCompletedAt: T,
      },
    });
  await joined(user);
  await waitFor(async () => (await h.count('membership_fact', 'pid = $1', pid)) === 1);
  await h.send(MembershipLeft, {
    subject: group,
    aggregateVersion: 2,
    data: { groupId: group, userId: user, leftAt: '2026-03-09T01:00:00.000Z', reason: 'left' },
  });
  await waitFor(async () => (await h.count('membership_fact', 'left_day is not null')) === 1);
  await joined(user);
  await h.send(MembershipLeft, {
    subject: group,
    aggregateVersion: 2,
    data: { groupId: group, userId: other.user, leftAt: T, reason: 'left' },
  });
  await joined(other.user);
  await waitFor(async () => (await h.count('membership_fact', 'left_day is not null')) === 2);
  const rows = await h.rows<Record<string, unknown>>(
    `select to_char(joined_day, 'YYYY-MM-DD') joined, to_char(left_day, 'YYYY-MM-DD') "left",
       left_reason, placement, policy_version from membership_fact where pid = $1`,
    pid,
  );
  expect(rows).toEqual([
    {
      joined: '2026-03-01',
      left: '2026-03-09',
      left_reason: 'left',
      placement: 'unknown',
      policy_version: 'unknown',
    },
  ]);
});
