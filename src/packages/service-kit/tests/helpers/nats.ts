import { connect, type NatsConnection } from '@nats-io/transport-node';

process.loadEnvFile(new URL('../../../../../infra/compose/.env.dev', import.meta.url));

export const connectAdmin = (): Promise<NatsConnection> =>
  connect({
    servers: process.env['NATS_URL'] ?? '',
    user: 'admin',
    pass: process.env['NATS_ADMIN_PASSWORD'] ?? '',
  });
