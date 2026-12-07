export const JOB_KINDS = [
  'tick_occurrences',
  'tick_rematch',
  'session_24h',
  'session_15m',
  'reassess',
] as const;
export type JobKind = (typeof JOB_KINDS)[number];
export type TickKind = 'tick_occurrences' | 'tick_rematch';
export type JobStatus = 'pending' | 'done' | 'cancelled' | 'expired';

export interface JobSpec {
  key: string;
  kind: JobKind;
  dueAt: Date;
  payload: Record<string, string>;
  version: number;
  status: 'pending' | 'expired';
}

export interface Job extends JobSpec {
  attempts: number;
}

export type ReminderDuePayload =
  | {
      kind: 'session';
      offset: '24h' | '15m';
      occurrenceId: string;
      groupId: string;
      startsAt: string;
    }
  | { kind: 'reassess'; userId: string; dueAt: string };

const MINUTE = 60_000;
const SESSION_OFFSETS = [
  { kind: 'session_24h', offset: '24h', ms: 24 * 60 * MINUTE },
  { kind: 'session_15m', offset: '15m', ms: 15 * MINUTE },
] as const;

export const isTick = (kind: JobKind): kind is TickKind =>
  kind === 'tick_occurrences' || kind === 'tick_rematch';

export const nextDailyAt = (now: Date, at: string): Date => {
  const [h, m] = at.split(':').map(Number) as [number, number];
  const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m));
  return slot > now ? slot : new Date(slot.getTime() + 24 * 60 * MINUTE);
};

export const sessionJobs = (
  o: { occurrenceId: string; groupId: string; startsAt: Date },
  version: number,
  now: Date,
): JobSpec[] =>
  SESSION_OFFSETS.map(({ kind, offset, ms }) => {
    const dueAt = new Date(o.startsAt.getTime() - ms);
    return {
      key: `session:${offset}:${o.occurrenceId}`,
      kind,
      dueAt,
      payload: {
        occurrenceId: o.occurrenceId,
        groupId: o.groupId,
        startsAt: o.startsAt.toISOString(),
      },
      version,
      status: dueAt <= now ? 'expired' : 'pending',
    };
  });

export const sessionKeys = (occurrenceId: string): Array<{ key: string; kind: JobKind }> =>
  SESSION_OFFSETS.map(({ kind, offset }) => ({ key: `session:${offset}:${occurrenceId}`, kind }));

export const decideUpsert = (
  existing: { version: number; status: JobStatus; dueAt: Date } | null,
  incoming: JobSpec,
): 'insert' | 'update' | 'ignore' => {
  if (!existing) return 'insert';
  if (incoming.version <= existing.version) return 'ignore';
  const sameTime = existing.dueAt.getTime() === incoming.dueAt.getTime();
  return existing.status === 'done' && sameTime ? 'ignore' : 'update';
};

export interface FireOutcome {
  status: 'done' | 'expired';
  event: ReminderDuePayload | TickKind | null;
  rearmAt?: Date;
}

export const fireOutcome = (job: Job, now: Date, at: string): FireOutcome => {
  if (isTick(job.kind)) {
    return { status: 'done', event: job.kind, rearmAt: nextDailyAt(now, at) };
  }
  if (job.kind === 'reassess') {
    return {
      status: 'done',
      event: { kind: 'reassess', userId: job.payload['userId']!, dueAt: job.dueAt.toISOString() },
    };
  }
  const { occurrenceId, groupId, startsAt } = job.payload;
  if (new Date(startsAt!) <= now) return { status: 'expired', event: null };
  return {
    status: 'done',
    event: {
      kind: 'session',
      offset: job.kind === 'session_24h' ? '24h' : '15m',
      occurrenceId: occurrenceId!,
      groupId: groupId!,
      startsAt: startsAt!,
    },
  };
};
