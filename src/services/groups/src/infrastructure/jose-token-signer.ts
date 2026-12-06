import { SignJWT, type CryptoKey } from 'jose';
import type { TokenSigner } from '../application/ports.js';

export const createTokenSigner = (key: { privateKey: CryptoKey; kid: string }): TokenSigner => ({
  sign: (claims) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'EdDSA', kid: key.kid, typ: 'JWT' })
      .sign(key.privateKey),
});
