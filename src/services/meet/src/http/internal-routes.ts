import type { ZodApp } from '@serenite/service-kit';
import type { Sfu } from '../application/ports.js';

export function registerInternalRoutes(app: ZodApp, sfu: Sfu): void {
  app.get('/internal/stats', async () => sfu.stats());
}
