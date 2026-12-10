import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError } from 'better-auth/api';
import { admin } from 'better-auth/plugins/admin';
import { jwt } from 'better-auth/plugins/jwt';
import { twoFactor } from 'better-auth/plugins/two-factor';
import {
  emailRequested,
  sessionRevoked,
  userCreated,
  userDeleted,
  userRegistered,
  userUpdated,
} from '../application/account-events.js';
import type { Clock } from '../application/ports.js';
import { isValidProfile } from '../domain/account.js';
import { isSuspended } from '../domain/admin-users.js';
import { isRoleList, parseRoles } from '../domain/roles.js';
import { adminTwoFactor } from './admin-two-factor.js';
import { changeTarget } from './change-email-token.js';
import { lapsedBan } from './lapsed-ban.js';
import { activeAdminCount } from './prisma-admin-users.js';
import { transactionalOutbox } from './outbox-publisher.js';
import { socialTwoFactor } from './social-two-factor.js';
import type { Db } from './prisma.js';

type OAuthClient = { clientId: string; clientSecret: string };
export type SocialProviders = Partial<Record<'google' | 'github', OAuthClient>>;

export const socialProviders = (env: Record<string, string | undefined>): SocialProviders =>
  Object.fromEntries(
    (['google', 'github'] as const).flatMap((name) => {
      const clientId = env[`${name.toUpperCase()}_CLIENT_ID`];
      const clientSecret = env[`${name.toUpperCase()}_CLIENT_SECRET`];
      return clientId && clientSecret ? [[name, { clientId, clientSecret }]] : [];
    }),
  );

export interface AuthConfig {
  baseURL: string;
  secret: string;
  webOrigin: string;
  socialProviders: SocialProviders;
}

const TWO_FACTOR_PATHS = new Set([
  '/two-factor/verify-totp',
  '/two-factor/verify-backup-code',
  '/two-factor/verify-otp',
]);

const DISABLED_ADMIN = [
  'create-user',
  'update-user',
  'remove-user',
  'set-user-password',
  'ban-user',
  'unban-user',
  'impersonate-user',
  'stop-impersonating',
  'list-user-sessions',
  'revoke-user-session',
  'revoke-user-sessions',
  'has-permission',
  'set-role',
  'list-users',
  'get-user',
].map((p) => `/admin/${p}`);

