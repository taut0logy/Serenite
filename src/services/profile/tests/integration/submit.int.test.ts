import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startProfile, validBody, waitFor, type Harness } from './harness.js';

let h: Harness;
const user = () => `user-${randomUUID()}`;
const count = async (userId: string): Promise<number> =>
  Number(
    (
      await h.db.$queryRawUnsafe<Array<{ n: bigint }>>(
        'select count(*) as n from assessment where user_id = $1',
        userId,
      )
    )[0]!.n,
  );
const problem = async (res: Response): Promise<string> =>
  ((await res.json()) as { code: string }).code;

beforeAll(async () => {
  h = await startProfile('profile_int_submit');
});
afterAll(async () => {
  await h.stop();
});

test('valid submission stores once and enqueues completed + summary with subject = userId and aggregateVersion = seq', async () => {
  const u = user();
  const res = await h.submit(u, validBody());
  expect(res.status).toBe(201);
  const out = (await res.json()) as Record<string, string>;
  expect(out).toMatchObject({ overallSeverity: 'MODERATE', riskFlag: false, riskEscalated: false });
  expect(Date.parse(out['reassessDueAt']!) - Date.parse(out['completedAt']!)).toBe(14 * 86_400_000);
  expect(await count(u)).toBe(1);
  const events = await h.events(u);
  expect(events.map((e) => [e.type, e.subject, e.version])).toEqual([
    ['profile.assessment.completed.v1', u, 1],
    ['profile.assessment.summary.v1', u, 1],
  ]);
  expect(events[0]!.data).toMatchObject({ assessmentId: out['id'], userId: u });
  expect(events[1]!.data).not.toHaveProperty('thetas');
  await waitFor(async () => {
    const rows = await h.db.$queryRawUnsafe<unknown[]>(
      'select 1 from kit.outbox_event where subject = $1 and published_at is null',
      u,
    );
    return rows.length === 0;
  });
});

test('forged milder band is 422 assessment.band_mismatch and stores nothing', async () => {
  const u = user();
  const res = await h.submit(u, validBody({ claimedBand: 'MILD' }));
  expect(res.status).toBe(422);
  expect(await problem(res)).toBe('assessment.band_mismatch');
  expect(await count(u)).toBe(0);
  expect(await h.events(u)).toEqual([]);
});

test('combination escalation enqueues risk.escalated once with reason combination', async () => {
  const u = user();
  const est = { theta: 0.1, se: 0.4 };
  const res = await h.submit(
    u,
    validBody({
      traumaExposed: true,
      thetas: { ...validBody().thetas, trauma: est },
      anchors: { phq9Raw: 16, gad7Raw: 4, pcptsd5Raw: 4, phq9Item9: 0 },
      claimedBand: 'SEVERE',
    }),
  );
  expect(res.status).toBe(201);
  const risk = (await h.events(u)).filter((e) => e.type === 'profile.risk.escalated.v1');
  expect(risk).toHaveLength(1);
  expect(risk[0]!.data).toMatchObject({ userId: u, reason: 'combination' });
  expect(risk[0]!.data).not.toHaveProperty('thetas');
});

test('same key replays one assessment; changed body under the same key is 422 idempotency.key_reused', async () => {
  const u = user();
  const body = validBody();
  const key = randomUUID();
  const first = await h.submit(u, body, key);
  const again = await h.submit(u, body, key);
  expect(again.status).toBe(201);
  expect(await again.json()).toEqual(await first.json());
  expect(await count(u)).toBe(1);
  const changed = await h.submit(u, { ...body, responses: 'BBBB' }, key);
  expect(changed.status).toBe(422);
  expect(await problem(changed)).toBe('idempotency.key_reused');
});

test('different key, same sitting is 409 assessment.already_submitted and adds no events', async () => {
  const u = user();
  const body = validBody();
  expect((await h.submit(u, body)).status).toBe(201);
  const before = (await h.events(u)).length;
  const dup = await h.submit(u, body);
  expect(dup.status).toBe(409);
  expect(await problem(dup)).toBe('assessment.already_submitted');
  expect((await h.events(u)).length).toBe(before);
});

