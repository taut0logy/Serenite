import { createService, writeOpenApi, type SqlDb } from '@serenite/service-kit';
import type { AdminDeps } from './http/admin-routes.js';
import type { NotificationDeps } from './http/notification-routes.js';
import { registerHttp } from './http/app.js';

const app = await createService({ name: 'notify', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {} as NotificationDeps & AdminDeps & { sql: SqlDb });
await writeOpenApi(app.public, 'openapi.json');
