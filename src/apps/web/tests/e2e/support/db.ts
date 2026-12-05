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
