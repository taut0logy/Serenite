import { authClient } from './auth-client';
import { settle } from './problem';

export const requestVerification = (email: string) =>
  settle(() =>
    authClient.sendVerificationEmail({ email, callbackURL: '/verify-email?verified=1' }),
  );
