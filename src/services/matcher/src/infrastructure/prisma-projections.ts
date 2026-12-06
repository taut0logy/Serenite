import type {
  GroupProfileRow,
  Projections,
  RecommendationSource,
  UserProfileRow,
} from '../application/ports.js';
import { Prisma } from '../generated/prisma/client.js';
import type { Db, Tx } from './prisma.js';
import { lockGroup, lockUser } from './user-lock.js';

const vec = (v: unknown): number[] => v as number[];

const toUser = (r: {
  userId: string;
  assessmentId: string;
  completedAt: Date;
  vector: unknown;
  band: string;
  riskEscalated: boolean;
  lastEscalatedAt: Date | null;
  version: number;
}): UserProfileRow => ({ ...r, vector: vec(r.vector) });

const toGroup = (r: Omit<GroupProfileRow, 'seed'> & { seed: unknown }): GroupProfileRow => ({
  ...r,
  seed: vec(r.seed),
});

export const createProjections = (tx: Tx): Projections => ({
  lockUser: async (userId) => void (await lockUser(tx, userId)),
  lockGroup: async (groupId) => void (await lockGroup(tx, groupId)),
  isPurged: async (userId) => (await tx.purgedUser.findUnique({ where: { userId } })) !== null,
  async user(userId) {
    const r = await tx.userProfile.findUnique({ where: { userId } });
    return r && toUser(r);
  },
  async saveUser(row) {
    const { userId, ...data } = row;
    await tx.userProfile.upsert({ where: { userId }, create: row, update: data });
  },
  async fillPendingBases(userId, basis) {
    await tx.membership.updateMany({
      where: { userId, active: true, basisBand: null },
      data: {
        basisAssessmentId: basis.assessmentId,
        basisVector: basis.vector,
        basisBand: basis.band,
      },
    });
  },
  async group(groupId) {
    const r = await tx.groupProfile.findUnique({ where: { groupId } });
    return r && toGroup(r);
  },
  async saveGroup(row) {
    const { groupId, ...data } = row;
    await tx.groupProfile.upsert({ where: { groupId }, create: row, update: data });
  },
  async membership(groupId, userId) {
    const r = await tx.membership.findUnique({ where: { groupId_userId: { groupId, userId } } });
    if (!r) return null;
    const { basisVector, basisBand, version, ...rest } = r;
    return {
      ...rest,
      version: Number(version),
      basis:
        basisVector && basisBand && r.basisAssessmentId
          ? { assessmentId: r.basisAssessmentId, vector: vec(basisVector), band: basisBand }
          : null,
    };
  },
  async saveMembership(row) {
    const { basis, ...rest } = row;
    const data = {
      ...rest,
      version: BigInt(row.version),
      basisAssessmentId: basis?.assessmentId ?? row.basisAssessmentId,
      basisVector: basis ? basis.vector : Prisma.DbNull,
      basisBand: basis?.band ?? null,
    };
    await tx.membership.upsert({
      where: { groupId_userId: { groupId: row.groupId, userId: row.userId } },
      create: data,
      update: data,
    });
  },
  activeCount: (groupId) => tx.membership.count({ where: { groupId, active: true } }),
  async activeMembers(groupId) {
    const rows = await tx.membership.findMany({
      where: { groupId, active: true },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  },
  async markReachedFloor(groupId) {
    await tx.groupProfile.updateMany({ where: { groupId }, data: { reachedFloor: true } });
  },
});

export const createRecommendationSource = (db: Db | Tx): RecommendationSource => ({
  async user(userId) {
    const r = await db.userProfile.findUnique({ where: { userId } });
    return r && toUser(r);
  },
  async activeGroupIds(userId) {
    const rows = await db.membership.findMany({
      where: { userId, active: true },
      select: { groupId: true },
    });
    return rows.map((r) => r.groupId);
  },
  async activeGroups() {
    const [groups, members] = await Promise.all([
      db.groupProfile.findMany({ where: { status: 'active' } }),
      db.membership.findMany({ where: { active: true }, select: { groupId: true, userId: true } }),
    ]);
    const users = await db.userProfile.findMany({
      where: { userId: { in: members.map((m) => m.userId) } },
      select: { userId: true, vector: true },
    });
    const vectors = new Map(users.map((u) => [u.userId, vec(u.vector)]));
    return groups.map((g) => {
      const mine = members.filter((m) => m.groupId === g.groupId);
      return {
        group: toGroup(g),
        memberCount: mine.length,
        memberVectors: mine.flatMap((m) => {
          const v = vectors.get(m.userId);
          return v ? [v] : [];
        }),
      };
    });
  },
});
