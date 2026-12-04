import { createChallenge, randomInt, verifySolution, type Payload } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import type { Db } from './prisma.js';

const TTL_MS = 10 * 60 * 1000;

const decode = (encoded: unknown): Payload | null => {
  if (typeof encoded !== 'string') return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64').toString()) as Payload;
  } catch {
    return null;
  }
};

export function createAltcha(db: Db, hmacKey: string) {
  return {
    challenge: () =>
      createChallenge({
        algorithm: 'PBKDF2/SHA-256',
        cost: 1_000,
        counter: randomInt(2_000, 500),
        deriveKey,
        hmacSignatureSecret: hmacKey,
        expiresAt: new Date(Date.now() + TTL_MS),
      }),

    async verify(encoded: unknown): Promise<boolean> {
      const payload = decode(encoded);
      if (!payload) return false;
      const result = await verifySolution({
        ...payload,
        deriveKey,
        hmacSignatureSecret: hmacKey,
      }).catch(() => null);
      if (!result?.verified) return false;
      const { nonce, expiresAt = 0 } = payload.challenge.parameters;
      const { count } = await db.altchaChallenge.createMany({
        data: { id: nonce, expiresAt: new Date(expiresAt * 1000) },
        skipDuplicates: true,
      });
      return count === 1;
    },

    prune: () => db.altchaChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
  };
}
