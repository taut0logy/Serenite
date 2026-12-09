import { createService, writeOpenApi } from '@serenite/service-kit';
import { registerHttp } from './http/app.js';

const unused = (): never => {
  throw new Error('not available while generating the document');
};

const app = await createService({ name: 'auth', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {
  forward: unused,
  altcha: { challenge: unused, verify: unused },
  hashPassword: unused,
  reauthState: unused,
  clock: unused,
  keyVault: {
    vault: { find: unused, save: unused },
    sealer: { seal: unused, open: unused },
    sessionStart: unused,
    clock: unused,
  },
  audit: { store: { append: unused, list: unused, purgeBefore: unused }, clock: unused },
  adminUsers: {
    users: {
      list: unused,
      find: unused,
      byEmail: unused,
      expiredBans: unused,
      transaction: unused,
    },
    clock: unused,
    newId: unused,
    mail: unused,
  },
  sql: { $executeRawUnsafe: unused, $queryRawUnsafe: unused, $transaction: unused },
});
await writeOpenApi(app.public, 'openapi.json');
