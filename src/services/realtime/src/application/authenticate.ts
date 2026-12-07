import type { RtCloseReason } from '@serenite/contracts';
import { TokenRejected, type VerifiedToken } from './ports.js';

export type AuthResult =
  { principal: Omit<VerifiedToken, 'exp'>; exp: Date } | { close: RtCloseReason };

export async function authenticate(
  verify: (token: string) => Promise<VerifiedToken>,
  token: string,
  current: { userId: string } | null,
): Promise<AuthResult> {
  try {
    const { exp, ...principal } = await verify(token);
    if (current && current.userId !== principal.userId) return { close: 'user_mismatch' };
    return { principal, exp };
  } catch (err) {
    if (!(err instanceof TokenRejected)) throw err;
    return { close: err.expired ? 'token_expired' : 'token_invalid' };
  }
}
