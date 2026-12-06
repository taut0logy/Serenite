import { expect, expectTypeOf, test } from 'vitest';
import { createApiClient } from '../src/index.js';

const challenge = {
  parameters: {
    algorithm: 'PBKDF2/SHA-256',
    nonce: 'n',
    salt: 's',
    cost: 1000,
    keyLength: 32,
    keyPrefix: '00',
  },
  signature: 'sig',
};

const fakeFetch = (seen: Request[] = []): typeof fetch =>
  ((input: Request) => {
    seen.push(input);
    return Promise.resolve(Response.json(challenge));
  }) as typeof fetch;

test('client is typed from the auth document', async () => {
  const api = createApiClient({ baseUrl: 'http://api.test', fetch: fakeFetch() });
  const { data } = await api.auth.GET('/v1/auth/altcha');
  expectTypeOf(data!).toHaveProperty('parameters');
  expect(data).toEqual(challenge);
});

test('bearer token is attached per request when provided', async () => {
  const seen: Request[] = [];
  let current: string | undefined = 'first';
  const { auth } = createApiClient({
    baseUrl: 'http://api.test',
    token: () => Promise.resolve(current),
    fetch: fakeFetch(seen),
  });
  await auth.GET('/v1/auth/altcha');
  current = 'second';
  await auth.GET('/v1/auth/altcha');
  current = undefined;
  await auth.GET('/v1/auth/altcha');
  const bare = createApiClient({ baseUrl: 'http://api.test', fetch: fakeFetch(seen) });
  await bare.auth.GET('/v1/auth/altcha');
  expect(seen.map((r) => r.headers.get('authorization'))).toEqual([
    'Bearer first',
    'Bearer second',
    null,
    null,
  ]);
});

test('profile client is typed from the profile document', async () => {
  const api = createApiClient({
    baseUrl: 'http://api.test',
    fetch: () => Promise.resolve(Response.json({ hasAssessment: false })),
  });
  const { data } = await api.profile.GET('/v1/profile/reassessment');
  expectTypeOf(data!).toHaveProperty('hasAssessment');
  expect(data).toEqual({ hasAssessment: false });
});

test('groups and matcher clients are typed from their documents', async () => {
  const api = createApiClient({
    baseUrl: 'http://api.test',
    fetch: () => Promise.resolve(Response.json({ status: 'ready', memberships: [] })),
  });
  const { data } = await api.matcher.GET('/v1/recommendations');
  expectTypeOf(data!).toHaveProperty('status');
  const g = await api.groups.GET('/v1/groups/me');
  expectTypeOf(g.data!).toHaveProperty('memberships');
});
