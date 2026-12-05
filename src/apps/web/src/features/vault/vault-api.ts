import { createApiClient, type AuthPaths } from '@serenite/api-client';
import { authClient } from '@/features/auth/auth-client';
import type { WrappedKey } from './crypto';

export type StoredVault =
  AuthPaths['/v1/auth/keys']['get']['responses'][200]['content']['application/json'];

export class ApiProblem extends Error {
  constructor(
    readonly code: string | undefined,
    readonly status: number,
  ) {
    super(code);
  }
}

const client = createApiClient({
  baseUrl: '',
  token: async () => (await authClient.$fetch<{ token: string }>('/token')).data?.token,
});

const problem = (error: unknown, response: Response) =>
  new ApiProblem((error as { code?: string } | undefined)?.code, response.status);

export async function loadVault(): Promise<StoredVault | null> {
  const { data, error, response } = await client.auth.GET('/v1/auth/keys');
  if (data) return data;
  if (response.status === 404) return null;
  throw problem(error, response);
}

export async function savePassphraseVault(version: number, wrapped: WrappedKey) {
  const { error, response } = await client.auth.PUT('/v1/auth/keys', {
    body: { version, ...wrapped },
  });
  if (error) throw problem(error, response);
}

export async function saveManagedVault(version: number, masterKey: string) {
  const { error, response } = await client.auth.PUT('/v1/auth/keys/managed', {
    body: { version, masterKey },
  });
  if (error) throw problem(error, response);
}
