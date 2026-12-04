import type { NatsConnection, Subscription } from '@nats-io/transport-node';
import { SessionRevoked } from '@serenite/contracts';
import type pino from 'pino';
import type { SessionDenylist } from './denylist.js';

// Core subscription: events missed while disconnected are covered by the 10-minute token lifetime.
export function subscribeRevocations(
  nc: NatsConnection,
  denylist: SessionDenylist,
  log: pino.Logger,
): Subscription {
  return nc.subscribe(SessionRevoked.type, {
    callback: (err, msg) => {
      if (err) return log.error({ err }, 'revocation subscription failed');
      let raw: unknown;
      try {
        raw = msg.json();
      } catch {
        return log.warn('revocation is not json');
      }
      const r = SessionRevoked.envelope.safeParse(raw);
      if (!r.success) return log.warn({ issues: r.error.message }, 'invalid revocation');
      denylist.add(r.data.data.sessionId, Date.parse(r.data.data.expiresAt) / 1000);
    },
  });
}
