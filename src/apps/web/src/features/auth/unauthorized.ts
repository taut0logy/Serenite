import { problemKey, settle } from './problem';
import { signInUrl } from './sign-in-redirect';

export function redirectIfUnauthorized(error: unknown): void {
  if (error && problemKey(error) === 'unauthorized') {
    window.location.assign(signInUrl(window.location.pathname, window.location.search));
  }
}

export async function settleAuthed<R extends { error: unknown }>(run: () => Promise<R>) {
  const result = await settle(run);
  redirectIfUnauthorized(result.error);
  return result;
}
