import { query, sql } from './db';

const userId = (email: string) => query('auth', `select id from "user" where email = '${email}'`);

const profileUser = (email: string) => `'${userId(email)}'`;

// Copies the user's latest assessment so history has enough rows to paginate.
export const cloneAssessments = (email: string, count: number) =>
  sql(
    'profile',
    `insert into assessment (id, user_id, sitting_id, seq, parameter_set_id, completed_at, thetas,
       phq9_raw, gad7_raw, pcptsd5_raw, phq9_item9, overall_severity, risk_flag, risk_escalated,
       trauma_exposed, priorities, quality_flagged, responses)
     select gen_random_uuid(), a.user_id, gen_random_uuid(), a.seq + g, a.parameter_set_id,
       a.completed_at - make_interval(days => g), a.thetas, a.phq9_raw, a.gad7_raw, a.pcptsd5_raw,
       a.phq9_item9, a.overall_severity, a.risk_flag, a.risk_escalated, a.trauma_exposed,
       a.priorities, a.quality_flagged, a.responses
     from assessment a, generate_series(1, ${count}) g
     where a.user_id = ${profileUser(email)}
       and a.seq = (select max(seq) from assessment where user_id = ${profileUser(email)})`,
  );

export const escalateLatest = (email: string) =>
  sql(
    'profile',
    `update assessment set risk_escalated = true where user_id = ${profileUser(email)}`,
  );

export const ageAssessments = (email: string, days: number) =>
  sql(
    'profile',
    `update assessment set completed_at = completed_at - make_interval(days => ${days})
     where user_id = ${profileUser(email)}`,
  );

export const contributorCount = () =>
  Number(query('profile', 'select count(distinct respondent_key) from calibration_response'));
