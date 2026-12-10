import { enqueue } from '@serenite/service-kit';
import {
  GroupError,
  type PendingEvent,
  type SupportStore,
  type SupportThread,
} from '../application/ports.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

const WINDOW = 200;
const RATE = { count: 20, windowMs: 60_000 };

// The subject is the member so a purge removes the events.
const emit = async (tx: Tx, memberId: string, at: Date, events: PendingEvent[]): Promise<void> => {
  const aggregateVersion = Math.max(at.getTime(), Date.now());
  for (const { def, data } of events) {
    await enqueue(tx, def, { subject: memberId, aggregateVersion, data });
  }
};

const reopen = (openedAt: Date) => ({
  status: 'open' as const,
  claimedBy: null,
  claimedAt: null,
  closedAt: null,
  openedAt,
});

export async function releaseHeld(
  tx: Tx,
  userId: string,
  now: Date,
  events: (thread: SupportThread) => PendingEvent[],
): Promise<void> {
  const released = await tx.supportThread.updateManyAndReturn({
    where: { claimedBy: userId, status: 'claimed' },
    data: { status: 'open', claimedBy: null, claimedAt: null },
  });
  for (const t of released) await emit(tx, t.memberId, now, events(t));
}

const lockActor = async (tx: Tx, userId: string): Promise<void> => {
  await lockUser(tx, userId);
  if (await tx.purgedUser.findUnique({ where: { userId } })) throw new GroupError('auth.forbidden');
};

