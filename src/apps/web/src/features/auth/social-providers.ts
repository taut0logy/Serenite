export const SOCIAL_PROVIDERS = ['google', 'github'] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

export const parseProviders = (raw: string | undefined): SocialProvider[] =>
  SOCIAL_PROVIDERS.filter((p) =>
    (raw ?? '')
      .toLowerCase()
      .split(/[\s,]+/)
      .includes(p),
  );

export type SocialError = 'linkExists' | 'cancelled' | 'failed';

export const socialError = (code: string | null): SocialError | null =>
  code === null
    ? null
    : code === 'account_not_linked' || code === 'unable_to_link_account'
      ? 'linkExists'
      : code === 'access_denied'
        ? 'cancelled'
        : 'failed';
