import { cookies, headers } from 'next/headers';
import { getLocale } from 'next-intl/server';
import { cache } from 'react';
import { safeNext } from '@/lib/safe-next';
import { redirect } from '@/i18n/navigation';

const AUTH_URL = process.env['AUTH_URL'] ?? 'http://127.0.0.1:4010';

export const requireSession = cache(async () => {
  const res = await fetch(`${AUTH_URL}/v1/auth/get-session`, {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`session check failed: ${res.status}`);
  const body = (await res.json()) as { session?: unknown } | null;
  if (!body?.session) {
    const next = safeNext((await headers()).get('x-next'));
    return redirect({ href: { pathname: '/sign-in', query: { next } }, locale: await getLocale() });
  }
});

export const hasSession = cache(async () => {
  const cookie = (await cookies()).toString();
  if (!cookie.includes('session_token')) return false;
  const res = await fetch(`${AUTH_URL}/v1/auth/get-session`, {
    headers: { cookie },
    cache: 'no-store',
  });
  if (!res.ok) return false;
  return Boolean(((await res.json()) as { session?: unknown } | null)?.session);
});
