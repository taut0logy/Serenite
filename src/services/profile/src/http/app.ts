import {
  registerIdempotency,
  registerOpenApi,
  type SqlDb,
  type ZodApp,
} from '@serenite/service-kit';
import type { ClassifyDeps } from '../application/classify-text.js';
import type { ContributeDeps } from '../application/contribute.js';
import type { ConsentDeps } from '../application/set-consent.js';
import type { ResearchConsentDeps } from '../application/research-consent.js';
import type { DraftDeps } from '../application/draft.js';
import type { SubmitDeps } from '../application/submit-assessment.js';
import { registerAssessmentReads, type ReadDeps } from './assessment-reads.js';
import { registerAssessmentRoutes } from './assessment-routes.js';
import { registerCalibrationRoutes } from './calibration-routes.js';
import { registerClassifyRoutes } from './classify-routes.js';
import { registerDraftRoutes } from './draft-routes.js';
import { registerResearchRoutes } from './research-routes.js';

export interface HttpDeps {
  submit: SubmitDeps;
  reads: ReadDeps;
  drafts: DraftDeps;
  calibration: ConsentDeps & ContributeDeps;
  research: ResearchConsentDeps;
  classify: ClassifyDeps;
  sql: SqlDb;
}

export function registerHttp(app: ZodApp, deps: HttpDeps): void {
  registerOpenApi(app, { title: 'Serenite profile', version: '1.0.0' });
  registerIdempotency(app, deps.sql);
  registerAssessmentRoutes(app, deps.submit);
  registerAssessmentReads(app, deps.reads);
  registerDraftRoutes(app, deps.drafts);
  registerCalibrationRoutes(app, deps.calibration);
  registerResearchRoutes(app, deps.research);
  registerClassifyRoutes(app, deps.classify);
}
