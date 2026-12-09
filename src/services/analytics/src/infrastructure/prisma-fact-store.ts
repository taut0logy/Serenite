import { enqueue } from '@serenite/service-kit';
import type { FactStore } from '../application/ports.js';
import type { Tx } from './prisma.js';

const PERSON_TABLES = [
  'member',
  'consent',
  'assessment_fact',
  'membership_fact',
  'attendance_fact',
  'rematch_fact',
  'diary_fact',
  'companion_risk_fact',
];

export const createFactStore = (tx: Tx): FactStore => {
  const run = (sql: string, ...args: unknown[]): Promise<void> =>
    tx.$executeRawUnsafe(sql, ...args).then(() => undefined);
  const lock = (pid: string): Promise<number> =>
    tx.$executeRawUnsafe('select pg_advisory_xact_lock(hashtextextended($1, 0))', pid);
  return {
    async isPurged(pid) {
      await lock(pid);
      const rows = await tx.$queryRawUnsafe<unknown[]>(
        'select 1 from purged_user where pid = $1',
        pid,
      );
      return rows.length > 0;
    },
    member: (f) =>
      run(
        'insert into member (pid, signup_day) values ($1, $2::date) on conflict do nothing',
        f.pid,
        f.signupDay,
      ),
    consent: (f) =>
      run(
        `insert into consent (pid, consented, version) values ($1, $2, $3)
         on conflict (pid) do update set consented = excluded.consented, version = excluded.version
         where consent.version < excluded.version`,
        f.pid,
        f.consented,
        f.version,
      ),
    assessment: (f) =>
      run(
        `insert into assessment_fact (a_key, pid, completed_day, band, due_day)
         values ($1, $2, $3::date, $4, $5::date) on conflict do nothing`,
        f.key,
        f.pid,
        f.completedDay,
        f.band,
        f.dueDay,
      ),
    group: (f) =>
      run(
        `insert into group_dim (group_id, status, capacity, version, first_day, closed_day)
         values ($1, $2::text, $3, $4, $5::date, case when $2::text = 'active' then null else $5::date end)
         on conflict (group_id) do update
         set status = excluded.status, capacity = excluded.capacity, version = excluded.version,
           first_day = least(group_dim.first_day, excluded.first_day),
           closed_day = case when excluded.status = 'active' then null
             when group_dim.status = 'active' then $5::date else group_dim.closed_day end
         where group_dim.version < excluded.version`,
        f.groupId,
        f.status,
        f.capacity,
        f.version,
        f.day,
      ),
    membershipJoined: (f) =>
      run(
        `insert into membership_fact (pid, group_id, joined_day, placement, policy_version, version)
         values ($1, $2, $3::date, $4, $5, $6) on conflict do nothing`,
        f.pid,
        f.groupId,
        f.joinedDay,
        f.placement,
        f.policyVersion,
        f.version,
      ),
    async membershipLeft(f) {
      const closed = await tx.$executeRawUnsafe(
        `update membership_fact set left_day = $3::date, left_reason = $4, version = $5
         where ctid = (select ctid from membership_fact
           where pid = $1 and group_id = $2 and left_day is null and joined_day <= $3::date
           order by joined_day desc limit 1)`,
        f.pid,
        f.groupId,
        f.leftDay,
        f.reason,
        f.version,
      );
      if (closed > 0) return true;
      const known = await tx.$queryRawUnsafe<unknown[]>(
        'select 1 from membership_fact where pid = $1 and group_id = $2 limit 1',
        f.pid,
        f.groupId,
      );
      return known.length > 0;
    },
    occurrence: (f) =>
      run(
        `insert into occurrence_dim (occurrence_id, group_id, starts_at, status, version)
         values ($1, $2, $3::timestamptz, $4::occurrence_status, $5)
         on conflict (occurrence_id) do update
         set group_id = excluded.group_id, starts_at = excluded.starts_at, version = excluded.version,
           status = case when occurrence_dim.status in ('held', 'ended')
             then occurrence_dim.status else excluded.status end
         where occurrence_dim.version < excluded.version`,
        f.occurrenceId,
        f.groupId,
        f.startsAt,
        f.status,
        f.version,
      ),
    meeting: (f) =>
      f.phase === 'started'
        ? run(
            `insert into occurrence_dim (occurrence_id, group_id, starts_at, status, started_at, version)
             values ($1, $2, $3::timestamptz, 'held', $3::timestamptz, 0)
             on conflict (occurrence_id) do update set started_at = excluded.started_at,
               status = case when occurrence_dim.status = 'ended' then 'ended'::occurrence_status else 'held'::occurrence_status end`,
            f.occurrenceId,
            f.groupId,
            f.at,
          )
        : run(
            `insert into occurrence_dim (occurrence_id, group_id, starts_at, status, ended_at, version)
             values ($1, $2, $3::timestamptz, 'ended', $3::timestamptz, 0)
             on conflict (occurrence_id) do update set ended_at = excluded.ended_at, status = 'ended'`,
            f.occurrenceId,
            f.groupId,
            f.at,
          ),
    attendance: (f) =>
      run(
        `insert into attendance_fact (pid, occurrence_id, group_id, role, day)
         values ($1, $2, $3, $4, $5::date) on conflict do nothing`,
        f.pid,
        f.occurrenceId,
        f.groupId,
        f.role,
        f.day,
      ),
    rematch: (f) =>
      run(
        `insert into rematch_fact (p_key, pid, outcome, day) values ($1, $2, $3, $4::date)
         on conflict do nothing`,
        f.key,
        f.pid,
        f.outcome,
        f.day,
      ),
    companionRisk: (f) =>
      run(
        `insert into companion_risk_fact (event_id, pid, level, day) values ($1, $2, $3, $4::date)
         on conflict do nothing`,
        f.key,
        f.pid,
        f.level,
        f.day,
      ),
    diaryDay: (f) =>
      run(
        'insert into diary_fact (pid, day) values ($1, $2::date) on conflict do nothing',
        f.pid,
        f.day,
      ),
    async purge(pid, events) {
      await lock(pid);
      for (const table of PERSON_TABLES) await run(`delete from ${table} where pid = $1`, pid);
      const first = await tx.$executeRawUnsafe(
        'insert into purged_user (pid) values ($1) on conflict do nothing',
        pid,
      );
      if (first === 0) return;
      for (const { def, ...args } of events) await enqueue(tx, def, args);
    },
  };
};
