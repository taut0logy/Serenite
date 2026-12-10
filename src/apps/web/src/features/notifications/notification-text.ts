import type { NotificationKind } from '@serenite/contracts';

export const notificationKey = (kind: NotificationKind): `text.${NotificationKind}` =>
  `text.${kind}`;

export interface AnnouncementText {
  title: { en: string; bn: string };
  body: { en: string; bn: string };
}

export function announcementText(announcement: AnnouncementText, locale: string) {
  const [first, other] = locale === 'bn' ? (['bn', 'en'] as const) : (['en', 'bn'] as const);
  const pick = (pair: { en: string; bn: string }) => pair[first].trim() || pair[other].trim();
  return { title: pick(announcement.title), body: pick(announcement.body) };
}
