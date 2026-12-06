import { enqueue } from '@serenite/service-kit';
import type { RematchStore } from '../application/ports.js';
import type { Trigger } from '../domain/triggers.js';
import type { Tx } from './prisma.js';

export const createRematchStore = (tx: Tx): RematchStore => ({
  async memberships(userId) {
    const rows = await tx.membership.findMany({
      where: { userId, active: true, basisBand: { not: null } },
    });
    return rows.flatMap((r) =>
      r.basisAssessmentId && r.basisBand && r.basisVector
        ? [
            {
              groupId: r.groupId,
              basis: {
                assessmentId: r.basisAssessmentId,
                vector: r.basisVector as number[],
                band: r.basisBand,
              },
            },
          ]
        : [],
    );
  },
  async hasOpen(userId) {
    return (await tx.rematchProposal.count({ where: { userId, status: 'open' } })) > 0;
  },
  async cooldownUntil(userId, trigger) {
    const row = await tx.rematchCooldown.findUnique({
      where: { userId_trigger: { userId, trigger } },
    });
    return row?.until ?? null;
  },
  async propose(p, events) {
    const inserted = await tx.$executeRawUnsafe(
      `insert into rematch_proposal (id, user_id, current_group_id, trigger, created_at)
       values ($1::uuid, $2, $3, $4, $5) on conflict do nothing`,
      p.id,
      p.userId,
      p.currentGroupId,
      p.trigger,
      p.createdAt,
    );
    if (inserted === 0) return false;
    for (const { def, data } of events) {
      await enqueue(tx, def, { subject: p.userId, aggregateVersion: 1, data });
    }
    return true;
  },
  async findOpen(id) {
    const row = await tx.rematchProposal.findFirst({ where: { id, status: 'open' } });
    return row && { userId: row.userId, trigger: row.trigger as Trigger };
  },
  async close(id, status, now) {
    await tx.rematchProposal.update({ where: { id }, data: { status, resolvedAt: now } });
  },
  async startCooldown(userId, trigger, until) {
    await tx.rematchCooldown.upsert({
      where: { userId_trigger: { userId, trigger } },
      create: { userId, trigger, until },
      update: { until },
    });
  },
  async usersWithMemberships() {
    const rows = await tx.membership.findMany({
      where: { active: true },
      distinct: ['userId'],
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  },
});
