import { problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { joinGroup } from '../application/join-group.js';
import { leaveGroup } from '../application/leave-group.js';
import { myGroups } from '../application/my-groups.js';
import type { JoinDeps } from '../application/ports.js';
import { asProblem } from './problems.js';
import { groupView, idParams } from './schemas.js';

const security = [{ bearer: [] }];

export function registerMembershipRoutes(app: ZodApp, deps: JoinDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.post(
      '/v1/groups/:id/members',
      {
        config: { idempotent: true },
        schema: {
          security,
          params: idParams,
          response: {
            201: z.object({
              membershipId: z.uuid(),
              groupId: z.uuid(),
              joinedAt: z.iso.datetime(),
            }),
            ...problemResponses(400, 401, 403, 404, 409, 503),
          },
        },
      },
      async (req, reply) => {
        const joined = await joinGroup(deps, req.user!.userId, req.params.id).catch(asProblem);
        return reply.status(201).send({ ...joined, joinedAt: joined.joinedAt.toISOString() });
      },
    );
    r.delete(
      '/v1/groups/:id/members/me',
      {
        schema: {
          security,
          params: idParams,
          response: { 204: z.null(), ...problemResponses(400, 401, 404) },
        },
      },
      async (req, reply) => {
        await leaveGroup(deps, req.user!.userId, req.params.id).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.get(
      '/v1/groups/me',
      {
        schema: {
          security,
          response: {
            200: z.object({
              memberships: z.array(
                z.object({
                  group: groupView,
                  joinedAt: z.iso.datetime(),
                  conflictsWith: z.array(z.uuid()),
                }),
              ),
              facilitating: z.array(groupView),
            }),
            ...problemResponses(401),
          },
        },
      },
      async (req) => {
        const mine = await myGroups(deps, req.user!.userId);
        return {
          ...mine,
          memberships: mine.memberships.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })),
        };
      },
    );
    done();
  });
}
