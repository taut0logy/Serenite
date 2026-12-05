import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startProfile, validBody, type Harness } from './harness.js';

let h: Harness;
const user = () => `user-${randomUUID()}`;
const path = '/v1/profile/assessment-draft';
const put = (u: string, sittingId: string, expectedVersion: number, blob = 'AAECAw') =>
  h.call(u, 'PUT', path, { sittingId, expectedVersion, blob });
const problem = async (res: Response): Promise<string> =>
  ((await res.json()) as { code: string }).code;

beforeAll(async () => {
  h = await startProfile('profile_int_drafts');
});
afterAll(async () => {
  await h.stop();
});

test('draft create, update, stale version 409, delete twice 204, other user cannot read it', async () => {
  const u = user();
  const sitting = randomUUID();
  expect((await h.call(u, 'GET', path)).status).toBe(404);
  expect(await problem(await h.call(u, 'GET', path))).toBe('assessment.no_draft');

  expect(await (await put(u, sitting, 0, 'first')).json()).toEqual({ version: 1 });
  const stale = await put(u, sitting, 0, 'stale');
  expect(stale.status).toBe(409);
  expect(await problem(stale)).toBe('assessment.draft_conflict');
  expect(await (await put(u, sitting, 1, 'second')).json()).toEqual({ version: 2 });
  expect((await put(u, sitting, 1, 'late')).status).toBe(409);
  expect((await put(u, randomUUID(), 2, 'othersitting')).status).toBe(409);

  const got = (await (await h.call(u, 'GET', path)).json()) as Record<string, unknown>;
  expect(got).toMatchObject({ sittingId: sitting, version: 2, blob: 'second' });
  expect((await h.call(user(), 'GET', path)).status).toBe(404);

  expect((await h.call(u, 'DELETE', path)).status).toBe(204);
  expect((await h.call(u, 'DELETE', path)).status).toBe(204);
  expect((await h.call(u, 'GET', path)).status).toBe(404);
  expect(
    (await h.call(u, 'PUT', path, { sittingId: sitting, expectedVersion: -1, blob: 'x' })).status,
  ).toBe(400);
});

test('draft for an already submitted sitting is 409 already_submitted', async () => {
  const u = user();
  const body = validBody();
  expect((await h.submit(u, body)).status).toBe(201);
  const res = await put(u, body.sittingId, 0);
  expect(res.status).toBe(409);
  expect(await problem(res)).toBe('assessment.already_submitted');
  expect((await h.call(u, 'GET', path)).status).toBe(404);
});

test('draft blobs never appear in logs', async () => {
  const u = user();
  const blob = 'DRAFTSECRET' + 'Zq9'.repeat(20);
  expect((await put(u, randomUUID(), 0, blob)).status).toBe(200);
  await h.call(u, 'GET', path);
  expect((await put(u, randomUUID(), 5, blob)).status).toBe(409);
  expect(h.logs.join('\n')).not.toContain('DRAFTSECRET');
});
