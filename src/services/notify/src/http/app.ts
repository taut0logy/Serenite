import {
  registerIdempotency,
  registerOpenApi,
  type SqlDb,
  type ZodApp,
} from '@serenite/service-kit';
import { registerAdminRoutes, type AdminDeps } from './admin-routes.js';
import { registerCrisisRoutes } from './crisis-routes.js';
import { registerNotificationRoutes, type NotificationDeps } from './notification-routes.js';

export function registerHttp(
  app: ZodApp,
  deps: NotificationDeps & AdminDeps & { sql: SqlDb },
): void {
  registerOpenApi(app, { title: 'Serenite notify', version: '1.0.0' });
  registerIdempotency(app, deps.sql);
  registerNotificationRoutes(app, deps);
  registerCrisisRoutes(app, deps);
  registerAdminRoutes(app, deps);
}
