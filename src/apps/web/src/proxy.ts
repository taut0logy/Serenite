import { getSessionCookie } from 'better-auth/cookies';
import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { signInRedirect } from './features/auth/sign-in-redirect';
import { routing } from './i18n/routing';

const intl = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const target = signInRedirect(request.nextUrl.pathname, request.nextUrl.search);
  if (!target || getSessionCookie(request)) return intl(request);
  return NextResponse.redirect(new URL(target, request.url));
}

export const config = {
  matcher: [
    '/((?!v1/|v1$|_next|_vercel|.*\\.[^/]+$).*)',
    '/account/:path*',
    '/:locale/account/:path*',
  ],
};
