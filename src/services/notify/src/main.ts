import { jetstream } from '@nats-io/jetstream';
import {
  connectNats,
  createLogger,
  createService,
  dbReady,
  ensureKitSchema,
  natsReady,
  startOutboxRelay,
  type ReadinessCheck,
} from '@serenite/service-kit';
import { AUTH_EMAIL, startAuthEmailConsumer } from './infrastructure/auth-email-consumer.js';
import { startConsumers } from './infrastructure/consumers.js';
import { startDispatcher } from './infrastructure/dispatcher.js';
import { createPrisma } from './infrastructure/prisma.js';
import { createTaskStore } from './infrastructure/prisma-task-store.js';
import { loadVapid } from './infrastructure/vapid-key.js';
import { createWebPushSender } from './infrastructure/web-push-sender.js';
import { notifyHandlers } from './infrastructure/trigger-handlers.js';
import { SmtpMailSender } from './infrastructure/smtp-mail-sender.js';

const env = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set`);
  return value;
};

const log = createLogger({ service: 'notify', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(env('DATABASE_URL'));
const mail = new SmtpMailSender(env('SMTP_URL'), env('MAIL_FROM'));
const DEFAULT_PUSH_HOSTS =
  'fcm.googleapis.com,updates.push.services.mozilla.com,*.push.apple.com,*.notify.windows.com';
const vapid = loadVapid(process.env);
const push = vapid
  ? createWebPushSender({
      vapid,
      allowHosts: (process.env['NOTIFY_PUSH_HOSTS'] || DEFAULT_PUSH_HOSTS).split(','),
      log,
    })
  : null;
const nats = connectNats({
  servers: env('NATS_URL'),
  user: 'notify',
  pass: env('NATS_PASSWORD'),
  service: 'notify',
});
let consumerReady: ReadinessCheck = () => Promise.resolve(false);

await ensureKitSchema(db);
const app = await createService({
  name: 'notify',
  publicPort: 4020,
  internalPort: 4021,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => consumerReady()],
});
await app.start();

const nc = await nats;
const js = jetstream(nc);
const emailConsumer = await startAuthEmailConsumer({
  js,
  db,
  durable: AUTH_EMAIL.durable,
  mail,
  log,
  ...(process.env['DEV_ORIGIN'] && { devOrigin: process.env['DEV_ORIGIN'] }),
});
const consumers = await startConsumers({ js, db, log }, notifyHandlers({ log }));
const dispatcher = startDispatcher(
  { tasks: createTaskStore(db, log), mail, push, origin: env('PUBLIC_ORIGIN') },
  { everyMs: Number(process.env['NOTIFY_DISPATCH_MS'] || 1000), log },
);
const relay = startOutboxRelay({ db, js, log, pollMs: 200 });
consumerReady = async () => (await emailConsumer.ready()) && (await consumers.ready());

const shutdown = async (): Promise<void> => {
  await dispatcher.stop();
  await consumers.stop();
  await emailConsumer.stop();
  await relay.stop();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}
