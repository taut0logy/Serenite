import type { AssessmentReader } from '../application/ports.js';
import type { Assessment } from '../generated/prisma/client.js';
import type { Db } from './prisma.js';

const toRow = (r: Assessment) => ({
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
});

export const createAssessmentReader = (db: Db): AssessmentReader => ({
  async page(userId, limit, before) {
    const rows = await db.assessment.findMany({
      where: { userId, ...(before !== undefined && { seq: { lt: before } }) },
      orderBy: { seq: 'desc' },
      take: limit,
    });
    return rows.map(toRow);
  },
  async latestPerInstrument(userId) {
    const rows = await db.assessment.findMany({
      where: { userId },
      distinct: ['parameterSetId'],
      orderBy: [{ parameterSetId: 'asc' }, { seq: 'desc' }],
    });
    return rows.sort((a, b) => b.seq - a.seq).map(toRow);
  },
  async bands(userId) {
    const rows = await db.assessment.findMany({
      where: { userId },
      orderBy: { seq: 'desc' },
      select: { completedAt: true, parameterSetId: true, overallSeverity: true },
    });
    return rows.map((r) => ({
      completedAt: r.completedAt,
      instrument: r.parameterSetId,
      band: r.overallSeverity,
    }));
  },
});
