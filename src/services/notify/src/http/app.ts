import { registerOpenApi, type ZodApp } from '@serenite/service-kit';
import { registerNotificationRoutes, type NotificationDeps } from './notification-routes.js';

export function registerHttp(app: ZodApp, deps: NotificationDeps): void {
  registerOpenApi(app, { title: 'Serenite notify', version: '1.0.0' });
  registerNotificationRoutes(app, deps);
}
