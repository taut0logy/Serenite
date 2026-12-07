import type { ProjectionStore } from './ports.js';

export const projectJoined = (
  store: ProjectionStore,
  groupId: string,
  userId: string,
  version: number,
): Promise<void> => store.upsertMember(groupId, userId, version);

export const projectLeft = (
  store: ProjectionStore,
  groupId: string,
  userId: string,
  version: number,
): Promise<void> => store.removeMember(groupId, userId, version);

export const projectGroup = (
  store: ProjectionStore,
  group: { groupId: string; status: 'active' | 'archived'; facilitatorId: string | null },
  version: number,
): Promise<void> => store.applyGroup(group.groupId, group, version);
