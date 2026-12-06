// Publishes a scheduler tick as the admin user until the scheduler service exists (M5).
import { join } from 'node:path';
import { jetstream } from '@nats-io/jetstream';
import { connect } from '@nats-io/transport-node';
import { buildEnvelope, OccurrencesTick, RematchTick } from '@serenite/contracts';
import { requirePasswords } from './passwords.ts';

const ticks = { occurrences: OccurrencesTick, rematch: RematchTick };
const kind = process.argv[2];
if (kind !== 'occurrences' && kind !== 'rematch') {
  throw new Error('usage: tick.ts occurrences|rematch');
}
if (!process.env['NATS_ADMIN_PASSWORD']) {
  process.loadEnvFile(join(import.meta.dirname, '../compose/.env.dev'));
}
requirePasswords(process.env);
const servers = process.env['NATS_URL'];
if (!servers) throw new Error('NATS_URL is not set');

const def = ticks[kind];
const nc = await connect({
  servers,
  user: 'admin',
  pass: process.env['NATS_ADMIN_PASSWORD'] ?? '',
  waitOnFirstConnect: true,
});
try {
  const envelope = buildEnvelope(def, {
    subject: 'tick',
    aggregateVersion: Date.now(),
    data: { at: new Date().toISOString() },
  });
  await jetstream(nc).publish(def.type, JSON.stringify(envelope));
} finally {
  await nc.close();
}
