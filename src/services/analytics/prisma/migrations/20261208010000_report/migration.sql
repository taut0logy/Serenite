CREATE SCHEMA "report";

CREATE VIEW "report"."daily" AS
SELECT d.day, d.metric, d.dim,
  CASE WHEN d.metric IN ('band_mix', 'policy_attendance', 'policy_retention', 'retention', 'attendance')
    AND d.value < 5 THEN NULL ELSE d.value END AS value
FROM "public"."daily_metric" d;

CREATE VIEW "report"."weekly" AS
WITH w AS (
  SELECT to_char(day, 'IYYY-"W"IW') AS week, metric, dim,
    (CASE WHEN metric = 'group_fill' THEN (array_agg(value ORDER BY day DESC))[1] ELSE sum(value) END)::bigint AS value
  FROM "public"."daily_metric"
  GROUP BY 1, 2, 3
)
SELECT week, metric, dim,
  CASE WHEN metric IN ('band_mix', 'policy_attendance', 'policy_retention', 'retention', 'attendance')
    AND value < 5 THEN NULL ELSE value END AS value
FROM w;
