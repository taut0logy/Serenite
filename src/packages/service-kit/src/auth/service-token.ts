import { decodeJwt, SignJWT, type CryptoKey, type JWTVerifyGetKey, type KeyObject } from 'jose';
import { invalidToken, verifyJwt } from './jwt.js';

export interface ServiceTokenSignOptions {
  issuer: string;
  audience: string;
  privateKey: CryptoKey | KeyObject;
  kid: string;
}

export const signServiceToken = (opts: ServiceTokenSignOptions): Promise<string> =>
  new SignJWT()
    .setProtectedHeader({ alg: 'EdDSA', kid: opts.kid })
    .setIssuer(opts.issuer)
    .setAudience(opts.audience)
    .setIssuedAt()
    .setExpirationTime('60s')
    .sign(opts.privateKey);

export interface ServiceTokenVerifyOptions {
  audience: string;
  trusted: Record<string, JWTVerifyGetKey>;
}

export function createServiceTokenVerifier(opts: ServiceTokenVerifyOptions) {
  return async (token: string): Promise<{ service: string }> => {
    let iss: string | undefined;
    try {
      iss = decodeJwt(token).iss;
    } catch {
      throw invalidToken();
    }
    // hasOwn keeps prototype names like "constructor" out of the trust map.
    const keys =
      iss !== undefined && Object.hasOwn(opts.trusted, iss) ? opts.trusted[iss] : undefined;
    if (iss === undefined || keys === undefined) throw invalidToken();
    await verifyJwt(token, {
      keys,
      issuer: iss,
      audience: opts.audience,
      clockToleranceSec: 30,
      maxTokenAge: '60s',
    });
    return { service: iss };
  };
}
