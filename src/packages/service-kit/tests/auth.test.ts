import { beforeAll, expect, test } from 'vitest';
import {
  createLocalJWKSet,
  createRemoteJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
  type JWTVerifyGetKey,
} from 'jose';
import {
  createService,
  createServiceTokenVerifier,
  createUserTokenVerifier,
  requireAdmin,
  requireFresh,
  requireRole,
  requireService,
  requireUser,
  SessionDenylist,
  signServiceToken,
  userAuth,
  type ServiceApp,
} from '../src/index.js';

let privateKey: CryptoKey;
let localJwks: JWTVerifyGetKey;
let verify: ReturnType<typeof createUserTokenVerifier>;
let app: ServiceApp;
const denylist = new SessionDenylist();

beforeAll(async () => {
  const pair = await generateKeyPair('EdDSA');
  privateKey = pair.privateKey;
  localJwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1' }] });
  verify = createUserTokenVerifier({ keys: localJwks, denylist });
  app = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  userAuth(app.public, createUserTokenVerifier({ keys: localJwks }));
  app.public.get('/public', () => 'ok');
  app.public.get('/me', { preHandler: requireUser() }, () => 'ok');
  app.public.get('/fresh', { preHandler: [requireUser(), requireFresh(600)] }, () => 'ok');
  app.public.get('/console', { preHandler: requireAdmin() }, () => 'ok');
  app.public.get('/admin', { preHandler: [requireUser(), requireRole('admin')] }, () => 'ok');
});

type MintOpts = {
  exp?: string;
  iat?: number;
  aud?: string;
  iss?: string;
  sub?: string;
  kid?: string;
};
const now = () => Math.floor(Date.now() / 1000);
const mint = (claims = {}, opts: MintOpts = {}) =>
  new SignJWT({ sid: 's1', roles: ['user'], auth_time: now(), amr: ['pwd'], ...claims })
    .setProtectedHeader({ alg: 'EdDSA', kid: opts.kid ?? 'k1' })
    .setSubject(opts.sub ?? 'u1')
    .setIssuer(opts.iss ?? 'auth')
    .setAudience(opts.aud ?? 'serenite-api')
    .setIssuedAt(opts.iat)
    .setExpirationTime(opts.exp ?? '10m')
    .sign(privateKey);

test('valid token yields the principal', async () => {
  expect(await verify(await mint())).toEqual({
    userId: 'u1',
    sessionId: 's1',
    roles: ['user'],
    authTime: expect.any(Number) as number,
    amr: ['pwd'],
  });
});

test('expired, wrong audience, unknown role', async () => {
  await expect(verify(await mint({}, { exp: '-1m' }))).rejects.toMatchObject({
    code: 'auth.token_expired',
    status: 401,
  });
  await expect(verify(await mint({}, { aud: 'other' }))).rejects.toMatchObject({
    code: 'auth.invalid_token',
  });
  await expect(verify(await mint({ roles: ['root'] }))).rejects.toMatchObject({
    code: 'auth.invalid_token',
  });
});

test('clock skew: 20 s ahead accepted, 120 s ahead rejected', async () => {
  const now = Math.floor(Date.now() / 1000);
  await expect(verify(await mint({}, { iat: now + 20 }))).resolves.toBeTruthy();
  await expect(verify(await mint({}, { iat: now + 120 }))).rejects.toMatchObject({
    code: 'auth.invalid_token',
  });
});

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const body = () => ({ sub: 'u1', sid: 's1', roles: ['user'], iss: 'auth', aud: 'serenite-api' });

test.each<[string, () => Promise<string>]>([
  ['alg none', () => Promise.resolve(`${b64({ alg: 'none' })}.${b64(body())}.`)],
  [
    'HS256',
    () =>
      new SignJWT(body())
        .setProtectedHeader({ alg: 'HS256', kid: 'k1' })
        .setIssuedAt()
        .setExpirationTime('10m')
        .sign(new Uint8Array(32)),
  ],
  ['wrong iss', () => mint({}, { iss: 'evil' })],
  ['missing sid', () => mint({ sid: undefined })],
  ['empty sub', () => mint({}, { sub: '' })],
  ['empty roles', () => mint({ roles: [] })],
  ['string auth_time', () => mint({ auth_time: '5' })],
  ['float auth_time', () => mint({ auth_time: 1.5 })],
  ['negative auth_time', () => mint({ auth_time: -1 })],
  ['future auth_time', () => mint({ auth_time: now() + 3600 })],
  ['non-array amr', () => mint({ amr: 'otp' })],
  ['non-string amr', () => mint({ amr: [1] })],
  ['unknown kid', () => mint({}, { kid: 'k2' })],
])('%s -> 401 auth.invalid_token', async (_, token) => {
  await expect(verify(await token())).rejects.toMatchObject({
    code: 'auth.invalid_token',
    status: 401,
  });
});

test('malformed Authorization header -> 401 on protected, anonymous on public', async () => {
  const headers = { authorization: 'Basic abc' };
  const res = await app.public.inject({ url: '/admin', headers });
  expect(res.json()).toMatchObject({ status: 401, code: 'auth.invalid_token' });
  expect((await app.public.inject({ url: '/public', headers })).statusCode).toBe(200);
});

