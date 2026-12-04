import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError } from 'better-auth/api';
import { jwt } from 'better-auth/plugins/jwt';
import { emailRequested, sessionRevoked, userRegistered } from '../application/account-events.js';
import type { Clock } from '../application/ports.js';
import { parseRoles } from '../domain/roles.js';
import { transactionalOutbox } from './outbox-publisher.js';
import type { Db } from './prisma.js';

export interface AuthConfig {
  baseURL: string;
  secret: string;
  webOrigin: string;
}

export function createAuth(deps: { db: Db; clock: Clock; config: AuthConfig }) {
  const { clock, config } = deps;
  const { db, events } = transactionalOutbox(deps.db);
  return betterAuth({
    baseURL: config.baseURL,
    basePath: '/v1/auth',
    secret: config.secret,
    trustedOrigins: [config.webOrigin],
    database: prismaAdapter(db, { provider: 'postgresql', transaction: true }),
    user: {
      additionalFields: { role: { type: 'string', input: false, defaultValue: 'user' } },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      onExistingUserSignUp: ({ user }) =>
        emailRequested(events, user.id, {
          template: 'account-exists',
          to: user.email,
          name: user.name,
          signInUrl: `${config.webOrigin}/sign-in`,
          resetUrl: `${config.webOrigin}/forgot-password`,
        }),
      sendResetPassword: ({ user, url }) =>
        emailRequested(events, user.id, {
          template: 'reset-password',
          to: user.email,
          name: user.name,
          url,
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 24 * 60 * 60,
      sendVerificationEmail: ({ user, url }) =>
        emailRequested(events, user.id, {
          template: 'verify-email',
          to: user.email,
          name: user.name,
          url,
        }),
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60 * 60, max: 3 },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // "after" hooks run once the transaction has committed; "before" runs inside it.
          before: async (user) => {
            const id = randomUUID();
            await userRegistered(events, { id, name: user.name, email: user.email });
            return { data: { ...user, id } };
          },
        },
      },
      session: {
        delete: { after: (session) => sessionRevoked(events, clock, session.id) },
      },
    },
    plugins: [
      jwt({
        jwks: { keyPairConfig: { alg: 'EdDSA', crv: 'Ed25519' } },
        jwt: {
          issuer: 'auth',
          audience: 'serenite-api',
          expirationTime: '10m',
          definePayload: ({ user, session }) => {
            if (!user.emailVerified) {
              throw APIError.from('FORBIDDEN', {
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Email not verified',
              });
            }
            return { sid: session.id, roles: parseRoles(user['role'] as string) };
          },
        },
        disableSettingJwtHeader: true,
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
