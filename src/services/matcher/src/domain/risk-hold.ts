const DAY_MS = 86_400_000;

export const riskHeld = (
  p: { riskEscalated: boolean; lastEscalatedAt: Date | null },
  now: Date,
  holdDays: number,
): boolean =>
  p.riskEscalated ||
  (p.lastEscalatedAt !== null && now.getTime() - p.lastEscalatedAt.getTime() < holdDays * DAY_MS);
