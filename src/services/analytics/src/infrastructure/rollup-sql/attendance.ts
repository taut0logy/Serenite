export const attendance = {
  metrics: ['attendance', 'policy_attendance'],
  sql: `
with occ as (
  select occurrence_id, group_id, (started_at at time zone 'UTC')::date as day
  from occurrence_dim
  where started_at is not null
    and (started_at at time zone 'UTC')::date between $1::date and $2::date
),
exp as (
  select o.day, m.pid, m.placement, m.policy_version
  from occ o join membership_fact m
    on m.group_id = o.group_id and m.joined_day <= o.day
    and (m.left_day is null or m.left_day >= o.day)
),
att as (
  select o.day, o.group_id, a.pid
  from occ o join attendance_fact a
    on a.occurrence_id = o.occurrence_id and a.role = 'participant'
),
att_policy as (
  select distinct a.day, a.pid, m.placement, m.policy_version
  from att a join membership_fact m
    on m.pid = a.pid and m.group_id = a.group_id and m.joined_day <= a.day
    and (m.left_day is null or m.left_day >= a.day)
),
rows as (
  select day, 'attendance' as metric, 'held' as dim, count(*) as value from occ group by day
  union all select day, 'attendance', 'expected', count(*) from exp group by day
  union all select day, 'attendance', 'attended', count(distinct pid) from att group by day
  union all select day, 'policy_attendance', policy_version || ':' || placement || ':expected',
    count(*) from exp group by day, policy_version, placement
  union all select day, 'policy_attendance', policy_version || ':' || placement || ':attended',
    count(*) from att_policy group by day, policy_version, placement
)
insert into daily_metric (day, metric, dim, value)
select day, metric, dim, value from rows
on conflict (day, metric, dim) do update set value = excluded.value`,
};
