import { connect, type NatsConnection } from '@nats-io/transport-node';
import { inboxPrefix, type ServiceName } from '@serenite/contracts';
import type { ReadinessCheck } from '../server.js';

// Retries forever; callers must not block HTTP startup on it.
export function connectNats(opts: {
  servers: string;
  user: string;
  pass: string;
  service: ServiceName;
}): Promise<NatsConnection> {
  return connect({
    servers: opts.servers,
    user: opts.user,
    pass: opts.pass,
    name: opts.service,
    inboxPrefix: inboxPrefix(opts.service),
    maxReconnectAttempts: -1,
    waitOnFirstConnect: true,
  });
}

// Not ready until the connection resolves, then while open and not between a
// disconnect and the next reconnect. Accepting the promise lets HTTP start first.
export function natsReady(conn: NatsConnection | Promise<NatsConnection>): ReadinessCheck {
  let nc: NatsConnection | undefined;
  let up = true;
  void Promise.resolve(conn)
    .then(async (c) => {
      nc = c;
      for await (const s of c.status()) {
        if (s.type === 'disconnect' || s.type === 'reconnecting') up = false;
        else if (s.type === 'reconnect') up = true;
      }
    })
    .catch(() => undefined);
  return () => Promise.resolve(nc !== undefined && up && !nc.isClosed() && !nc.isDraining());
}