export function createAuth(deps: { db: Db; clock: Clock; config: AuthConfig }) {
  const { clock, config } = deps;
  const { db, events } = transactionalOutbox(deps.db);
  const validate = (data: Record<string, unknown>): void => {
    if (typeof data['role'] === 'string' && !isRoleList(data['role'])) {
      throw APIError.from('BAD_REQUEST', { code: 'INVALID_ROLE', message: 'Unknown role' });
    }
    if (!isValidProfile(data, clock())) {
      throw APIError.from('BAD_REQUEST', { code: 'INVALID_PROFILE', message: 'Invalid profile' });
    }
  };
  const lapsed = lapsedBan(events, deps.db, clock);
  return betterAuth({
    baseURL: config.baseURL,
    basePath: '/v1/auth',
    secret: config.secret,
    trustedOrigins: [config.webOrigin],
    database: prismaAdapter(db, { provider: 'postgresql', transaction: true }),
    disabledPaths: [...DISABLED_ADMIN, '/delete-user/callback'],
    session: { additionalFields: { mfa: { type: 'boolean', defaultValue: false, input: false } } },
    user: {
      additionalFields: { dateOfBirth: { type: 'date', required: false } },
      deleteUser: { enabled: true },
      changeEmail: { enabled: true },
    },
    socialProviders: config.socialProviders,
    account: { accountLinking: { enabled: false } },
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
      sendVerificationEmail: ({ user, url, token }) =>
        emailRequested(events, user.id, {
          template: changeTarget(token) ? 'change-email-verify' : 'verify-email',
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
        '/change-email': { window: 60 * 60, max: 5 },
      },
    },
    // "after" hooks run once the transaction has committed; "before" runs inside it.
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            validate(user);
            const id = randomUUID();
            await userRegistered(events, { id, name: user.name, email: user.email }, clock);
            await userCreated(events, { id, createdAt: clock() });
            return { data: { ...user, id } };
          },
        },
        update: {
          before: (data, ctx) => {
            validate(data);
            lapsed.before(data, ctx);
            return Promise.resolve();
          },
          after: async (user, ctx) => {
            await lapsed.after(user, ctx);
            if (ctx?.path === '/update-user') await userUpdated(events, user);
            const change =
              ctx?.path === '/verify-email'
                ? changeTarget((ctx.query as { token?: unknown } | undefined)?.token)
                : null;
            if (ctx && change && change.updateTo === user.email) {
              await userUpdated(events, user, user.email);
              const { internalAdapter, authCookies, secret } = ctx.context;
              const keep = await ctx.getSignedCookie(authCookies.sessionToken.name, secret);
              for (const s of await internalAdapter.listSessions(user.id)) {
                if (s.token !== keep) await internalAdapter.deleteSession(s.token);
              }
              await emailRequested(events, user.id, {
                template: 'email-changed-notice',
                to: change.email,
                name: user.name,
                newEmail: user.email,
              });
            }
            // Turning 2FA on locks out other sessions; turning it off forgets trusted devices.
            if (ctx?.path === '/two-factor/verify-totp' && user.twoFactorEnabled) {
              const { internalAdapter, session } = ctx.context;
              for (const s of await internalAdapter.listSessions(user.id)) {
                if (s.token !== session?.session.token)
                  await internalAdapter.deleteSession(s.token);
              }
            }
            if (ctx?.path === '/two-factor/disable') {
              await deps.db.verification.deleteMany({
                where: { value: user.id, identifier: { startsWith: 'trust-device-' } },
              });
            }
          },
        },
        delete: {
          before: async (user) => {
            const now = clock();
            const roles = parseRoles(user['role'] as string);
            const suspended = isSuspended(
              {
                banned: user['banned'] === true,
                banExpires: (user['banExpires'] as Date | null) ?? null,
              },
              now,
            );
            if (
              roles.includes('admin') &&
              !suspended &&
              (await activeAdminCount(deps.db, now)) <= 1
            ) {
              throw APIError.from('CONFLICT', {
                code: 'admin.last_admin',
                message: 'The last active admin cannot be deleted',
              });
            }
            await userDeleted(events, clock, user.id);
          },
        },
      },
      session: {
        create: {
          before: async (session, ctx) => {
            const path = ctx?.path ?? '';
            if (path === '/two-factor/disable') return { data: { ...session, mfa: false } };
            // Only answering a sign-in challenge proves 2FA, not enrolling a new secret.
            const challenged =
              ctx !== null &&
              TWO_FACTOR_PATHS.has(path) &&
              !!(await ctx.getSignedCookie(
                ctx.context.createAuthCookie('two_factor').name,
                ctx.context.secret,
              ));
            return { data: { ...session, mfa: session['mfa'] === true || challenged } };
          },
        },
        delete: { before: (session) => sessionRevoked(events, clock, session.id) },
      },
    },
    plugins: [
      adminTwoFactor(),
      twoFactor({
        issuer: 'Serenite',
        trustDeviceMaxAge: 30 * 24 * 60 * 60,
        allowPasswordless: true,
      }),
      socialTwoFactor(),
      admin({ adminRoles: ['admin'] }),
      jwt({
        jwks: { keyPairConfig: { alg: 'EdDSA', crv: 'Ed25519' } },
        jwt: {
          issuer: 'auth',
          audience: 'serenite-api',
          expirationTime: '10m',
          definePayload: async ({ user, session }) => {
            if (!user.emailVerified) {
              throw APIError.from('FORBIDDEN', {
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Email not verified',
              });
            }
            if (
              isSuspended(
                {
                  banned: user['banned'] === true,
                  banExpires: (user['banExpires'] as Date | null) ?? null,
                },
                clock(),
              )
            ) {
              throw APIError.from('FORBIDDEN', {
                code: 'BANNED_USER',
                message: 'Account suspended',
              });
            }
            const credential = await deps.db.account.count({
              where: { userId: user.id, providerId: 'credential' },
            });
            return {
              sid: session.id,
              roles: parseRoles(user['role'] as string),
              auth_time: Math.floor(new Date(session.createdAt).getTime() / 1000),
              amr: [credential ? 'pwd' : 'fed', ...(session['mfa'] ? ['otp'] : [])],
            };
          },
        },
        disableSettingJwtHeader: true,
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
