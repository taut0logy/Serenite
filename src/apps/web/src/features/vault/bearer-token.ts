import { settle } from '../auth/problem';
import { ApiProblem } from './api-problem';

type TokenResult = { data: { token: string } | null; error: unknown };

// A failed token fetch must not go out unauthenticated: only a 401 from /token means signed out.
export async function bearerToken(fetchToken: () => Promise<TokenResult>): Promise<string> {
  const { data, error } = await settle(fetchToken);
  if (data?.token) return data.token;
  const status = (error as { status?: unknown } | null)?.status;
  throw status === 401
    ? new ApiProblem('auth.unauthorized', 401)
    : (error ?? new ApiProblem('auth.token_unavailable', 503));
}
