const ALREADY_DONE = ['assessment.already_submitted', 'idempotency.in_progress'];

export const isAlreadySubmitted = (error: unknown): boolean =>
  ALREADY_DONE.includes(String((error as { code?: unknown } | null)?.code));

// A rejected body (422) cannot succeed on retry, so the next attempt rebuilds it with a new key.
export const rejectsBody = (error: unknown): boolean =>
  (error as { status?: unknown } | null)?.status === 422;

// Start-over discards the draft, so only a rejected body with no risk disclosure offers it.
export const canStartOver = (error: unknown, riskDetected: boolean): boolean =>
  rejectsBody(error) && !riskDetected;
