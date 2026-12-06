import { jetstream } from '@nats-io/jetstream';
import {
  connectNats,
  createLogger,
  createService,
  dbReady,
  ensureKitSchema,
  natsReady,
  startOutboxRelay,
} from '@serenite/service-kit';
import { parseConfig } from './config.js';
import { createAttendanceStore } from './infrastructure/prisma-attendance-store.js';
import { registerInternalRoutes } from './http/internal-routes.js';
import { createMediasoupSfu } from './infrastructure/mediasoup-sfu.js';
import { randomUUID } from 'node:crypto';
import { createKeyedLock } from './application/keyed-lock.js';
import { createRoomRegistry } from './application/room-registry.js';
import { watchRoomLoss } from './application/end-meeting.js';
import type { MeetDeps } from './application/deps.js';
import { registerSignaling } from './http/ws-gateway.js';
import { createJwksJoinTokenVerifier } from './infrastructure/jwks-join-token-verifier.js';
import { createJtiLedger } from './infrastructure/jti-ledger.js';
import { createMeetingStore } from './infrastructure/prisma-meeting-store.js';
import { createSessionPasses } from './infrastructure/session-pass.js';
import { iceServers } from './infrastructure/turn.js';
import { reconcileOnBoot } from './application/reconcile-on-boot.js';
import { startMeetConsumers } from './infrastructure/consumers.js';
import { startSweeper } from './infrastructure/sweeper.js';
import { createPrisma } from './infrastructure/prisma.js';

const cfg = parseConfig(process.env);
const log = createLogger({ service: 'meet', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(cfg.databaseUrl);
const nats = connectNats({
  servers: cfg.natsUrl,
  user: 'meet',
  pass: cfg.natsPassword,
  service: 'meet',
});

const sfu = await createMediasoupSfu({
  workers: cfg.workers,
  rtcPortBase: cfg.rtcPortBase,
  announcedAddress: cfg.announcedAddress,
  logLevel: 'warn',
});

const live: { consumers?: Awaited<ReturnType<typeof startMeetConsumers>> } = {};
const app = await createService({
  name: 'meet',
  publicPort: 4060,
  internalPort: 4061,
  logger: log,
  readiness: [
    dbReady(db),
    natsReady(nats),
    () => Promise.resolve(sfu.ready()),
    () => live.consumers?.ready() ?? Promise.resolve(false),
  ],
});
registerInternalRoutes(app.internal, sfu);
await ensureKitSchema(db);

const clock = () => new Date();
const ledger = createJtiLedger(db);
const attendance = createAttendanceStore(db);
const registry = createRoomRegistry(sfu, cfg.subscribe);
const deps: MeetDeps = {
  verifier: createJwksJoinTokenVerifier({ jwksUrl: cfg.groupsJwksUrl, clock }),
  ledger,
  passes: createSessionPasses(cfg.sessionSecret, clock),
  meetings: createMeetingStore(db),
  attendance,
  registry,
  locks: createKeyedLock(),
  timers: {
    after: (ms, fn) => {
      const t = setTimeout(fn, ms);
      t.unref();
      return () => clearTimeout(t);
    },
  },
  clock,
  newId: randomUUID,
  iceServers: (now) => iceServers({ urls: cfg.turnUrls, secret: cfg.turnSecret }, now),
  graceMs: cfg.reconnectGraceMs,
  endWarningMs: cfg.endWarningMs,
  facilitatorAbsenceMs: cfg.facilitatorAbsenceMs,
  log: (fields, msg) => log.warn(fields, msg),
};
// Rows a dead process left open close here, before any socket is accepted.
await reconcileOnBoot(deps, clock());
watchRoomLoss(deps, sfu);
await registerSignaling(app.public, deps);
const nc = await nats;
live.consumers = await startMeetConsumers({ js: jetstream(nc), db, deps, log });
await app.start();
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const stopSweeper = startSweeper(deps);

const shutdown = async (): Promise<void> => {
  await stopSweeper();
  await live.consumers?.stop();
  await relay.stop();
  await app.stop();
  await sfu.close();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}
