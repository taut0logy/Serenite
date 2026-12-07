import type { AssessmentSummary } from '@serenite/contracts';
import { utcDay } from '../domain/days.js';
import type { Deps, Event } from './ports.js';

export const ingestAssessment = async (
  { store, pseudo }: Deps,
  e: Event<typeof AssessmentSummary>,
) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.assessment({
    key: pseudo.ref('assessment', e.data.assessmentId),
    pid,
    completedDay: utcDay(e.data.completedAt),
    band: e.data.overallSeverity,
    dueDay: utcDay(e.data.reassessDueAt),
  });
};
