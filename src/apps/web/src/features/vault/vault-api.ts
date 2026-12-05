import type { AuthPaths } from '@serenite/api-client';
import { authedApi } from '@/lib/api';
import { apiProblem } from './api-problem';
import type { WrappedKey } from '@serenite/crypto';

export type StoredVault =
  AuthPaths['/v1/auth/keys']['get']['responses'][200]['content']['application/json'];

export async function loadVault(): Promise<StoredVault | null> {
  const { data, error, response } = await authedApi.auth.GET('/v1/auth/keys');
  if (data) return data;
  if (response.status === 404) return null;
  throw apiProblem(error, response);
}

export async function savePassphraseVault(version: number, wrapped: WrappedKey) {
  const { error, response } = await authedApi.auth.PUT('/v1/auth/keys', {
    body: { version, ...wrapped },
  });
  if (error) throw apiProblem(error, response);
}

export async function saveManagedVault(version: number, masterKey: string) {
  const { error, response } = await authedApi.auth.PUT('/v1/auth/keys/managed', {
    body: { version, masterKey },
  });
  if (error) throw apiProblem(error, response);
}
