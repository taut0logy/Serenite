import { safeRedirect } from './safe-redirect';
import { stripLocale } from './strip-locale';

export function safeNext(requested: string | null, fallback = '/account'): string {
  const stripped = requested?.startsWith('/') ? stripLocale(requested) : requested;
  return safeRedirect(stripped, fallback);
}
