import { JoinTokenClaims } from '@serenite/contracts';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { MeetError, type Clock, type JoinTokenVerifier } from '../application/ports.js';

const SKEW_SECONDS = 5;
const INVALID = new Set([
  'ERR_JOSE_ALG_NOT_ALLOWED',
  'ERR_JOSE_NOT_SUPPORTED',
  'ERR_JWS_INVALID',
  'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  'ERR_JWT_CLAIM_VALIDATION_FAILED',
  'ERR_JWT_INVALID',
  'ERR_JWKS_MULTIPLE_MATCHING_KEYS',
]);

export function createJwksJoinTokenVerifier(opts: {
  jwksUrl: string;
  clock: Clock;
  cooldownMs?: number;
  timeoutMs?: number;
}): JoinTokenVerifier {
  const keys = createRemoteJWKSet(new URL(opts.jwksUrl), {
    cooldownDuration: opts.cooldownMs ?? 10_000,
    timeoutDuration: opts.timeoutMs ?? 3_000,
    cacheMaxAge: 5 * 60_000,
  });
  return {
    async verify(token) {
      const now = opts.clock();
      let payload;
      try {
        ({ payload } = await jwtVerify(token, keys, {
          algorithms: ['EdDSA'],
          issuer: 'groups',
          audience: 'meet',
          clockTolerance: SKEW_SECONDS,
          currentDate: now,
          requiredClaims: ['exp', 'iat', 'jti', 'sub'],
        }));
      } catch (err) {
        if (err instanceof errors.JWTExpired) throw new MeetError('meet.token_expired');
        if (err instanceof errors.JOSEError && INVALID.has(err.code)) {
          throw new MeetError('meet.token_invalid');
        }
        throw new MeetError('meet.unavailable');
      }
      const parsed = JoinTokenClaims.safeParse(payload);
      if (!parsed.success || parsed.data.iat > now.getTime() / 1000 + SKEW_SECONDS) {
        throw new MeetError('meet.token_invalid');
      }
      const c = parsed.data;
      return {
        userId: c.sub,
        name: c.name,
        role: c.role,
        occurrenceId: c.occ,
        groupId: c.grp,
        starts: new Date(c.starts * 1000),
        ends: new Date(c.ends * 1000),
        hosted: c.hosted,
        capacity: c.capacity,
        jti: c.jti,
        expiresAt: new Date(c.exp * 1000),
        issuedAt: new Date(c.iat * 1000),
      };
    },
  };
}
