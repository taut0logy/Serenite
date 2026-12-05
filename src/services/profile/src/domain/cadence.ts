const DAY_MS = 24 * 60 * 60 * 1000;

export const reassessDueAt = (completedAt: Date, escalated: boolean): Date =>
  new Date(completedAt.getTime() + (escalated ? 7 : 14) * DAY_MS);
