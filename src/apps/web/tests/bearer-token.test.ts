import { expect, test } from 'vitest';
import { problemKey } from '../src/features/auth/problem';
import { bearerToken } from '../src/features/vault/bearer-token';

test('returns the token when the endpoint answers', async () => {
  expect(await bearerToken(() => Promise.resolve({ data: { token: 't' }, error: null }))).toBe('t');
});

test('only a 401 from the token endpoint means signed out', async () => {
  const err = await bearerToken(() =>
    Promise.resolve({ data: null, error: { status: 401 } }),
  ).catch((e: unknown) => e);
  expect(err).toMatchObject({ code: 'auth.unauthorized', status: 401 });
});

test.each([
  ['server error', () => Promise.resolve({ data: null, error: { status: 502 } })],
  ['network failure', () => Promise.reject(new TypeError('fetch failed'))],
  ['empty answer', () => Promise.resolve({ data: null, error: null })],
])('%s is a retryable failure, never an unauthenticated request', async (_, run) => {
  const err = await bearerToken(run).catch((e: unknown) => e);
  expect(err).toBeDefined();
  expect(problemKey(err)).not.toBe('unauthorized');
});
