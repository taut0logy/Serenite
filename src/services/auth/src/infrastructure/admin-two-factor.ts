import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { parseRoles } from '../domain/roles.js';

const SIGN_IN_PATHS = new Set(['/sign-in/email', '/sign-in/social', '/callback/:id']);

// Runs before the two-factor hooks: forgetting a trusted device forces the challenge for admins.
export const adminTwoFactor = (): BetterAuthPlugin => ({
  id: 'admin-two-factor',
  hooks: {
    after: [
      {
        matcher: (ctx) => SIGN_IN_PATHS.has(ctx.path ?? ''),
        handler: createAuthMiddleware(async (ctx) => {
          const user = ctx.context.newSession?.user;
          if (!user?.twoFactorEnabled || !parseRoles(user['role'] as string).includes('admin'))
            return;
          const { internalAdapter } = ctx.context;
          const name = ctx.context.createAuthCookie('trust_device').name;
          const cookie = await ctx.getSignedCookie(name, ctx.context.secret);
          const identifier = typeof cookie === 'string' ? cookie.split('!')[1] : undefined;
          if (!identifier) return;
          const record = await internalAdapter.findVerificationValue(identifier);
          if (record?.value === user.id)
            await internalAdapter.deleteVerificationByIdentifier(identifier);
        }),
      },
    ],
  },
});
