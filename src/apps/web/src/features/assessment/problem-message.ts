const ALREADY_DONE = ['assessment.already_submitted', 'idempotency.in_progress'];

export const isAlreadySubmitted = (error: unknown): boolean =>
  ALREADY_DONE.includes(String((error as { code?: unknown } | null)?.code));
