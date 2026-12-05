import { routing } from '../i18n/routing';

const LEADING_LOCALE = new RegExp(`^/(?:${routing.locales.join('|')})(?=[/?#]|$)`);

export function stripLocale(path: string): string {
  const rest = path.replace(LEADING_LOCALE, '');
  return rest.startsWith('/') ? rest : `/${rest}`;
}
