import { AppError, problemResponses, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { archiveGroup } from '../application/archive-group.js';
import { auditCtx } from '../application/admin-audit.js';
import { assignFacilitator } from '../application/assign-facilitator.js';
import { createGroup } from '../application/create-group.js';
import { listFacilitators } from '../application/list-facilitators.js';
import { listMembers } from '../application/list-members.js';
import { moveMember } from '../application/move-member.js';
import { GroupError, type GroupDeps, type JoinDeps } from '../application/ports.js';
import { removeMember } from '../application/remove-member.js';
import { setCapacity } from '../application/set-capacity.js';
import { updateGroup } from '../application/update-group.js';
import { adminOnly, mutationLimit, needKey } from './admin-guards.js';
import {
  capacityBody,
  memberMoveBody,
  memberParams,
  membersResponse,
  removeBody,
} from './admin-schemas.js';
import { asProblem } from './problems.js';
import {
  createBody,
  facilitatorBody,
  facilitatorsResponse,
  groupView,
  idParams,
  patchBody,
} from './schemas.js';

const security = [{ bearer: [] }];

export function registerAdminRoutes(app: ZodApp, deps: JoinDeps & GroupDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('onRequest', adminOnly);
    r.addHook('onRequest', mutationLimit);
    r.post(
      '/v1/groups',
      {
        config: { idempotent: true },
        preHandler: needKey,
        schema: {
          security,
          body: createBody,
          response: { 201: groupView, ...problemResponses(400, 401, 403, 409, 422) },
        },
      },
      async (req, reply) =>
        reply
          .status(201)
          .send(
            await createGroup(deps, req.body, req.user!.userId, auditCtx(req.user!, req.id)).catch(
              asProblem,
            ),
          ),
    );
    r.patch(
      '/v1/groups/:id',
      {
        config: { idempotent: true },
        preHandler: needKey,
        schema: {
          security,
          params: idParams,
          body: patchBody,
          response: { 200: groupView, ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      (req) => {
        const { expectedVersion, ...patch } = req.body;
        return updateGroup(
          deps,
          req.params.id,
          expectedVersion,
          patch,
          req.user!.userId,
          auditCtx(req.user!, req.id),
        ).catch(asProblem);
      },
    );
    r.delete(
      '/v1/groups/:id',
      {
        config: { idempotent: true },
        preHandler: needKey,
        schema: {
          security,
          params: idParams,
          response: { 204: z.null(), ...problemResponses(400, 401, 403, 404) },
        },
      },
      async (req, reply) => {
        await archiveGroup(deps, req.params.id, auditCtx(req.user!, req.id)).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.put(
      '/v1/groups/:id/facilitator',
      {
        schema: {
          security,
          params: idParams,
          body: facilitatorBody,
          response: { 200: groupView, ...problemResponses(400, 401, 403, 404, 409, 422) },
        },
      },
      (req) =>
        assignFacilitator(
          deps,
          req.params.id,
          req.body.userId,
          req.user!.userId,
          auditCtx(req.user!, req.id),
        ).catch(asProblem),
    );
    r.get(
      '/v1/groups/facilitators',
      {
        schema: {
          security,
          response: { 200: facilitatorsResponse, ...problemResponses(401, 403) },
        },
      },
      async () => ({ items: await listFacilitators(deps.directory) }),
    );
    r.get(
      '/v1/groups/admin/groups/:id/members',
      {
        schema: {
          security,
          params: idParams,
          response: { 200: membersResponse, ...problemResponses(400, 401, 403, 404) },
        },
      },
      (req) => listMembers(deps, req.params.id).catch(asProblem),
    );
    r.delete(
      '/v1/groups/admin/groups/:id/members/:userId',
      {
        config: { idempotent: true },
        preHandler: needKey,
        schema: {
          security,
          params: memberParams,
          body: removeBody,
          response: { 204: z.null(), ...problemResponses(400, 401, 403, 404, 429) },
        },
      },
      async (req, reply) => {
        const ctx = auditCtx(req.user!, req.id, req.body.reason);
        await removeMember(deps, ctx, req.params.id, req.params.userId).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.post(
      '/v1/groups/admin/groups/:id/members/:userId/move',
      {
        config: { idempotent: true },
        preHandler: needKey,
        schema: {
          security,
          params: memberParams,
          body: memberMoveBody,
          response: { 204: z.null(), ...problemResponses(400, 401, 403, 404, 409, 429, 503) },
        },
      },
      async (req, reply) => {
        const ctx = auditCtx(req.user!, req.id, req.body.reason);
        await moveMember(deps, ctx, req.params.id, req.params.userId, req.body.toGroupId).catch(
          (err: unknown) => {
            if (err instanceof GroupError && err.code === 'group.not_member') {
              throw new AppError(err.code, 409);
            }
            return asProblem(err);
          },
        );
        return reply.status(204).send(null);
      },
    );
    r.put(
      '/v1/groups/admin/groups/:id/capacity',
      {
        config: { idempotent: true },
        preHandler: needKey,
        schema: {
          security,
          params: idParams,
          body: capacityBody,
          response: { 200: groupView, ...problemResponses(400, 401, 403, 404, 409, 429) },
        },
      },
      (req) =>
        setCapacity(deps, auditCtx(req.user!, req.id), req.params.id, req.body).catch(asProblem),
    );
    done();
  });
}
