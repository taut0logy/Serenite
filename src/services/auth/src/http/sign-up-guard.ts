import { AppError, type ZodApp } from '@serenite/service-kit';
import type { FastifyRequest } from 'fastify';
import { honeypotFilled, isDisposableEmail } from '../domain/sign-up-policy.js';
import type { Forward } from './auth-routes.js';

const PENDING = { status: 'pending_verification' } as const;

export function registerSignUp(
  app: ZodApp,
  forward: Forward,
  altcha: { verify(payload: unknown): Promise<boolean> },
  hashPassword: (password: string) => Promise<unknown>,
): void {
  const trapped = new WeakSet<FastifyRequest>();
  app.post(
    '/v1/auth/sign-up/email',
    {
      preHandler: async (req) => {
        const { altcha: solution, website, ...body } = (req.body ?? {}) as Record<string, unknown>;
        if (!(await altcha.verify(solution))) throw new AppError('auth.challenge_failed', 400);
        if (typeof body['email'] === 'string' && isDisposableEmail(body['email'])) {
          throw new AppError('auth.email_not_allowed', 422);
        }
        // Better Auth still counts the attempt against the rate limit, then refuses the empty email.
        if (honeypotFilled(website)) {
          trapped.add(req);
          body['email'] = '';
          await hashPassword(typeof body['password'] === 'string' ? body['password'] : '');
        }
        req.body = body;
      },
    },
    async (req, reply) => {
      try {
        await forward(req, reply);
      } catch (err) {
        if (!trapped.has(req) || (err instanceof AppError && err.status === 429)) throw err;
      }
      return reply.status(202).send(PENDING);
    },
  );
}
