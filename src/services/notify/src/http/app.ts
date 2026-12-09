import { registerOpenApi, type ZodApp } from '@serenite/service-kit';
import { registerAdminRoutes, type AdminDeps } from './admin-routes.js';
import { registerCrisisRoutes } from './crisis-routes.js';
import { registerNotificationRoutes, type NotificationDeps } from './notification-routes.js';

export function registerHttp(app: ZodApp, deps: NotificationDeps & AdminDeps): void {
  registerOpenApi(app, { title: 'Serenite notify', version: '1.0.0' });
  registerNotificationRoutes(app, deps);
  registerCrisisRoutes(app, deps);
  registerAdminRoutes(app, deps);
}
