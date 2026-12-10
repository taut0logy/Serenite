'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { Link, useRouter } from '@/i18n/navigation';
import { auditApi } from '../audit/audit-api';
import { AuditRows } from '../audit/audit-rows';
import { usePagedList } from '../use-paged-list';
import { useWhen } from '../use-when';
import { PersonActions } from './person-actions';
import { RolesEditor } from './roles-editor';
import { usersApi, type UserDetail } from './users-api';

export function PersonView({ id }: { id: string }) {
  const t = useTranslations('admin.users');
  const when = useWhen();
  const router = useRouter();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const history = usePagedList(auditApi.list, { target: id });

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setUser(await usersApi.get(id));
    } catch {
      setFailed(true);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const changed = () => {
    void load();
    void history.load();
  };

  if (failed) return <LoadFailed message={t('person.loadFailed')} onRetry={() => void load()} />;
  if (!user) return <LoadingStatus />;
  return (
    <div className="grid gap-6">
      <Button asChild variant="ghost" className="justify-self-start">
        <Link href="/admin/users">{t('person.back')}</Link>
      </Button>
      <header className="grid gap-1">
        <h1 className="break-words text-2xl font-semibold tracking-tight">{user.name}</h1>
        <p className="break-all text-muted-foreground">{user.email}</p>
        <p className="text-sm">
          {t(`statuses.${user.status}`)} · {t('person.joined', { when: when(user.createdAt) })} ·{' '}
          {user.lastSignInAt
            ? t('lastSignIn', { when: when(user.lastSignInAt) })
            : t('neverSignedIn')}
        </p>
      </header>
      <RolesEditor key={user.roles.join()} user={user} onChanged={changed} />
      <PersonActions
        user={user}
        onChanged={changed}
        onRemoved={() => router.push('/admin/users')}
      />
      <section className="grid gap-3" aria-labelledby="sessions-title">
        <h2 id="sessions-title" className="text-lg font-semibold">
          {t('person.sessions')}
        </h2>
        {user.sessions.length === 0 && (
          <p className="text-muted-foreground">{t('person.noSessions')}</p>
        )}
        <ul className="grid gap-2">
          {user.sessions.map((s) => (
            <li key={s.id} className="rounded-lg border p-3 text-sm">
              <p className="break-words">{s.device ?? t('person.unknownDevice')}</p>
              <p className="text-muted-foreground">
                {t('person.lastSeen', { when: when(s.lastSeenAt) })}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-3" aria-labelledby="history-title">
        <h2 id="history-title" className="text-lg font-semibold">
          {t('person.history')}
        </h2>
        {history.failed && (
          <LoadFailed message={t('person.historyFailed')} onRetry={() => void history.load()} />
        )}
        {history.items?.length === 0 && (
          <p className="text-muted-foreground">{t('person.noHistory')}</p>
        )}
        {history.items && history.items.length > 0 && <AuditRows items={history.items} />}
      </section>
    </div>
  );
}
