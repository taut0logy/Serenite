import { execFileSync } from 'node:child_process';

const cli = process.env['CONTAINER_CLI'] ?? 'docker';
const postgres = process.env['E2E_POSTGRES'] ?? 'serenite-deploy-postgres-1';

export const sql = (database: string, statement: string): void => {
  execFileSync(cli, ['exec', postgres, 'psql', '-U', 'postgres', '-d', database, '-c', statement]);
};

// Sign-in and sign-up limits are per IP and every test shares one.
export const resetRateLimits = (): void => sql('auth', 'delete from rate_limit');

const ofUser = (email: string) => `(select id from "user" where email = '${email}')`;

export const revokeSessions = (email: string) =>
  sql('auth', `delete from session where user_id = ${ofUser(email)}`);

export const ageSessions = (email: string) =>
  sql(
    'auth',
    `update session set created_at = now() - interval '10 minutes' where user_id = ${ofUser(email)}`,
  );

export const bumpVaultVersion = (email: string) =>
  sql('auth', `update wrapped_key set version = version + 5 where user_id = ${ofUser(email)}`);

export const query = (database: string, statement: string): string =>
  execFileSync(cli, [
    'exec',
    postgres,
    'psql',
    '-U',
    'postgres',
    '-d',
    database,
    '-At',
    '-c',
    statement,
  ])
    .toString()
    .trim();

const authUserId = (email: string) =>
  query('auth', `select id from "user" where email = '${email}'`);

export const assessmentCount = (email: string) =>
  Number(
    query('profile', `select count(*) from assessment where user_id = '${authUserId(email)}'`),
  );

export const draftCount = (email: string) =>
  Number(
    query(
      'profile',
      `select count(*) from assessment_draft where user_id = '${authUserId(email)}'`,
    ),
  );

// Stands in for a vault reset: the stored draft no longer opens under the user's key.
export const corruptDraft = (email: string) =>
  sql(
    'profile',
    `update assessment_draft set blob = repeat('A', 64) where user_id = '${authUserId(email)}'`,
  );
