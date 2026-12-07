import { AppError, type UserPrincipal } from '@serenite/service-kit';
import { decodeJwt } from 'jose';
import { TokenRejected, type VerifiedToken } from '../application/ports.js';

export const createTokenVerifier =
  (verify: (token: string) => Promise<UserPrincipal>) =>
  async (token: string): Promise<VerifiedToken> => {
    try {
      const { userId, sessionId } = await verify(token);
      return { userId, sessionId, exp: new Date(decodeJwt(token).exp! * 1000) };
    } catch (err) {
      if (!(err instanceof AppError) || err.status !== 401) throw err;
      throw new TokenRejected(err.code === 'auth.token_expired');
    }
  };
