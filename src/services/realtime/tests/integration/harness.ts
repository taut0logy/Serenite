import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { jetstream, jetstreamManager } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import { buildEnvelope, type EventDef, type RtServerFrame } from '@serenite/contracts';
import {
  connectNats,
  createLogger,
  createService,
  createUserTokenVerifier,
  SessionDenylist,
} from '@serenite/service-kit';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createConnectionRegistry } from '../../src/application/connection-registry.js';
import { registerRealtime, type RtDeps } from '../../src/http/rt-gateway.js';
import { createTokenVerifier } from '../../src/infrastructure/token-verifier.js';
import { startListeners } from '../../src/infrastructure/nats-listeners.js';

process.loadEnvFile(
  fileURLToPath(new URL('../../../../../infra/compose/.env.dev', import.meta.url)),
);
const env = (key: string): string => process.env[key] ?? '';

export interface Client {
  ws: WebSocket;
  frames: RtServerFrame[];
  closed: Promise<{ code: number; reason: string }>;
  opened: Promise<void>;
  frame(type: RtServerFrame['type']): Promise<RtServerFrame>;
}

export function client(url: string): Client {
  const ws = new WebSocket(url);
  const frames: RtServerFrame[] = [];
  ws.addEventListener('message', (e) => frames.push(JSON.parse(e.data as string) as RtServerFrame));
  const closed = new Promise<{ code: number; reason: string }>((res) =>
    ws.addEventListener('close', (e) => res({ code: e.code, reason: e.reason })),
  );
  const opened = new Promise<void>((res, rej) => {
    ws.addEventListener('open', () => res());
    ws.addEventListener('error', () => rej(new Error('socket error')));
  });
  const frame = async (type: RtServerFrame['type']) => {
    for (let i = 0; i < 200; i++) {
      const hit = frames.find((f) => f.type === type);
      if (hit) return hit;
      await sleep(25);
    }
    throw new Error(`no ${type} frame`);
  };
  return { ws, frames, closed, opened, frame };
}

export async function startRealtime(opts: { limits?: RtDeps['limits']; maxSockets?: number } = {}) {
  const pair = await generateKeyPair('EdDSA');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1' }] });
  const nc = await connectNats({
    servers: env('NATS_URL'),
    user: 'realtime',
    pass: env('NATS_REALTIME_PASSWORD'),
    service: 'realtime',
  });
  const admin = await connect({
    servers: env('NATS_URL'),
    user: 'admin',
    pass: env('NATS_ADMIN_PASSWORD'),
  });
  const adminJs = jetstream(admin);
  const sent: Array<[string, number]> = [];
  const logs: string[] = [];
  const log = createLogger({
    service: 'realtime',
    level: 'debug',
    destination: { write: (line: string) => void logs.push(line) },
  });
  const denylist = new SessionDenylist();
  const registry = createConnectionRegistry();
  const verify = createTokenVerifier(createUserTokenVerifier({ keys, denylist }));
  const app = await createService({
    name: 'realtime',
    publicPort: 0,
    internalPort: 0,
    logger: log,
  });
  const gateway = await registerRealtime(app.public, {
    verify,
    registry,
    maxSockets: opts.maxSockets ?? 5000,
    ...(opts.limits && { limits: opts.limits }),
    log: (fields, msg) => log.info(fields, msg),
  });
  const listeners = startListeners({ nc, registry, denylist, log });
  await app.start();
  await nc.flush();
  const url = `ws://127.0.0.1:${(app.public.server.address() as AddressInfo).port}/v1/rt`;

  const token = (userId: string, o: { sid?: string; expiresInSec?: number } = {}) =>
    new SignJWT({
      sid: o.sid ?? `s-${userId}`,
      roles: ['user'],
      auth_time: Math.floor(Date.now() / 1000),
      amr: ['pwd'],
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
      .setSubject(userId)
      .setIssuer('auth')
      .setAudience('serenite-api')
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + (o.expiresInSec ?? 300))
      .sign(pair.privateKey);

  const publish = async <T>(def: EventDef<T>, subject: string, data: T): Promise<void> => {
    const envelope = buildEnvelope(def, { subject, aggregateVersion: Date.now(), data });
    const body = JSON.stringify(envelope);
    try {
      const ack = await adminJs.publish(def.type, body, { msgID: randomUUID() });
      sent.push([ack.stream, ack.seq]);
    } catch {
      admin.publish(def.type, body);
    }
  };

  const connectAs = async (userId: string, o?: { sid?: string; expiresInSec?: number }) => {
    const c = client(url);
    await c.opened;
    c.ws.send(JSON.stringify({ type: 'auth', token: await token(userId, o) }));
    await c.frame('ready');
    return c;
  };

  const stop = async () => {
    gateway.closeAll();
    listeners.stop();
    await app.stop();
    const jsm = await jetstreamManager(admin);
    for (const [stream, seq] of sent) await jsm.streams.deleteMessage(stream, seq).catch(() => 0);
    await nc.close();
    await admin.close();
  };
  return { url, token, publish, connectAs, logs, registry, stop };
}
