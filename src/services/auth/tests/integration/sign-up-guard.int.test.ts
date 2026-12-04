import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { nextIp, ORIGIN, startAuth, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_sign_up_guard');
}, 60_000);
afterAll(() => h?.stop());

const PENDING = { status: 'pending_verification' };
const emails = async (to: string) =>
  (await h.outbox(to)).map((r) => r.envelope.data).filter((d) => 'template' in d);

test('existing email gets the same response and an account-exists email', async () => {
  const a = await h.signUp('dup@example.com');
  const b = await h.signUp('dup@example.com');
  expect([a.status, b.status]).toEqual([202, 202]);
  expect(await a.json()).toEqual(PENDING);
  expect(await b.json()).toEqual(PENDING);
  expect((await emails('dup@example.com')).at(-1)).toEqual({
    template: 'account-exists',
    to: 'dup@example.com',
    name: 'Ana',
    signInUrl: `${ORIGIN}/sign-in`,
    resetUrl: `${ORIGIN}/forgot-password`,
  });
});

test('honeypot filled: 202, no user, no email, rate limit counted like a real attempt', async () => {
  const ip = nextIp();
  for (let i = 0; i < 3; i++) {
    const res = await h.signUp(`trap${i}@example.com`, { website: 'https://spam.example' }, ip);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual(PENDING);
  }
  expect((await h.signUp('trap3@example.com', { website: 'x' }, ip)).status).toBe(429);
  expect(await h.db.user.count({ where: { email: { startsWith: 'trap' } } })).toBe(0);
  expect(await h.outbox('trap0@example.com')).toEqual([]);
});

test('non-canonical auth paths are refused before Better Auth', async () => {
  const body = { email: 'dot@example.com', password: 'correct-horse-battery', name: 'Ana' };
  for (const path of ['/v1/auth/%2e/sign-up/email', '/v1/auth/x/../sign-up/email']) {
    expect(await h.rawPost(path, body)).toBe(404);
  }
  expect(await h.db.user.count({ where: { email: 'dot@example.com' } })).toBe(0);
});

test('disposable domain is refused', async () => {
  const res = await h.signUp('x@mailinator.com');
  expect(res.status).toBe(422);
  expect(await res.json()).toMatchObject({ code: 'auth.email_not_allowed' });
});

test('missing, replayed or expired altcha solution is refused', async () => {
  const refused = async (res: Response) =>
    expect(await res.json()).toMatchObject({ status: 400, code: 'auth.challenge_failed' });

  await refused(await h.signUp('r0@example.com', { altcha: undefined }));

  const altcha = await h.solve();
  expect((await h.signUp('r1@example.com', { altcha })).status).toBe(202);
  await refused(await h.signUp('r2@example.com', { altcha }));

  const late = await h.solve();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60 * 1000 });
  try {
    await refused(await h.signUp('r3@example.com', { altcha: late }));
  } finally {
    vi.useRealTimers();
  }
  expect(
    await h.db.user.count({ where: { email: { in: ['r2@example.com', 'r3@example.com'] } } }),
  ).toBe(0);
});

test('expired challenge ids are pruned', async () => {
  await h.db.altchaChallenge.create({
    data: { id: 'old', expiresAt: new Date(Date.now() - 1000) },
  });
  await h.altcha.prune();
  expect(await h.db.altchaChallenge.count({ where: { id: 'old' } })).toBe(0);
  expect(await h.db.altchaChallenge.count()).toBeGreaterThan(0);
});

test('unverified users older than 48 h are purged with a deleted event', async () => {
  await h.signUp('old@example.com');
  await h.signUp('new@example.com');
  await h.verifiedSession('kept@example.com');
  const old = await h.db.user.findUniqueOrThrow({ where: { email: 'old@example.com' } });
  await h.db.user.updateMany({
    where: { email: { in: ['old@example.com', 'kept@example.com'] } },
    data: { createdAt: new Date(Date.now() - 49 * 60 * 60 * 1000) },
  });

  expect(await h.purge(48)).toBe(1);
  const left = await h.db.user.findMany({
    where: { email: { in: ['old@example.com', 'new@example.com', 'kept@example.com'] } },
    orderBy: { email: 'asc' },
  });
  expect(left.map((u) => u.email)).toEqual(['kept@example.com', 'new@example.com']);
  expect(
    await h.db.$queryRawUnsafe(
      `select subject, envelope->'data' as data from kit.outbox_event where type = 'auth.user.deleted.v1'`,
    ),
  ).toEqual([{ subject: old.id, data: { userId: old.id } }]);
});
