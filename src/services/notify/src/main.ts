import { jetstream } from '@nats-io/jetstream';
import {
  connectNats,
  createLogger,
  createService,
  dbReady,
  ensureKitSchema,
  natsReady,
  type ReadinessCheck,
} from '@serenite/service-kit';
import { AUTH_EMAIL, startAuthEmailConsumer } from './infrastructure/auth-email-consumer.js';
import { createPrisma } from './infrastructure/prisma.js';
import { SmtpMailSender } from './infrastructure/smtp-mail-sender.js';

const env = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set`);
  return value;
};

const log = createLogger({ service: 'notify', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(env('DATABASE_URL'));
const mail = new SmtpMailSender(env('SMTP_URL'), env('MAIL_FROM'));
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
const consumer = await startAuthEmailConsumer({
  js: jetstream(nc),
  db,
  durable: AUTH_EMAIL.durable,
  mail,
  log,
  ...(process.env['DEV_ORIGIN'] && { devOrigin: process.env['DEV_ORIGIN'] }),
});
consumerReady = consumer.ready;

const shutdown = async (): Promise<void> => {
  await consumer.stop();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}
