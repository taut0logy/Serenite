import { connect, type NatsConnection } from '@nats-io/transport-node';
import { inboxPrefix, type ServiceName } from '@serenite/contracts';
import type { ReadinessCheck } from '../server.js';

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
  });
}

// Ready while open and not between a disconnect and the next reconnect.
export function natsReady(nc: NatsConnection): ReadinessCheck {
  let up = true;
  void (async () => {
    for await (const s of nc.status()) {
      if (s.type === 'disconnect' || s.type === 'reconnecting') up = false;
      else if (s.type === 'reconnect') up = true;
    }
  })();
  return () => Promise.resolve(up && !nc.isClosed() && !nc.isDraining());
}
