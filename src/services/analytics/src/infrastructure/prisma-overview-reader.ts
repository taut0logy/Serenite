import type { OverviewReader } from '../application/dlq-ports.js';
import type { Db } from './prisma.js';

interface Row {
  week: string;
  sign_ups: bigint | null;
  assessments: bigint | null;
  active_groups: bigint | null;
  attendance: bigint | null;
  diary_writers: bigint;
  risk1: bigint | null;
  risk2: bigint | null;
  risk3: bigint | null;
}

// Completed weeks only, read through report.weekly so its family suppression applies.
const SQL = `
with wk as (
  select to_char(d, 'IYYY-"W"IW') as week, d::date as start
  from generate_series(date_trunc('week', now())::date - $1::int * 7,
    date_trunc('week', now())::date - 7, '7 days') d
)
select wk.week,
  max(w.value) filter (where w.metric = 'signups') as sign_ups,
  sum(w.value) filter (where w.metric = 'assessments') as assessments,
  max(w.value) filter (where w.metric = 'group_fill' and w.dim = 'groups') as active_groups,
  max(w.value) filter (where w.metric = 'attendance' and w.dim = 'attended') as attendance,
  max(w.value) filter (where w.metric = 'companion_risk' and w.dim = '1') as risk1,
  max(w.value) filter (where w.metric = 'companion_risk' and w.dim = '2') as risk2,
  max(w.value) filter (where w.metric = 'companion_risk' and w.dim = '3') as risk3,
  (select count(distinct f.pid) from diary_fact f
    where f.day >= wk.start and f.day < wk.start + 7) as diary_writers
from wk left join report.weekly w on w.week = wk.week
group by wk.week, wk.start order by wk.week`;

const num = (v: bigint | null): number | null => (v === null ? null : Number(v));

export const createOverviewReader = (db: Db): OverviewReader => ({
  async weekly(weeks) {
    const rows = await db.$queryRawUnsafe<Row[]>(SQL, weeks);
    return rows.map((r) => ({
      week: r.week,
      signUps: num(r.sign_ups),
      assessments: num(r.assessments),
      activeGroups: num(r.active_groups),
      attendance: num(r.attendance),
      diaryWriters: Number(r.diary_writers),
      risk: [num(r.risk1), num(r.risk2), num(r.risk3)],
    }));
  },
});
