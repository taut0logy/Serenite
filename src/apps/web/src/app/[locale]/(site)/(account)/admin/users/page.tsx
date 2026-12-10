import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { UserList } from '@/features/admin/users/user-list';

export async function generateMetadata() {
  return { title: (await getTranslations('admin.users'))('title') };
}

export default async function Page() {
  const t = await getTranslations('admin.users');
  await requireSession();
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <UserList />
    </div>
  );
}
