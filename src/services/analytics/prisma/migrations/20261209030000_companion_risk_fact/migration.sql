-- CreateTable
CREATE TABLE "companion_risk_fact" (
    "event_id" TEXT NOT NULL,
    "pid" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "companion_risk_fact_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE INDEX "companion_risk_fact_pid_idx" ON "companion_risk_fact"("pid");

DROP VIEW "report"."daily";
DROP VIEW "report"."weekly";

CREATE VIEW "report"."daily" AS
SELECT day, metric, dim, value
FROM "public"."daily_metric"
WHERE metric NOT IN ('band_mix', 'policy_attendance', 'policy_retention', 'retention', 'attendance', 'companion_risk');

CREATE VIEW "report"."weekly" AS
WITH w AS (
  SELECT to_char(day, 'IYYY-"W"IW') AS week, metric, dim,
    (CASE WHEN metric = 'group_fill' THEN (array_agg(value ORDER BY day DESC))[1] ELSE sum(value) END)::bigint AS value
  FROM "public"."daily_metric"
  GROUP BY 1, 2, 3
),
f AS (
  SELECT week, metric, dim, value,
    CASE
      WHEN metric IN ('attendance', 'retention') THEN metric || ':' || dim
      WHEN metric LIKE 'policy\_%' THEN substr(metric, 8) || ':' || regexp_replace(dim, '^.*:', '')
      ELSE metric
    END AS family
  FROM w
)
SELECT week, metric, dim,
  CASE WHEN metric IN ('band_mix', 'policy_attendance', 'policy_retention', 'retention', 'attendance', 'companion_risk')
    AND min(value) OVER (PARTITION BY week, family) < 5 THEN NULL ELSE value END AS value
FROM f;
