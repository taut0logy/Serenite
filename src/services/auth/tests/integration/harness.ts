import { execFileSync } from 'node:child_process';
import { request } from 'node:http';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { jetstream, jetstreamManager, type JetStreamClient } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import {
  connectNats,
  createLogger,
  createService,
  createUserTokenVerifier,
  ensureKitSchema,
  SessionDenylist,
  startOutboxRelay,
  subscribeRevocations,
  userAuth,
} from '@serenite/service-kit';
import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { createRemoteJWKSet, type JWTVerifyGetKey } from 'jose';
import pg from 'pg';
import { purgeUnverified } from '../../src/application/purge-unverified.js';
import { registerHttp } from '../../src/http/app.js';
import { forwardTo } from '../../src/http/auth-routes.js';
import { createAdminDeps } from '../../src/infrastructure/admin-deps.js';
import { createAltcha } from '../../src/infrastructure/altcha.js';
import { createAuth, socialProviders } from '../../src/infrastructure/better-auth.js';
import { createAesKeySealer } from '../../src/infrastructure/aes-key-sealer.js';
import { createKeyVault, createSessionStart } from '../../src/infrastructure/key-vault.js';
import { transactionalOutbox } from '../../src/infrastructure/outbox-publisher.js';
import { createAuditStore } from '../../src/infrastructure/prisma-audit-store.js';
import { createPrisma } from '../../src/infrastructure/prisma.js';
import { createReauthState } from '../../src/infrastructure/reauth-state.js';
import { createUserPurge } from '../../src/infrastructure/user-purge.js';

process.loadEnvFile(
  fileURLToPath(new URL('../../../../../infra/compose/.env.dev', import.meta.url)),
);
const env = (key: string): string => process.env[key] ?? '';
const server = `postgres://postgres:${env('POSTGRES_PASSWORD')}@${env('PG_HOST')}:5432`;
export const ORIGIN = 'http://127.0.0.1:8081';
const SECRET = 'test-secret-at-least-32-characters-long';
const KEK = Buffer.alloc(32, 'test-kek').toString('base64');
const KEK_ID = 'test-kek-1';
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function totp(uri: string): string {
  const bits = [...new URL(uri).searchParams.get('secret')!]
    .map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac('sha1', key).update(counter).digest();
  const code = (mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

export async function asSuperuser(db: string, ...sql: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: `${server}/${db}` });
  await client.connect();
  for (const q of sql) await client.query(q);
  await client.end();
}

export const nextIp = (): string => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export async function waitFor(cond: () => Promise<boolean>, timeoutMs = 10_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await cond()) return;
    await sleep(25);
  }
  throw new Error('timeout');
}

