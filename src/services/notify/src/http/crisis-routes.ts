import type { ZodApp } from '@serenite/service-kit';
import { publicCrisis } from '../application/crisis-numbers.js';
import type { CrisisStore } from '../application/crisis-ports.js';
import { publicResponse } from './crisis-schemas.js';

export function registerCrisisRoutes(app: ZodApp, deps: { crisis: CrisisStore }): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.get(
      '/v1/crisis-resources',
      { schema: { response: { 200: publicResponse } } },
      async (req, reply) => {
        const { entries, verifiedOn, failed } = await publicCrisis(deps.crisis, (m) =>
          req.log.warn(m),
        );
        const maxAge = failed ? 15 : 60;
        return reply
          .header('cache-control', `public, max-age=${maxAge}`)
          .send({ entries, verifiedOn });
      },
    );
    done();
  });
}
