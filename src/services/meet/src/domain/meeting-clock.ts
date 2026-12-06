export const warnAt = (ends: Date, warningMs: number): Date => new Date(ends.getTime() - warningMs);

export const facilitatorDeadline = (since: Date | null, absenceMs: number): Date | null =>
  since && new Date(since.getTime() + absenceMs);

export const isOver = (ends: Date, now: Date): boolean => now.getTime() >= ends.getTime();
