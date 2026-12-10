import {
  registerIdempotency,
  registerOpenApi,
  type SqlDb,
  type ZodApp,
} from '@serenite/service-kit';
import { registerAdminRoutes, type AdminDeps } from './admin-routes.js';

export function registerHttp(app: ZodApp, deps: AdminDeps & { sql: SqlDb }): void {
  registerOpenApi(app, { title: 'Serenite analytics', version: '1.0.0' });
  registerIdempotency(app, deps.sql);
  registerAdminRoutes(app, deps);
}
