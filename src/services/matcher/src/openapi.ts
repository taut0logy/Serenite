import { createService, writeOpenApi } from '@serenite/service-kit';
import { registerHttp } from './http/app.js';

const unused = (): never => {
  throw new Error('not available while generating the document');
};

const app = await createService({ name: 'matcher', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {
  source: { user: unused, activeGroupIds: unused, activeGroups: unused },
  clock: unused,
  riskHoldDays: 0,
});
await writeOpenApi(app.public, 'openapi.json');
