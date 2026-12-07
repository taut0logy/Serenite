import { randomUUID } from 'node:crypto';
import type { ExportReader } from '../application/ports.js';
import type { MemberFacts } from '../domain/export-shape.js';
import type { Db } from './prisma.js';

type Row = { pid: string } & Record<string, string | null>;

const group = <T extends Row>(rows: T[]): Map<string, T[]> => {
  const by = new Map<string, T[]>();
  for (const r of rows) by.set(r.pid, [...(by.get(r.pid) ?? []), r]);
  return by;
};

export const createExportReader = (db: Db): ExportReader => {
  const query = (sql: string, from: string, to: string): Promise<Row[]> =>
    db.$queryRawUnsafe<Row[]>(sql, from, to);
  return {
    async *consenting(from, to) {
      const members = await db.$queryRawUnsafe<Array<{ pid: string; signup: string }>>(
        `select m.pid, m.signup_day::text as signup from member m
         join consent c using (pid) where c.consented order by m.pid`,
      );
      const assessments = group(
        await query(
          `select a.pid, a.completed_day::text as day, a.band from assessment_fact a
           join consent c using (pid) where c.consented
             and a.completed_day between $1::date and $2::date order by a.completed_day`,
          from,
          to,
        ),
      );
      const memberships = group(
        await query(
          `select f.pid, f.group_id, f.joined_day::text as joined, f.left_day::text as "left",
             f.left_reason, f.placement, f.policy_version from membership_fact f
           join consent c using (pid) where c.consented and f.joined_day <= $2::date
             and (f.left_day is null or f.left_day >= $1::date) order by f.joined_day`,
          from,
          to,
        ),
      );
      const attendance = group(
        await query(
          `select a.pid, a.group_id, a.day::text as day from attendance_fact a
           join consent c using (pid) where c.consented
             and a.day between $1::date and $2::date order by a.day`,
          from,
          to,
        ),
      );
      const rematch = group(
        await query(
          `select r.pid, r.day::text as day, r.outcome from rematch_fact r
           join consent c using (pid) where c.consented
             and r.day between $1::date and $2::date order by r.day`,
          from,
          to,
        ),
      );
      for (const m of members) {
        const facts: MemberFacts = {
          pid: m.pid,
          signupDay: m.signup,
          assessments: (assessments.get(m.pid) ?? []).map((r) => ({
            day: r['day']!,
            band: r['band']!,
          })),
          memberships: (memberships.get(m.pid) ?? []).map((r) => ({
            groupId: r['group_id']!,
            joinedDay: r['joined']!,
            leftDay: r['left'] ?? null,
            leftReason: r['left_reason'] ?? null,
            placement: r['placement']!,
            policyVersion: r['policy_version']!,
          })),
          attendance: (attendance.get(m.pid) ?? []).map((r) => ({
            groupId: r['group_id']!,
            day: r['day']!,
          })),
          rematch: (rematch.get(m.pid) ?? []).map((r) => ({
            day: r['day']!,
            outcome: r['outcome']!,
          })),
        };
        const { assessments: a, memberships: ms, attendance: at, rematch: r } = facts;
        if (a.length + ms.length + at.length + r.length > 0) yield facts;
      }
    },
    async log(entry) {
      await db.$executeRawUnsafe(
        'insert into export_log (id, at, from_day, to_day, members) values ($1, now(), $2::date, $3::date, $4)',
        randomUUID(),
        entry.from,
        entry.to,
        entry.members,
      );
    },
  };
};
