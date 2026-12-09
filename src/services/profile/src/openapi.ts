import { createService, writeOpenApi, type SqlDb } from '@serenite/service-kit';
import { registerHttp } from './http/app.js';

const unused = (): never => {
  throw new Error('not available while generating the document');
};

const app = await createService({ name: 'profile', publicPort: 0, internalPort: 0 });
registerHttp(app.public, {
  submit: { store: { save: unused }, clock: unused, newId: unused },
  reads: {
    reader: { page: unused, latestPerInstrument: unused, bands: unused },
    clock: unused,
    history: { facilitates: { facilitates: unused }, audit: { record: unused } },
  },
  drafts: { drafts: { get: unused, put: unused, delete: unused }, clock: unused },
  calibration: {
    consents: { get: unused, set: unused },
    contributions: { add: unused },
    clock: unused,
  },
  research: { consents: { get: unused, set: unused }, clock: unused },
  classify: { classifier: { classify: unused } },
  sql: {} as SqlDb,
});
await writeOpenApi(app.public, 'openapi.json');
