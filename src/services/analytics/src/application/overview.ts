import { MIN_CELL } from '../domain/suppression.js';
import type { OverviewReader } from './dlq-ports.js';

const cell = (n: number): number | null => (n < MIN_CELL ? null : n);

export const overview = async (reader: OverviewReader, weeks: number) =>
  (await reader.weekly(weeks)).map((w) => ({
    week: w.week,
    signUps: cell(w.signUps),
    assessments: cell(w.assessments),
    activeGroups: cell(w.activeGroups),
    attendance: cell(w.attendance),
    diaryWriters: cell(w.diaryWriters),
    companionRisk: {
      concerned: cell(w.risk[0]),
      urgent: cell(w.risk[1]),
      emergency: cell(w.risk[2]),
    },
  }));
