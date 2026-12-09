import type { FastifyInstance, FastifyRequest, preHandlerHookHandler } from 'fastify';
import type { JWK } from 'jose';
import {
  REAUTH_REQUIRED,
  TWO_FACTOR_REQUIRED,
  type Role,
  type ServiceName,
} from '@serenite/contracts';
import { AppError } from '../errors.js';
import type { createServiceTokenVerifier } from './service-token.js';
import type { UserPrincipal } from './user-token.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserPrincipal | null;
    tokenRejected: boolean;
  }
}

export function userAuth(
  app: FastifyInstance,
  verify: (token: string) => Promise<UserPrincipal>,
): void {
  app.decorateRequest('user', null);
  app.decorateRequest('tokenRejected', false);
  app.addHook('onRequest', async (req) => {
    const header = req.headers.authorization;
    if (header === undefined) return;
    const token = /^Bearer (\S+)$/i.exec(header)?.[1];
    try {
      if (token === undefined) throw new AppError('auth.invalid_token', 401);
      req.user = await verify(token);
    } catch (err) {
      if (!(err instanceof AppError) || err.status !== 401) throw err;
      req.tokenRejected = true;
    }
  });
}

const unauthenticated = (req: FastifyRequest) =>
  new AppError(req.tokenRejected ? 'auth.invalid_token' : 'auth.missing_token', 401);

export const requireUser = (): preHandlerHookHandler => (req, _reply, done) =>
  done(req.user ? undefined : unauthenticated(req));

export const requireRole =
  (...roles: Role[]): preHandlerHookHandler =>
  (req, _reply, done) => {
    if (!req.user) return done(unauthenticated(req));
    done(
      req.user.roles.some((r) => roles.includes(r))
        ? undefined
        : new AppError('auth.forbidden', 403),
    );
  };

export const requireAdmin = (): preHandlerHookHandler => (req, _reply, done) => {
  if (!req.user) return done(unauthenticated(req));
  if (!req.user.roles.includes('admin')) return done(new AppError('auth.forbidden', 403));
  done(req.user.amr.includes('otp') ? undefined : new AppError(TWO_FACTOR_REQUIRED, 403));
};

export const requireFresh =
  (maxAgeSeconds = 600): preHandlerHookHandler =>
  (req, _reply, done) => {
    if (!req.user) return done(unauthenticated(req));
    done(
      Date.now() / 1000 - req.user.authTime <= maxAgeSeconds
        ? undefined
        : new AppError(REAUTH_REQUIRED, 403),
    );
  };

export const requireService =
  (
    verify: ReturnType<typeof createServiceTokenVerifier>,
    allowed: ServiceName[],
  ): preHandlerHookHandler =>
  async (req) => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    const caller = await verify(token ?? '').catch((err: unknown) => {
      if (!(err instanceof AppError) || err.status !== 401) throw err;
    });
    if (!caller) throw new AppError('auth.invalid_service_token', 401);
    if (!allowed.includes(caller.service as ServiceName)) throw new AppError('auth.forbidden', 403);
  };

export function registerJwksRoute(app: FastifyInstance, publicJwks: JWK[]): void {
  app.get('/.well-known/jwks.json', () => ({
    keys: publicJwks.map((k) => ({ ...k, d: undefined })),
  }));
}
