import { randomUUID } from 'node:crypto';
import type { AdminDeps } from '../application/admin-action.js';
import type { Clock, VerificationMailer } from '../application/ports.js';
import type { Auth } from './better-auth.js';
import { createAdminUsers } from './prisma-admin-users.js';
import type { Db } from './prisma.js';

export interface AdminUserDeps extends AdminDeps {
  mail: VerificationMailer;
}

export const createAdminDeps = (db: Db, auth: Auth, clock: Clock): AdminUserDeps => ({
  users: createAdminUsers(db, clock),
  clock,
  newId: randomUUID,
  mail: async (email) => {
    await auth.api.sendVerificationEmail({ body: { email } });
  },
});
