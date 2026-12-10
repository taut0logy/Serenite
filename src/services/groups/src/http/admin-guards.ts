import { actorLimit, AppError, requireAdmin } from '@serenite/service-kit';
import type { preHandlerHookHandler } from 'fastify';

export const adminOnly = requireAdmin();

// A responder passes as before; the admin path needs the 2FA proof like the console.
export const staffOnly: preHandlerHookHandler = function (req, reply, next) {
  if (req.user?.roles.includes('responder')) return next();
  adminOnly.call(this, req, reply, next);
};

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