test('expired bearer on a public route is anonymous', async () => {
  const headers = { authorization: `Bearer ${await mint({}, { exp: '-1m' })}` };
  expect((await app.public.inject({ url: '/public', headers })).statusCode).toBe(200);
});

test('expired bearer on a protected route is 401 invalid_token', async () => {
  const headers = { authorization: `Bearer ${await mint({}, { exp: '-1m' })}` };
  expect((await app.public.inject({ url: '/me', headers })).json()).toMatchObject({
    code: 'auth.invalid_token',
  });
});

test('denylisted bearer on a public route is anonymous', async () => {
  denylist.add('s9', Math.floor(Date.now() / 1000) + 600);
  const a = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  userAuth(a.public, createUserTokenVerifier({ keys: localJwks, denylist }));
  a.public.get('/public', () => 'ok');
  const headers = { authorization: `Bearer ${await mint({ sid: 's9' })}` };
  expect((await a.public.inject({ url: '/public', headers })).statusCode).toBe(200);
  await a.public.close();
});

test('requireService admits listed callers only', async () => {
  const verifyService = createServiceTokenVerifier({
    audience: 'auth',
    trusted: { profile: localJwks, social: localJwks },
  });
  const internal = await createService({ name: 't', publicPort: 0, internalPort: 0 });
  internal.internal.get(
    '/x',
    { preHandler: requireService(verifyService, ['profile']) },
    () => 'ok',
  );
  const call = async (issuer?: string) =>
    internal.internal.inject({
      url: '/x',
      headers: issuer
        ? {
            authorization: `Bearer ${await signServiceToken({ issuer, audience: 'auth', privateKey, kid: 'k1' })}`,
          }
        : {},
    });
  expect((await call('profile')).statusCode).toBe(200);
  expect((await call('social')).json()).toMatchObject({ code: 'auth.forbidden' });
  expect((await call()).json()).toMatchObject({ code: 'auth.invalid_service_token' });
});

test('denylisted session is refused', async () => {
  denylist.add('s1', Math.floor(Date.now() / 1000) + 600);
  await expect(verify(await mint())).rejects.toMatchObject({ code: 'auth.session_revoked' });
});

test('unreachable JWKS gives 503, not 500', async () => {
  const v = createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL('http://127.0.0.1:9/jwks.json')),
  });
  await expect(v(await mint())).rejects.toMatchObject({ code: 'auth.unavailable', status: 503 });
});

test('requireRole on a route', async () => {
  expect((await app.public.inject('/admin')).json()).toMatchObject({
    status: 401,
    code: 'auth.missing_token',
  });
  const res = await app.public.inject({
    url: '/admin',
    headers: { authorization: `Bearer ${await mint()}` },
  });
  expect(res.json()).toMatchObject({ status: 403, code: 'auth.forbidden' });
});

test('service tokens: audience and trusted issuer', async () => {
  const t = await signServiceToken({
    issuer: 'groups',
    audience: 'profile',
    privateKey,
    kid: 'k1',
  });
  const forProfile = createServiceTokenVerifier({
    audience: 'profile',
    trusted: { groups: localJwks },
  });
  expect(await forProfile(t)).toEqual({ service: 'groups' });
  const forMatcher = createServiceTokenVerifier({
    audience: 'matcher',
    trusted: { groups: localJwks },
  });
  await expect(forMatcher(t)).rejects.toMatchObject({ code: 'auth.invalid_token' });
  const untrusted = createServiceTokenVerifier({ audience: 'profile', trusted: {} });
  await expect(untrusted(t)).rejects.toMatchObject({ code: 'auth.invalid_token' });
});

const get = async (url: string, claims = {}) => {
  const headers = { authorization: `Bearer ${await mint(claims)}` };
  const res = await app.public.inject({ url, headers });
  return res.statusCode === 200 ? 'ok' : res.json<unknown>();
};

test('requireFresh: 599 s old passes, 601 s old needs reauth', async () => {
  expect(await get('/fresh', { auth_time: now() - 599 })).toBe('ok');
  expect(await get('/fresh', { auth_time: now() - 601 })).toMatchObject({
    status: 403,
    code: 'auth.reauth_required',
  });
});

test('requireAdmin needs the admin role and an otp proof', async () => {
  const admin = { roles: ['user', 'admin'] };
  expect(await get('/console', { ...admin, amr: ['pwd', 'otp'] })).toBe('ok');
  expect(await get('/console', admin)).toMatchObject({ code: 'auth.two_factor_required' });
  expect(await get('/console', { amr: ['pwd', 'otp'] })).toMatchObject({ code: 'auth.forbidden' });
});

test('a token without auth_time or amr still works but fails the guards closed', async () => {
  const old = { sid: 's-old', auth_time: undefined, amr: undefined };
  expect(await verify(await mint(old))).toMatchObject({ authTime: 0, amr: [] });
  expect(await get('/me', old)).toBe('ok');
  expect(await get('/fresh', old)).toMatchObject({ code: 'auth.reauth_required' });
  expect(await get('/console', { ...old, roles: ['admin'] })).toMatchObject({
    code: 'auth.two_factor_required',
  });
});
