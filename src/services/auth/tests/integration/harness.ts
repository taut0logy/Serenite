import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { jetstream, jetstreamManager, type JetStreamClient } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import {
  connectNats,
  createService,
  createUserTokenVerifier,
  ensureKitSchema,
  SessionDenylist,
  startOutboxRelay,
  subscribeRevocations,
} from '@serenite/service-kit';
import { createRemoteJWKSet } from 'jose';
import pg from 'pg';
import pino from 'pino';
import { createAuth } from '../../src/infrastructure/better-auth.js';
import { joinable, outboxPublisher } from '../../src/infrastructure/outbox-publisher.js';
import { createPrisma } from '../../src/infrastructure/prisma.js';
import { registerAuthRoutes } from '../../src/http/auth-routes.js';

process.loadEnvFile(
  fileURLToPath(new URL('../../../../../infra/compose/.env.dev', import.meta.url)),
);
const env = (key: string): string => process.env[key] ?? '';
const server = `postgres://postgres:${env('POSTGRES_PASSWORD')}@${env('PG_HOST')}:5432`;
export const ORIGIN = 'http://127.0.0.1:8081';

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

export async function startAuth(dbName: string) {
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
  const log = pino({ level: 'silent' });

  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'auth',
    pass: env('NATS_AUTH_PASSWORD'),
    service: 'auth',
  });
  const published: Array<[string, number]> = [];
  const js = jetstream(nc);
  // Records what the relay published so the shared streams can be cleaned afterwards.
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
    db: joinable(db),
    events: outboxPublisher(db),
    clock: () => new Date(),
    config: {
      baseURL: ORIGIN,
      secret: 'test-secret-at-least-32-characters-long',
      webOrigin: ORIGIN,
    },
  });
  const app = await createService({
    name: 'auth',
    publicPort: 0,
    internalPort: 0,
    logger: log,
    sensitiveRoutes: ['/v1/auth'],
  });
  registerAuthRoutes(app.public, auth);
  await app.start();
  const base = `http://127.0.0.1:${(app.public.server.address() as AddressInfo).port}`;

  const verifier = createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL(`${base}/v1/auth/jwks`)),
    denylist,
  });

  const call = (
    path: string,
    opts: { method?: string; body?: unknown; ip?: string; cookie?: string } = {},
  ) =>
    fetch(`${base}/v1/auth${path}`, {
      method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
      redirect: 'manual',
      headers: {
        origin: ORIGIN,
        'x-forwarded-for': opts.ip ?? nextIp(),
        ...(opts.body !== undefined && { 'content-type': 'application/json' }),
        ...(opts.cookie && { cookie: opts.cookie }),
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

  const signUp = (email: string, password = 'correct-horse-battery') =>
    call('/sign-up/email', { body: { email, password, name: 'Ana' } });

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
    db,
    dbName,
    verifier,
    call,
    outbox,
    lastUrl,
    signUp,
    signIn,
    verifiedSession,
    getToken,
    stop,
  };
}

export type Harness = Awaited<ReturnType<typeof startAuth>>;
