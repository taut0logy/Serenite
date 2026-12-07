export const retention = {
  metrics: ['retention', 'policy_retention'],
  sql: `
with m as (
  select joined_day as day, placement, policy_version,
    (left_day is null or left_day > joined_day + 28) as a28,
    (left_day is null or left_day > joined_day + 56) as a56
  from membership_fact
  where joined_day between $1::date and $2::date
),
rows as (
  select day, 'retention' as metric, 'joined' as dim, count(*) as value from m group by day
  union all select day, 'retention', 'active_28d', count(*) from m
    where a28 and day + 28 <= $2::date group by day
  union all select day, 'retention', 'active_56d', count(*) from m
    where a56 and day + 56 <= $2::date group by day
  union all select day, 'policy_retention', policy_version || ':' || placement || ':joined',
    count(*) from m group by day, policy_version, placement
  union all select day, 'policy_retention', policy_version || ':' || placement || ':active_28d',
    count(*) from m where a28 and day + 28 <= $2::date group by day, policy_version, placement
  union all select day, 'policy_retention', policy_version || ':' || placement || ':active_56d',
    count(*) from m where a56 and day + 56 <= $2::date group by day, policy_version, placement
)
insert into daily_metric (day, metric, dim, value)
select day, metric, dim, value from rows
on conflict (day, metric, dim) do update set value = excluded.value`,
};
