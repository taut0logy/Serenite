export const activity = {
  metrics: ['signups', 'assessments', 'band_mix', 'rematch', 'diary_writers', 'companion_risk'],
  sql: `
with ev as (
  select signup_day as day, 'signups' as metric, '' as dim from member
  union all
  select completed_day, 'assessments',
    case when row_number() over (partition by pid order by completed_day, a_key) = 1
      then 'first' else 'repeat' end
  from assessment_fact
  union all select completed_day, 'band_mix', band from assessment_fact
  union all select day, 'rematch', outcome from rematch_fact
  union all select day, 'diary_writers', '' from diary_fact
  union all select day, 'companion_risk', level::text from companion_risk_fact
)
insert into daily_metric (day, metric, dim, value)
select day, metric, dim, count(*) from ev
where day between $1::date and $2::date
group by day, metric, dim
on conflict (day, metric, dim) do update set value = excluded.value`,
};
