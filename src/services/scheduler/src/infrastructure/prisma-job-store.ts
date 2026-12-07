import { enqueue } from '@serenite/service-kit';
import type { JobStore } from '../application/ports.js';
import { decideUpsert, JOB_KINDS, type Job, type JobSpec } from '../domain/job-plan.js';
import type { Db } from './prisma.js';

interface Row {
  key: string;
  kind: Job['kind'];
  due_at: Date;
  payload: Job['payload'];
  status: Job['status'];
  version: bigint;
  attempts: number;
}

const toJob = (r: Row): Job => ({
  key: r.key,
  kind: r.kind,
  dueAt: r.due_at,
  payload: r.payload,
  status: r.status === 'expired' ? 'expired' : 'pending',
  version: Number(r.version),
  attempts: r.attempts,
});

const COLUMNS = 'key, kind, due_at, payload, status, version, attempts';

export const createJobStore = (db: Db): JobStore => {
  const upsert = async (spec: JobSpec): Promise<'insert' | 'update' | 'ignore'> =>
    db.$transaction(async (tx) => {
      const [existing] = await tx.$queryRawUnsafe<
        Array<{ version: bigint; status: Job['status'] }>
      >('select version, status from job where key = $1 for update', spec.key);
      const decision = decideUpsert(
        existing ? { ...existing, version: Number(existing.version) } : null,
        spec,
      );
      if (decision === 'ignore') return decision;
      const args = [
        spec.key,
        spec.kind,
        spec.dueAt,
        JSON.stringify(spec.payload),
        spec.status,
        spec.version,
      ];
      if (decision === 'update') {
        await tx.$executeRawUnsafe(
          `update job set kind = $2::job_kind, due_at = $3, payload = $4::jsonb,
           status = $5::job_status, version = $6, attempts = 0, updated_at = now() where key = $1`,
          ...args,
        );
        return decision;
      }
      const inserted = await tx.$executeRawUnsafe(
        `insert into job (key, kind, due_at, payload, status, version)
         values ($1, $2::job_kind, $3, $4::jsonb, $5::job_status, $6) on conflict (key) do nothing`,
        ...args,
      );
      return inserted === 0 ? 'ignore' : decision;
    });

  return {
    upsert,
    cancel: (keys, version) =>
      db.$executeRawUnsafe(
        `update job set status = 'cancelled', version = $2, updated_at = now()
         where key = any($1::text[]) and version < $2 and status <> 'cancelled'`,
        keys,
        version,
      ),
    claimDue: (now, fire) =>
      db.$transaction(async (tx) => {
        const [row] = await tx.$queryRawUnsafe<Row[]>(
          `select ${COLUMNS} from job where status = 'pending' and due_at <= $1
           order by due_at limit 1 for update skip locked`,
          now,
        );
        if (!row) return false;
        const job = toJob(row);
        const { status, event, rearmAt } = fire(job);
        if (event) {
          const { def, ...args } = event;
          await enqueue(tx, def, args);
        }
        await tx.$executeRawUnsafe(
          `update job set status = $2::job_status, due_at = coalesce($3, due_at),
           attempts = attempts + 1, updated_at = now() where key = $1`,
          job.key,
          rearmAt ? 'pending' : status,
          rearmAt ?? null,
        );
        return true;
      }),
    deleteUser: (userId, events) =>
      db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('delete from job where key = $1', `reassess:${userId}`);
        for (const { def, ...args } of events) await enqueue(tx, def, args);
      }),
    async summary(now) {
      const rows = await db.$queryRawUnsafe<
        Array<{ kind: Job['kind']; pending: bigint; overdue: bigint }>
      >(
        `select kind, count(*) as pending, count(*) filter (where due_at <= $1) as overdue
         from job where status = 'pending' group by kind`,
        now,
      );
      return Object.fromEntries(
        JOB_KINDS.map((kind) => {
          const r = rows.find((x) => x.kind === kind);
          return [kind, { pending: Number(r?.pending ?? 0), overdue: Number(r?.overdue ?? 0) }];
        }),
      ) as Awaited<ReturnType<JobStore['summary']>>;
    },
  };
};
