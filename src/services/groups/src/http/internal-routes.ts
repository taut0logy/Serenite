import { registerJwksRoute, type ZodApp } from '@serenite/service-kit';
import type { JWK } from 'jose';

export const registerInternalRoutes = (app: ZodApp, publicJwk: JWK): void =>
  registerJwksRoute(app, [publicJwk]);
