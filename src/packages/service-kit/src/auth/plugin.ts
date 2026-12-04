import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { JWK } from 'jose';
import type { Role } from '@serenite/contracts';
import { AppError } from '../errors.js';
import type { UserPrincipal } from './user-token.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserPrincipal | null;
  }
}

export function userAuth(
  app: FastifyInstance,
  verify: (token: string) => Promise<UserPrincipal>,
): void {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    const header = req.headers.authorization;
    if (header === undefined) return;
    const token = /^Bearer (\S+)$/i.exec(header)?.[1];
    if (token === undefined) throw new AppError('auth.invalid_token', 401);
    req.user = await verify(token);
  });
}

export const requireUser = (): preHandlerHookHandler => (req, _reply, done) =>
  done(req.user ? undefined : new AppError('auth.missing_token', 401));

export const requireRole =
  (...roles: Role[]): preHandlerHookHandler =>
  (req, _reply, done) => {
    if (!req.user) return done(new AppError('auth.missing_token', 401));
    done(
      req.user.roles.some((r) => roles.includes(r))
        ? undefined
        : new AppError('auth.forbidden', 403),
    );
  };

export function registerJwksRoute(app: FastifyInstance, publicJwks: JWK[]): void {
  // Never serve a private key by mistake.
  app.get('/.well-known/jwks.json', () => ({
    keys: publicJwks.map((k) => ({ ...k, d: undefined })),
  }));
}
