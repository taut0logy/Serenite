import { registerOpenApi, type ZodApp } from '@serenite/service-kit';
import { registerAdminRoutes, type AdminDeps } from './admin-routes.js';

export function registerHttp(app: ZodApp, deps: AdminDeps): void {
  registerOpenApi(app, { title: 'Serenite analytics', version: '1.0.0' });
  registerAdminRoutes(app, deps);
}
