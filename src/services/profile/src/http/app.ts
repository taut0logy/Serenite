import {
  registerIdempotency,
  registerOpenApi,
  type SqlDb,
  type ZodApp,
} from '@serenite/service-kit';
import type { DraftDeps } from '../application/draft.js';
import type { SubmitDeps } from '../application/submit-assessment.js';
import { registerAssessmentReads, type ReadDeps } from './assessment-reads.js';
import { registerAssessmentRoutes } from './assessment-routes.js';
import { registerDraftRoutes } from './draft-routes.js';

export interface HttpDeps {
  submit: SubmitDeps;
  reads: ReadDeps;
  drafts: DraftDeps;
  sql: SqlDb;
}

export function registerHttp(app: ZodApp, deps: HttpDeps): void {
  registerOpenApi(app, { title: 'Serenite profile', version: '1.0.0' });
  registerIdempotency(app, deps.sql);
  registerAssessmentRoutes(app, deps.submit);
  registerAssessmentReads(app, deps.reads);
  registerDraftRoutes(app, deps.drafts);
}
