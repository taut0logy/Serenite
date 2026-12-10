import { jetstream } from '@nats-io/jetstream';
import {
  connectNats,
  createLogger,
  createService,
  createServiceTokenVerifier,
  createUserTokenVerifier,
  dbReady,
  ensureKitSchema,
  natsReady,
  SessionDenylist,
  startOutboxRelay,
  subscribeRevocations,
  userAuth,
  type ReadinessCheck,
} from '@serenite/service-kit';
import { createRemoteJWKSet } from 'jose';
import { registerHttp } from './http/app.js';
import { registerInternalRoutes } from './http/internal-routes.js';
import { parseAllowHosts } from './domain/push-endpoint.js';
import { checkPublicOrigin } from './domain/public-origin.js';
import { startCrisisActivation } from './infrastructure/crisis-activation-loop.js';
import { startAnnouncementLoop } from './infrastructure/announcement-loop.js';
import { createAnnouncementStore } from './infrastructure/prisma-announcement-store.js';
import { createCrisisStore } from './infrastructure/prisma-crisis-store.js';
import { createResponderReader } from './infrastructure/prisma-responder-reader.js';
import { createDeviceStore } from './infrastructure/prisma-device-store.js';
import { createInboxReader } from './infrastructure/prisma-inbox-reader.js';
import { createPreferenceStore } from './infrastructure/prisma-preference-store.js';
import { AUTH_EMAIL, startAuthEmailConsumer } from './infrastructure/auth-email-consumer.js';
import { startConsumers } from './infrastructure/consumers.js';
import { startDispatcher } from './infrastructure/dispatcher.js';
import { createPrisma } from './infrastructure/prisma.js';
import { notifySignals } from './infrastructure/metrics.js';
import { createTaskStore } from './infrastructure/prisma-task-store.js';
import { loadVapid } from './infrastructure/vapid-key.js';
import { createWebPushSender } from './infrastructure/web-push-sender.js';
import { notifyHandlers } from './infrastructure/trigger-handlers.js';
import { SmtpMailSender } from './infrastructure/smtp-mail-sender.js';
import { createSmsLogSender } from './infrastructure/sms-log-sender.js';

const env = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set`);
  return value;
};

const assistantJwks = process.env['ASSISTANT_INTERNAL_URL'];
const smsProvider = process.env['SMS_PROVIDER'] || 'log';
if (smsProvider !== 'log') throw new Error(`SMS_PROVIDER ${smsProvider} is not supported`);
const log = createLogger({ service: 'notify', level: process.env['LOG_LEVEL'] ?? 'info' });
const db = createPrisma(env('DATABASE_URL'));
const mail = new SmtpMailSender(env('SMTP_URL'), env('MAIL_FROM'));
const DEFAULT_PUSH_HOSTS =
  'fcm.googleapis.com,updates.push.services.mozilla.com,*.push.apple.com,*.notify.windows.com';
const pushHosts = parseAllowHosts(process.env['NOTIFY_PUSH_HOSTS'] || DEFAULT_PUSH_HOSTS);
const vapid = loadVapid(process.env);
const push = vapid
  ? createWebPushSender({
      vapid,
      allowHosts: pushHosts,
      log,
    })
  : null;
const nats = connectNats({
  servers: env('NATS_URL'),
  user: 'notify',
  pass: env('NATS_PASSWORD'),
  service: 'notify',
});
const denylist = new SessionDenylist();
let consumerReady: ReadinessCheck = () => Promise.resolve(false);

await ensureKitSchema(db);
const app = await createService({
  name: 'notify',
  publicPort: 4020,
  internalPort: 4021,
  logger: log,
  readiness: [dbReady(db), natsReady(nats), () => consumerReady()],
  sensitiveRoutes: ['/v1/notifications/devices'],
});
userAuth(
  app.public,
  createUserTokenVerifier({
    keys: createRemoteJWKSet(new URL(env('AUTH_JWKS_URL'))),
    denylist,
  }),
);
const crisis = createCrisisStore(db);
const announcements = createAnnouncementStore(db);
registerHttp(app.public, {
  sql: db,
  announcements,
  crisis,
  responders: createResponderReader(db),
  inbox: createInboxReader(db),
  preferences: createPreferenceStore(db),
  devices: createDeviceStore(db),
  allowHosts: pushHosts,
  vapidPublicKey: vapid?.publicKey ?? null,
});
registerInternalRoutes(app.internal, {
  crisis,
  mail,
  sms: createSmsLogSender(log),
  ...(process.env['DEV_ORIGIN'] && { devOrigin: process.env['DEV_ORIGIN'] }),
  verify: createServiceTokenVerifier({
    audience: 'notify',
    trusted: assistantJwks
      ? { assistant: createRemoteJWKSet(new URL(`${assistantJwks}/.well-known/jwks.json`)) }
      : {},
  }),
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
const signals = notifySignals();
const consumers = await startConsumers({ js, db, log }, notifyHandlers({ log, signals }));
const dispatcher = startDispatcher(
  {
    tasks: createTaskStore(db, log),
    mail,
    push,
    signals,
    origin: checkPublicOrigin(env('PUBLIC_ORIGIN'), process.env['DEV_ORIGIN']),
  },
  { everyMs: Number(process.env['NOTIFY_DISPATCH_MS'] || 1000), log },
);
const crisisLoop = startCrisisActivation(crisis, { log });
const announcementLoop = startAnnouncementLoop(announcements, { log });
const relay = startOutboxRelay({ db, js, log, pollMs: 200 });
const revocations = subscribeRevocations(nc, denylist, log);
consumerReady = async () => (await emailConsumer.ready()) && (await consumers.ready());

const shutdown = async (): Promise<void> => {
  await dispatcher.stop();
  await consumers.stop();
  await emailConsumer.stop();
  await crisisLoop.stop();
  await announcementLoop.stop();
  await relay.stop();
  revocations.unsubscribe();
  await app.stop();
  await nc.drain();
  await db.$disconnect();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}
