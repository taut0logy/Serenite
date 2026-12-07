import type { NatsConnection, Subscription } from '@nats-io/transport-node';
import {
  NotificationCreated,
  RT_CLOSE,
  SessionRevoked,
  UserDeleted,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import type { SessionDenylist } from '@serenite/service-kit';
import type pino from 'pino';
import type { ConnectionRegistry } from '../application/connection-registry.js';
import { routeNotification } from '../application/route-notification.js';

export function startListeners(deps: {
  nc: NatsConnection;
  registry: ConnectionRegistry;
  denylist: SessionDenylist;
  log: pino.Logger;
}) {
  const { nc, registry, denylist, log } = deps;
  const subs: Subscription[] = [];
  const listen = <T>(def: EventDef<T>, handle: (event: EventEnvelope<T>) => void) =>
    subs.push(
      nc.subscribe(def.type, {
        callback: (err, msg) => {
          if (err) return log.error({ err }, 'subscription failed');
          let raw: unknown;
          try {
            raw = msg.json();
          } catch {
            return log.warn({ type: def.type }, 'event is not json');
          }
          const r = def.envelope.safeParse(raw);
          if (!r.success) return log.warn({ type: def.type }, 'invalid event ignored');
          handle(r.data);
        },
      }),
    );

  listen(NotificationCreated, (e) => routeNotification(registry, e));
  listen(SessionRevoked, ({ data }) => {
    denylist.add(data.sessionId, Date.parse(data.expiresAt) / 1000);
    for (const c of registry.bySession(data.sessionId))
      c.close(RT_CLOSE.unauthorized, 'session_revoked');
  });
  listen(UserDeleted, ({ data }) => {
    for (const c of registry.byUser(data.userId)) c.close(RT_CLOSE.unauthorized, 'account_deleted');
  });

  return {
    ready: () => Promise.resolve(!nc.isClosed() && subs.every((s) => !s.isClosed())),
    stop: () => subs.forEach((s) => s.unsubscribe()),
  };
}
