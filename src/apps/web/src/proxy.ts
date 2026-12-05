import { getSessionCookie } from 'better-auth/cookies';
import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { nextOf, signInRedirect } from './features/auth/sign-in-redirect';
import { routing } from './i18n/routing';

const intl = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const target = signInRedirect(request.nextUrl.pathname, request.nextUrl.search);
  if (target && !getSessionCookie(request))
    return NextResponse.redirect(new URL(target, request.url));
  const response = intl(request);
  // next-intl already overrides request headers; adding ours to that list reaches server components.
  const overrides = response.headers.get('x-middleware-override-headers');
  if (overrides !== null) {
    response.headers.set('x-middleware-override-headers', `${overrides},x-next`);
    response.headers.set(
      'x-middleware-request-x-next',
      nextOf(request.nextUrl.pathname, request.nextUrl.search),
    );
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!v1/|v1$|_next|_vercel|.*\\.[^/]+$).*)',
    '/account/:path*',
    '/:locale/account/:path*',
  ],
};
