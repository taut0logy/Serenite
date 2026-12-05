import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { deleteDraft, getDraft, saveDraft, type DraftDeps } from '../application/draft.js';
import { AlreadySubmittedError, DraftConflictError } from '../application/ports.js';
import { draftBody, draftResponse } from './schemas.js';

const security = [{ bearer: [] }];
const path = '/v1/profile/assessment-draft';

export function registerDraftRoutes(app: ZodApp, deps: DraftDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      path,
      { schema: { security, response: { 200: draftResponse, ...problemResponses(401, 404) } } },
      async (req) => {
        const d = await getDraft(deps, req.user!.userId);
        if (!d) throw new AppError('assessment.no_draft', 404);
        return { ...d, updatedAt: d.updatedAt.toISOString() };
      },
    );
    r.put(
      path,
      {
        schema: {
          security,
          body: draftBody,
          response: {
            200: z.object({ version: z.number().int() }),
            ...problemResponses(400, 401, 409),
          },
        },
      },
      async (req) => {
        const version = await saveDraft(deps, req.user!.userId, req.body).catch((err: unknown) => {
          if (err instanceof DraftConflictError)
            throw new AppError('assessment.draft_conflict', 409);
          if (err instanceof AlreadySubmittedError) {
            throw new AppError('assessment.already_submitted', 409);
          }
          throw err;
        });
        return { version };
      },
    );
    r.delete(
      path,
      { schema: { security, response: { 204: z.null(), ...problemResponses(401) } } },
      async (req, reply) => {
        await deleteDraft(deps, req.user!.userId);
        return reply.status(204).send(null);
      },
    );
    done();
  });
}
