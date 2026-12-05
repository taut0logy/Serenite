import { registerOpenApi, type ZodApp } from '@serenite/service-kit';
import type { RecommendDeps } from '../application/recommend.js';
import { registerRecommendationRoutes } from './recommendation-routes.js';

export type HttpDeps = RecommendDeps;

export function registerHttp(app: ZodApp, deps: HttpDeps): void {
  registerOpenApi(app, { title: 'Serenite matcher', version: '1.0.0' });
  registerRecommendationRoutes(app, deps);
}
