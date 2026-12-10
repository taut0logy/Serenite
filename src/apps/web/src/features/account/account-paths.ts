import { routing } from '../../i18n/routing';

export const ACCOUNT_REDIRECTS = {
  index: '/account/profile',
  notifications: '/account/preferences',
  privateEntries: '/account/security',
} as const;

export const ACCOUNT_TABS = ['profile', 'security', 'preferences'] as const;

export const emailChangedPath = (locale: string) =>
  `${locale === routing.defaultLocale ? '' : `/${locale}`}/account/profile?email=changed`;

export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toUpperCase();
