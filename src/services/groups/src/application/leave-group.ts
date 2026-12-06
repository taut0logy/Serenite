import type { GroupDeps } from './ports.js';

export const leaveGroup = (
  deps: GroupDeps,
  userId: string,
  groupId: string,
  reason?: 'left' | 'rematched',
): Promise<void> => deps.memberships.leave(userId, groupId, deps.clock(), reason);
