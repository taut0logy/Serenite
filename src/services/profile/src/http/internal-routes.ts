import { EligibilitySnapshot } from '@serenite/contracts';
import {
  AppError,
  problemResponses,
  registerJwksRoute,
  requireService,
  type createServiceTokenVerifier,
  type ZodApp,
} from '@serenite/service-kit';
import type { JWK } from 'jose';
import { z } from 'zod';
import { getEligibility } from '../application/get-eligibility.js';
import type { Clock, EligibilitySource } from '../application/ports.js';

export interface InternalDeps {
  publicJwk: JWK;
  source: EligibilitySource;
  clock: Clock;
  verify: ReturnType<typeof createServiceTokenVerifier>;
}

export function registerInternalRoutes(app: ZodApp, deps: InternalDeps): void {
  registerJwksRoute(app, [deps.publicJwk]);
  app.get(
    '/internal/users/:userId/eligibility',
    {
      preHandler: requireService(deps.verify, ['groups']),
      schema: {
        params: z.object({ userId: z.string().min(1).max(200) }),
        response: { 200: EligibilitySnapshot, ...problemResponses(401, 403, 404) },
      },
    },
    async (req) => {
      const found = await getEligibility(deps, req.params.userId);
      if (!found) throw new AppError('assessment.not_found', 404);
      return {
        userId: found.userId,
        assessmentId: found.id,
        overallSeverity: found.overallSeverity,
        riskEscalated: found.riskEscalated,
        completedAt: found.completedAt.toISOString(),
      };
    },
  );
}
