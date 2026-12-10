const KNOWN = [
  'challenge_failed',
  'email_not_allowed',
  'too_many_requests',
  'invalid_email_or_password',
  'email_not_verified',
  'invalid_token',
  'invalid_code',
  'invalid_backup_code',
  'invalid_two_factor_cookie',
  'account_temporarily_locked',
  'too_many_attempts_request_new_code',
  'password_too_short',
  'password_too_long',
  'invalid_password',
  'reauthentication_required',
  'invalid_profile',
  'key_vault_version_conflict',
  'totp_already_enabled',
  'unauthorized',
  'reauth_required',
  'two_factor_required',
  'banned_user',
] as const;

export type ProblemKey = (typeof KNOWN)[number] | 'server' | 'network' | 'generic';

const isKnown = (name: string): name is (typeof KNOWN)[number] =>
  (KNOWN as readonly string[]).includes(name);

export function problemKey(error: unknown): ProblemKey {
  const { code, status } = (typeof error === 'object' && error ? error : {}) as {
    code?: unknown;
    status?: unknown;
  };
  const name = typeof code === 'string' ? code.replace(/^auth\./, '') : '';
  if (name === 'missing_token' || (name === 'invalid_token' && status === 401))
    return 'unauthorized';
  if (isKnown(name)) return name;
  if (status === 429) return 'too_many_requests';
  if (typeof status !== 'number') return 'network';
  return status >= 500 ? 'server' : 'generic';
}

// Better Auth's fetch rejects on network failure instead of returning an error object.
export async function settle<R extends { error: unknown }>(
  run: () => Promise<R>,
): Promise<R | { data: null; error: unknown }> {
  try {
    return await run();
  } catch (error) {
    return { data: null, error };
  }
}
