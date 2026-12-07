export const adherence = {
  metrics: ['reassess_due'],
  sql: `
with due as (
  select a.due_day as day, exists (
    select 1 from assessment_fact b
    where b.pid = a.pid and b.a_key <> a.a_key
      and b.completed_day between a.due_day and a.due_day + 7
  ) as on_time
  from assessment_fact a
  where a.due_day between $1::date and $2::date - 7
)
insert into daily_metric (day, metric, dim, value)
select day, 'reassess_due', 'due', count(*) from due group by day
union all
select day, 'reassess_due', 'on_time', count(*) from due where on_time group by day
on conflict (day, metric, dim) do update set value = excluded.value`,
};
