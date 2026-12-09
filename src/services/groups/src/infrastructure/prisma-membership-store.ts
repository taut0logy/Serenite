import { MembershipJoined } from '@serenite/contracts';
import { enqueue } from '@serenite/service-kit';
import {
  GroupError,
  JoinRefusedError,
  pending,
  type MembershipStore,
} from '../application/ports.js';
import { GROUP_POLICY, GROUP_VIABILITY_FLOOR } from '@serenite/assessment-banks';
import { endMemberships, pairVersion } from './membership-ending.js';
import { withdrawPending } from './prisma-suggestion-store.js';
import { emitAll } from './emit-events.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

// Lock order everywhere: user, then group.
const lockGroup = async (tx: Tx, id: string): Promise<boolean> =>
  (
    await tx.$queryRawUnsafe<unknown[]>(
      "select 1 from support_group where id = $1::uuid and status = 'active' for update",
      id,
    )
  ).length > 0;

export const createMembershipStore = (db: Db | Tx): MembershipStore => ({
  join: ({ id, userId, groupId, replacing, placement, admin, now, snapshot, decide }) =>
    inTx(db, async (tx) => {
      await lockUser(tx, userId);
      if (await tx.purgedUser.findUnique({ where: { userId } })) {
        throw new GroupError('eligibility.assessment_required');
      }
      const locked = new Map<string, boolean>();
      for (const gid of [...new Set([groupId, replacing ?? groupId])].sort()) {
        locked.set(gid, await lockGroup(tx, gid));
      }
      if (!locked.get(groupId)) throw new GroupError('group.not_found');
      if (replacing && replacing !== groupId) {
        const ended = await endMemberships(
          tx,
          { groupId: replacing, userId },
          'rematched',
          now,
          !!admin,
        );
        if (admin) {
          if (ended === 0) throw new GroupError('group.not_member');
          await withdrawPending(tx, userId, now, replacing);
        }
      }
      const group = await tx.supportGroup.findUniqueOrThrow({ where: { id: groupId } });
      const [memberCount, groupCount, isMember] = await Promise.all([
        tx.membership.count({ where: { groupId, leftAt: null } }),
        tx.membership.count({ where: { userId, leftAt: null } }),
        tx.membership.count({ where: { groupId, userId, leftAt: null } }),
      ]);
      const reason = decide({
        groupCount,
        isMember: isMember > 0,
        leadsGroup: group.facilitatorId === userId,
        waitlist: group.waitlist,
        group: {
          minLevel: group.minBand,
          maxLevel: group.maxBand,
          capacity: group.capacity,
          memberCount,
          hasLead: group.facilitatorId !== null,
        },
      });
      if (reason) throw new JoinRefusedError(reason);
      await tx.membership.create({ data: { id, groupId, userId, joinedAt: now } });
      if (memberCount + 1 >= GROUP_VIABILITY_FLOOR) {
        await tx.supportGroup.update({ where: { id: groupId }, data: { reachedFloor: true } });
      }
      const event = pending(MembershipJoined, {
        groupId,
        userId,
        joinedAt: now.toISOString(),
        assessmentId: snapshot.assessmentId,
        assessmentCompletedAt: snapshot.completedAt,
        placement,
        policyVersion: GROUP_POLICY.version,
        ...(admin && { byAdmin: true as const }),
      });
      await enqueue(tx, event.def, {
        subject: userId,
        aggregateVersion: 2 * (await pairVersion(tx, groupId, userId)) - 1,
        data: event.data,
      });
      if (admin) await emitAll(tx, userId, admin.audit);
      return { id, groupId, joinedAt: now };
    }),
  leave: (userId, groupId, now, reason = 'left') =>
    inTx(db, async (tx) => {
      await lockUser(tx, userId);
      await lockGroup(tx, groupId);
      if ((await endMemberships(tx, { groupId, userId }, reason, now)) === 0) {
        throw new GroupError('group.not_member');
      }
    }),
  removeMember: (userId, groupId, now, audit) =>
    inTx(db, async (tx) => {
      await lockUser(tx, userId);
      await lockGroup(tx, groupId);
      if ((await endMemberships(tx, { groupId, userId }, 'left', now, true)) === 0) {
        throw new GroupError('group.not_member');
      }
      await emitAll(tx, userId, audit);
    }),
  members: (groupId) =>
    db.membership.findMany({
      where: { groupId, leftAt: null },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      select: { userId: true, joinedAt: true },
    }),
  facilitates: async (facilitatorId, memberId) =>
    (await db.membership.count({
      where: { userId: memberId, leftAt: null, group: { facilitatorId, status: 'active' } },
    })) > 0,
  mine: async (userId) =>
    (
      await db.membership.findMany({
        where: { userId, leftAt: null },
        orderBy: { joinedAt: 'asc' },
      })
    ).map(({ groupId, joinedAt }) => ({ groupId, joinedAt })),
  isActive: async (userId, groupId) =>
    (await db.membership.count({ where: { userId, groupId, leftAt: null } })) > 0,
  counts: async (groupIds) =>
    new Map(
      (
        await db.membership.groupBy({
          by: ['groupId'],
          where: { groupId: { in: groupIds }, leftAt: null },
          _count: true,
        })
      ).map((r) => [r.groupId, r._count]),
    ),
});
