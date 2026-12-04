import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAuth, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAuth('auth_test_sessions');
}, 60_000);
afterAll(() => h?.stop());

test('revoked session token rejected within 1 s', async () => {
  const s = await h.verifiedSession('s1@example.com');
  const { token } = (await (await h.getToken(s.cookie)).json()) as { token: string };
  await h.verifier(token);

  expect((await h.call('/sign-out', { body: {}, cookie: s.cookie })).status).toBe(200);
  await waitFor(
    () =>
      h.verifier(token).then(
        () => false,
        () => true,
      ),
    1000,
  );
  expect((await h.getToken(s.cookie)).status).toBe(401);
});
