import { enqueue } from '@serenite/service-kit';
import type { AssessmentStore, EligibilitySource } from '../application/ports.js';
import type { Band } from '@serenite/assessment-banks';
import type { Db } from './prisma.js';

export function createAssessmentStore(db: Db): AssessmentStore {
  return {
    save: (a, events) =>
      db.$transaction(async (tx) => {
        // One lock per user serialises seq, sitting and draft writes.
        await tx.$executeRawUnsafe(
          `select pg_advisory_xact_lock(hashtextextended('profile:' || $1, 0))`,
          a.userId,
        );
        const dup = await tx.assessment.findUnique({
          where: { userId_sittingId: { userId: a.userId, sittingId: a.sittingId } },
          select: { id: true },
        });
        if (dup) return false;
        const last = await tx.assessment.aggregate({
          where: { userId: a.userId },
          _max: { seq: true },
        });
        const seq = (last._max.seq ?? 0) + 1;
        await tx.assessment.create({
          data: {
            id: a.id,
            userId: a.userId,
            sittingId: a.sittingId,
            seq,
            parameterSetId: a.parameterSetId,
            completedAt: a.completedAt,
            thetas: a.thetas,
            phq9Raw: a.anchors.phq9Raw,
            gad7Raw: a.anchors.gad7Raw,
            pcptsd5Raw: a.anchors.pcptsd5Raw,
            phq9Item9: a.anchors.phq9Item9,
            overallSeverity: a.overallSeverity,
            riskFlag: a.riskFlag,
            riskEscalated: a.riskEscalated,
            traumaExposed: a.traumaExposed,
            priorities: a.priorities,
            qualityFlagged: a.qualityFlagged,
            responses: a.responses,
          },
        });
        await tx.assessmentDraft.deleteMany({ where: { userId: a.userId } });
        for (const { def, data } of events) {
          await enqueue(tx, def, { subject: a.userId, aggregateVersion: seq, data });
        }
        return true;
      }),
  };
}

export function createEligibilitySource(db: Db): EligibilitySource {
  return {
    async find(userId) {
      const [latest, escalated] = await Promise.all([
        db.assessment.findFirst({ where: { userId }, orderBy: { seq: 'desc' } }),
        db.assessment.findFirst({
          where: { userId, riskEscalated: true },
          orderBy: { completedAt: 'desc' },
          select: { completedAt: true },
        }),
      ]);
      if (!latest) return null;
      return {
        latest: {
          id: latest.id,
          userId,
          overallSeverity: latest.overallSeverity as Band,
          riskEscalated: latest.riskEscalated,
          completedAt: latest.completedAt,
        },
        lastEscalatedAt: escalated?.completedAt ?? null,
      };
    },
  };
}
