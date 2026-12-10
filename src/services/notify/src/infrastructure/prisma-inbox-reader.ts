import type { NotificationRef } from '@serenite/contracts';
import { NOTIFICATION_KINDS } from '@serenite/contracts';
import type { AnnouncementText } from '../domain/copy.js';
import type { InboxReader } from '../application/ports.js';
import type { Db } from './prisma.js';

const isKind = (k: string): k is (typeof NOTIFICATION_KINDS)[number] =>
  (NOTIFICATION_KINDS as readonly string[]).includes(k);

export const createInboxReader = (db: Db): InboxReader => ({
  async list(userId, limit, cursor) {
    const at = cursor
      ? await db.notification.findFirst({
          where: { id: cursor, userId },
          select: { createdAt: true },
        })
      : null;
    if (cursor && !at) return [];
    const rows = await db.notification.findMany({
      where: {
        userId,
        ...(at && {
          OR: [
            { createdAt: { lt: at.createdAt } },
            { createdAt: at.createdAt, id: { lt: cursor! } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    const ids = rows.flatMap((r) => (r.ref as NotificationRef).announcementId ?? []);
    const texts = new Map(
      (await db.announcement.findMany({ where: { id: { in: ids } } })).map((a) => [
        a.id,
        { title: a.title, body: a.body } as AnnouncementText,
      ]),
    );
    return rows.flatMap((r) => {
      const ref = r.ref as NotificationRef;
      return isKind(r.kind)
        ? [
            {
              id: r.id,
              kind: r.kind,
              ref,
              createdAt: r.createdAt,
              readAt: r.readAt,
              announcement: (ref.announcementId && texts.get(ref.announcementId)) || null,
            },
          ]
        : [];
    });
  },
  async unread(userId, cap) {
    const rows = await db.notification.findMany({
      where: { userId, readAt: null },
      select: { id: true },
      take: cap,
    });
    return rows.length;
  },
  async markRead(userId, ids) {
    await db.notification.updateMany({
      where: { userId, readAt: null, ...(ids !== 'all' && { id: { in: ids } }) },
      data: { readAt: new Date() },
    });
  },
});
