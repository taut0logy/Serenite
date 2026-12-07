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
import { ensureTicks } from './application/ensure-ticks.js';
import { parseConfig } from './config.js';
import { registerInternalRoutes } from './http/internal-routes.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createJobStore } from './infrastructure/prisma-job-store.js';
import { startRunner } from './infrastructure/runner.js';

const log = createLogger({ service: 'scheduler', level: process.env['LOG_LEVEL'] ?? 'info' });
const config = parseConfig(process.env);
const db = createPrisma(config.databaseUrl);
const nats = connectNats({
  servers: config.natsUrl,
  user: 'scheduler',
  pass: config.natsPassword,
  service: 'scheduler',
});
const store = createJobStore(db);

const app = await createService({
  name: 'scheduler',
  publicPort: 4080,
  internalPort: 4081,
  logger: log,
  readiness: [dbReady(db), natsReady(nats)],
});
registerInternalRoutes(app.internal, { store, clock: () => new Date() });
await app.start();
await ensureKitSchema(db);
await ensureTicks({ store, at: config.dailyAt }, new Date());

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const runner = startRunner({ store, at: config.dailyAt, log }, config.pollMs);

const shutdown = async (): Promise<void> => {
  await runner.stop();
  await relay.stop();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}
