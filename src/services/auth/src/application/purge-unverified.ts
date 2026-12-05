import { userDeleted } from './account-events.js';
import type { Clock, EventPublisher, UserPurge } from './ports.js';

const BATCH = 100;

export async function purgeUnverified(
  deps: { users: UserPurge; events: EventPublisher; clock: Clock },
  opts: { olderThanHours: number },
): Promise<number> {
  const before = new Date(deps.clock().getTime() - opts.olderThanHours * 60 * 60 * 1000);
  let total = 0;
  for (;;) {
    const n = await deps.users.deleteUnverified(before, BATCH, (id) =>
      userDeleted(deps.events, deps.clock, id),
    );
    total += n;
    if (n < BATCH) return total;
  }
}
