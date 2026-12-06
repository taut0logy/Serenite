import { createService, writeOpenApi, type SqlDb } from '@serenite/service-kit';
import type { JoinDeps, JoinTokenDeps } from './application/ports.js';
import { registerHttp } from './http/app.js';

const app = await createService({ name: 'groups', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {
  groups: {} as JoinDeps,
  tokens: {} as JoinTokenDeps,
  sql: {} as SqlDb,
});
await writeOpenApi(app.public, 'openapi.json');
