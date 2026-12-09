import { randomUUID } from 'node:crypto';
import { UserRestored } from '@serenite/contracts';
import { entry } from '../application/admin-action.js';
import type { Clock, EventPublisher } from '../application/ports.js';
import { recordAudit } from './prisma-audit-store.js';
import type { Db } from './prisma.js';

// Better Auth clears an expired ban at sign-in; this makes it look like the hourly sweep.
export function lapsedBan(events: EventPublisher, db: Db, clock: Clock) {
  const marked = new WeakSet<object>();
  return {
    before(data: Record<string, unknown>, ctx: object | null): void {
      if (ctx && data['banned'] === false) marked.add(ctx);
    },
    async after(user: { id: string }, ctx: object | null): Promise<void> {
      if (!ctx || !marked.delete(ctx)) return;
      const now = clock();
      await events.publish(UserRestored, {
        subject: user.id,
        data: { userId: user.id },
        aggregateVersion: now.getTime(),
      });
      const deps = { users: undefined as never, clock, newId: randomUUID };
      await recordAudit(
        db,
        entry(
          deps,
          {
            actorId: 'system',
            actorRole: 'system',
            requestId: 'sign-in',
            reason: 'suspension ended',
          },
          'user.restored',
          user.id,
        ),
      );
    },
  };
}
