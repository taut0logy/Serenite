import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';

type Search = Record<string, string | string[] | undefined>;

// Query strings carry ?next= and ?error=, so they must survive the move.
export async function legacyRedirect(pathname: string, searchParams: Promise<Search>) {
  const query = Object.fromEntries(
    Object.entries(await searchParams).filter(
      (e): e is [string, string] => typeof e[1] === 'string',
    ),
  );
  return redirect({ href: { pathname, query }, locale: await getLocale() });
}
