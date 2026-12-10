import { MIN_CELL } from '../domain/suppression.js';
import type { OverviewReader } from './dlq-ports.js';

const cell = (n: number | null): number | null => (n === null || n < MIN_CELL ? null : n);

// A family is shown whole or not at all, as report.weekly does, so one hidden level cannot be rebuilt.
const family = (cells: Array<number | null>): Array<number | null> =>
  cells.every((n) => n !== null && n >= MIN_CELL) ? cells : cells.map(() => null);

export const overview = async (reader: OverviewReader, weeks: number) =>
  (await reader.weekly(weeks)).map((w) => {
    const [concerned = null, urgent = null, emergency = null] = family(w.risk);
    return {
      week: w.week,
      signUps: cell(w.signUps),
      assessments: cell(w.assessments),
      activeGroups: cell(w.activeGroups),
      attendance: cell(w.attendance),
      diaryWriters: cell(w.diaryWriters),
      companionRisk: { concerned, urgent, emergency },
    };
  });
