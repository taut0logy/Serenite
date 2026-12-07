import type { EventEnvelope, NotificationCreated } from '@serenite/contracts';
import type { z } from 'zod';
import type { ConnectionRegistry } from './connection-registry.js';

type Created = z.infer<typeof NotificationCreated.data>;

export function routeNotification(
  registry: ConnectionRegistry,
  event: EventEnvelope<Created>,
): void {
  const { notificationId, userId, kind, createdAt } = event.data;
  for (const channel of registry.byUser(userId)) {
    channel.send({ type: 'notification', id: notificationId, kind, createdAt });
  }
}
