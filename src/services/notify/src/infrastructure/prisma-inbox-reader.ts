import type { NotificationRef } from '@serenite/contracts';
import { NOTIFICATION_KINDS } from '@serenite/contracts';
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
    return rows.flatMap((r) =>
      isKind(r.kind)
        ? [
            {
              id: r.id,
              kind: r.kind,
              ref: r.ref as NotificationRef,
              createdAt: r.createdAt,
              readAt: r.readAt,
            },
          ]
        : [],
    );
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
