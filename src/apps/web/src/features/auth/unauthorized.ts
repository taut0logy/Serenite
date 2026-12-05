import { settle } from './problem';
import { signInUrl } from './sign-in-redirect';

const CREDENTIAL = ['invalid_password', 'invalid_code', 'invalid_backup_code'];
const status = (error: unknown) => (error as { status?: unknown } | null)?.status;
const isCredential = (error: unknown) =>
  CREDENTIAL.includes(String((error as { code?: unknown } | null)?.code).replace(/^auth\./, ''));

let signingOut = false;
export const markSigningOut = (on: boolean) => {
  signingOut = on;
};

// Wrong password or code can also be a 401; those stay on their form.
export function redirectIfUnauthorized(error: unknown): void {
  const { pathname, search } = window.location;
  if (
    signingOut ||
    status(error) !== 401 ||
    isCredential(error) ||
    /\/sign-in(\/|$)/.test(pathname)
  )
    return;
  window.location.assign(`${signInUrl(pathname, search)}&expired=1`);
}

export async function settleAuthed<R extends { error: unknown }>(run: () => Promise<R>) {
  const result = await settle(run);
  redirectIfUnauthorized(result.error);
  return result;
}
