import { registerOpenApi, type ZodApp } from '@serenite/service-kit';
import type { Clock, ReauthState } from '../application/ports.js';
import { registerReauthGuards } from './account-routes.js';
import { registerAuditRoutes, type AuditDeps } from './audit-routes.js';
import { registerAltchaRoutes, type AltchaIssuer } from './altcha-routes.js';
import { registerAuthRoutes, type Forward } from './auth-routes.js';
import { registerKeyVaultRoutes, type KeyVaultDeps } from './key-vault-routes.js';
import { registerSignUp } from './sign-up-guard.js';

export interface HttpDeps {
  forward: Forward;
  altcha: AltchaIssuer & { verify(payload: unknown): Promise<boolean> };
  hashPassword: (password: string) => Promise<unknown>;
  reauthState: ReauthState;
  clock: Clock;
  keyVault: KeyVaultDeps;
  audit: AuditDeps;
}

export function registerHttp(app: ZodApp, deps: HttpDeps): void {
  registerOpenApi(app, { title: 'Serenite auth', version: '1.0.0' });
  registerAltchaRoutes(app, deps.altcha);
  registerSignUp(app, deps.forward, deps.altcha, deps.hashPassword);
  registerReauthGuards(app, deps.forward, deps.reauthState, deps.clock);
  registerKeyVaultRoutes(app, deps.keyVault);
  registerAuditRoutes(app, deps.audit);
  registerAuthRoutes(app, deps.forward);
}
