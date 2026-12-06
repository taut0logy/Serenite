import {
  registerIdempotency,
  registerOpenApi,
  type SqlDb,
  type ZodApp,
} from '@serenite/service-kit';
import type { SuggestionDeps } from '../application/ports.js';
import { registerAdminRoutes } from './admin-routes.js';
import { registerMembershipRoutes } from './membership-routes.js';
import { registerGroupRoutes } from './group-routes.js';
import { registerSuggestionRoutes } from './suggestion-routes.js';

export interface HttpDeps {
  groups: SuggestionDeps;
  sql: SqlDb;
}

export function registerHttp(app: ZodApp, deps: HttpDeps): void {
  registerOpenApi(app, { title: 'Serenite groups', version: '1.0.0' });
  registerIdempotency(app, deps.sql);
  registerGroupRoutes(app, deps.groups);
  registerAdminRoutes(app, deps.groups);
  registerMembershipRoutes(app, deps.groups);
  registerSuggestionRoutes(app, deps.groups);
}
