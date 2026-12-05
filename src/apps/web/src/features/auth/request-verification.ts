import { authClient } from './auth-client';
import { withNext } from './next-link';
import { settle } from './problem';

export const requestVerification = (email: string, requested: string | null) =>
  settle(() =>
    authClient.sendVerificationEmail({
      email,
      callbackURL: withNext('/verify-email?verified=1', requested),
    }),
  );
