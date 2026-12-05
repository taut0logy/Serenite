import { randomUUID } from 'node:crypto';
import { PARAMETER_SET_ID } from '@serenite/assessment-banks';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { ITEMS } from '../../src/domain/items.js';
import { startProfile, waitFor, type Harness } from './harness.js';

let h: Harness;
const consent = '/v1/profile/calibration/consent';
const post = '/v1/profile/calibration/contributions';
const user = () => `user-${randomUUID()}`;
const ids = [...ITEMS.keys()];
const body = (over: Record<string, unknown> = {}, count = 12) => ({
  respondentKey: randomUUID(),
  parameterSetId: PARAMETER_SET_ID,
  responses: ids.slice(0, count).map((itemId, i) => ({ itemId, value: i % 2 })),
  ...over,
});
const stored = async (key: string): Promise<number> =>
  Number(
    (
      await h.db.$queryRawUnsafe<Array<{ n: bigint }>>(
        'select count(*) as n from calibration_response where respondent_key = $1::uuid',
        key,
      )
    )[0]!.n,
  );
const outboxTotal = async (): Promise<number> =>
  Number(
    (
      await h.db.$queryRawUnsafe<Array<{ n: bigint }>>('select count(*) as n from kit.outbox_event')
    )[0]!.n,
  );
const contribute = async (u: string, b: unknown): Promise<{ stored: number }> =>
  (await (await h.call(u, 'POST', post, b)).json()) as { stored: number };

beforeAll(async () => {
  h = await startProfile('profile_int_contrib');
});
afterAll(async () => {
  await h.stop();
});

test('contribution stores rows for a consenting user and none otherwise', async () => {
  const [yes, no] = [user(), user()];
  await h.call(yes, 'PUT', consent, { consented: true });
  const b = body();
  expect(await contribute(yes, b)).toEqual({ stored: 12 });
  expect(await stored(b.respondentKey)).toBe(12);

  const refused = body();
  expect(await contribute(no, refused)).toEqual({ stored: 0 });
  await h.call(yes, 'PUT', consent, { consented: false });
  expect(await contribute(yes, refused)).toEqual({ stored: 0 });
  const other = body({ parameterSetId: 'ps-unknown' });
  await h.call(yes, 'PUT', consent, { consented: true });
  expect(await contribute(yes, other)).toEqual({ stored: 0 });
  expect(await stored(refused.respondentKey)).toBe(0);
  expect(await stored(other.respondentKey)).toBe(0);
});

test('flagged sequence (straight line of 10) stores nothing', async () => {
  const u = user();
  await h.call(u, 'PUT', consent, { consented: true });
  const b = body();
  b.responses = b.responses.map((r) => ({ ...r, value: 0 }));
  expect(await contribute(u, b)).toEqual({ stored: 0 });
  expect(await stored(b.respondentKey)).toBe(0);
});

test('retrying a respondentKey does not duplicate rows and a reused key merges nothing', async () => {
  const u = user();
  await h.call(u, 'PUT', consent, { consented: true });
  const b = body();
  expect(await contribute(u, b)).toEqual({ stored: 12 });
  expect(await contribute(u, b)).toEqual({ stored: 0 });
  expect(await stored(b.respondentKey)).toBe(12);
  const reused = { ...b, responses: body({}, 20).responses.slice(12) };
  expect(await contribute(u, reused)).toEqual({ stored: 0 });
  expect(await stored(b.respondentKey)).toBe(12);
});

test('invalid items are 422; bad shapes are 400', async () => {
  const u = user();
  await h.call(u, 'PUT', consent, { consented: true });
  const first = body().responses[0]!;
  for (const responses of [
    [{ itemId: 'nope', value: 0 }],
    [{ ...first, value: 9 }],
    [first, first],
  ]) {
    const res = await h.call(u, 'POST', post, body({ responses }));
    expect(res.status).toBe(422);
  }
  expect((await h.call(u, 'POST', post, body({ respondentKey: 'x' }))).status).toBe(400);
  expect((await h.call(u, 'POST', post, body({ responses: [] }))).status).toBe(400);
});

test('no calibration row, log line or outbox row contains the user id', async () => {
  const u = user();
  await h.call(u, 'PUT', consent, { consented: true });
  const before = h.logs.length;
  const outboxBefore = await outboxTotal();
  const b = body();
  await contribute(u, b);
  await waitFor(() => Promise.resolve(h.logs.length > before));
  expect(h.logs.slice(before).join('\n')).not.toContain(u);
  const row = await h.db.$queryRawUnsafe<unknown[]>(
    'select c::text from calibration_response c where respondent_key = $1::uuid',
    b.respondentKey,
  );
  expect(JSON.stringify(row)).not.toContain(u);
  const keys = await h.db.$queryRawUnsafe<unknown[]>(
    'select 1 from kit.idempotency_key where user_id = $1',
    u,
  );
  expect(keys).toHaveLength(0);
  expect(await outboxTotal()).toBe(outboxBefore);
});
