import type { ResponderReader } from '../application/crisis-ports.js';
import type { Db } from './prisma.js';

const FRESH_PUSH_MS = 30 * 24 * 3_600_000;

const newest = (...dates: Array<Date | null | undefined>): Date | null =>
  dates.reduce<Date | null>((a, b) => (b && (!a || b > a) ? b : a), null);

// notify keeps no sign-in time, so activity is the newest push success or inbox read.
// Staff alerts always email, so only the suppression list and the staff push preference matter.
export const createResponderReader = (
  db: Db,
  clock: () => Date = () => new Date(),
): ResponderReader => ({
  async list() {
    const people = await db.recipient.findMany({
      where: { roles: { has: 'responder' }, suspended: false },
      select: { userId: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
    const ids = people.map((p) => p.userId);
    const [devices, reads, suppressed, prefs] = await Promise.all([
      db.pushDevice.groupBy({
        by: ['userId'],
        where: { userId: { in: ids } },
        _max: { lastSuccessAt: true },
      }),
      db.notification.groupBy({
        by: ['userId'],
        where: { userId: { in: ids } },
        _max: { readAt: true },
      }),
      db.emailSuppression.findMany({
        where: { address: { in: people.map((p) => p.email.toLowerCase()) } },
        select: { address: true },
      }),
      db.preference.findMany({
        where: { userId: { in: ids } },
        select: { userId: true, categories: true },
      }),
    ]);
    const pushAt = new Map(devices.map((d) => [d.userId, d._max.lastSuccessAt]));
    const readAt = new Map(reads.map((r) => [r.userId, r._max.readAt]));
    const blocked = new Set(suppressed.map((s) => s.address));
    const pushOff = new Set(
      prefs
        .filter((p) => (p.categories as { staff?: { push?: boolean } }).staff?.push === false)
        .map((p) => p.userId),
    );
    const cutoff = clock().getTime() - FRESH_PUSH_MS;
    return people.map((p) => {
      const lastPush = pushAt.get(p.userId);
      return {
        userId: p.userId,
        name: p.name,
        push: !!lastPush && lastPush.getTime() >= cutoff && !pushOff.has(p.userId),
        email: p.email !== '' && !blocked.has(p.email.toLowerCase()),
        lastActiveAt: newest(lastPush, readAt.get(p.userId)),
      };
    });
  },
});
