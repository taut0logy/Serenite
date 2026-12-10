import { ACCOUNT_REDIRECTS } from '@/features/account/account-paths';
import { legacyRedirect } from '@/features/account/legacy-redirect';

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return legacyRedirect(ACCOUNT_REDIRECTS.privateEntries, searchParams);
}
