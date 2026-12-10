import { hasLocale } from 'next-intl';
import { routing } from '../../i18n/routing';
import { safeRedirect } from '../../lib/safe-redirect';

const PROTECTED = [
  '/home',
  '/account',
  '/assessment',
  '/support',
  '/groups',
  '/notifications',
  '/diary',
  '/companion',
  '/admin',
];

function split(pathname: string) {
  const [, first = '', ...rest] = pathname.split('/');
  const locale = hasLocale(routing.locales, first) ? first : routing.defaultLocale;
  return { locale, path: first === locale ? `/${rest.join('/')}` : pathname };
}

export const nextOf = (pathname: string, search: string) =>
  safeRedirect(split(pathname).path + search);

export function signInUrl(pathname: string, search: string): string {
  const prefix =
    split(pathname).locale === routing.defaultLocale ? '' : `/${split(pathname).locale}`;
  return `${prefix}/sign-in?${new URLSearchParams({ next: nextOf(pathname, search) }).toString()}`;
}

export function signInRedirect(pathname: string, search: string): string | null {
  const { path } = split(pathname);
  return PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))
    ? signInUrl(pathname, search)
    : null;
}
