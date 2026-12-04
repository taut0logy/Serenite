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
  requireRole,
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
const mint = (claims = {}, opts: MintOpts = {}) =>
  new SignJWT({ sid: 's1', roles: ['user'], ...claims })
    .setProtectedHeader({ alg: 'EdDSA', kid: opts.kid ?? 'k1' })
    .setSubject(opts.sub ?? 'u1')
    .setIssuer(opts.iss ?? 'auth')
    .setAudience(opts.aud ?? 'serenite-api')
    .setIssuedAt(opts.iat)
    .setExpirationTime(opts.exp ?? '10m')
    .sign(privateKey);

test('valid token yields the principal', async () => {
  expect(await verify(await mint())).toEqual({ userId: 'u1', sessionId: 's1', roles: ['user'] });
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
  ['unknown kid', () => mint({}, { kid: 'k2' })],
])('%s -> 401 auth.invalid_token', async (_, token) => {
  await expect(verify(await token())).rejects.toMatchObject({
    code: 'auth.invalid_token',
    status: 401,
  });
});

test('malformed Authorization header -> 401', async () => {
  const res = await app.public.inject({ url: '/admin', headers: { authorization: 'Basic abc' } });
  expect(res.json()).toMatchObject({ status: 401, code: 'auth.invalid_token' });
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
