import type { ZodApp } from '@serenite/service-kit';
import { FAIL_CACHE_SECONDS, publicCrisis } from '../application/crisis-numbers.js';
import type { CrisisStore } from '../application/crisis-ports.js';
import { publicResponse } from './crisis-schemas.js';

export function registerCrisisRoutes(app: ZodApp, deps: { crisis: CrisisStore }): void {
  app.get(
    '/v1/crisis-resources',
    { schema: { response: { 200: publicResponse } } },
    async (_req, reply) => {
      const { entries, verifiedOn, failed } = await publicCrisis(deps.crisis);
      const maxAge = failed ? FAIL_CACHE_SECONDS : 300;
      return reply
        .header('cache-control', `public, max-age=${maxAge}`)
        .send({ entries, verifiedOn });
    },
  );
}
