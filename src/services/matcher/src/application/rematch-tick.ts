import type { Evaluate, RematchStore } from './ports.js';

export async function rematchTick(deps: {
  rematch: RematchStore;
  lockUser: (userId: string) => Promise<void>;
  evaluate: Evaluate;
}): Promise<void> {
  for (const userId of (await deps.rematch.usersWithMemberships()).toSorted()) {
    await deps.lockUser(userId);
    await deps.evaluate(userId, ['assessment', 'group_small', 'facilitator_missing']);
  }
}
