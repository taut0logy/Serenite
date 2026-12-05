import {
  registerIdempotency,
  registerOpenApi,
  type SqlDb,
  type ZodApp,
} from '@serenite/service-kit';
import type { SubmitDeps } from '../application/submit-assessment.js';
import { registerAssessmentRoutes } from './assessment-routes.js';

export interface HttpDeps {
  submit: SubmitDeps;
  sql: SqlDb;
}

export function registerHttp(app: ZodApp, deps: HttpDeps): void {
  registerOpenApi(app, { title: 'Serenite profile', version: '1.0.0' });
  registerIdempotency(app, deps.sql);
  registerAssessmentRoutes(app, deps.submit);
}
