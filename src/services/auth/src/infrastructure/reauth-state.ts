import type { ReauthState } from '../application/ports.js';
import type { Auth } from './better-auth.js';
import type { Db } from './prisma.js';

export const createReauthState =
  (auth: Auth, db: Db): ReauthState =>
  async (headers) => {
    const current = await auth.api.getSession({ headers });
    if (!current) return null;
    const passwords = await db.account.count({
      where: { userId: current.user.id, providerId: 'credential', password: { not: null } },
    });
    return { hasPassword: passwords > 0, sessionCreatedAt: current.session.createdAt };
  };