export async function startAuth(dbName: string, oauthEnv: Record<string, string> = {}) {
  await asSuperuser(
    'postgres',
    `drop database if exists ${dbName} with (force)`,
    `create database ${dbName}`,
  );
  const dbUrl = `${server}/${dbName}`;
  execFileSync(
    process.execPath,
    [fileURLToPath(import.meta.resolve('prisma/build/index.js')), 'migrate', 'deploy'],
    {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'pipe',
    },
  );
  const db = createPrisma(dbUrl);
  await ensureKitSchema(db);
  const logs: string[] = [];
  const log = createLogger({
    service: 'auth',
    level: 'debug',
    destination: { write: (line: string) => void logs.push(line) },
  });

  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'auth',
    pass: env('NATS_AUTH_PASSWORD'),
    service: 'auth',
  });
  const published: Array<[string, number]> = [];
  const js = jetstream(nc);
  const recording = {
    publish: async (...args: Parameters<JetStreamClient['publish']>) => {
      const ack = await js.publish(...args);
      published.push([ack.stream, ack.seq]);
      return ack;
    },
  } as JetStreamClient;
  const relay = startOutboxRelay({ db, js: recording, log, pollMs: 200 });
  const denylist = new SessionDenylist();
  const revocations = subscribeRevocations(nc, denylist, log);

  const auth = createAuth({
    db,
    clock: () => new Date(),
    config: {
      baseURL: ORIGIN,
      secret: SECRET,
      webOrigin: ORIGIN,
      socialProviders: socialProviders(oauthEnv),
    },
  });
  const app = await createService({
    name: 'auth',
    publicPort: 0,
    internalPort: 0,
    logger: log,
    sensitiveRoutes: ['/v1/auth'],
  });
  const keys: { remote?: JWTVerifyGetKey } = {};
  const verifier = createUserTokenVerifier({ keys: (...args) => keys.remote!(...args), denylist });
  userAuth(app.public, verifier);
  const altcha = createAltcha(db, 'test-altcha-hmac-key');
  const clock = () => new Date();
  registerHttp(app.public, {
    forward: forwardTo(auth),
    altcha,
    hashPassword: async (p) => (await auth.$context).password.hash(p),
    reauthState: createReauthState(auth, db),
    clock,
    keyVault: {
      vault: createKeyVault(db),
      sealer: createAesKeySealer(KEK_ID, KEK),
      sessionStart: createSessionStart(db),
      clock,
    },
    audit: { store: createAuditStore(db), clock },
    adminUsers: createAdminDeps(db, auth, clock),
    sql: db,
  });
  await app.start();
  const base = `http://127.0.0.1:${(app.public.server.address() as AddressInfo).port}`;
  keys.remote = createRemoteJWKSet(new URL(`${base}/v1/auth/jwks`));

  const call = (
    path: string,
    opts: { method?: string; body?: unknown; ip?: string; cookie?: string; token?: string } = {},
  ) =>
    fetch(`${base}/v1/auth${path}`, {
      method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
      redirect: 'manual',
      headers: {
        origin: ORIGIN,
        'x-forwarded-for': opts.ip ?? nextIp(),
        ...(opts.body !== undefined && { 'content-type': 'application/json' }),
        ...(opts.cookie && { cookie: opts.cookie }),
        ...(opts.token && { authorization: `Bearer ${opts.token}` }),
      },
      ...(opts.body !== undefined && { body: JSON.stringify(opts.body) }),
    });

  const outbox = (email: string) =>
    db.$queryRawUnsafe<Array<{ type: string; envelope: { data: Record<string, string> } }>>(
      `select type, envelope from kit.outbox_event
       where envelope->'data'->>'email' = $1 or envelope->'data'->>'to' = $1
       order by created_at, id`,
      email,
    );

  const lastUrl = async (email: string, template: string): Promise<URL> => {
    const rows = (await outbox(email)).filter((r) => r.envelope.data['template'] === template);
    return new URL(rows.at(-1)!.envelope.data['url']!);
  };

  // fetch normalizes dot segments, so raw paths go through node:http.
  const rawPost = (path: string, body: unknown): Promise<number> =>
    new Promise((resolve, reject) => {
      const req = request(base, {
        path,
        method: 'POST',
        headers: {
          origin: ORIGIN,
          'x-forwarded-for': nextIp(),
          'content-type': 'application/json',
        },
      });
      req.on('response', (res) => resolve(res.resume().statusCode!)).on('error', reject);
      req.end(JSON.stringify(body));
    });

  const solve = async (): Promise<string> => {
    const challenge = (await (await call('/altcha')).json()) as Challenge;
    const solution = await solveChallenge({ challenge, deriveKey });
    return Buffer.from(JSON.stringify({ challenge, solution })).toString('base64');
  };

  const signUp = async (email: string, extra: Record<string, unknown> = {}, ip?: string) =>
    call('/sign-up/email', {
      body: {
        email,
        password: 'correct-horse-battery',
        name: 'Ana',
        ...(!('altcha' in extra) && { altcha: await solve() }),
        ...extra,
      },
      ...(ip && { ip }),
    });

  const purgeOutbox = transactionalOutbox(db);
  const purge = (olderThanHours: number) =>
    purgeUnverified(
      {
        users: createUserPurge(purgeOutbox.db),
        events: purgeOutbox.events,
        clock: () => new Date(),
      },
      { olderThanHours },
    );

  const signIn = (email: string, password = 'correct-horse-battery', ip?: string) =>
    call('/sign-in/email', { body: { email, password }, ...(ip && { ip }) });

  const cookieOf = (res: Response): string =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');

  async function verifiedSession(email: string): Promise<{ cookie: string; userId: string }> {
    await signUp(email);
    const link = await lastUrl(email, 'verify-email');
    const res = await call(`/verify-email?token=${link.searchParams.get('token')}`);
    if (res.status >= 400) throw new Error(`verify failed: ${res.status}`);
    const signedIn = await signIn(email);
    const body = (await signedIn.json()) as { user: { id: string } };
    return { cookie: cookieOf(signedIn), userId: body.user.id };
  }

  const getToken = (cookie?: string) => call('/token', cookie ? { cookie } : {});

  const accessToken = async (cookie: string): Promise<string> =>
    ((await (await getToken(cookie)).json()) as { token: string }).token;

  async function socialSession(
    email: string,
    ageMs = 0,
  ): Promise<{ cookie: string; userId: string }> {
    const userId = randomUUID();
    const token = randomUUID();
    await db.user.create({ data: { id: userId, name: 'Gh', email, emailVerified: true } });
    await db.account.create({
      data: { id: randomUUID(), accountId: userId, providerId: 'github', userId },
    });
    await db.session.create({
      data: {
        id: randomUUID(),
        token,
        userId,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        createdAt: new Date(Date.now() - ageMs),
      },
    });
    const signature = createHmac('sha256', SECRET).update(token).digest('base64');
    return {
      cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
      userId,
    };
  }

  async function adminSession(email: string, ageMs = 0) {
    const s = await socialSession(email, ageMs);
    await db.user.update({ where: { id: s.userId }, data: { role: 'admin' } });
    await db.session.updateMany({ where: { userId: s.userId }, data: { mfa: true } });
    return { ...s, token: await accessToken(s.cookie) };
  }

  const adminCall = (token: string, method: string, path: string, body?: unknown) =>
    fetch(`${base}/v1/auth/admin${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        'idempotency-key': randomUUID(),
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  const trustedDevices = (userId: string) =>
    db.verification.count({
      where: { value: userId, identifier: { startsWith: 'trust-device-' } },
    });

  const events = (type: string) =>
    db.$queryRawUnsafe<Array<{ subject: string; data: Record<string, unknown> }>>(
      `select subject, envelope->'data' as data from kit.outbox_event where type = $1 order by created_at, id`,
      type,
    );

  async function stop(): Promise<void> {
    await relay.stop();
    revocations.unsubscribe();
    await app.stop();
    await nc.drain();
    await db.$disconnect();
    const admin = await connect({
      servers: env('NATS_URL'),
      user: 'admin',
      pass: env('NATS_ADMIN_PASSWORD'),
    });
    const jsm = await jetstreamManager(admin);
    for (const [stream, seq] of published) {
      await jsm.streams.deleteMessage(stream, seq).catch(() => false);
    }
    await admin.close();
    await asSuperuser('postgres', `drop database if exists ${dbName} with (force)`);
  }

  return {
    base,
    db,
    dbName,
    verifier,
    call,
    outbox,
    lastUrl,
    altcha,
    rawPost,
    solve,
    signUp,
    purge,
    signIn,
    verifiedSession,
    getToken,
    accessToken,
    socialSession,
    adminSession,
    adminCall,
    cookieOf,
    events,
    trustedDevices,
    logs,
    stop,
  };
}

export type Harness = Awaited<ReturnType<typeof startAuth>>;