test('concurrent: one sitting twice gives one row; two sittings at once give seq 1 and 2, no 500', async () => {
  const u = user();
  const body = validBody();
  const same = await Promise.all([h.submit(u, body), h.submit(u, body)]);
  expect(same.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(await count(u)).toBe(1);

  const v = user();
  const two = await Promise.all([h.submit(v, validBody()), h.submit(v, validBody())]);
  expect(two.map((r) => r.status)).toEqual([201, 201]);
  const seqs = await h.db.$queryRawUnsafe<Array<{ seq: number }>>(
    'select seq from assessment where user_id = $1 order by seq',
    v,
  );
  expect(seqs.map((r) => r.seq)).toEqual([1, 2]);
  const versions = (await h.events(v)).map((e) => e.version).sort();
  expect(versions).toEqual([1, 1, 2, 2]);
});

test('submission deletes the draft', async () => {
  const u = user();
  await h.db.assessmentDraft.create({
    data: { userId: u, sittingId: randomUUID(), version: 3, blob: 'x', updatedAt: new Date() },
  });
  await h.db.assessmentDraft.create({
    data: {
      userId: 'other',
      sittingId: randomUUID(),
      version: 1,
      blob: 'x',
      updatedAt: new Date(),
    },
  });
  expect((await h.submit(u, validBody())).status).toBe(201);
  expect(await h.db.assessmentDraft.count({ where: { userId: u } })).toBe(0);
  expect(await h.db.assessmentDraft.count({ where: { userId: 'other' } })).toBe(1);
});

test('a failed enqueue rolls the assessment back', async () => {
  const u = user();
  await h.db.$executeRawUnsafe(`create function kit.fail_summary() returns trigger as $$
    begin
      if new.type = 'profile.assessment.summary.v1' then raise exception 'boom'; end if;
      return new;
    end $$ language plpgsql`);
  await h.db.$executeRawUnsafe(
    'create trigger fail_summary before insert on kit.outbox_event for each row execute function kit.fail_summary()',
  );
  try {
    expect((await h.submit(u, validBody())).status).toBe(500);
  } finally {
    await h.db.$executeRawUnsafe('drop trigger fail_summary on kit.outbox_event');
    await h.db.$executeRawUnsafe('drop function kit.fail_summary()');
  }
  expect(await count(u)).toBe(0);
  expect(await h.events(u)).toEqual([]);
});

test('a 422 leaves no anchor value in the log output; 70 KB blob is rejected', async () => {
  const u = user();
  const bad = await h.submit(
    u,
    validBody({ anchors: { phq9Raw: 31337, gad7Raw: 4, pcptsd5Raw: null, phq9Item9: 0 } }),
  );
  expect(bad.status).toBe(422);
  expect(await problem(bad)).toBe('assessment.invalid_submission');
  const big = await h.submit(u, validBody({ responses: 'A'.repeat(70_000) }));
  expect(big.status).toBe(400);
  const out = h.logs.join('\n');
  expect(out).not.toContain('31337');
  expect(out).not.toContain('A'.repeat(100));
  expect(await count(u)).toBe(0);
});

test('unauthenticated and malformed submissions are rejected', async () => {
  const noAuth = await fetch(`${h.base}/v1/profile/assessments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(validBody()),
  });
  expect(noAuth.status).toBe(401);
  expect((await h.submit(user(), validBody({ priorities: ['mood'] }))).status).toBe(400);
});

test('eligibility: groups token 200, other service 403, no token 401, none 404 assessment.not_found; escalated then benign within 7 days reports riskEscalated', async () => {
  const u = user();
  const groups = await h.serviceToken('groups');
  expect((await h.eligibility(u, groups)).status).toBe(404);
  expect(await problem(await h.eligibility(u, groups))).toBe('assessment.not_found');
  expect((await h.eligibility(u)).status).toBe(401);
  expect((await h.eligibility(u, await h.userToken(u))).status).toBe(401);
  expect((await h.eligibility(u, await h.serviceToken('notify'))).status).toBe(403);

  const risky = await h.submit(
    u,
    validBody({
      anchors: { phq9Raw: 6, gad7Raw: 0, pcptsd5Raw: null, phq9Item9: 1 },
      claimedBand: 'MILD',
    }),
  );
  expect(risky.status).toBe(201);
  const benign = await h.submit(u, validBody());
  const benignId = ((await benign.json()) as { id: string }).id;
  const res = await h.eligibility(u, groups);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    userId: u,
    assessmentId: benignId,
    overallSeverity: 'MODERATE',
    riskEscalated: true,
  });
});
