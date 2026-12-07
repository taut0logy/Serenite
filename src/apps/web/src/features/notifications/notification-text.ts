import type { NotificationKind } from '@serenite/contracts';

export const notificationKey = (kind: NotificationKind): `text.${NotificationKind}` =>
  `text.${kind}`;
