import type { ProjectionStore } from './ports.js';

export const projectUser = (
  store: ProjectionStore,
  user: { userId: string; name: string; email?: string },
  version: number,
): Promise<void> =>
  store.upsertRecipient(
    user.userId,
    { name: user.name, ...(user.email !== undefined && { email: user.email.toLowerCase() }) },
    version,
  );

export const projectRoles = (
  store: ProjectionStore,
  userId: string,
  roles: string[],
  version: number,
): Promise<void> => store.setRoles(userId, roles, version);
