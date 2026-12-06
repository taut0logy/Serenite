import { createService, writeOpenApi, type SqlDb } from '@serenite/service-kit';
import type { JoinDeps, JoinTokenDeps, SupportDeps } from './application/ports.js';
import { registerHttp } from './http/app.js';

const app = await createService({ name: 'groups', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {
  groups: {
    groups: {
      create: unused,
      update: unused,
      archive: unused,
      get: unused,
      page: unused,
      ledBy: unused,
    },
    directory: { apply: unused, name: unused, facilitators: unused },
    memberships: { join: unused, leave: unused, mine: unused, counts: unused },
    eligibility: { get: unused },
    suggestions: { store: unused, pending: unused, get: unused, resolve: unused, withdraw: unused },
    clock: unused,
    newId: unused,
  },
  sql: {} as SqlDb,
});
await writeOpenApi(app.public, 'openapi.json');
