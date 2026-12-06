import { problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { acceptSuggestion } from '../application/accept-suggestion.js';
import { dismissSuggestion } from '../application/dismiss-suggestion.js';
import { getSuggestion } from '../application/get-suggestion.js';
import type { SuggestionDeps } from '../application/ports.js';
import { asProblem } from './problems.js';
import { groupView, idParams } from './schemas.js';

const security = [{ bearer: [] }];

export function registerSuggestionRoutes(app: ZodApp, deps: SuggestionDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/groups/suggestions/me',
      {
        schema: {
          security,
          response: {
            200: z.object({
              suggestion: z
                .object({
                  id: z.uuid(),
                  trigger: z.enum(['assessment', 'group_small', 'facilitator_missing']),
                  currentGroup: groupView,
                  alternatives: z.array(
                    z.object({ group: groupView, reasons: z.array(z.string()) }),
                  ),
                })
                .nullable(),
            }),
            ...problemResponses(401),
          },
        },
      },
      async (req) => ({ suggestion: await getSuggestion(deps, req.user!.userId) }),
    );
    r.post(
      '/v1/groups/suggestions/:id/accept',
      {
        config: { idempotent: true },
        schema: {
          security,
          params: idParams,
          body: z.object({ groupId: z.uuid(), leaveCurrent: z.boolean() }),
          response: {
            200: z.object({ groupId: z.uuid() }),
            ...problemResponses(400, 401, 403, 404, 409, 503),
          },
        },
      },
      async (req) => {
        await acceptSuggestion(deps, req.user!.userId, req.params.id, req.body).catch(asProblem);
        return { groupId: req.body.groupId };
      },
    );
    r.post(
      '/v1/groups/suggestions/:id/dismiss',
      {
        config: { idempotent: true },
        schema: {
          security,
          params: idParams,
          response: { 204: z.null(), ...problemResponses(400, 401, 404, 409) },
        },
      },
      async (req, reply) => {
        await dismissSuggestion(deps, req.user!.userId, req.params.id).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    done();
  });
}
