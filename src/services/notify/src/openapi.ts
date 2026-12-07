import { createService, writeOpenApi } from '@serenite/service-kit';
import type { NotificationDeps } from './http/notification-routes.js';
import { registerHttp } from './http/app.js';

const app = await createService({ name: 'notify', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {} as NotificationDeps);
await writeOpenApi(app.public, 'openapi.json');
