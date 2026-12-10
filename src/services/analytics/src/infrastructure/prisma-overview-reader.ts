import type { OverviewReader } from '../application/dlq-ports.js';
import type { Db } from './prisma.js';

interface Row {
  week: string;
  sign_ups: bigint;
  assessments: bigint;
  active_groups: bigint;
  attendance: bigint;
  diary_writers: bigint;
  risk1: bigint;
  risk2: bigint;
  risk3: bigint;
}

const SQL = `
with wk as (
  select to_char(d, 'IYYY-"W"IW') as week, d::date as start
  from generate_series(date_trunc('week', now())::date - ($1::int - 1) * 7,
    date_trunc('week', now())::date, '7 days') d
),
sums as (
  select wk.week,
    coalesce(sum(m.value) filter (where m.metric = 'signups'), 0) as sign_ups,
    coalesce(sum(m.value) filter (where m.metric = 'assessments'), 0) as assessments,
    coalesce(sum(m.value) filter (where m.metric = 'attendance' and m.dim = 'attended'), 0) as attendance,
    coalesce(sum(m.value) filter (where m.metric = 'companion_risk' and m.dim = '1'), 0) as risk1,
    coalesce(sum(m.value) filter (where m.metric = 'companion_risk' and m.dim = '2'), 0) as risk2,
    coalesce(sum(m.value) filter (where m.metric = 'companion_risk' and m.dim = '3'), 0) as risk3
  from wk left join daily_metric m on m.day >= wk.start and m.day < wk.start + 7
  group by wk.week
)
select s.week, s.sign_ups, s.assessments, s.attendance, s.risk1, s.risk2, s.risk3,
  coalesce((select m.value from daily_metric m, wk
    where wk.week = s.week and m.metric = 'group_fill' and m.dim = 'groups'
      and m.day >= wk.start and m.day < wk.start + 7 order by m.day desc limit 1), 0) as active_groups,
  (select count(distinct f.pid) from diary_fact f, wk
    where wk.week = s.week and f.day >= wk.start and f.day < wk.start + 7) as diary_writers
from sums s order by s.week`;

export const createOverviewReader = (db: Db): OverviewReader => ({
  async weekly(weeks) {
    const rows = await db.$queryRawUnsafe<Row[]>(SQL, weeks);
    return rows.map((r) => ({
      week: r.week,
      signUps: Number(r.sign_ups),
      assessments: Number(r.assessments),
      activeGroups: Number(r.active_groups),
      attendance: Number(r.attendance),
      diaryWriters: Number(r.diary_writers),
      risk: [Number(r.risk1), Number(r.risk2), Number(r.risk3)],
    }));
  },
});
