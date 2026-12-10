import type { FastifyRequest } from 'fastify';
import type { Actor } from '../application/ports.js';

// An admin session without 2FA proof carries no admin power below the console.
export const actorOf = (req: FastifyRequest): Actor => {
  const { userId, roles, amr } = req.user!;
  return { userId, roles: amr.includes('otp') ? roles : roles.filter((r) => r !== 'admin') };
};
