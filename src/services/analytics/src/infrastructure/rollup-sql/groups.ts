export const groups = {
  metrics: ['group_fill'],
  sql: `
with g as (
  select group_id, capacity,
    coalesce((select min(joined_day) from membership_fact m where m.group_id = gd.group_id),
      $2::date) since
  from group_dim gd where status = 'active'
),
fill as (
  select d::date as day, g.capacity, (
    select count(*) from membership_fact m
    where m.group_id = g.group_id and m.joined_day <= d::date
      and (m.left_day is null or m.left_day > d::date)
  ) as members
  from generate_series($1::date, $2::date, '1 day') d
  join g on g.since <= d::date
)
insert into daily_metric (day, metric, dim, value)
select day, 'group_fill', dim, value from (
  select day, 'groups' as dim, count(*) as value from fill group by day
  union all select day, 'members', sum(members)::bigint from fill group by day
  union all select day, 'capacity', sum(capacity)::bigint from fill group by day
  union all select day, 'below_floor', count(*) filter (where members < 3) from fill group by day
) x
on conflict (day, metric, dim) do update set value = excluded.value`,
};
