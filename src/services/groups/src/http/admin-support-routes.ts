import { problemResponses, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { auditCtx } from '../application/admin-audit.js';
import { assignResponder } from '../application/assign-responder.js';
import type { SupportDeps } from '../application/ports.js';
import { queueHealth } from '../application/queue-health.js';
import { adminOnly, mutationLimit, needKey } from './admin-guards.js';
import { assignBody, healthResponse, threadParams } from './admin-schemas.js';
import { asProblem } from './problems.js';

const security = [{ bearer: [] }];

export function registerAdminSupportRoutes(app: ZodApp, deps: SupportDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('onRequest', adminOnly);
    r.addHook('preHandler', mutationLimit);
    r.get(
      '/v1/groups/admin/support/health',
      {
        schema: {
          security,
          response: { 200: healthResponse, ...problemResponses(401, 403) },
        },
      },
      async (_req, reply) =>
        reply.header('cache-control', 'no-store').send(await queueHealth(deps)),
    );
    r.post(
      '/v1/groups/admin/support/:threadId/assign',
      {
        config: { idempotent: true },
        preHandler: needKey,
        schema: {
          security,
          params: threadParams,
          body: assignBody,
          response: { 204: z.null(), ...problemResponses(400, 401, 403, 404, 409, 422, 429) },
        },
      },
      async (req, reply) => {
        const ctx = auditCtx(req.user!, req.id, req.body.reason);
        await assignResponder(deps, ctx, req.params.threadId, req.body.responderId).catch(
          asProblem,
        );
        return reply.status(204).send(null);
      },
    );
    done();
  });
}
