import { problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import {
  getResearchConsent,
  setResearchConsent,
  type ResearchConsentDeps,
} from '../application/research-consent.js';
import { researchConsentBody, researchConsentResponse } from './schemas.js';

const security = [{ bearer: [] }];
const path = '/v1/profile/research-consent';
const view = (s: { consented: boolean; changedAt: Date | null }) => ({
  consented: s.consented,
  changedAt: s.changedAt?.toISOString() ?? null,
});

export function registerResearchRoutes(app: ZodApp, deps: ResearchConsentDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      path,
      {
        schema: { security, response: { 200: researchConsentResponse, ...problemResponses(401) } },
      },
      async (req) => view(await getResearchConsent(deps, req.user!.userId)),
    );
    r.put(
      path,
      {
        schema: {
          security,
          body: researchConsentBody,
          response: { 200: researchConsentResponse, ...problemResponses(400, 401) },
        },
      },
      async (req) => view(await setResearchConsent(deps, req.user!.userId, req.body.consented)),
    );
    done();
  });
}
