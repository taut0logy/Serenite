import { problemResponses, requireRole, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { archiveGroup } from '../application/archive-group.js';
import { assignFacilitator } from '../application/assign-facilitator.js';
import { createGroup } from '../application/create-group.js';
import { listFacilitators } from '../application/list-facilitators.js';
import type { GroupDeps } from '../application/ports.js';
import { updateGroup } from '../application/update-group.js';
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

export function registerAdminRoutes(app: ZodApp, deps: GroupDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireRole('admin'));
    r.post(
      '/v1/groups',
      {
        config: { idempotent: true },
        schema: {
          security,
          body: createBody,
          response: { 201: groupView, ...problemResponses(400, 401, 403, 409, 422) },
        },
      },
      async (req, reply) =>
        reply
          .status(201)
          .send(await createGroup(deps, req.body, req.user!.userId).catch(asProblem)),
    );
    r.patch(
      '/v1/groups/:id',
      {
        schema: {
          security,
          params: idParams,
          body: patchBody,
          response: { 200: groupView, ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      (req) => {
        const { expectedVersion, ...patch } = req.body;
        return updateGroup(deps, req.params.id, expectedVersion, patch, req.user!.userId).catch(
          asProblem,
        );
      },
    );
    r.delete(
      '/v1/groups/:id',
      {
        schema: {
          security,
          params: idParams,
          response: { 204: z.null(), ...problemResponses(400, 401, 403, 404) },
        },
      },
      async (req, reply) => {
        await archiveGroup(deps, req.params.id).catch(asProblem);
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
        assignFacilitator(deps, req.params.id, req.body.userId, req.user!.userId).catch(asProblem),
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
    done();
  });
}
