import { settle } from '../auth/problem';
import { ApiProblem } from './api-problem';

type TokenResult = { data: { token: string } | null; error: unknown };

// A failed token fetch must not go out unauthenticated: only a 401 from /token means signed out.
export async function bearerToken(fetchToken: () => Promise<TokenResult>): Promise<string> {
  const { data, error } = await settle(fetchToken);
  if (data?.token) return data.token;
  if (error instanceof Error) throw error;
  const { code, status } = (error ?? {}) as { code?: string; status?: number };
  throw status === 401
    ? new ApiProblem('auth.unauthorized', 401)
    : new ApiProblem(code, status ?? 503);
}
