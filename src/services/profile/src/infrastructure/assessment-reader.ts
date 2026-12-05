import type { AssessmentReader } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createAssessmentReader = (db: Db): AssessmentReader => ({
  async page(userId, limit, before) {
    const rows = await db.assessment.findMany({
      where: { userId, ...(before !== undefined && { seq: { lt: before } }) },
      orderBy: { seq: 'desc' },
      take: limit,
    });
    return rows.map((r) => ({
      seq: r.seq,
      id: r.id,
      completedAt: r.completedAt,
      overallSeverity: r.overallSeverity,
      riskFlag: r.riskFlag,
      riskEscalated: r.riskEscalated,
      thetas: r.thetas as Record<string, { theta: number; se: number }>,
      qualityFlagged: r.qualityFlagged,
      traumaExposed: r.traumaExposed,
      priorities: r.priorities as string[],
    }));
  },
});
