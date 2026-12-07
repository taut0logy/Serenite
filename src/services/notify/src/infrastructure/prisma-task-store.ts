import { NotificationRef, type NotificationKind } from '@serenite/contracts';
import type { DueTask, TaskStore } from '../application/ports.js';
import { PrismaDeliveryLog } from './prisma-delivery-log.js';
import type { Db, Tx } from './prisma.js';

interface Claimed {
  id: string;
  channel: 'email' | 'push';
  device_id: string | null;
  attempts: number;
  kind: string;
  ref: unknown;
  user_id: string;
  created_at: Date;
}

export const createTaskStore = (db: Db): TaskStore => ({
  async claimDue(now, work) {
    return db.$transaction(async (tx: Tx) => {
      const [row] = await tx.$queryRaw<Claimed[]>`
        select t.id, t.channel::text as channel, t.device_id, t.attempts, n.kind, n.ref, n.user_id, n.created_at
        from delivery_task t join notification n on n.id = t.notification_id
        where t.status = 'pending' and t.next_at <= ${now}
        order by t.next_at
        for update of t skip locked
        limit 1`;
      if (!row) return false;
      const task: DueTask = {
        id: row.id,
        channel: row.channel,
        deviceId: row.device_id,
        attempts: row.attempts,
        kind: row.kind as NotificationKind,
        ref: NotificationRef.parse(row.ref),
        userId: row.user_id,
        createdAt: row.created_at,
      };
      const update = await work(task, {
        deliveries: new PrismaDeliveryLog(tx),
        async target(userId) {
          const [r, p] = await Promise.all([
            tx.recipient.findUnique({ where: { userId }, select: { email: true, name: true } }),
            tx.preference.findUnique({ where: { userId }, select: { locale: true } }),
          ]);
          return (
            r && {
              email: r.email,
              name: r.name,
              locale: p?.locale === 'bn' ? 'bn' : 'en',
            }
          );
        },
        async device(id) {
          const d = await tx.pushDevice.findUnique({ where: { id } });
          return d && { id: d.id, endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth };
        },
        async removeDevice(id) {
          await tx.pushDevice.deleteMany({ where: { id } });
        },
        async touchDevice(id, at) {
          await tx.pushDevice.updateMany({ where: { id }, data: { lastSuccessAt: at } });
        },
      });
      const done = update.status !== 'pending';
      await tx.deliveryTask.update({
        where: { id: row.id },
        data: {
          status: update.status,
          ...(done && { finishedAt: now }),
          ...('errorCode' in update && { errorCode: update.errorCode }),
          ...(update.status === 'pending' && { attempts: update.attempts, nextAt: update.nextAt }),
        },
      });
      return true;
    });
  },

  async deleteOlder({ notificationsBefore, tasksFinishedBefore }) {
    await db.deliveryTask.deleteMany({ where: { finishedAt: { lt: tasksFinishedBefore } } });
    await db.notification.deleteMany({ where: { createdAt: { lt: notificationsBefore } } });
  },
});
