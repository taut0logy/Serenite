import type { ZodApp } from '@serenite/service-kit';

export function registerAltchaRoutes(app: ZodApp, altcha: { challenge(): Promise<object> }): void {
  app.get('/v1/auth/altcha', async (_req, reply) =>
    reply.header('cache-control', 'no-store').send(await altcha.challenge()),
  );
}
