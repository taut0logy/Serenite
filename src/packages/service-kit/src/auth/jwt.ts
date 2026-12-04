import { errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { AppError } from '../errors.js';

export interface JwtCheck {
  keys: JWTVerifyGetKey;
  issuer: string;
  audience: string;
  clockToleranceSec: number;
  maxTokenAge: string;
}

// Key lookup misses are the token's fault; any other resolver failure is ours.
const tokenFault = (err: unknown) =>
  err instanceof errors.JWKSNoMatchingKey ||
  err instanceof errors.JWKSMultipleMatchingKeys ||
  err instanceof errors.JOSENotSupported;

const guard =
  (keys: JWTVerifyGetKey): JWTVerifyGetKey =>
  async (header, token) => {
    try {
      return await keys(header, token);
    } catch (err) {
      throw tokenFault(err) ? err : new AppError('auth.unavailable', 503);
    }
  };

export const invalidToken = () => new AppError('auth.invalid_token', 401);

export async function verifyJwt(token: string, check: JwtCheck): Promise<JWTPayload> {
  try {
    const { payload } = await jwtVerify(token, guard(check.keys), {
      issuer: check.issuer,
      audience: check.audience,
      algorithms: ['EdDSA'],
      clockTolerance: check.clockToleranceSec,
      maxTokenAge: check.maxTokenAge,
      requiredClaims: ['iat', 'exp'],
    });
    // jose does not reject an iat in the future; requiredClaims guarantees iat is set.
    if (payload.iat! > Date.now() / 1000 + check.clockToleranceSec) throw invalidToken();
    return payload;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw err instanceof errors.JWTExpired
      ? new AppError('auth.token_expired', 401)
      : invalidToken();
  }
}
