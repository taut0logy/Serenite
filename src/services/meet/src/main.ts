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
import { createJtiLedger } from './infrastructure/jti-ledger.js';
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

const app = await createService({
  name: 'meet',
  publicPort: 4060,
  internalPort: 4061,
  logger: log,
  readiness: [dbReady(db), natsReady(nats)],
});
await app.start();
await ensureKitSchema(db);

const nc = await nats;
const relay = startOutboxRelay({ db, js: jetstream(nc), log, pollMs: 200 });
const ledger = createJtiLedger(db);
// Rows a dead process left open close here, so overlap checks never see ghosts.
await createAttendanceStore(db).closeAllOpen(new Date(), 'restart', []);
const pruning = setInterval(() => void ledger.prune(new Date()).catch(() => undefined), 600_000);

const shutdown = async (): Promise<void> => {
  clearInterval(pruning);
  await relay.stop();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}
