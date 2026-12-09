import { UserRestored } from '@serenite/contracts';
import { isSuspended } from '../domain/admin-users.js';
import { entry, type AdminDeps } from './admin-action.js';

const BATCH = 100;
const SYSTEM = { actorId: 'system', actorRole: 'system', reason: 'suspension ended' };

export async function restoreExpired(deps: AdminDeps, requestId: string): Promise<number> {
  const ids = await deps.users.expiredBans(deps.clock(), BATCH);
  let restored = 0;
  for (const id of ids) {
    await deps.users.transaction(async (tx) => {
      const now = deps.clock();
      const user = await tx.user(id);
      if (!user?.banned || isSuspended(user, now)) return;
      await tx.unban(id);
      await tx.events.publish(UserRestored, {
        subject: id,
        data: { userId: id },
        aggregateVersion: now.getTime(),
      });
      await tx.audit(entry(deps, { ...SYSTEM, requestId }, 'user.restored', id));
      restored += 1;
    });
  }
  return restored;
}
