export const AUDIENCES = ['everyone', 'members', 'facilitators', 'responders'] as const;
export type Audience = (typeof AUDIENCES)[number];
export const CHANNELS = ['in_app', 'email'] as const;
export type AnnouncementChannel = (typeof CHANNELS)[number];
export type Localized = Record<'en' | 'bn', string>;

export const DAILY_LIMIT = 3;
export const MAX_AHEAD_MS = 90 * 24 * 3_600_000;

type Loose = { en?: string | undefined; bn?: string | undefined };

export const bothLanguages = (t: Loose): t is Localized => !!t.en?.trim() && !!t.bn?.trim();

export const startOfUtcDay = (now: Date): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

export const channelsOk = (channels: readonly AnnouncementChannel[]): boolean =>
  channels.includes('in_app') && new Set(channels).size === channels.length;

export const sendTime = (sendAt: Date | undefined, now: Date): Date | null => {
  if (!sendAt || sendAt <= now) return now;
  return sendAt.getTime() - now.getTime() > MAX_AHEAD_MS ? null : sendAt;
};
