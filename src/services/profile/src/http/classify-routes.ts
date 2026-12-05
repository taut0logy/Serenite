import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { classifyText, type ClassifyDeps } from '../application/classify-text.js';
import { SubmissionRejected } from '../domain/submission.js';
import { classifyBody, classifyResponse } from './schemas.js';

export function registerClassifyRoutes(app: ZodApp, deps: ClassifyDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.post(
      '/v1/profile/classify',
      {
        schema: {
          security: [{ bearer: [] }],
          body: classifyBody,
          response: { 200: classifyResponse, ...problemResponses(400, 401, 422) },
        },
      },
      async (req) =>
        classifyText(deps, req.body.itemId, req.body.text).catch((err: unknown) => {
          if (err instanceof SubmissionRejected) throw new AppError(err.code, 422);
          throw err;
        }),
    );
    done();
  });
}
