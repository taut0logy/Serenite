import type { Announcement, AnnouncementStore } from '../application/announcement-ports.js';
import type { Audience } from '../domain/announcement.js';
import type { Announcement as Row } from '../generated/prisma/client.js';
import { emitEvents } from './emit-events.js';
import { createInboxStore, createTargetDirectory } from './prisma-inbox-store.js';
import type { Db, Tx } from './prisma.js';

const view = (r: Row): Announcement => ({
  id: r.id,
  title: r.title as Announcement['title'],
  body: r.body as Announcement['body'],
  audience: r.audience as Audience,
  channels: r.channels as Announcement['channels'],
  service: r.service,
  sendAt: r.sendAt,
  sentAt: r.sentAt,
  cancelledAt: r.cancelledAt,
  createdBy: r.createdBy,
  createdAt: r.createdAt,
});

const LEASE_MS = 5 * 60_000;
const CREATE_LOCK = 'announcement_create';

const audienceIds = async (db: Pick<Tx, 'recipient' | '$queryRaw'>, a: Audience) => {
  if (a === 'members') {
    const rows = await db.$queryRaw<Array<{ user_id: string }>>`
      select distinct r.user_id from recipient r
      join group_member gm on gm.user_id = r.user_id
      where gm.role = 'member' and gm.active and not r.suspended
        and not exists (
          select 1 from group_state gs where gs.group_id = gm.group_id and gs.status = 'archived')`;
    return rows.map((r) => r.user_id);
  }
  const rows = await db.recipient.findMany({
    where: { suspended: false, ...(a !== 'everyone' && { roles: { has: a.slice(0, -1) } }) },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
};

export const createAnnouncementStore = (db: Db): AnnouncementStore => ({
  async list(limit) {
    const rows = await db.announcement.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map(view);
  },
  async audienceCount(audience) {
    return (await audienceIds(db, audience)).length;
  },
  async claim(id, now) {
    const lease = new Date(now.getTime() - LEASE_MS);
    const claimed = await db.$executeRaw`update announcement set claimed_at = ${now}
      where id = ${id}::uuid and sent_at is null and cancelled_at is null and send_at <= ${now}
        and (claimed_at is null or claimed_at < ${lease})`;
    if (claimed === 0) return null;
    const row = await db.announcement.findUnique({ where: { id } });
    return row && view(row);
  },
  audience: (a) => audienceIds(db, a),
  async dueIds(now) {
    const rows = await db.announcement.findMany({
      where: { sentAt: null, cancelledAt: null, sendAt: { lte: now } },
      orderBy: { sendAt: 'asc' },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  },
  tx: (work) =>
    db.$transaction((tx) =>
      work({
        async createdSince(since) {
          await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${CREATE_LOCK}))`;
          return tx.announcement.count({ where: { createdAt: { gte: since } } });
        },
        async insert(a) {
          return view(
            await tx.announcement.create({
              data: { ...a, title: { ...a.title }, body: { ...a.body } },
            }),
          );
        },
        async lock(id) {
          await tx.$queryRaw`select id from announcement where id = ${id}::uuid for update`;
          const row = await tx.announcement.findUnique({ where: { id } });
          return row && view(row);
        },
        async cancel(id, at) {
          await tx.announcement.update({ where: { id }, data: { cancelledAt: at } });
        },
        async markSent(id, at) {
          await tx.announcement.update({ where: { id }, data: { sentAt: at } });
        },
        inbox: createInboxStore(tx),
        targets: createTargetDirectory(tx),
        emit: (events) => emitEvents(tx, events),
      }),
    ),
});