export const createSupportStore = (db: Db | Tx): SupportStore => ({
  open: ({ id, memberId, assessmentId, reason, level, at }, events) =>
    inTx(db, async (tx) => {
      await lockUser(tx, memberId);
      if (await tx.purgedUser.findUnique({ where: { userId: memberId } })) return;
      const cur = await tx.supportThread.findUnique({ where: { memberId } });
      if (cur && at <= cur.lastEscalatedAt) return;
      if (cur && cur.status !== 'closed') {
        const held = await tx.supportThread.update({
          where: { id: cur.id },
          data: {
            lastEscalatedAt: at,
            ...(reason === 'assessment'
              ? { assessmentId }
              : { level: Math.max(level ?? 0, cur.level ?? 0) }),
          },
        });
        await emit(tx, memberId, at, events(held));
        return;
      }
      const thread = cur
        ? await tx.supportThread.update({
            where: { id: cur.id },
            data: { ...reopen(at), assessmentId, reason, level, lastEscalatedAt: at },
          })
        : await tx.supportThread.create({
            data: { id, memberId, assessmentId, reason, level, openedAt: at, lastEscalatedAt: at },
          });
      await emit(tx, memberId, at, events(thread));
    }),
  get: (id) => db.supportThread.findUnique({ where: { id } }),
  byMember: (memberId) => db.supportThread.findUnique({ where: { memberId } }),
  queue: async (limit, after) => {
    const past = (status: 'open' | 'claimed') => [
      { status, openedAt: { gt: after!.openedAt } },
      { status, openedAt: after!.openedAt, id: { gt: after!.id } },
    ];
    const threads = await db.supportThread.findMany({
      where: after
        ? {
            OR:
              after.status === 'open' ? [...past('open'), { status: 'claimed' }] : past('claimed'),
          }
        : { status: { in: ['open', 'claimed'] } },
      orderBy: [{ status: 'asc' }, { openedAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    const stats = new Map(
      (
        await db.supportMessage.groupBy({
          by: ['threadId'],
          where: { threadId: { in: threads.map((t) => t.id) } },
          _count: true,
          _max: { createdAt: true },
        })
      ).map((s) => [s.threadId, s]),
    );
    return threads.map((t) => ({
      ...t,
      messageCount: stats.get(t.id)?._count ?? 0,
      lastMessageAt: stats.get(t.id)?._max.createdAt ?? null,
    }));
  },
  messages: async (threadId, after) => {
    const anchor = after
      ? await db.supportMessage.findFirst({ where: { id: after, threadId } })
      : null;
    if (!anchor) {
      const latest = await db.supportMessage.findMany({
        where: { threadId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: WINDOW,
      });
      return latest.reverse();
    }
    return db.supportMessage.findMany({
      where: {
        threadId,
        OR: [
          { createdAt: { gt: anchor.createdAt } },
          { createdAt: anchor.createdAt, id: { gt: anchor.id } },
        ],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: WINDOW,
    });
  },
  lastResponderMessageAt: async (t) =>
    (
      await db.supportMessage.aggregate({
        _max: { createdAt: true },
        where: { threadId: t.id, OR: [{ senderId: null }, { senderId: { not: t.memberId } }] },
      })
    )._max.createdAt,
  claim: (id, responderId, now, events) =>
    inTx(db, async (tx) => {
      await lockActor(tx, responderId);
      const [thread] = await tx.supportThread.updateManyAndReturn({
        where: { id, status: 'open' },
        data: { status: 'claimed', claimedBy: responderId, claimedAt: now },
      });
      if (!thread) {
        const known = (await tx.supportThread.count({ where: { id } })) > 0;
        throw new GroupError(known ? 'support.already_claimed' : 'support.not_found');
      }
      await emit(tx, thread.memberId, now, events(thread));
      return thread;
    }),
  close: (id, holderId, now, events, closedEvents) =>
    inTx(db, async (tx) => {
      const [closed] = await tx.supportThread.updateManyAndReturn({
        where: { id, status: 'claimed', claimedBy: holderId },
        data: { status: 'closed', closedAt: now },
      });
      if (closed) {
        if (!closed.claimedAt || closed.lastEscalatedAt <= closed.claimedAt) {
          await emit(tx, closed.memberId, now, closedEvents(closed));
          return closed;
        }
        const reopened = await tx.supportThread.update({
          where: { id },
          data: reopen(closed.lastEscalatedAt),
        });
        await emit(tx, reopened.memberId, now, events(reopened));
        return reopened;
      }
      const cur = await tx.supportThread.findUnique({ where: { id } });
      if (!cur) throw new GroupError('support.not_found');
      if (cur.status === 'closed' && cur.claimedBy === holderId) return cur;
      throw new GroupError('support.not_holder');
    }),
  release: (id, actorId, admin, now, events) =>
    inTx(db, async (tx) => {
      const [released] = await tx.supportThread.updateManyAndReturn({
        where: { id, status: 'claimed', ...(admin ? {} : { claimedBy: actorId }) },
        data: { status: 'open', claimedBy: null, claimedAt: null },
      });
      if (released) {
        await emit(tx, released.memberId, now, events(released));
        return released;
      }
      const cur = await tx.supportThread.findUnique({ where: { id } });
      if (!cur) throw new GroupError('support.not_found');
      throw new GroupError(cur.status === 'claimed' ? 'support.not_holder' : 'support.not_claimed');
    }),
  assign: (id, responderId, now, events) =>
    inTx(db, async (tx) => {
      await lockActor(tx, responderId);
      const dir = await tx.userDirectory.findUnique({
        where: { userId: responderId },
        select: { roles: true, suspended: true },
      });
      if (dir?.suspended || !dir?.roles.some((r) => r === 'responder' || r === 'admin')) {
        throw new GroupError('support.not_a_responder');
      }
      await tx.$queryRawUnsafe('select 1 from support_thread where id = $1::uuid for update', id);
      const before = await tx.supportThread.findUnique({ where: { id } });
      const [thread] = await tx.supportThread.updateManyAndReturn({
        where: { id, status: { in: ['open', 'claimed'] }, NOT: { memberId: responderId } },
        data: { status: 'claimed', claimedBy: responderId, claimedAt: now },
      });
      if (!thread) {
        const cur = await tx.supportThread.findUnique({ where: { id } });
        if (!cur) throw new GroupError('support.not_found');
        throw new GroupError(
          cur.memberId === responderId ? 'support.own_thread' : 'support.closed',
        );
      }
      const released = before?.status === 'claimed' && before.claimedBy !== responderId;
      await emit(tx, thread.memberId, now, events(thread, released));
      return thread;
    }),
  health: async (limit) => ({
    threads: await db.supportThread.findMany({
      where: { status: { in: ['open', 'claimed'] } },
      orderBy: [{ openedAt: 'asc' }, { id: 'asc' }],
      take: limit,
    }),
    unassigned: await db.supportThread.count({ where: { status: 'open' } }),
  }),
  releaseHeldBy: (userId, now, events) =>
    inTx(db, async (tx) => {
      await lockUser(tx, userId);
      await releaseHeld(tx, userId, now, events);
    }),
  post: ({ id, threadId, senderId, text, clock, decide }, events) =>
    inTx(db, async (tx) => {
      await lockActor(tx, senderId);
      const locked = await tx.$queryRawUnsafe<unknown[]>(
        'select 1 from support_thread where id = $1::uuid for update',
        threadId,
      );
      if (locked.length === 0) throw new GroupError('support.not_found');
      const thread = await tx.supportThread.findUniqueOrThrow({ where: { id: threadId } });
      decide(thread);
      const now = clock();
      const last = (
        await tx.supportMessage.aggregate({ _max: { createdAt: true }, where: { threadId } })
      )._max.createdAt;
      const createdAt = new Date(Math.max(now.getTime(), last ? last.getTime() + 1 : 0));
      const since = new Date(now.getTime() - RATE.windowMs);
      const recent = await tx.supportMessage.count({
        where: { threadId, senderId, createdAt: { gt: since } },
      });
      if (recent >= RATE.count) throw new GroupError('support.rate_limited');
      const message = await tx.supportMessage.create({
        data: { id, threadId, senderId, text, createdAt },
      });
      await emit(tx, thread.memberId, createdAt, events(thread, message));
      return message;
    }),
});
