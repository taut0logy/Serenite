import { enqueue } from '@serenite/service-kit';
import { GroupError, type PendingEvent, type SupportStore } from '../application/ports.js';
import { inTx, type Db, type Tx } from './prisma.js';
import { lockUser } from './user-lock.js';

const WINDOW = 200;
const RATE = { count: 20, windowMs: 60_000 };

// Events carry the member as subject so the member's purge removes them.
const emit = async (tx: Tx, memberId: string, at: Date, events: PendingEvent[]): Promise<void> => {
  for (const { def, data } of events) {
    await enqueue(tx, def, { subject: memberId, aggregateVersion: at.getTime(), data });
  }
};

const lockActor = async (tx: Tx, userId: string): Promise<void> => {
  await lockUser(tx, userId);
  if (await tx.purgedUser.findUnique({ where: { userId } })) throw new GroupError('auth.forbidden');
};

export const createSupportStore = (db: Db | Tx): SupportStore => ({
  open: ({ id, memberId, assessmentId, at }, events) =>
    inTx(db, async (tx) => {
      await lockUser(tx, memberId);
      if (await tx.purgedUser.findUnique({ where: { userId: memberId } })) return;
      const cur = await tx.supportThread.findUnique({ where: { memberId } });
      if (cur && (cur.status !== 'closed' || at <= cur.openedAt)) return;
      const thread = cur
        ? await tx.supportThread.update({
            where: { id: cur.id },
            data: {
              status: 'open',
              claimedBy: null,
              claimedAt: null,
              closedAt: null,
              assessmentId,
              openedAt: at,
            },
          })
        : await tx.supportThread.create({ data: { id, memberId, assessmentId, openedAt: at } });
      await emit(tx, memberId, at, events(thread));
    }),
  get: (id) => db.supportThread.findUnique({ where: { id } }),
  byMember: (memberId) => db.supportThread.findUnique({ where: { memberId } }),
  queue: async (limit) => {
    const threads = await db.supportThread.findMany({
      where: { status: { in: ['open', 'claimed'] } },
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
  close: async (id, holderId, now) => {
    const [closed] = await db.supportThread.updateManyAndReturn({
      where: { id, status: 'claimed', claimedBy: holderId },
      data: { status: 'closed', closedAt: now },
    });
    if (closed) return closed;
    const cur = await db.supportThread.findUnique({ where: { id } });
    if (!cur) throw new GroupError('support.not_found');
    if (cur.status === 'closed' && cur.claimedBy === holderId) return cur;
    throw new GroupError('support.not_holder');
  },
  post: ({ id, threadId, senderId, text, now, decide }, events) =>
    inTx(db, async (tx) => {
      await lockActor(tx, senderId);
      const locked = await tx.$queryRawUnsafe<unknown[]>(
        'select 1 from support_thread where id = $1::uuid for update',
        threadId,
      );
      if (locked.length === 0) throw new GroupError('support.not_found');
      const thread = await tx.supportThread.findUniqueOrThrow({ where: { id: threadId } });
      decide(thread);
      const since = new Date(now.getTime() - RATE.windowMs);
      const recent = await tx.supportMessage.count({
        where: { threadId, senderId, createdAt: { gt: since } },
      });
      if (recent >= RATE.count) throw new GroupError('support.rate_limited');
      const message = await tx.supportMessage.create({
        data: { id, threadId, senderId, text, createdAt: now },
      });
      await emit(tx, thread.memberId, now, events(thread, message));
      return message;
    }),
});
