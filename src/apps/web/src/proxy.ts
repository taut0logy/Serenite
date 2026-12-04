import { getSessionCookie } from 'better-auth/cookies';
import { hasLocale } from 'next-intl';
import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { safeRedirect } from './lib/safe-redirect';

const PROTECTED = ['/account'];
const intl = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const [, first = '', ...rest] = pathname.split('/');
  const locale = hasLocale(routing.locales, first) ? first : routing.defaultLocale;
  const path = first === locale ? `/${rest.join('/')}` : pathname;
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  if (!isProtected || getSessionCookie(request)) return intl(request);
  const prefix = locale === routing.defaultLocale ? '' : `/${locale}`;
  const signIn = new URL(`${prefix}/sign-in`, request.url);
  signIn.searchParams.set('next', safeRedirect(path + search));
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: '/((?!v1|_next|_vercel|.*\\..*).*)',
};
