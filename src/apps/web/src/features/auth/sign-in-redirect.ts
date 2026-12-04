import { hasLocale } from 'next-intl';
import { routing } from '../../i18n/routing';
import { safeRedirect } from '../../lib/safe-redirect';

const PROTECTED = ['/account'];

export function signInRedirect(pathname: string, search: string): string | null {
  const [, first = '', ...rest] = pathname.split('/');
  const locale = hasLocale(routing.locales, first) ? first : routing.defaultLocale;
  const path = first === locale ? `/${rest.join('/')}` : pathname;
  if (!PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  const prefix = locale === routing.defaultLocale ? '' : `/${locale}`;
  return `${prefix}/sign-in?${new URLSearchParams({ next: safeRedirect(path + search) }).toString()}`;
}
