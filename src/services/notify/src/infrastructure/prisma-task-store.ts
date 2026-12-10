import { NotificationRef, type NotificationKind } from '@serenite/contracts';
import { retry } from '../application/dispatch.js';
import type { DueTask, TaskStore, TaskUpdate } from '../application/ports.js';
import type { AnnouncementText } from '../domain/copy.js';
import { KIND_SPEC } from '../domain/kinds.js';
import { PrismaDeliveryLog } from './prisma-delivery-log.js';
import type { Db, Tx } from './prisma.js';

interface Logger {
  error(obj: object, msg: string): void;
}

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

const save = (tx: Pick<Tx, 'deliveryTask'>, id: string, now: Date, update: TaskUpdate) =>
  tx.deliveryTask.update({
    where: { id },
    data: {
      status: update.status,
      ...(update.status !== 'pending' && { finishedAt: now }),
      ...('errorCode' in update && { errorCode: update.errorCode }),
      ...(update.status === 'pending' && { attempts: update.attempts, nextAt: update.nextAt }),
    },
  });

export const createTaskStore = (db: Db, log?: Logger): TaskStore => ({
  async claimDue(now, work) {
    let claimed: Claimed | undefined;
    try {
      return await db.$transaction(async (tx: Tx) => {
        const [row] = await tx.$queryRaw<Claimed[]>`
        select t.id, t.channel::text as channel, t.device_id, t.attempts, n.kind, n.ref, n.user_id, n.created_at
        from delivery_task t join notification n on n.id = t.notification_id
        where t.status = 'pending' and t.next_at <= ${now}
        order by t.next_at
        for update of t skip locked
        limit 1`;
        if (!row) return false;
        claimed = row;
        const ref = NotificationRef.safeParse(row.ref);
        if (!ref.success || !(row.kind in KIND_SPEC)) {
          await save(tx, row.id, now, { status: 'failed', errorCode: 'invalid_task' });
          return true;
        }
        const task: DueTask = {
          id: row.id,
          channel: row.channel,
          deviceId: row.device_id,
          attempts: row.attempts,
          kind: row.kind as NotificationKind,
          ref: ref.data,
          userId: row.user_id,
          createdAt: row.created_at,
        };
        const update = await work(task, {
          deliveries: new PrismaDeliveryLog(tx),
          async target(userId) {
            const [r, p] = await Promise.all([
              tx.recipient.findUnique({
                where: { userId },
                select: { email: true, name: true, suspended: true },
              }),
              tx.preference.findUnique({ where: { userId }, select: { locale: true } }),
            ]);
            return (
              r && {
                email: r.email,
                name: r.name,
                suspended: r.suspended,
                locale: p?.locale === 'bn' ? 'bn' : 'en',
              }
            );
          },
          async announcement(id) {
            const a = await tx.announcement.findUnique({ where: { id } });
            return (
              a && {
                title: a.title as AnnouncementText['title'],
                body: a.body as AnnouncementText['body'],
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
        await save(tx, row.id, now, update);
        return true;
      });
    } catch (err) {
      if (!claimed) throw err;
      log?.error({ err: (err as Error).name, task: claimed.id }, 'task failed, backing off');
      await save(db, claimed.id, now, retry(claimed, now, 'internal_error'));
      return true;
    }
  },

  async deleteOlder({ notificationsBefore, tasksFinishedBefore }) {
    await db.deliveryTask.deleteMany({ where: { finishedAt: { lt: tasksFinishedBefore } } });
    await db.notification.deleteMany({ where: { createdAt: { lt: notificationsBefore } } });
  },
});
