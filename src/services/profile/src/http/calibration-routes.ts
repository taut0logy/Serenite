import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { contribute, type ContributeDeps } from '../application/contribute.js';
import { getConsent, setConsent, type ConsentDeps } from '../application/set-consent.js';
import { SubmissionRejected } from '../domain/submission.js';
import { consentBody, consentResponse, contributionBody, contributionResponse } from './schemas.js';

const security = [{ bearer: [] }];
const base = '/v1/profile/calibration';
const view = (s: { consented: boolean; changedAt: Date | null }) => ({
  consented: s.consented,
  changedAt: s.changedAt?.toISOString() ?? null,
});

export function registerCalibrationRoutes(app: ZodApp, deps: ConsentDeps & ContributeDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      `${base}/consent`,
      { schema: { security, response: { 200: consentResponse, ...problemResponses(401) } } },
      async (req) => view(await getConsent(deps, req.user!.userId)),
    );
    r.put(
      `${base}/consent`,
      {
        schema: {
          security,
          body: consentBody,
          response: { 200: consentResponse, ...problemResponses(400, 401) },
        },
      },
      async (req) => view(await setConsent(deps, req.user!.userId, req.body.consented)),
    );
    r.post(
      `${base}/contributions`,
      {
        schema: {
          security,
          body: contributionBody,
          response: { 200: contributionResponse, ...problemResponses(400, 401, 422) },
        },
      },
      async (req) => ({
        stored: await contribute(deps, req.user!.userId, req.body).catch((err: unknown) => {
          if (err instanceof SubmissionRejected) throw new AppError(err.code, 422);
          throw err;
        }),
      }),
    );
    done();
  });
}
