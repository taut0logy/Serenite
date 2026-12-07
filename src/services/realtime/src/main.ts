import {
  connectNats,
  createLogger,
  createService,
  createUserTokenVerifier,
  natsReady,
  SessionDenylist,
} from '@serenite/service-kit';
import { createRemoteJWKSet } from 'jose';
import { createConnectionRegistry } from './application/connection-registry.js';
import { parseConfig } from './config.js';
import { registerRealtime } from './http/rt-gateway.js';
import { startListeners } from './infrastructure/nats-listeners.js';
import { createTokenVerifier } from './infrastructure/token-verifier.js';

const cfg = parseConfig(process.env);
const log = createLogger({ service: 'realtime', level: process.env['LOG_LEVEL'] ?? 'info' });
const nats = connectNats({
  servers: cfg.natsUrl,
  user: 'realtime',
  pass: cfg.natsPassword,
  service: 'realtime',
});
const live: { listeners?: ReturnType<typeof startListeners> } = {};
const app = await createService({
  name: 'realtime',
  publicPort: 4070,
  internalPort: 4071,
  logger: log,
  readiness: [natsReady(nats), () => live.listeners?.ready() ?? Promise.resolve(false)],
});
const denylist = new SessionDenylist();
const registry = createConnectionRegistry();
const verify = createTokenVerifier(
  createUserTokenVerifier({ keys: createRemoteJWKSet(new URL(cfg.authJwksUrl)), denylist }),
);
const gateway = await registerRealtime(app.public, {
  verify,
  registry,
  maxSockets: cfg.maxSockets,
  log: (fields, msg) => log.info(fields, msg),
});
const nc = await nats;
live.listeners = startListeners({ nc, registry, denylist, log });
await app.start();

const shutdown = async (): Promise<void> => {
  gateway.closeAll();
  live.listeners?.stop();
  await app.stop();
  await nc.drain();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown().then(() => process.exit(0)));
}
