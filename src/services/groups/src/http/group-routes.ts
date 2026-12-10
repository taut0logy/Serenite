import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { getGroup } from '../application/get-group.js';
import { groupRoster } from '../application/group-roster.js';
import { listGroups } from '../application/list-groups.js';
import type { GroupDeps, PageCursor } from '../application/ports.js';
import { actorOf } from './actor.js';
import { asProblem } from './problems.js';
import { groupView, idParams, listQuery, listResponse } from './schemas.js';

const encode = (c: PageCursor): string =>
  Buffer.from(JSON.stringify([c.name, c.id])).toString('base64url');
const cursorShape = z.tuple([z.string(), z.uuid()]);
const decode = (cursor: string): PageCursor => {
  try {
    const [name, id] = cursorShape.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
    return { name, id };
  } catch {
    throw new AppError('request.bad_cursor', 400);
  }
};

export function registerGroupRoutes(app: ZodApp, deps: GroupDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/groups',
      {
        schema: {
          security: [{ bearer: [] }],
          querystring: listQuery,
          response: { 200: listResponse, ...problemResponses(400, 401) },
        },
      },
      async (req) => {
        const { limit, cursor, ids } = req.query;
        const page = await listGroups(deps, {
          viewerId: req.user!.userId,
          limit,
          cursor: cursor ? decode(cursor) : undefined,
          ids,
        });
        return { items: page.items, nextCursor: page.next && encode(page.next) };
      },
    );
    r.get(
      '/v1/groups/:id',
      {
        schema: {
          security: [{ bearer: [] }],
          params: idParams,
          response: { 200: groupView, ...problemResponses(400, 401, 404) },
        },
      },
      (req) => getGroup(deps, req.params.id, req.user!.userId).catch(asProblem),
    );
    r.get(
      '/v1/groups/:id/roster',
      {
        schema: {
          security: [{ bearer: [] }],
          params: idParams,
          response: {
            200: z.array(z.object({ userId: z.string(), name: z.string() })),
            ...problemResponses(400, 401, 404),
          },
        },
      },
      (req) => groupRoster(deps, actorOf(req), req.params.id).catch(asProblem),
    );
    done();
  });
}
