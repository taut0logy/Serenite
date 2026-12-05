import { DOMAINS } from '@serenite/assessment-banks';
import { problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { recommend, type RecommendDeps } from '../application/recommend.js';

const response = z.object({
  status: z.enum(['ok', 'no_assessment', 'paused', 'limit_reached']),
  items: z.array(
    z.object({ groupId: z.string(), score: z.number().int(), reasons: z.array(z.enum(DOMAINS)) }),
  ),
});

export function registerRecommendationRoutes(app: ZodApp, deps: RecommendDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/recommendations',
      {
        schema: {
          security: [{ bearer: [] }],
          response: { 200: response, ...problemResponses(401) },
        },
      },
      (req) => recommend(deps, req.user!.userId),
    );
    done();
  });
}
