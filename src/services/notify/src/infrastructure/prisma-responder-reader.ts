import type { ResponderReader } from '../application/crisis-ports.js';
import type { Db } from './prisma.js';

const newest = (...dates: Array<Date | null | undefined>): Date | null =>
  dates.reduce<Date | null>((a, b) => (b && (!a || b > a) ? b : a), null);

// notify keeps no sign-in time, so activity is the newest inbox read or push subscription.
export const createResponderReader = (db: Db): ResponderReader => ({
  async list() {
    const people = await db.recipient.findMany({
      where: { roles: { has: 'responder' } },
      select: { userId: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
    const ids = people.map((p) => p.userId);
    const [devices, reads] = await Promise.all([
      db.pushDevice.groupBy({
        by: ['userId'],
        where: { userId: { in: ids } },
        _max: { createdAt: true },
      }),
      db.notification.groupBy({
        by: ['userId'],
        where: { userId: { in: ids } },
        _max: { readAt: true },
      }),
    ]);
    const pushAt = new Map(devices.map((d) => [d.userId, d._max.createdAt]));
    const readAt = new Map(reads.map((r) => [r.userId, r._max.readAt]));
    return people.map((p) => ({
      userId: p.userId,
      name: p.name,
      push: pushAt.has(p.userId),
      email: p.email !== '',
      lastActiveAt: newest(pushAt.get(p.userId), readAt.get(p.userId)),
    }));
  },
});
