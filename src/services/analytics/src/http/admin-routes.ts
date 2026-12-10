import { z } from 'zod';
import {
  actorLimit,
  AppError,
  problemResponses,
  requireAdmin,
  requireFresh,
  type ZodApp,
} from '@serenite/service-kit';
import type { Auditor, DlqPort, OverviewReader } from '../application/dlq-ports.js';
import { discardFailed, listFailed, retryFailed } from '../application/failed-events.js';
import { overview } from '../application/overview.js';
import {
  failedQuery,
  failedView,
  overviewQuery,
  overviewView,
  reasonBody,
  seqParams,
} from './admin-schemas.js';
import { asProblem } from './problems.js';

export interface AdminDeps {
  dlq: DlqPort;
  audit: Auditor;
  overview: OverviewReader;
  clock?: () => Date;
}

const security = [{ bearer: [] }];
const fresh = requireFresh(600);
const limit = actorLimit({ max: 30, windowMs: 60_000 });
const BASE = '/v1/analytics/admin';

export function registerAdminRoutes(app: ZodApp, deps: AdminDeps): void {
  const now = deps.clock ?? (() => new Date());
  const ctx = (req: { user: { userId: string } | null; id: string }) => ({
    actorId: req.user!.userId,
    requestId: req.id,
  });
  const act = { dlq: deps.dlq, audit: deps.audit, now };
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('onRequest', requireAdmin());
    r.addHook('onRequest', (req, reply, next) => {
      if (req.method === 'GET') return next();
      if (typeof req.headers['idempotency-key'] !== 'string') {
        return next(new AppError('idempotency.key_required', 400));
      }
      limit.call(r, req, reply, next);
    });
    r.get(
      `${BASE}/overview`,
      {
        schema: {
          security,
          querystring: overviewQuery,
          response: { 200: overviewView, ...problemResponses(400, 401, 403) },
        },
      },
      async (req, reply) =>
        reply
          .header('cache-control', 'no-store')
          .send({ weeks: await overview(deps.overview, req.query.weeks) }),
    );
    r.get(
      `${BASE}/failed-events`,
      {
        schema: {
          security,
          querystring: failedQuery,
          response: { 200: failedView, ...problemResponses(400, 401, 403) },
        },
      },
      async (req, reply) =>
        reply
          .header('cache-control', 'no-store')
          .send({ items: await listFailed(deps.dlq, req.query.cursor, now()) }),
    );
    for (const [name, run, pre] of [
      ['retry', retryFailed, fresh],
      ['discard', discardFailed, undefined],
    ] as const) {
      r.post(
        `${BASE}/failed-events/:seq/${name}`,
        {
          config: { idempotent: true },
          ...(pre && { onRequest: pre }),
          schema: {
            security,
            params: seqParams,
            body: reasonBody,
            response: { 204: z.null(), ...problemResponses(400, 401, 403, 404, 409, 422, 429) },
          },
        },
        async (req, reply) => {
          await run(act, ctx(req), req.params.seq, req.body.reason).catch(asProblem);
          return reply.status(204).send(null);
        },
      );
    }
    done();
  });
}
