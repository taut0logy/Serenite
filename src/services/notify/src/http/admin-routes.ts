import { z } from 'zod';
import {
  actorLimit,
  AppError,
  problemResponses,
  requireAdmin,
  requireFresh,
  type ZodApp,
} from '@serenite/service-kit';
import {
  cancelCrisis,
  draftCrisis,
  listCrisis,
  signCrisis,
} from '../application/crisis-numbers.js';
import type { CrisisStore, CrisisVersion, ResponderReader } from '../application/crisis-ports.js';
import type { AnnouncementStore } from '../application/announcement-ports.js';
import { responderReachability } from '../application/responder-reachability.js';
import {
  cancelBody,
  crisisListView,
  draftBody,
  idParams,
  respondersView,
  signBody,
  versionView,
} from './crisis-schemas.js';
import { registerAnnouncementRoutes } from './announcement-routes.js';
import { asProblem } from './problems.js';

export interface AdminDeps {
  announcements: AnnouncementStore;
  crisis: CrisisStore;
  responders: ResponderReader;
  clock?: () => Date;
}

const security = [{ bearer: [] }];
const fresh = requireFresh(600);
const limit = actorLimit({ max: 30, windowMs: 60_000 });
const BASE = '/v1/notifications/admin';

const iso = (d: Date | null): string | null => d?.toISOString() ?? null;
const version = (v: CrisisVersion) => ({
  ...v,
  signedAt: iso(v.signedAt),
  liveAt: iso(v.liveAt),
  createdAt: v.createdAt.toISOString(),
});

export function registerAdminRoutes(app: ZodApp, deps: AdminDeps): void {
  const now = deps.clock ?? (() => new Date());
  const ctx = (req: { user: { userId: string } | null; id: string }) => ({
    actorId: req.user!.userId,
    requestId: req.id,
  });
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('onRequest', requireAdmin());
    // onRequest, so a 429 is never cached against an idempotency key.
    r.addHook('onRequest', (req, reply, next) => {
      if (req.method === 'GET') return next();
      if (typeof req.headers['idempotency-key'] !== 'string') {
        return next(new AppError('idempotency.key_required', 400));
      }
      limit.call(r, req, reply, next);
    });
    r.get(
      `${BASE}/crisis`,
      { schema: { security, response: { 200: crisisListView, ...problemResponses(401, 403) } } },
      async (_req, reply) => {
        const { active, drafts } = await listCrisis(deps.crisis);
        return reply
          .header('cache-control', 'no-store')
          .send({ active: active && version(active), drafts: drafts.map(version) });
      },
    );
    r.post(
      `${BASE}/crisis`,
      {
        config: { idempotent: true },
        schema: {
          security,
          body: draftBody,
          response: { 201: versionView, ...problemResponses(400, 401, 403, 422) },
        },
      },
      async (req, reply) =>
        reply
          .status(201)
          .send(
            version(
              await draftCrisis(deps.crisis, ctx(req), req.body.entries, now()).catch(asProblem),
            ),
          ),
    );
    r.post(
      `${BASE}/crisis/:id/sign`,
      {
        config: { idempotent: true },
        onRequest: fresh,
        schema: {
          security,
          params: idParams,
          body: signBody,
          response: { 200: versionView, ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      async (req) =>
        version(
          await signCrisis(deps.crisis, ctx(req), req.params.id, req.body, now()).catch(asProblem),
        ),
    );
    r.post(
      `${BASE}/crisis/:id/cancel`,
      {
        config: { idempotent: true },
        schema: {
          security,
          params: idParams,
          body: cancelBody,
          response: { 204: z.null(), ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      async (req, reply) => {
        await cancelCrisis(deps.crisis, ctx(req), req.params.id, req.body.reason, now()).catch(
          asProblem,
        );
        return reply.status(204).send(null);
      },
    );
    r.get(
      `${BASE}/responders`,
      { schema: { security, response: { 200: respondersView, ...problemResponses(401, 403) } } },
      async (_req, reply) => {
        const { responders, fewerThanTwo } = await responderReachability(deps.responders);
        return reply.header('cache-control', 'no-store').send({
          responders: responders.map((x) => ({ ...x, lastActiveAt: iso(x.lastActiveAt) })),
          fewerThanTwo,
        });
      },
    );
    registerAnnouncementRoutes(r, { announcements: deps.announcements, now, fresh, ctx });
    done();
  });
}
