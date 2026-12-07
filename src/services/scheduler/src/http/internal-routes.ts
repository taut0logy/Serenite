import type { ZodApp } from '@serenite/service-kit';
import type { JobStore } from '../application/ports.js';

export const registerInternalRoutes = (
  app: ZodApp,
  deps: { store: JobStore; clock: () => Date },
): void => {
  app.get('/internal/jobs', () => deps.store.summary(deps.clock()));
};
