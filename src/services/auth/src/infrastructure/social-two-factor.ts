import { createHmac, timingSafeEqual } from 'node:crypto';
import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { deleteSessionCookie } from 'better-auth/cookies';
import { generateRandomString } from 'better-auth/crypto';

type HookCtx = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

const SOCIAL_PATHS = new Set(['/callback/:id', '/sign-in/social']);
const CHALLENGE_SECONDS = 600;

const sign = (secret: string, value: string): Buffer =>
  Buffer.from(createHmac('sha256', secret).update(value).digest('base64url'));

async function trustedDevice(ctx: HookCtx, userId: string): Promise<boolean> {
  const name = ctx.context.createAuthCookie('trust_device').name;
  const cookie = await ctx.getSignedCookie(name, ctx.context.secret);
  const [token, identifier] = typeof cookie === 'string' ? cookie.split('!') : [];
  if (!token || !identifier) return false;
  const expected = sign(ctx.context.secret, `${userId}!${identifier}`);
  const given = Buffer.from(token);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  const record = await ctx.context.internalAdapter.findVerificationValue(identifier);
  return record?.value === userId && record.expiresAt > new Date();
}

// The two-factor plugin only challenges password sign-ins; social sign-ins get the same challenge here.
export const socialTwoFactor = (): BetterAuthPlugin => ({
  id: 'social-two-factor',
  hooks: {
    after: [
      {
        matcher: (ctx) => SOCIAL_PATHS.has(ctx.path ?? ''),
        handler: createAuthMiddleware(async (ctx) => {
          const data = ctx.context.newSession;
          if (!data?.user.twoFactorEnabled || (await trustedDevice(ctx, data.user.id))) return;
          deleteSessionCookie(ctx, true);
          await ctx.context.internalAdapter.deleteSession(data.session.token);
          ctx.context.setNewSession(null);
          const identifier = `2fa-${generateRandomString(20)}`;
          const expiresAt = new Date(Date.now() + CHALLENGE_SECONDS * 1000);
          const { internalAdapter } = ctx.context;
          await internalAdapter.createVerificationValue({
            value: data.user.id,
            identifier,
            expiresAt,
          });
          await internalAdapter.createVerificationValue({
            value: '0',
            identifier: `2fa-attempts-${identifier}`,
            expiresAt,
          });
          const cookie = ctx.context.createAuthCookie('two_factor', { maxAge: CHALLENGE_SECONDS });
          await ctx.setSignedCookie(cookie.name, identifier, ctx.context.secret, cookie.attributes);
          if (ctx.path === '/sign-in/social') {
            return ctx.json({ twoFactorRedirect: true, twoFactorMethods: ['totp'] });
          }
          const next = ctx.context.responseHeaders?.get('location') ?? '/';
          throw ctx.redirect(`/two-factor?next=${encodeURIComponent(next)}`);
        }),
      },
    ],
  },
});
