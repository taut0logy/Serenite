// Each user is evaluated in its own transaction, so a redelivered tick only repeats idempotent work.
export async function rematchTick(deps: {
  users: () => Promise<string[]>;
  evaluateOne: (userId: string) => Promise<void>;
}): Promise<void> {
  for (const userId of (await deps.users()).toSorted()) await deps.evaluateOne(userId);
}
