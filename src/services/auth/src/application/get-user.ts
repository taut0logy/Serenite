import { AdminRuleError } from '../domain/admin-safeguards.js';
import { view } from './list-users.js';
import type { AdminUsers, Clock } from './ports.js';

export async function getUser(deps: { users: AdminUsers; clock: Clock }, id: string) {
  const user = await deps.users.find(id);
  if (!user) throw new AdminRuleError('auth.user_not_found');
  return {
    ...view(user, deps.clock()),
    sessions: user.sessions.map((s) => ({
      id: s.id,
      device: s.device,
      lastSeenAt: s.lastSeenAt.toISOString(),
    })),
  };
}
