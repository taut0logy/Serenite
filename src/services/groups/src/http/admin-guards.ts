import { actorLimit, AppError, requireAdmin } from '@serenite/service-kit';
import type { preHandlerHookHandler } from 'fastify';

export const adminOnly = requireAdmin();

const limit = actorLimit({ max: 30, windowMs: 60_000 });

// onRequest, so a 429 is never cached against an idempotency key.
export const mutationLimit: preHandlerHookHandler = function (req, reply, next) {
  if (req.method === 'GET') return next();
  limit.call(this, req, reply, next);
};

export const needKey: preHandlerHookHandler = (req, _reply, done) =>
  done(
    typeof req.headers['idempotency-key'] === 'string'
      ? undefined
      : new AppError('idempotency.key_required', 400),
  );
