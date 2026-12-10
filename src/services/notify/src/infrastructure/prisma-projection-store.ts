import type { ProjectionStore } from '../application/ports.js';
import type { Tx } from './prisma.js';

const big = (n: number): bigint => BigInt(n);

export const createProjectionStore = (tx: Tx): ProjectionStore => {
  const setMember = (groupId: string, userId: string, version: number, active: boolean) =>
    tx.$executeRaw`insert into group_member (group_id, user_id, role, active, version)
      values (${groupId}, ${userId}, 'member', ${active}, ${big(version)})
      on conflict (group_id, user_id, role) do update
      set active = excluded.active, version = excluded.version
      where group_member.version < excluded.version`;

  return {
    async upsertRecipient(userId, { email = '', name }, version) {
      await tx.$executeRaw`insert into recipient (user_id, email, name, version)
        select ${userId}::text, ${email}::text, ${name}::text, ${big(version)}::bigint
        where not exists (select 1 from purged_user where user_id = ${userId})
        on conflict (user_id) do update
        set name = excluded.name, email = coalesce(nullif(excluded.email, ''), recipient.email),
          version = excluded.version
        where recipient.version < excluded.version`;
    },

    async setRoles(userId, roles, version) {
      await tx.$executeRaw`insert into recipient (user_id, roles, roles_version)
        select ${userId}::text, ${roles}::text[], ${big(version)}::bigint
        where not exists (select 1 from purged_user where user_id = ${userId})
        on conflict (user_id) do update
        set roles = excluded.roles, roles_version = excluded.roles_version
        where recipient.roles_version < excluded.roles_version`;
    },

    async setSuspended(userId, suspended, version) {
      await tx.$executeRaw`insert into recipient (user_id, suspended, suspended_version)
        select ${userId}::text, ${suspended}::boolean, ${big(version)}::bigint
        where not exists (select 1 from purged_user where user_id = ${userId})
        on conflict (user_id) do update
        set suspended = excluded.suspended, suspended_version = excluded.suspended_version
        where recipient.suspended_version < excluded.suspended_version`;
    },

    async upsertMember(groupId, userId, version) {
      await setMember(groupId, userId, version, true);
    },

    async removeMember(groupId, userId, version) {
      await setMember(groupId, userId, version, false);
    },

    async applyGroup(groupId, { status, facilitatorId }, version) {
      const fresh = await tx.$executeRaw`insert into group_state (group_id, status, version)
        values (${groupId}, ${status}, ${big(version)})
        on conflict (group_id) do update set status = excluded.status, version = excluded.version
        where group_state.version < excluded.version`;
      if (fresh === 0) return;
      const keep = status === 'active' ? facilitatorId : null;
      await tx.groupMember.deleteMany({
        where: {
          groupId,
          ...(status === 'active'
            ? { role: 'facilitator', ...(keep && { userId: { not: keep } }) }
            : {}),
        },
      });
      if (keep) {
        await tx.$executeRaw`insert into group_member (group_id, user_id, role, active, version)
          values (${groupId}, ${keep}, 'facilitator', true, ${big(version)})
          on conflict (group_id, user_id, role) do nothing`;
      }
    },

    async applySupport(memberId, { threadId, status, holderId }, version) {
      await tx.$executeRaw`insert into support_state (member_id, thread_id, status, holder_id, version)
        values (${memberId}, ${threadId}, ${status}::support_status, ${holderId}, ${big(version)})
        on conflict (member_id) do update
        set thread_id = excluded.thread_id, status = excluded.status,
          holder_id = excluded.holder_id, version = excluded.version
        where support_state.version < excluded.version`;
    },

    async members(groupId) {
      const state = await tx.groupState.findUnique({ where: { groupId } });
      if (state?.status === 'archived') return [];
      const rows = await tx.groupMember.findMany({ where: { groupId, active: true } });
      return rows.map((r) => ({ userId: r.userId, role: r.role }));
    },

    async paused(userIds) {
      const rows = await tx.supportState.findMany({
        where: { memberId: { in: userIds }, status: { in: ['open', 'claimed'] } },
        select: { memberId: true },
      });
      return new Set(rows.map((r) => r.memberId));
    },

    async usersWithRole(role) {
      const rows = await tx.recipient.findMany({
        where: { roles: { has: role }, suspended: false },
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    },

    async recipient(userId) {
      return tx.recipient.findUnique({
        where: { userId },
        select: { userId: true, email: true, name: true, roles: true },
      });
    },

    async holder(threadId) {
      const row = await tx.supportState.findFirst({ where: { threadId, status: 'claimed' } });
      return row?.holderId ?? null;
    },
  };
};
