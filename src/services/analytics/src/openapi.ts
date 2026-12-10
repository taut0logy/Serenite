import { createService, writeOpenApi, type SqlDb } from '@serenite/service-kit';
import { registerHttp } from './http/app.js';
import type { AdminDeps } from './http/admin-routes.js';

const app = await createService({ name: 'analytics', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {} as AdminDeps & { sql: SqlDb });
await writeOpenApi(app.public, 'openapi.json');
