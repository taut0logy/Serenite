import {
  actorLimit,
  AppError,
  problemResponses,
  requireAdmin,
  requireFresh,
  type ZodApp,
} from '@serenite/service-kit';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AdminContext } from '../application/admin-action.js';
import { adminDeleteUser } from '../application/admin-delete-user.js';
import { changeRole } from '../application/change-role.js';
import { getUser } from '../application/get-user.js';
import { InvalidUserCursorError, listUsers } from '../application/list-users.js';
import { resendVerification } from '../application/resend-verification.js';
import { resetTwoFactor } from '../application/reset-two-factor.js';
import { restoreUser } from '../application/restore-user.js';
import { signOutEverywhere } from '../application/sign-out-everywhere.js';
import { suspendUser } from '../application/suspend-user.js';
import { AdminRuleError } from '../domain/admin-safeguards.js';
import {
  deleteBody,
  idParams,
  listQuery,
  reasonBody,
  rolesBody,
  suspendBody,
  userDetail,
  userPage,
} from '../domain/admin-users.js';
import type { AdminUserDeps } from '../infrastructure/admin-deps.js';

const security = [{ bearer: [] }];
const read = problemResponses(400, 401, 403, 404);
const write = problemResponses(400, 401, 403, 404, 409, 422, 429);
const done = { 204: z.null(), ...write };

const asProblem = (err: unknown): never => {
  if (err instanceof AdminRuleError) throw new AppError(err.code, err.status);
  throw err;
};

const context = (req: FastifyRequest, reason: string): AdminContext => ({
  actorId: req.user!.userId,
  requestId: req.id,
  reason,
});

// onRequest, so authorization and the limit run before the idempotency claim; a 429 is never cached.
const fresh = requireFresh(600);
const limit = actorLimit({ max: 30, windowMs: 60_000 });

export function registerAdminUserRoutes(app: ZodApp, deps: AdminUserDeps): void {
  void app.register((r: ZodApp, _opts, finish) => {
    r.addHook('onRequest', requireAdmin());
    r.addHook('onRequest', (req, reply, next) => {
      if (req.method === 'GET') return next();
      limit.call(r, req, reply, next);
    });
    r.addHook('preHandler', (req, _reply, next) =>
      next(
        req.method !== 'GET' && typeof req.headers['idempotency-key'] !== 'string'
          ? new AppError('idempotency.key_required', 400)
          : undefined,
      ),
    );
    r.get(
      '/v1/auth/admin/users',
      { schema: { security, querystring: listQuery, response: { 200: userPage, ...read } } },
      async (req, reply) => {
        const { cursor, ...filter } = req.query;
        const page = await listUsers(deps, filter, cursor).catch((err: unknown) => {
          throw err instanceof InvalidUserCursorError
            ? new AppError('auth.invalid_cursor', 400)
            : err;
        });
        return reply.header('cache-control', 'no-store').send(page);
      },
    );
    r.get(
      '/v1/auth/admin/users/:id',
      {
        schema: { security, params: idParams, response: { 200: userDetail, ...read } },
      },
      async (req, reply) =>
        reply
          .header('cache-control', 'no-store')
          .send(await getUser(deps, req.params.id).catch(asProblem)),
    );
    r.put(
      '/v1/auth/admin/users/:id/roles',
      {
        config: { idempotent: true },
        onRequest: fresh,
        schema: { security, params: idParams, body: rolesBody, response: done },
      },
      async (req, reply) => {
        const { roles, reason } = req.body;
        await changeRole(deps, context(req, reason), req.params.id, roles).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.post(
      '/v1/auth/admin/users/:id/suspend',
      {
        config: { idempotent: true },
        onRequest: fresh,
        schema: { security, params: idParams, body: suspendBody, response: done },
      },
      async (req, reply) => {
        const { reason, until } = req.body;
        await suspendUser(deps, context(req, reason), req.params.id, until).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.post(
      '/v1/auth/admin/users/:id/restore',
      {
        config: { idempotent: true },
        schema: { security, params: idParams, body: reasonBody, response: done },
      },
      async (req, reply) => {
        await restoreUser(deps, context(req, req.body.reason), req.params.id).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.post(
      '/v1/auth/admin/users/:id/sign-out',
      {
        config: { idempotent: true },
        schema: { security, params: idParams, body: reasonBody, response: done },
      },
      async (req, reply) => {
        await signOutEverywhere(deps, context(req, req.body.reason), req.params.id).catch(
          asProblem,
        );
        return reply.status(204).send(null);
      },
    );
    r.post(
      '/v1/auth/admin/users/:id/resend-verification',
      {
        config: { idempotent: true },
        schema: { security, params: idParams, body: reasonBody, response: done },
      },
      async (req, reply) => {
        await resendVerification(deps, context(req, req.body.reason), req.params.id).catch(
          asProblem,
        );
        return reply.status(204).send(null);
      },
    );
    r.post(
      '/v1/auth/admin/users/:id/reset-two-factor',
      {
        config: { idempotent: true },
        onRequest: fresh,
        schema: { security, params: idParams, body: reasonBody, response: done },
      },
      async (req, reply) => {
        await resetTwoFactor(deps, context(req, req.body.reason), req.params.id).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.delete(
      '/v1/auth/admin/users/:id',
      {
        config: { idempotent: true },
        onRequest: fresh,
        schema: { security, params: idParams, body: deleteBody, response: done },
      },
      async (req, reply) => {
        const { reason, confirmEmail } = req.body;
        await adminDeleteUser(deps, context(req, reason), req.params.id, confirmEmail).catch(
          asProblem,
        );
        return reply.status(204).send(null);
      },
    );
    finish();
  });
}
