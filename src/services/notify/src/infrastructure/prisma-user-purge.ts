import { NotifyUserPurged } from '@serenite/contracts';
import { enqueue } from '@serenite/service-kit';
import type { UserDataPurge } from '../application/ports.js';
import type { Tx } from './prisma.js';

// Runs inside the consumer's transaction; the suppression list is kept on purpose.
export const createUserPurge = (tx: Tx): UserDataPurge => ({
  async purge(userId, events) {
    const row = await tx.recipient.findUnique({ where: { userId }, select: { email: true } });
    if (row?.email) await tx.emailDelivery.deleteMany({ where: { to: row.email.toLowerCase() } });
    await tx.recipient.deleteMany({ where: { userId } });
    await tx.preference.deleteMany({ where: { userId } });
    await tx.pushDevice.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.groupMember.deleteMany({ where: { userId } });
    await tx.supportState.deleteMany({ where: { memberId: userId } });
    await tx.supportState.updateMany({ where: { holderId: userId }, data: { holderId: null } });
    await tx.$executeRawUnsafe(
      'delete from kit.outbox_event where subject = $1 and type <> $2',
      userId,
      NotifyUserPurged.type,
    );
    const first = await tx.purgedUser.createMany({ data: [{ userId }], skipDuplicates: true });
    if (first.count === 0) return;
    for (const { def, data } of events) {
      await enqueue(tx, def, { subject: userId, aggregateVersion: 1, data });
    }
  },
});
