import { describe, expect, it } from 'vitest';
import { problemKey, settle } from '../src/features/auth/problem';

describe('problemKey', () => {
  it.each([
    [{ status: 400, code: 'auth.challenge_failed' }, 'challenge_failed'],
    [{ status: 422, code: 'auth.email_not_allowed' }, 'email_not_allowed'],
    [{ status: 401, code: 'auth.invalid_email_or_password' }, 'invalid_email_or_password'],
    [{ status: 403, code: 'auth.email_not_verified' }, 'email_not_verified'],
    [{ status: 400, code: 'auth.invalid_token' }, 'invalid_token'],
    [{ status: 429, code: 'auth.too_many_requests' }, 'too_many_requests'],
    [{ status: 400, code: 'auth.invalid_code' }, 'invalid_code'],
    [{ status: 400, code: 'auth.invalid_backup_code' }, 'invalid_backup_code'],
    [{ status: 403, code: 'auth.account_temporarily_locked' }, 'account_temporarily_locked'],
    [{ status: 401, code: 'auth.invalid_two_factor_cookie' }, 'invalid_two_factor_cookie'],
    [{ status: 403, code: 'auth.banned_user' }, 'banned_user'],
  ] as const)('maps %j', (error, key) => expect(problemKey(error)).toBe(key));

  it('falls back by status when the code is unknown or missing', () => {
    expect(problemKey({ status: 429 })).toBe('too_many_requests');
    expect(problemKey({ status: 502, code: 'auth.whatever' })).toBe('server');
    expect(problemKey({ status: 404, code: 'auth.not_found' })).toBe('generic');
  });

  it('treats errors without a status as network failures', () => {
    expect(problemKey(new TypeError('Failed to fetch'))).toBe('network');
    expect(problemKey(null)).toBe('network');
    expect(problemKey('boom')).toBe('network');
  });
});

describe('settle', () => {
  it('passes results through and turns a rejection into an error result', async () => {
    const ok = { data: 1, error: null };
    expect(await settle(() => Promise.resolve(ok))).toBe(ok);
    const failure = new TypeError('offline');
    expect(await settle(() => Promise.reject(failure))).toEqual({ data: null, error: failure });
  });
});
