import { NotificationCreated } from '@serenite/contracts';
import { enqueue } from '@serenite/service-kit';
import type { InboxStore, TargetDirectory } from '../application/ports.js';
import { withDefaults } from '../domain/preferences.js';
import type { Tx } from './prisma.js';

export const createInboxStore = (tx: Tx): InboxStore => ({
  async create(rows, plan) {
    const ids: string[] = [];
    for (const row of rows) {
      const [made] = await tx.notification.createManyAndReturn({
        data: [
          {
            userId: row.userId,
            kind: row.kind,
            ref: row.ref,
            dedupeKey: row.dedupeKey,
            createdAt: row.createdAt,
          },
        ],
        skipDuplicates: true,
      });
      if (!made) continue;
      ids.push(made.id);
      const { email, pushDevices } = plan(row);
      const tasks = [
        ...(email ? [{ notificationId: made.id, channel: 'email' as const }] : []),
        ...pushDevices.map((deviceId) => ({
          notificationId: made.id,
          channel: 'push' as const,
          deviceId,
        })),
      ];
      await tx.deliveryTask.createMany({ data: tasks });
      await enqueue(tx, NotificationCreated, {
        subject: row.userId,
        aggregateVersion: row.createdAt.getTime(),
        data: {
          notificationId: made.id,
          userId: row.userId,
          kind: row.kind,
          createdAt: row.createdAt.toISOString(),
        },
      });
    }
    return ids;
  },
});

export const createTargetDirectory = (tx: Tx): TargetDirectory => ({
  async load(userIds) {
    const where = { userId: { in: userIds } };
    const [recipients, prefs, devices] = await Promise.all([
      tx.recipient.findMany({ where, select: { userId: true, email: true, suspended: true } }),
      tx.preference.findMany({ where }),
      tx.pushDevice.findMany({ where, select: { id: true, userId: true } }),
    ]);
    return new Map(
      recipients.map((r) => {
        const p = prefs.find((x) => x.userId === r.userId);
        return [
          r.userId,
          {
            suspended: r.suspended,
            hasEmail: r.email !== '',
            deviceIds: devices.filter((d) => d.userId === r.userId).map((d) => d.id),
            prefs: withDefaults(
              p
                ? {
                    categories: p.categories as never,
                    quietHours:
                      p.quietStart && p.quietEnd ? { start: p.quietStart, end: p.quietEnd } : null,
                    timeZone: p.timeZone,
                    locale: p.locale as 'en' | 'bn',
                    version: p.version,
                  }
                : null,
            ),
          },
        ];
      }),
    );
  },
});
