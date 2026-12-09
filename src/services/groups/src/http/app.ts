import {
  registerIdempotency,
  registerOpenApi,
  type SqlDb,
  type ZodApp,
} from '@serenite/service-kit';
import type { JoinTokenDeps, SupportDeps, SuggestionDeps } from '../application/ports.js';
import { registerAdminSupportRoutes } from './admin-support-routes.js';
import { registerAdminRoutes } from './admin-routes.js';
import { registerMembershipRoutes } from './membership-routes.js';
import { registerGroupRoutes } from './group-routes.js';
import { registerOccurrenceRoutes } from './occurrence-routes.js';
import { registerSupportRoutes } from './support-routes.js';
import { registerSuggestionRoutes } from './suggestion-routes.js';

export interface HttpDeps {
  groups: SuggestionDeps;
  tokens: JoinTokenDeps;
  support: SupportDeps;
  sql: SqlDb;
}

export function registerHttp(app: ZodApp, deps: HttpDeps): void {
  registerOpenApi(app, { title: 'Serenite groups', version: '1.0.0' });
  registerIdempotency(app, deps.sql);
  registerGroupRoutes(app, deps.groups);
  registerAdminRoutes(app, deps.groups);
  registerMembershipRoutes(app, deps.groups);
  registerSuggestionRoutes(app, deps.groups);
  registerOccurrenceRoutes(app, deps.tokens);
  registerSupportRoutes(app, deps.support);
  registerAdminSupportRoutes(app, deps.support);
}
