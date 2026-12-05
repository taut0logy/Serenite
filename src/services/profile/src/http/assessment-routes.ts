import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { submitAssessment, type SubmitDeps } from '../application/submit-assessment.js';
import { AlreadySubmittedError } from '../application/ports.js';
import { SubmissionRejected } from '../domain/submission.js';
import { submitBody, submitResponse } from './schemas.js';

export function registerAssessmentRoutes(app: ZodApp, deps: SubmitDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.post(
      '/v1/profile/assessments',
      {
        config: { idempotent: true },
        schema: {
          security: [{ bearer: [] }],
          body: submitBody,
          response: { 201: submitResponse, ...problemResponses(400, 401, 409, 422, 500) },
        },
      },
      async (req, reply) => {
        const result = await submitAssessment(deps, req.user!.userId, req.body).catch(
          (err: unknown) => {
            if (err instanceof SubmissionRejected) throw new AppError(err.code, 422);
            if (err instanceof AlreadySubmittedError) {
              throw new AppError('assessment.already_submitted', 409);
            }
            throw err;
          },
        );
        return reply.status(201).send({
          ...result,
          completedAt: result.completedAt.toISOString(),
          reassessDueAt: result.reassessDueAt.toISOString(),
        });
      },
    );
    done();
  });
}
