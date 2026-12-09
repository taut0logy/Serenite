import { enqueue } from '@serenite/service-kit';
import { sessionRevoked } from '../application/account-events.js';
import type { AdminUser, AdminUsers, Clock, EventPublisher } from '../application/ports.js';
import { parseRoles } from './../domain/roles.js';
import type { UserFilter } from '../domain/admin-users.js';
import type { Prisma } from '../generated/prisma/client.js';
import { recordAudit } from './prisma-audit-store.js';
import type { Db, Tx } from './prisma.js';

const LOCK_KEY = 'auth.admin-users';

const hasRole = (role: string): Prisma.UserWhereInput => ({
  OR: [
    { role },
    { role: { startsWith: `${role},` } },
    { role: { endsWith: `,${role}` } },
    { role: { contains: `,${role},` } },
  ],
});

const suspendedAt = (now: Date): Prisma.UserWhereInput => ({
  banned: true,
  OR: [{ banExpires: null }, { banExpires: { gt: now } }],
});

type Row = Prisma.UserGetPayload<object>;

const toUser = (u: Row, lastSignInAt: Date | null): AdminUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  emailVerified: u.emailVerified,
  createdAt: u.createdAt,
  roles: parseRoles(u.role),
  banned: u.banned,
  banExpires: u.banExpires,
  lastSignInAt,
});

const lastSignIns = async (db: Tx, ids: string[]): Promise<Map<string, Date | null>> => {
  const rows = await db.session.groupBy({
    by: ['userId'],
    where: { userId: { in: ids } },
    _max: { createdAt: true },
  });
  return new Map(rows.map((r) => [r.userId, r._max.createdAt]));
};

export const activeAdminCount = (db: Tx, now: Date): Promise<number> =>
  db.user.count({ where: { AND: [hasRole('admin'), { NOT: suspendedAt(now) }] } });

export const createAdminUsers = (db: Db, clock: Clock): AdminUsers => ({
  async list(filter: UserFilter, now, limit, after) {
    const and: Prisma.UserWhereInput[] = [];
    if (filter.q) {
      and.push({
        OR: [
          { email: { contains: filter.q, mode: 'insensitive' } },
          { name: { contains: filter.q, mode: 'insensitive' } },
        ],
      });
    }
    if (filter.role) and.push(hasRole(filter.role));
    if (filter.status === 'suspended') and.push(suspendedAt(now));
    if (filter.status === 'active') and.push({ NOT: suspendedAt(now) });
    if (after) {
      const at = new Date(after.createdAt);
      and.push({ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: after.id } }] });
    }
    const rows = await db.user.findMany({
      where: { AND: and },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    const seen = await lastSignIns(
      db,
      rows.map((r) => r.id),
    );
    return rows.map((r) => toUser(r, seen.get(r.id) ?? null));
  },
  async byEmail(email) {
    const row = await db.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    return row && toUser(row, null);
  },
  async expiredBans(now, limit) {
    const rows = await db.user.findMany({
      where: { banned: true, banExpires: { lte: now } },
      select: { id: true },
      take: limit,
    });
    return rows.map((r) => r.id);
  },
  async find(id) {
    const row = await db.user.findUnique({ where: { id } });
    if (!row) return null;
    const sessions = await db.session.findMany({
      where: { userId: id },
      orderBy: { updatedAt: 'desc' },
    });
    const seen = await lastSignIns(db, [id]);
    return {
      ...toUser(row, seen.get(id) ?? null),
      sessions: sessions.map((s) => ({
        id: s.id,
        device: s.userAgent?.slice(0, 200) ?? null,
        lastSeenAt: s.updatedAt,
      })),
    };
  },
  transaction: (fn) =>
    db.$transaction(async (tx) => {
      const events: EventPublisher = {
        publish: async (def, args) => {
          await enqueue(tx, def, { aggregateVersion: 1, ...args });
        },
      };
      return fn({
        events,
        lockAdmins: async () => {
          await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${LOCK_KEY}))`;
        },
        async user(id) {
          const row = await tx.user.findUnique({ where: { id } });
          return row && toUser(row, null);
        },
        activeAdmins: (now) => activeAdminCount(tx, now),
        setRoles: async (id, roles) => {
          await tx.user.update({ where: { id }, data: { role: roles.join(',') } });
        },
        ban: async (id, reason, until) => {
          await tx.user.update({
            where: { id },
            data: { banned: true, banReason: reason, banExpires: until },
          });
        },
        unban: async (id) => {
          await tx.user.update({
            where: { id },
            data: { banned: false, banReason: null, banExpires: null },
          });
        },
        async revokeSessions(id) {
          const sessions = await tx.session.findMany({
            where: { userId: id },
            select: { id: true },
          });
          for (const s of sessions) await sessionRevoked(events, clock, s.id);
          await tx.session.deleteMany({ where: { userId: id } });
        },
        resetTwoFactor: async (id) => {
          await tx.twoFactor.deleteMany({ where: { userId: id } });
          await tx.user.update({ where: { id }, data: { twoFactorEnabled: false } });
          await tx.verification.deleteMany({
            where: { value: id, identifier: { startsWith: 'trust-device-' } },
          });
        },
        deleteUser: async (id) => {
          await tx.user.delete({ where: { id } });
        },
        audit: (entry) => recordAudit(tx, entry),
      });
    }),
});
