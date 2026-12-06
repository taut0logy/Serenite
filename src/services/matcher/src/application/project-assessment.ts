import { DOMAINS } from '@serenite/assessment-banks';
import type { AssessmentCompleted, EventEnvelope } from '@serenite/contracts';
import { toVector } from '@serenite/matching';
import type { z } from 'zod';
import type { Evaluate, Projections } from './ports.js';

type Completed = EventEnvelope<z.infer<typeof AssessmentCompleted.data>>;

const later = (a: Date | null | undefined, b: Date | null): Date | null =>
  a && b ? (a > b ? a : b) : (a ?? b);

export async function projectAssessment(
  p: Projections,
  event: Completed,
  evaluate: Evaluate,
): Promise<void> {
  const { data } = event;
  await p.lockUser(data.userId);
  if (await p.isPurged(data.userId)) return;
  const current = await p.user(data.userId);
  const completedAt = new Date(data.completedAt);
  const lastEscalatedAt = later(current?.lastEscalatedAt, data.riskEscalated ? completedAt : null);
  if (current && event.aggregateVersion <= current.version) {
    await p.saveUser({ ...current, lastEscalatedAt });
    return;
  }
  const theta = Object.fromEntries(Object.entries(data.thetas).map(([k, v]) => [k, v.theta]));
  const row = {
    userId: data.userId,
    assessmentId: data.assessmentId,
    completedAt,
    vector: toVector(theta, DOMAINS),
    band: data.overallSeverity,
    riskEscalated: data.riskEscalated,
    lastEscalatedAt,
    version: event.aggregateVersion,
  };
  await p.saveUser(row);
  await p.fillPendingBases(row.userId, {
    assessmentId: row.assessmentId,
    vector: row.vector,
    band: row.band,
  });
  await evaluate(row.userId, ['assessment']);
}
