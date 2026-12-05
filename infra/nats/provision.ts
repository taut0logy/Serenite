// Creates every stream and durable from SERVICE_POLICY. Run after compose up and on every deploy.
import { join } from 'node:path';
import { jetstreamManager } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import { provisionMessaging } from '@serenite/service-kit/admin';
import { requirePasswords } from './passwords.ts';

if (!process.env['NATS_ADMIN_PASSWORD']) {
  process.loadEnvFile(join(import.meta.dirname, '../compose/.env.dev'));
}
requirePasswords(process.env);

const nc = await connect({
  servers: process.env['NATS_URL'] ?? '',
  user: 'admin',
  pass: process.env['NATS_ADMIN_PASSWORD'] ?? '',
  waitOnFirstConnect: true,
});
try {
  await provisionMessaging(await jetstreamManager(nc));
} finally {
  await nc.close();
}
