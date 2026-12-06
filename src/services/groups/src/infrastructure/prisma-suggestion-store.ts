import { enqueue } from '@serenite/service-kit';
import { rematchResolved } from '../application/rematch-resolved.js';
import type { Suggestion, SuggestionStore } from '../application/ports.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

async function emitResolved(
  tx: Tx,
  r: { proposalId: string; userId: string },
  outcome: 'accepted' | 'dismissed' | 'withdrawn',
  groupId: string | null,
  at: Date,
): Promise<void> {
  const event = rematchResolved({ ...r, outcome }, groupId, at);
  await enqueue(tx, event.def, { subject: r.userId, aggregateVersion: 1, data: event.data });
}

// The caller holds the user's lock; every ending of the current seat but a rematch calls this.
export async function withdrawPending(
  tx: Tx,
  userId: string,
  now: Date,
  currentGroupId?: string,
): Promise<void> {
  const rows = await tx.rematchSuggestion.updateManyAndReturn({
    where: { userId, status: 'pending', ...(currentGroupId && { currentGroupId }) },
    data: { status: 'withdrawn', resolvedAt: now },
    select: { id: true },
  });
  for (const { id } of rows)
    await emitResolved(tx, { proposalId: id, userId }, 'withdrawn', null, now);
}

const toSuggestion = (r: {
  id: string;
  userId: string;
  currentGroupId: string;
  trigger: string;
  alternatives: unknown;
  domains: unknown;
}): Suggestion => ({
  ...r,
  trigger: r.trigger as Suggestion['trigger'],
  alternatives: r.alternatives as Suggestion['alternatives'],
  domains: r.domains as string[],
});

// A proposal made before a later escalation was computed for a member who is now paused.
const escalatedSince = async (tx: Db | Tx, userId: string, at: Date): Promise<boolean> => {
  const thread = await tx.supportThread.findUnique({ where: { memberId: userId } });
  return thread !== null && thread.lastEscalatedAt >= at;
};

export const createSuggestionStore = (db: Db | Tx): SuggestionStore => ({
  store: (s, createdAt, now) =>
    inTx(db, async (tx) => {
      await lockUser(tx, s.userId);
      if (await tx.rematchSuggestion.findUnique({ where: { id: s.id } })) return;
      // The matcher drops its own rows for a deleted user.
      if (await tx.purgedUser.findUnique({ where: { userId: s.userId } })) return;
      const [seat, held] = await Promise.all([
        tx.membership.count({
          where: { userId: s.userId, groupId: s.currentGroupId, leftAt: null },
        }),
        tx.rematchSuggestion.count({ where: { userId: s.userId, status: 'pending' } }),
      ]);
      const keep = seat > 0 && held === 0 && !(await escalatedSince(tx, s.userId, createdAt));
      await tx.rematchSuggestion.create({
        data: {
          ...s,
          createdAt,
          status: keep ? 'pending' : 'withdrawn',
          resolvedAt: keep ? null : now,
        },
      });
      if (!keep)
        await emitResolved(tx, { proposalId: s.id, userId: s.userId }, 'withdrawn', null, now);
    }),
  pending: async (userId) => {
    const r = await db.rematchSuggestion.findFirst({ where: { userId, status: 'pending' } });
    return r && !(await escalatedSince(db, userId, r.createdAt)) ? toSuggestion(r) : null;
  },
  get: async (id, userId) => {
    const r = await db.rematchSuggestion.findFirst({ where: { id, userId } });
    return r && { ...toSuggestion(r), status: r.status };
  },
  resolve: (id, outcome, groupId, now) =>
    inTx(db, async (tx) => {
      const [row] = await tx.rematchSuggestion.updateManyAndReturn({
        where: { id, status: 'pending' },
        data: { status: outcome, resolvedAt: now },
        select: { userId: true },
      });
      if (!row) return false;
      await emitResolved(tx, { proposalId: id, userId: row.userId }, outcome, groupId, now);
      return true;
    }),
  withdraw: (userId, now, currentGroupId) =>
    inTx(db, async (tx) => {
      await lockUser(tx, userId);
      await withdrawPending(tx, userId, now, currentGroupId);
    }),
});
