import { EligibilitySnapshot } from '@serenite/contracts';
import { signServiceToken } from '@serenite/service-kit';
import type { CryptoKey } from 'jose';
import { EligibilityUnavailableError, type EligibilitySource } from '../application/ports.js';

export interface ProfileClientConfig {
  baseUrl: string;
  privateKey: CryptoKey;
  kid: string;
  timeoutMs?: number;
}

export const createEligibilityClient = ({
  baseUrl,
  privateKey,
  kid,
  timeoutMs = 3000,
}: ProfileClientConfig): EligibilitySource => ({
  async get(userId) {
    try {
      const token = await signServiceToken({
        issuer: 'groups',
        audience: 'profile',
        privateKey,
        kid,
      });
      const res = await fetch(
        `${baseUrl}/internal/users/${encodeURIComponent(userId)}/eligibility`,
        {
          headers: { authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error(`status ${res.status}`);
      return EligibilitySnapshot.parse(await res.json());
    } catch {
      throw new EligibilityUnavailableError();
    }
  },
});
