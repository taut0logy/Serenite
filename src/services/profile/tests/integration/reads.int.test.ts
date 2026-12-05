import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startProfile, validBody, type Harness } from './harness.js';

let h: Harness;
const user = () => `user-${randomUUID()}`;
const est = (theta: number) => ({ theta, se: 0.4 });
const thetas = (depression: number) => ({ ...validBody().thetas, depression: est(depression) });
const json = async <T>(res: Response): Promise<T> => (await res.json()) as T;
const ago = (u: string, days: number) =>
  h.db.$executeRawUnsafe(
    `update assessment set completed_at = now() - $2 * interval '1 day' where user_id = $1`,
    u,
    days,
  );

beforeAll(async () => {
  h = await startProfile('profile_int_reads');
});
afterAll(async () => {
  await h.stop();
});

test('list paginates newest first by seq; another user sees none of it', async () => {
  const u = user();
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    ids.unshift((await json<{ id: string }>(await h.submit(u, validBody()))).id);
  }
  const first = await json<{ items: Array<Record<string, unknown>>; nextCursor: string | null }>(
    await h.call(u, 'GET', '/v1/profile/assessments?limit=2'),
  );
  expect(first.items.map((a) => a['id'])).toEqual(ids.slice(0, 2));
  expect(first.items[0]).toMatchObject({ overallSeverity: 'MODERATE' });
  expect(first.items[0]).not.toHaveProperty('responses');
  const second = await json<{ items: Array<{ id: string }>; nextCursor: string | null }>(
    await h.call(u, 'GET', `/v1/profile/assessments?limit=2&cursor=${first.nextCursor}`),
  );
  expect(second.items.map((a) => a.id)).toEqual(ids.slice(2));
  expect(second.nextCursor).toBeNull();

  const other = await json<{ items: unknown[] }>(
    await h.call(user(), 'GET', '/v1/profile/assessments'),
  );
  expect(other.items).toEqual([]);
  expect((await h.call(u, 'GET', '/v1/profile/assessments?limit=51')).status).toBe(400);
  expect((await h.call(u, 'GET', '/v1/profile/assessments?cursor=!!')).status).toBe(400);
  expect((await fetch(`${h.base}/v1/profile/assessments`)).status).toBe(401);
});

test('comparison uses the two latest assessments; null with fewer than two', async () => {
  const u = user();
  const get = async () =>
    json<{ domains: Array<{ domain: string; verdict: string }> | null }>(
      await h.call(u, 'GET', '/v1/profile/comparison'),
    );
  expect((await get()).domains).toBeNull();
  await h.submit(u, validBody({ thetas: thetas(0.5) }));
  expect((await get()).domains).toBeNull();
  await h.submit(u, validBody({ thetas: thetas(-0.5) }));
  const { domains } = await get();
  expect(domains).toContainEqual({ domain: 'depression', verdict: 'improved' });
  expect(domains).toContainEqual({ domain: 'anxiety', verdict: 'stable' });
});

test('reassessment status: none, due after 14 days, escalated due after 7', async () => {
  type Status = { hasAssessment: boolean; dueAt: string | null; due: boolean };
  const status = async (u: string) =>
    json<Status>(await h.call(u, 'GET', '/v1/profile/reassessment'));
  expect(await status(user())).toEqual({
    hasAssessment: false,
    lastCompletedAt: null,
    dueAt: null,
    due: false,
  });

  const u = user();
  await h.submit(u, validBody());
  expect((await status(u)).due).toBe(false);
  await ago(u, 13);
  expect((await status(u)).due).toBe(false);
  await ago(u, 15);
  expect(await status(u)).toMatchObject({ hasAssessment: true, due: true });

  const v = user();
  await h.submit(
    v,
    validBody({
      anchors: { phq9Raw: 6, gad7Raw: 0, pcptsd5Raw: null, phq9Item9: 1 },
      claimedBand: 'MILD',
    }),
  );
  await ago(v, 6);
  expect((await status(v)).due).toBe(false);
  await ago(v, 8);
  expect((await status(v)).due).toBe(true);
});
