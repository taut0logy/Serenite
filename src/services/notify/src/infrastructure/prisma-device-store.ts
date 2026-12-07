import type { DeviceStore } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createDeviceStore = (db: Db): DeviceStore => ({
  list: (userId) =>
    db.pushDevice.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, kind: true, createdAt: true, lastSuccessAt: true },
    }),
  upsert: (userId, device, max) =>
    db.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${userId}))`;
      const before = await tx.pushDevice.findUnique({
        where: { endpoint: device.endpoint },
        select: { id: true, userId: true },
      });
      // A task queued for the old owner must not reach the new one.
      if (before && before.userId !== userId) {
        await tx.deliveryTask.deleteMany({ where: { deviceId: before.id, status: 'pending' } });
      }
      const saved = await tx.pushDevice.upsert({
        where: { endpoint: device.endpoint },
        create: { userId, ...device },
        update: { userId, p256dh: device.p256dh, auth: device.auth, createdAt: new Date() },
        select: { id: true },
      });
      const excess = await tx.pushDevice.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: max,
        select: { id: true },
      });
      await tx.pushDevice.deleteMany({ where: { id: { in: excess.map((d) => d.id) } } });
      return saved.id;
    }),
  async remove(userId, id) {
    const { count } = await db.pushDevice.deleteMany({ where: { id, userId } });
    return count === 1;
  },
});
