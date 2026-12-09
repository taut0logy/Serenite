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
import { facilitates } from '../application/facilitates.js';
import type { GroupDeps } from '../application/ports.js';

export interface InternalDeps {
  publicJwk: JWK;
  groups: Pick<GroupDeps, 'memberships'>;
  verify: ReturnType<typeof createServiceTokenVerifier>;
}

export function registerInternalRoutes(app: ZodApp, deps: InternalDeps): void {
  registerJwksRoute(app, [deps.publicJwk]);
  app.get(
    '/internal/facilitates/:facilitatorId/:memberId',
    {
      preHandler: requireService(deps.verify, ['profile']),
      schema: {
        params: z.object({
          facilitatorId: z.string().min(1).max(200),
          memberId: z.string().min(1).max(200),
        }),
        response: { 204: z.null(), ...problemResponses(401, 403, 404) },
      },
    },
    async (req, reply) => {
      if (!(await facilitates(deps.groups, req.params.facilitatorId, req.params.memberId))) {
        throw new AppError('group.not_member', 404);
      }
      return reply.status(204).send(null);
    },
  );
}
