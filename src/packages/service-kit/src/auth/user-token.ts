import type { JWTVerifyGetKey } from 'jose';
import { ROLES, type Role } from '@serenite/contracts';
import { AppError } from '../errors.js';
import type { SessionDenylist } from './denylist.js';
import { invalidToken, verifyJwt } from './jwt.js';

export interface UserPrincipal {
  userId: string;
  sessionId: string;
  roles: Role[];
  authTime: number;
  amr: string[];
}

export interface UserTokenOptions {
  keys: JWTVerifyGetKey;
  denylist?: SessionDenylist;
  clockToleranceSec?: number;
}

const isRole = (r: unknown): r is Role => ROLES.includes(r as Role);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export function createUserTokenVerifier(opts: UserTokenOptions) {
  const check = {
    keys: opts.keys,
    issuer: 'auth',
    audience: 'serenite-api',
    clockToleranceSec: opts.clockToleranceSec ?? 30,
    maxTokenAge: '10m',
  };
  return async (token: string): Promise<UserPrincipal> => {
    const claims = await verifyJwt(token, check);
    const { sub, sid, roles } = claims;
    const authTime = claims['auth_time'] ?? 0;
    const amr = claims['amr'] ?? [];
    if (
      !isId(sub) ||
      !isId(sid) ||
      !Array.isArray(roles) ||
      !roles.length ||
      !roles.every(isRole) ||
      !Number.isInteger(authTime) ||
      (authTime as number) < 0 ||
      (authTime as number) > Date.now() / 1000 + check.clockToleranceSec ||
      !Array.isArray(amr) ||
      !amr.every((m) => typeof m === 'string')
    ) {
      throw invalidToken();
    }
    if (opts.denylist?.has(sid)) throw new AppError('auth.session_revoked', 401);
    return { userId: sub, sessionId: sid, roles, authTime: authTime as number, amr };
  };
}
