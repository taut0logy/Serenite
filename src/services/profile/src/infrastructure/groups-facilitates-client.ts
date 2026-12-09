import { signServiceToken } from '@serenite/service-kit';
import type { CryptoKey } from 'jose';
import type { Logger } from 'pino';
import { GroupsUnavailableError, type FacilitatesCheck } from '../application/ports.js';

export interface GroupsClientConfig {
  baseUrl: string;
  privateKey: CryptoKey;
  kid: string;
  log: Logger;
  timeoutMs?: number;
}

export const createFacilitatesClient = ({
  baseUrl,
  privateKey,
  kid,
  log,
  timeoutMs = 3000,
}: GroupsClientConfig): FacilitatesCheck => ({
  async facilitates(facilitatorId, memberId) {
    try {
      const token = await signServiceToken({
        issuer: 'profile',
        audience: 'groups',
        privateKey,
        kid,
      });
      const res = await fetch(
        `${baseUrl}/internal/facilitates/${encodeURIComponent(facilitatorId)}/${encodeURIComponent(memberId)}`,
        { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(timeoutMs) },
      );
      if (res.status === 204) return true;
      if (res.status === 404) return false;
      throw new Error(`status ${res.status}`);
    } catch (err) {
      log.error(
        { reason: err instanceof Error ? err.message : 'unknown' },
        'facilitates check failed',
      );
      throw new GroupsUnavailableError();
    }
  },
});
