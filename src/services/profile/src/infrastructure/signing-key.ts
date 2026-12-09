import { createPublicKey } from 'node:crypto';
import { calculateJwkThumbprint, exportJWK, importPKCS8, type CryptoKey, type JWK } from 'jose';

// Same key as .env.example; production refuses it.
export const DEV_SIGNING_KEY = 'MC4CAQAwBQYDK2VwBCIEIDrzQvsfBlp4p59TO0i1I+6flc6mjRSgGQ6Lku5rXwAK';

export async function loadSigningKey(
  env: NodeJS.ProcessEnv,
): Promise<{ privateKey: CryptoKey; publicJwk: JWK; kid: string }> {
  const key = env['PROFILE_SIGNING_KEY']?.trim();
  if (!key) throw new Error('PROFILE_SIGNING_KEY is not set');
  if (env['NODE_ENV'] === 'production' && key === DEV_SIGNING_KEY) {
    throw new Error('PROFILE_SIGNING_KEY is the development key');
  }
  const pem = `-----BEGIN PRIVATE KEY-----\n${key}\n-----END PRIVATE KEY-----`;
  const publicJwk = await exportJWK(createPublicKey(pem));
  const kid = await calculateJwkThumbprint(publicJwk);
  return {
    privateKey: await importPKCS8(pem, 'EdDSA'),
    publicJwk: { ...publicJwk, kid, alg: 'EdDSA', use: 'sig' },
    kid,
  };
}
